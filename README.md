<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="lanzamientos/imagenes/logo-modo-oscuro.svg">
  <img src="lanzamientos/imagenes/logo-modo-claro.svg" alt="Shinobi Karaoke" width="520">
</picture>

### Aplicación gratuita de karaoke

Prepara tus canciones, dales tu estilo y canta a pantalla completa.<br>
Software libre, en tu propia computadora.

[![Última versión](https://img.shields.io/github/v/release/shinobi-karaoke/shinobi-karaoke?label=versi%C3%B3n&color=C8303B)](https://github.com/shinobi-karaoke/shinobi-karaoke/releases/latest)
[![Licencia GPL-3.0 o posterior](https://img.shields.io/badge/licencia-GPL--3.0-C8303B)](LICENSE)
[![CI](https://github.com/shinobi-karaoke/shinobi-karaoke/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/shinobi-karaoke/shinobi-karaoke/actions/workflows/ci.yml)

<img src="lanzamientos/imagenes/reproductor.png" alt="Un dúo a pantalla completa: Ana canta y la insignia de Luis avisa que entra enseguida" width="820">

</div>

## Descargar

[![Descargar para Windows](lanzamientos/descarga/descargar-windows.svg)](https://github.com/shinobi-karaoke/shinobi-karaoke/releases/latest/download/Shinobi-Karaoke-Windows-x64.exe)
[![Descargar para Mac con chip Apple](lanzamientos/descarga/descargar-mac.svg)](https://github.com/shinobi-karaoke/shinobi-karaoke/releases/latest/download/Shinobi-Karaoke-Mac-chip-Apple.dmg)

La primera vez, tu sistema mostrará un aviso porque la app aún no está firmada. La [guía de instalación](INSTALAR.md) explica cómo continuar, paso a paso.

**Descárgala solo desde aquí o desde su [página de versiones](https://github.com/shinobi-karaoke/shinobi-karaoke/releases).** Es gratis: si te la cobran o te la envían por otro camino, no la abras.

## Qué hace

- **Separa la voz:** divide la canción en voz e instrumental, sin enviarla a ningún servidor. También admite pistas instrumentales y karaokes en video.
- **Pone la letra a tiempo:** la busca y la sincroniza por ti; lo que haga falta se ajusta en la línea de tiempo.
- **Dúos, grupos y coros:** hasta cuatro cantantes, cada uno con su color, su zona y su aviso de entrada.
- **Tu propio estilo:** fondos, colores, tipos de letra y temas para aplicar a varias canciones.
- **Segunda pantalla y cola:** la letra va a la tele mientras tú eliges lo que sigue.
- **Sala con celulares:** tus invitados escanean un código y piden canciones desde la misma wifi.
- **Exporta a video:** guarda el karaoke para verlo sin la app.

<p align="center">
  <img src="lanzamientos/imagenes/linea-de-tiempo.png" alt="Línea de tiempo con un carril para cada cantante" width="32%">
  <img src="lanzamientos/imagenes/editor.png" alt="Estilo de la letra y colores de cada cantante" width="32%">
  <img src="lanzamientos/imagenes/buscador.png" alt="Biblioteca que encuentra una canción por un verso" width="32%">
</p>

## Lo que necesita tu equipo

| | Mínimo | Recomendado |
|---|---|---|
| **Windows** | 10 u 11 de 64 bits (x64) | Tarjeta NVIDIA con 4 GB o más: acelera la separación |
| **Mac** | Chip Apple (M1 o posterior), macOS 14 | |
| **Memoria** | 8 GB | 16 GB |
| **Espacio libre** | 4 GB, más unos 14 MB por canción | 10 GB, necesarios con NVIDIA |
| **Internet** | La primera vez: descarga entre 1 y 6 GB según tu equipo | Después, solo para YouTube y buscar letras |

Las canciones añadidas desde FLAC o WAV ocupan más, unos 70 MB. Los Mac con procesador Intel no son compatibles por ahora, ni los equipos Windows con procesador ARM. La 0.2.3 es la última versión con instaladores para Linux.

## El proyecto

Shinobi Karaoke nace como un pasatiempo, **sin ánimo de lucro**: sin suscripciones, anuncios ni cuentas. Queremos que crezca como un proyecto de comunidad, entre personas aficionadas al karaoke, cantantes y autores.

- **¿Tienes una idea o algo falla?** [Cuéntanoslo](https://github.com/shinobi-karaoke/shinobi-karaoke/issues).
- **¿Qué canciones puedo usar?** Las que tengas derecho a utilizar. La música es de quien la crea.

### Créditos

Creado por **Diego Jimenez** ([Gogo677](https://github.com/Gogo677)) y **Gilberto Monroy** ([GilSensei](https://github.com/GilbertoMonroy67)).

Se apoya en el trabajo de otros proyectos libres, reunidos en [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Desarrollo

Electron, React y TypeScript para la app; Python para el audio. Necesitas Node 24 y [uv](https://docs.astral.sh/uv/).

```sh
git clone --recurse-submodules https://github.com/shinobi-karaoke/shinobi-karaoke.git
cd shinobi-karaoke/worker && uv sync --locked
cd ../app && npm install
npm run semilla && npm run dev   # abre la app con una biblioteca de ejemplo
```

- **Detalle de cada parte:** [`app/`](app/README.md) y [`worker/`](worker/README.md).
- **Arquitectura, decisiones y pendientes:** [shinobidocs](https://github.com/shinobi-karaoke/shinobidocs), montado aquí en `docs/`.

## Licencia

[GPL-3.0 o posterior](LICENSE).
