"""Wav2Vec2 (XLSR-53) con salida de fonemas, sobre PyTorch para no depender de `transformers`.

Solo admite la configuración del modelo fijado en el manifiesto (ADR 0047 §7): normalización por
capas en el extractor y en el codificador (`do_stable_layer_norm`).
"""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F  # noqa: N812

from .errores import ErrorWorker
from .voz_audio import FS

NUCLEOS = ((10, 5), (3, 2), (3, 2), (3, 2), (3, 2), (2, 2), (2, 2))
CAPAS = 24
CABEZAS = 16
SALTO = 320
MS_POR_TRAMA = 1000 * SALTO // FS
VENTANA_S, AVANCE_S = 30, 28
#: Tramas de cada borde interior de una ventana que se descartan (la mitad del solape).
BORDE = (VENTANA_S - AVANCE_S) * FS // SALTO // 2


class ModeloFonemas:
    def __init__(self, carpeta: Path, dispositivo: str) -> None:
        pesos = carpeta / "pytorch_model.bin"
        vocab = carpeta / "vocab.json"
        if not pesos.is_file() or not vocab.is_file():
            raise ErrorWorker("MODELO_NO_DISPONIBLE", "Falta el modelo de sincronía")
        self.vocabulario: dict[str, int] = json.loads(vocab.read_text(encoding="utf-8"))
        self.dispositivo = torch.device(dispositivo)
        crudo = torch.load(pesos, map_location="cpu", weights_only=True, mmap=True)
        p = {k.removeprefix("wav2vec2."): v for k, v in crudo.items()}
        # La convolución de posición llega como magnitud y dirección (weight_norm sobre el eje 2).
        g, v = (p.pop(f"encoder.pos_conv_embed.conv.weight_{x}") for x in "gv")
        p["encoder.pos_conv_embed.conv.weight"] = v * (g / v.norm(dim=(0, 1), keepdim=True))
        self.p = {k: t.float().to(self.dispositivo) for k, t in p.items()}

    def _lineal(self, x: torch.Tensor, n: str) -> torch.Tensor:
        return F.linear(x, self.p[f"{n}.weight"], self.p[f"{n}.bias"])

    def _norma(self, x: torch.Tensor, n: str) -> torch.Tensor:
        return F.layer_norm(x, x.shape[-1:], self.p[f"{n}.weight"], self.p[f"{n}.bias"], 1e-5)

    def _ventana(self, x: torch.Tensor) -> torch.Tensor:
        p = self.p
        h = x[None, None]
        for i, (_, paso) in enumerate(NUCLEOS):
            n = f"feature_extractor.conv_layers.{i}"
            h = F.conv1d(h, p[f"{n}.conv.weight"], p[f"{n}.conv.bias"], stride=paso)
            h = F.gelu(self._norma(h.transpose(1, 2), f"{n}.layer_norm").transpose(1, 2))
        h = self._norma(h.transpose(1, 2), "feature_projection.layer_norm")
        h = self._lineal(h, "feature_projection.projection")
        n = "encoder.pos_conv_embed.conv"
        pos = F.conv1d(h.transpose(1, 2), p[f"{n}.weight"], p[f"{n}.bias"], padding=64, groups=16)
        h = h + F.gelu(pos[:, :, :-1]).transpose(1, 2)
        for i in range(CAPAS):
            n = f"encoder.layers.{i}"
            y = self._norma(h, f"{n}.layer_norm")
            q, k, v = (
                self._lineal(y, f"{n}.attention.{z}_proj")
                .unflatten(-1, (CABEZAS, -1))
                .transpose(1, 2)
                for z in "qkv"
            )
            y = F.scaled_dot_product_attention(q, k, v).transpose(1, 2).flatten(2)
            h = h + self._lineal(y, f"{n}.attention.out_proj")
            y = F.gelu(
                self._lineal(
                    self._norma(h, f"{n}.final_layer_norm"), f"{n}.feed_forward.intermediate_dense"
                )
            )
            h = h + self._lineal(y, f"{n}.feed_forward.output_dense")
        return self._lineal(self._norma(h, "encoder.layer_norm"), "lm_head")[0]

    @torch.inference_mode()
    def probabilidades(
        self, audio: np.ndarray, al_progreso: Callable[[float], None] = lambda _: None
    ) -> np.ndarray:
        """Log-probabilidades por trama de 20 ms, en ventanas solapadas."""
        x = torch.from_numpy(audio)
        x = (x - x.mean()) / torch.sqrt(x.var() + 1e-7)
        n, largo, avance = len(x), VENTANA_S * FS, AVANCE_S * FS
        partes: list[tuple[int, torch.Tensor]] = []
        i = 0
        while True:
            ultima = i + largo >= n
            trozo = x[i : i + largo]
            if len(trozo) < 2 * SALTO:
                trozo = F.pad(trozo, (0, 2 * SALTO - len(trozo)))
            y = torch.log_softmax(self._ventana(trozo.to(self.dispositivo)), -1).cpu()
            a = BORDE if i else 0
            partes.append((i // SALTO + a, y[a : None if ultima else len(y) - BORDE]))
            al_progreso(min(1.0, (i + largo) / n))
            if ultima:
                break
            i += avance
        total = partes[-1][0] + len(partes[-1][1])
        salida = torch.zeros(total, partes[0][1].shape[1])
        for desde, y in partes:
            salida[desde : desde + len(y)] = y
        return salida.numpy()
