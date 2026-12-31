import type { FuncionId } from '@shared/funciones'

/** Textos de las funciones opcionales (docs/ux/13, literales). */
export const FUNCION: Record<FuncionId, { nombre: string; ayuda: string }> = {
  separar: {
    nombre: 'Separar la voz del instrumental',
    ayuda:
      'Quita la voz de una canción normal para que la cantes tú. Las demás funciones la necesitan.'
  },
  sincronizar: {
    nombre: 'Sincronizar la letra con la voz',
    ayuda:
      'Escucha la canción y marca cuándo se canta cada palabra, sin hacerlo a mano. En español, inglés y portugués.'
  },
  transcribir: {
    nombre: 'Escribir la letra desde la voz',
    ayuda:
      'Escucha la canción y escribe un borrador de la letra cuando no aparece en internet. Después lo corriges.'
  }
}

export const FN = {
  motor: 'Motor básico',
  motorAyuda:
    'Son los programas que la app usa por dentro: traen los videos de YouTube, leen tus archivos y crean los videos que exportas. No usa inteligencia artificial y funciona en cualquier equipo compatible.',
  ia: 'Componentes de IA',
  recomendada: 'Recomendada',
  anadeLaPrimera: 'Al marcarla se añade también la 1.',
  instalado: 'Instalado',

  bien: 'Tu equipo va bien.',
  lento: 'Funciona, pero lento: no hay tarjeta gráfica compatible.',
  justo: 'Tu equipo va justo de memoria. Cierra otros programas mientras trabaja.',
  noRecomendado: (gb: number) =>
    `No recomendado: pide 8 GB de memoria y tu equipo tiene ${String(gb)} GB. Puede fallar o bloquearse.`,

  titulo: 'Te damos la bienvenida a Shinobi Karaoke',
  paraQue: 'Para qué sirve',
  usos: [
    ['Cantar karaokes que ya vienen en video', 'De YouTube o de tu equipo, con la letra incluida.'],
    [
      'Ponerle letra a tus instrumentales',
      'Tienes la música sin voz y la app te ayuda con la letra.'
    ],
    [
      'Hacer fiestas de karaoke',
      'Cola de canciones, letra en otra pantalla y pedidos desde el celular.'
    ],
    [
      'Cantar canciones preparadas en otro equipo',
      'Ábrelas desde un paquete o una copia de seguridad.'
    ],
    ['Exportar tus karaokes en video', 'Para verlos en la tele o compartirlos.']
  ],
  motorBasta: 'Es todo lo que necesitas para lo anterior.',
  opcionales: 'Funciones opcionales',
  opcionalesAyuda:
    'Usan modelos de inteligencia artificial que trabajan en tu equipo, sin enviar tus canciones a nadie. Elige las que quieras; también podrás añadirlas o quitarlas en Ajustes.',
  elegidas: 'Funciones elegidas',
  iaUnaVez: 'Componentes de IA (una sola vez)',
  total: 'Descarga total',
  espacio: 'Espacio libre necesario',
  espacioValor: (n: string, libre: string) => `${n} · tienes ${libre}`,
  sinEspacio: 'No hay espacio suficiente.',
  sinEspacioCuerpo: (n: string) => `Libera ${n} o quita alguna función. Puedes añadirla después.`,
  riesgo: 'Tu equipo puede no soportarlo.',
  riesgoCuerpo:
    'Te recomendamos empezar solo con el motor básico. Si quieres probar, puedes quitar las funciones después en Ajustes.',
  botonBasico: 'Instalar solo el motor básico',
  botonInstalar: 'Descargar e instalar',
  botonDeTodosModos: 'Descargar de todos modos',

  listo: 'Ya puedes cantar. Las funciones opcionales te esperan en Ajustes → Funciones y modelos.',
  listoBajando:
    'Ya puedes entrar: canta karaokes de YouTube o añade instrumentales. Lo que elegiste se descarga mientras tanto.',

  ajTitulo: 'Funciones y modelos',
  ajAyuda: 'Añade solo lo que uses. Todo trabaja en tu equipo.',
  equipo: (gpu: string | null, ram: number, libre: string) =>
    `Tu equipo: ${gpu ?? 'sin tarjeta gráfica NVIDIA'} · ${String(ram)} GB de memoria · ${libre} libres`,
  descargar: (t: string) => `Descargar · ${t}`,
  descargarDeTodosModos: (t: string) => `Descargar de todos modos · ${t}`,
  incluyeIa: (t: string) => `Incluye ${t} de componentes de IA, que se comparten con las demás.`,
  enEspera: 'En espera',
  avance: (que: string, a: string, b: string) => `${que}: ${a} de ${b}`,
  descargando: (n: string) => `Descargando «${n}»`,
  cancelar: 'Cancelar',
  quitar: 'Quitar…',
  quitarTitulo: (n: string) => `¿Quitar «${n}»?`,
  quitarCuerpo: (t: string) =>
    `Se liberan ${t}. Tus canciones no cambian y puedes volver a descargarlo.`,
  quitarDependientes: (n: string) => `Mientras tanto no podrás usar «${n}» en canciones nuevas.`,
  quitarIa: 'Los componentes de IA siguen instalados.',
  quitarBoton: 'Quitar',
  quitarEnUso: 'Esta función se está usando ahora. Inténtalo cuando termine.',
  quitarError: 'No se pudo quitar la función.',
  lista: (n: string) => `«${n}» ya está listo.`,
  sigueIgual: 'Lo que ya tenías sigue funcionando.',
  reintentar: 'Reintentar'
} as const
