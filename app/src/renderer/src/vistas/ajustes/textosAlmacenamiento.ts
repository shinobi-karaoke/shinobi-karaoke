/** Textos de «Almacenamiento» (docs/ux/08 · 0.2.3.1, claves `aj.alm.*`, literales). */
export const AJALM = {
  titulo: 'Almacenamiento',
  uso: (n: number, x: string, libre: string | null) =>
    n === 0
      ? 'Aún no tienes canciones.'
      : `${n === 1 ? `Tu canción ocupa ${x}.` : `Tus ${String(n)} canciones ocupan ${x}.`}${
          libre === null ? '' : ` Quedan ${libre} libres en el disco.`
        }`,
  ahorro: (n: number, x: string) =>
    `${n === 1 ? 'Una canción guarda' : `${String(n)} canciones guardan`} el audio sin comprimir. Si lo comprimes, liberas unos ${x} sin diferencia apreciable al escucharlas.`,
  nada: 'Todo el audio ya está comprimido.',
  partes: (motor: string, modelos: string, fondos: string, caches: string) =>
    `La app ocupa además: motor ${motor}, modelos ${modelos}, fondos ${fondos} y cachés ${caches}.`,
  midiendo: 'Midiendo lo que ocupa la app…',
  vaciar: 'Vaciar las cachés',
  vaciando: 'Vaciando…',
  vaciado: 'Cachés vaciadas. Se vuelven a crear solas cuando hacen falta.',
  vaciarError: 'No se pudieron vaciar las cachés. Inténtalo cuando no haya canciones preparándose.',
  boton: 'Liberar espacio…',
  dialogoTitulo: (n: number) =>
    `¿Comprimir el audio de ${n === 1 ? 'una canción' : `${String(n)} canciones`}?`,
  dialogoCuentas: (x: string, y: string, t: string) => `Pasarán de ${x} a unos ${y}. Tardará ${t}.`,
  dialogoIgual: 'No cambian la letra, los tiempos, los cantantes ni el estilo.',
  dialogoAviso:
    'No se puede deshacer, y las versiones anteriores de Shinobi Karaoke no podrán abrir estas canciones. Si tienes otro disco, haz antes una copia de seguridad.',
  dialogoCopia: 'Crear copia de seguridad…',
  cancelar: 'Cancelar',
  confirmar: 'Liberar espacio',
  progreso: (titulo: string, k: number, n: number, x: string) =>
    `Comprimiendo «${titulo}»… ${String(k)} de ${String(n)} · ${x} liberados`,
  espera: 'Preparando…',
  barra: 'Comprimiendo el audio',
  nota: 'Puedes seguir usando la app. Si la cierras, continúa cuando vuelvas a pulsar «Liberar espacio».',
  detener: 'Detener',
  fin: (x: string) => `Listo: has liberado ${x}.`,
  detenido: (x: string) => `Detenido: has liberado ${x}. Puedes continuar cuando quieras.`,
  espacio: 'No queda espacio para seguir. Libera algo de sitio en el disco y vuelve a intentarlo.',
  error: 'No se pudo terminar. Las canciones que faltan siguen como estaban.',
  omitidas: (titulos: string) =>
    `Sin comprimir: ${titulos}. Estaban en uso o su audio no se pudo comprobar; siguen como estaban.`
} as const
