# Instalar Shinobi Karaoke

Elige tu sistema: [Windows](#windows) · [Mac](#mac-con-chip-apple)

También aquí: [Por qué aparece un aviso](#por-qué-mi-equipo-me-avisa) · [Si el navegador bloquea la descarga](#si-el-navegador-bloquea-la-descarga) · [Después de instalar](#después-de-instalar) · [Actualizar](#actualizar-a-una-versión-nueva) · [¿Sigue sin abrirse?](#sigue-sin-abrirse) · [Desinstalar](#desinstalar)

**Requisitos:** Windows 10/11 de 64 bits, Mac con chip Apple y macOS 14 o posterior · 8 GB de RAM · entre 4 y 10 GB libres según tu equipo (más unos 14 MB por canción) · conexión a internet la primera vez

Los Mac con procesador Intel no son compatibles por ahora. Tampoco los equipos Windows con procesador ARM.

**¿Usas Linux?** La 0.2.3 es la última versión con instaladores para Linux. Está en la [página de esa versión](https://github.com/shinobi-karaoke/shinobi-karaoke/releases/tag/v0.2.3), y sus pasos, en la [guía de entonces](https://github.com/shinobi-karaoke/shinobi-karaoke/blob/v0.2.3/INSTALAR.md#linux).

## ¿Por qué mi equipo me avisa?

Shinobi Karaoke es gratuito y de código abierto. Windows y macOS reconocen a los desarrolladores mediante una firma digital que normalmente se paga, y todavía no la tenemos. Por eso tu sistema te mostrará un aviso la primera vez. Es normal. Te explicamos cómo continuar.

El aviso significa que tu sistema **no puede comprobar quién ha creado el programa**; no significa que haya encontrado un virus. Aun así, continúa solo si lo has descargado desde la [página oficial del proyecto](https://github.com/shinobi-karaoke/shinobi-karaoke/releases). Si lo has recibido por otro camino, no lo abras.

Si tu sistema dice que ha **detectado software malicioso**, o mueve la app a la papelera él mismo, no sigas adelante y [cuéntanoslo](https://github.com/shinobi-karaoke/shinobi-karaoke/issues).

Si en el futuro firmamos los instaladores de algún sistema, quitaremos de aquí sus pasos.

## Si el navegador bloquea la descarga

Antes incluso de abrir el archivo, el navegador puede detener la descarga porque pocas personas han descargado todavía este instalador y no está firmado. **Mira qué palabra usa:**

- **«Poco común», «no se descarga con frecuencia» o «sospechoso»:** el navegador no conoce el archivo, nada más. Si lo has descargado desde la [página oficial del proyecto](https://github.com/shinobi-karaoke/shinobi-karaoke/releases), puedes conservarlo.
- **«Peligroso», «virus» o «malware»:** el navegador ha encontrado algo malo en el archivo. **No lo conserves** y [cuéntanoslo](https://github.com/shinobi-karaoke/shinobi-karaoke/issues).

**En Chrome:** abre el panel de descargas (el icono de la flecha hacia abajo, arriba a la derecha; o pulsa Ctrl + J, en Mac Cmd + Mayús + J). Junto al archivo bloqueado, pulsa el botón para descargarlo igualmente, por ejemplo **Descargar archivo sospechoso** o **Conservar**. Si Chrome te pide confirmarlo, vuelve a pulsarlo.

**En Edge:** en el panel de descargas, sitúa el puntero sobre el archivo y pulsa **…** → **Conservar**. Si aparece **Mostrar más**, púlsalo y elige **Conservar de todos modos**.

Conservar el archivo no lo abre ni lo instala: después sigue los pasos de tu sistema.

## Windows

1. Abre el archivo que has descargado (`Shinobi-Karaoke-Windows-x64.exe`). Si tu navegador no te deja descargarlo, mira [Si el navegador bloquea la descarga](#si-el-navegador-bloquea-la-descarga).
2. Si aparece la ventana **Windows protegió su PC**, pulsa **Más información**.
3. Pulsa **Ejecutar de todas formas**.
4. El instalador no pregunta nada: se instala solo, sin permisos de administrador, y abre Shinobi Karaoke al terminar. Después la encontrarás en el menú Inicio y en el escritorio.

¿No aparece **Ejecutar de todas formas**? Mira [¿Sigue sin abrirse?](#sigue-sin-abrirse).

## Mac con chip Apple

Para Mac con chip Apple (M1 o posterior) y macOS 14 Sonoma o posterior. Los Mac con procesador Intel no son compatibles por ahora.

**¿Qué Mac tengo?** Abre el menú Apple (la manzana de la esquina de la pantalla) → **Acerca de este Mac** (o **Acerca de esta Mac**). Si pone **Chip** (Apple M1, M2…), es compatible. Si pone **Procesador** (Intel…), todavía no.

Si tu Mac tiene chip Apple y una versión anterior a macOS 14, [actualízala gratis](https://support.apple.com/es-es/108382) antes de empezar.

Según el idioma de tu Mac, algunos nombres cambian. Aquí aparecen los dos: el de España y, entre paréntesis, el de Latinoamérica.

1. Abre el archivo `.dmg` que has descargado (`Shinobi-Karaoke-Mac-chip-Apple.dmg`) y arrastra **Shinobi Karaoke** a **Aplicaciones**.
2. Abre **Shinobi Karaoke** desde **Aplicaciones**. Si macOS dice que no puede abrirla o comprobarla, pulsa **Aceptar** (o **Listo**). No pulses **Mover a la Papelera**.
3. Ve al menú Apple → **Ajustes del Sistema** (o **Configuración del Sistema**) → **Privacidad y seguridad**. Baja hasta la sección **Seguridad**, busca el mensaje sobre Shinobi Karaoke y pulsa **Abrir igualmente** (o **Abrir de todos modos**). Este botón solo aparece durante una hora, más o menos, después de intentar abrir la app: si no lo ves, repite el paso 2.
4. macOS te preguntará otra vez. Pulsa **Abrir igualmente** (o **Abrir de todos modos**), o **Abrir** si es lo que te ofrece. Si te lo pide, escribe tu contraseña de inicio de sesión y pulsa **Aceptar** (o **OK**).

**Alternativa solo en macOS 14 Sonoma:** en el Finder, clic derecho (o Control + clic) sobre la app → **Abrir** → **Abrir**. En macOS 15 o posterior no existe; usa el paso 3.

Solo hace falta la primera vez.

## Después de instalar

La primera vez que abras Shinobi Karaoke, verás **Hola. Vamos a preparar tu estudio de karaoke.** La app necesita descargar su motor de audio (lo que separa la voz de la música). Solo se hace una vez, y antes de empezar te dice las cifras exactas para tu equipo:

- **Conexión:** necesaria durante esta preparación. Después, solo para añadir canciones de YouTube y buscar letras.
- **Descarga:** entre 1 y 6 GB según tu equipo.
- **Espacio:** al menos 4 GB libres, o 10 GB si tienes una tarjeta gráfica NVIDIA. Cada canción ocupa unos 14 MB más, o unos 70 MB si viene de FLAC o WAV.
- **Tiempo:** de 5 a 25 minutos, según tu conexión.

Pulsa **Preparar Shinobi Karaoke**. Puedes seguir usando el equipo mientras tanto. Si se corta la conexión o pulsas **Pausar y salir**, continuará donde lo dejó la próxima vez que abras la app. Si algo falla, la app te explica qué ha pasado y qué puedes hacer; nunca descarga un modelo distinto sin preguntarte antes.

Cuando veas **Todo listo**, pulsa **Empezar** y ya podrás añadir tu primera canción. Esa pantalla también te dice cuánto tardará una canción en tu equipo.

## Actualizar a una versión nueva

Shinobi Karaoke **no se actualiza solo**. Cuando hay una versión nueva, verás un punto en el botón de **Ajustes** (el engranaje) y, en **Ajustes → Acerca de**, la línea **Hay una versión nueva**.

1. Pulsa **Ver novedades** para leer qué cambia.
2. Pulsa **Descargar**. Se abre tu navegador con el instalador de tu sistema. Si en su lugar se abre la página de la versión, descarga desde ella el archivo de tu sistema.
3. Cierra Shinobi Karaoke.
4. Abre el archivo descargado e instálalo como la primera vez: [Windows](#windows) o [Mac](#mac-con-chip-apple). En Mac, al arrastrar la app a **Aplicaciones**, elige **Reemplazar**.

La versión nueva se instala encima de la anterior: **tus canciones se conservan** y el motor de audio se reutiliza, salvo que la versión lo cambie (en ese caso, la app descarga solo la parte que haga falta). Tu navegador y tu sistema pueden volver a avisarte, como la primera vez.

Si la versión nueva es **preliminar**, haz antes una copia de tus canciones.

### Qué comprueba la app y cómo desactivarlo

Como mucho una vez al día, la app pregunta a GitHub, donde se publican las versiones, cuál es la última. **No envía datos tuyos ni de tus canciones**: solo el nombre y la versión de la app y los datos técnicos de cualquier petición web. GitHub ve tu dirección IP y el idioma de tu equipo, como cualquier web que visitas. Sin conexión no pasa nada: la app no muestra ningún error.

Para desactivarlo, entra en **Ajustes → Acerca de** y desmarca **Avisarme cuando haya una versión nueva**. Podrás seguir buscando a mano con **Buscar actualizaciones**.

## ¿Sigue sin abrirse?

### En Windows

- **No aparece «Ejecutar de todas formas» y Windows dice que lo ha bloqueado el Control inteligente de aplicaciones:** esta protección de Windows 11 bloquea los programas sin firma y no permite hacer una excepción para uno solo. Mientras no firmemos el instalador, Shinobi Karaoke no se puede instalar con ella activada. Puedes leer qué es y cómo funciona en la [página de Microsoft](https://support.microsoft.com/es-es/windows/control-de-aplicaciones-inteligente-preguntas-frecuentes-285ea03d-fa88-4d56-882e-6698afdb7003).
- **No aparece «Ejecutar de todas formas» en un equipo del trabajo o de la escuela:** es posible que la organización no permita instalar programas. Pregunta a quien administre ese equipo.
- **La app dice «Tu equipo no es compatible todavía»:** tu equipo tiene un procesador ARM, y por ahora solo funciona en los de 64 bits (x64).

### En macOS

- **macOS dice que la app no es compatible con este Mac (o no se abre en absoluto):** abre el menú Apple → **Acerca de este Mac** (o **Acerca de esta Mac**).
  - Si pone **Chip**: tu versión de macOS es demasiado antigua. Actualízala gratis, como explica Apple en [Actualizar macOS en el Mac](https://support.apple.com/es-es/108382), y vuelve a abrir la app.
  - Si pone **Procesador** (Intel…): tu Mac no es compatible; Shinobi Karaoke solo funciona, por ahora, en Mac con chip Apple. Puedes pedir que lo soportemos en las [incidencias del proyecto](https://github.com/shinobi-karaoke/shinobi-karaoke/issues).
- **La app se abre pero dice «Necesitas actualizar macOS»:** tu Mac tiene chip Apple pero una versión de macOS anterior a la 14. Actualízalo gratis y vuelve a abrir la app. Apple lo explica en [Actualizar macOS en el Mac](https://support.apple.com/es-es/108382).
- **No encuentro «Abrir igualmente»:** el botón solo aparece durante una hora, más o menos, después de intentar abrir la app. Vuelve a abrirla desde **Aplicaciones**, pulsa **Aceptar** (o **Listo**) y entra de nuevo en **Privacidad y seguridad**.
- **macOS dice que la app está dañada:** vuelve a descargarla desde la página oficial, por si la descarga falló. Si se repite, [cuéntanoslo](https://github.com/shinobi-karaoke/shinobi-karaoke/issues).

### Si nada de esto te ayuda

Abre una [incidencia](https://github.com/shinobi-karaoke/shinobi-karaoke/issues) y cuéntanos qué sistema usas, qué archivo descargaste y qué mensaje ves. Si la app llega a abrirse, pulsa **Copiar detalles** y pégalos en la incidencia.

## Desinstalar

**Desinstalar la app no borra tus canciones.** Si vuelves a instalarla, seguirán ahí. El motor de audio también se queda en tu equipo y se reutiliza, salvo que la versión que instales lo cambie: en ese caso, la app volverá a descargar la parte que haga falta.

- **Windows:** Inicio → Todas las aplicaciones → clic derecho en **Shinobi Karaoke** → **Desinstalar**. También desde el Panel de control → Programas → Programas y características.
- **Mac:** cierra la app y arrastra **Shinobi Karaoke** de **Aplicaciones** a la **Papelera**.

### Borrar también tus datos

La carpeta de datos contiene **tus canciones** y el motor de audio, que ocupa varios GB. **Si la borras, perderás tus karaokes y no se pueden recuperar**; hazlo solo si ya no los quieres.

Para encontrarla, antes de desinstalar, abre la app y entra en **Ajustes → Abrir carpeta de datos**. Si ya la has desinstalado, está aquí:

- **Windows:** `%LOCALAPPDATA%\ShinobiKaraoke\` (pégalo en la barra de direcciones del Explorador de archivos)
- **Mac:** `~/Library/Application Support/Shinobi Karaoke/` (en el Finder, menú **Ir** → **Ir a la carpeta…**)
