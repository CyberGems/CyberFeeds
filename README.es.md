<p align="center">
  <a href="./README.md">English</a> · Español
</p>

<p align="center">
  <a href="https://cybergems.org/es/apps/cyberfeeds/">
    <img src="https://cybergems.org/banners/es/cyberfeeds.png" alt="Sitios, YouTube y Reddit en un solo lugar" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/CyberGems/CyberFeeds/releases/latest"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FCyberGems%2FCyberFeeds%2Fmain%2Fpackage.json&query=%24.version&prefix=%20Descargar%20v&suffix=%20&style=for-the-badge&label=&labelColor=0891B2&color=0891B2" alt="Descargar la última versión" /><img src="https://img.shields.io/badge/Windows_10%2F11_(64--bit)-2563EB?style=for-the-badge" alt="Windows 10/11 (64 bits)" /></a>
  &nbsp;<a href="https://github.com/CyberGems/CyberFeeds/releases"><img src="https://img.shields.io/badge/Todas_las_versiones-30363D?style=for-the-badge&logo=github&logoColor=white" alt="Todas las versiones" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Licencia-GPL--3.0-1F2428.svg?style=flat-square&color=334155" alt="Licencia" />&nbsp;
  <img src="https://img.shields.io/badge/Plataforma-Windows_10%2F11-1F2428.svg?style=flat-square&color=334155" alt="Plataforma" />&nbsp;
  <img src="https://img.shields.io/badge/Electron-42-1F2428.svg?style=flat-square&logo=electron&logoColor=white&color=334155" alt="Electron" />&nbsp;
  <a href="https://github.com/CyberGems/CyberFeeds/wiki/Home-es"><img src="https://img.shields.io/badge/Wiki-Documentaci%C3%B3n-1F2428?style=flat-square&logo=gitbook&logoColor=white&color=334155" alt="Wiki" /></a>&nbsp;
  <a href="https://github.com/CyberGems/CyberFeeds/blob/main/CHANGELOG.md"><img src="https://img.shields.io/badge/Notas_de_la_versi%C3%B3n-475569?style=flat-square" alt="Notas de la versión" /></a>
</p>

---

<div align="center">

### Sigue sitios web, canales de YouTube y comunidades de Reddit en un lector tranquilo y privado.

</div>

<p align="center">
  <a href="https://cybergems.org/es/apps/cyberfeeds/">
    <img src="https://cybergems.org/featured/cyberfeeds-es.webp" alt="Vista destacada de CyberFeeds en escritorio" width="840" />
  </a>
</p>

---

## 📑 Índice

- [👋 Introducción](#-introducción)
- [🖼️ Capturas](#️-capturas)
- [📡 ¿Por qué CyberFeeds?](#-por-qué-cyberfeeds)
- [✨ Funciones principales](#-funciones-principales)
- [⬇️ Instalación](#️-instalación)
- [🧭 Cómo usar la app](#-cómo-usar-la-app)
- [🛠️ Stack tecnológico y arquitectura](#️-stack-tecnológico-y-arquitectura)
- [⌨️ Atajos de teclado](#️-atajos-de-teclado)
- [⭐ Dale una estrella a CyberFeeds](#-dale-una-estrella-a-cyberfeeds)
- [❤️ Donar](#️-donar)
- [📄 Licencia](#-licencia)
- [❓ Preguntas frecuentes](#-preguntas-frecuentes)
- [🔗 Ver también](#-ver-también)

<details>
<summary><strong>🔗 Enlaces relacionados (fuera de este README)</strong></summary>

- 🌐 [CyberFeeds en la web](https://cybergems.org/es/apps/cyberfeeds/) — resumen, descarga y guía de SmartScreen
- 📚 [Documentación y FAQ — Wiki](https://github.com/CyberGems/CyberFeeds/wiki/Home-es) — solución de problemas y guías detalladas
- 💾 [Releases](https://github.com/CyberGems/CyberFeeds/releases) — instaladores, versiones portátiles y changelog
- 🟣 [Suite CyberGems](https://github.com/CyberGems) — todas las apps de código abierto

</details>

---

## 👋 Introducción

Estar al día con los sitios que de verdad te importan suele significar una docena de pestañas abiertas y una app distinta para cada plataforma. CyberFeeds reúne feeds RSS y Atom, canales y listas de YouTube y comunidades de Reddit en una sola biblioteca de escritorio: artículos completos en lugar de resúmenes recortados, búsqueda instantánea entre miles de publicaciones, carpetas, favoritos y estados de lectura para mantener el orden, y avisos que puedes ajustar por palabra clave, momento y monitor. La descarga se ejecuta en hilos worker sobre una base de datos SQLite local, así que la ventana se mantiene ágil y tu biblioteca se queda en tu PC —sin cuenta y sin nube—, mientras las copias automáticas pueden ir a la carpeta o unidad que elijas. Construido con **Electron + React + TypeScript**.

_Gratuito y de código abierto (GPL-3.0-only): sin anuncios, sin rastreo, sin telemetría y sin SDK de analítica. Solo disfrútalo._

- **Privacidad:** consulta [PRIVACY.es.md](PRIVACY.es.md). CyberFeeds no envía tus datos por su cuenta. Las únicas conexiones automáticas están listadas ahí y ninguna contiene datos personales.

> 🌐 La interfaz admite varios idiomas. Consulta [Idiomas y localización](https://github.com/CyberGems/CyberFeeds/wiki/Languages-and-Localization-es) para ver la lista actual y cómo cambiarlos.

---

## 🖼️ Capturas

<p align="center">
  <img src="./docs/screenshots/main-es.png" alt="Ventana de tres paneles de CyberFeeds con carpetas, iconos vectoriales a color, tarjetas con fotografía editorial e insignia Video, cinco pestañas abiertas y un artículo ilustrado en el lector" />
</p>
<p align="center"><em>Espacio oscuro de tres paneles con carpetas, iconos vectoriales de publicaciones, miniaturas editoriales, insignia Video, cinco pestañas abiertas y un artículo ilustrado completo.</em></p>

<p align="center">
  <img src="./docs/screenshots/welcome-es.png" alt="Ventana de tres paneles de CyberFeeds con tarjetas de fotografía editorial, insignia Video, grupos de carpetas y el panel Espacio de lectura" />
</p>
<p align="center"><em>Lista de artículos con miniaturas editoriales e insignia Video junto al panel de bienvenida Espacio de lectura con resumen de pendientes y atajos rápidos.</em></p>

<p align="center">
  <img src="./docs/screenshots/reader-es.png" alt="Vista de lector enfocado en un solo panel de CyberFeeds con barra de lectura limpia, fotografía editorial destacada y tipografía clara" />
</p>
<p align="center"><em>Modo de lectura enfocada en un solo panel que oculta la barra lateral y la lista de artículos para dar protagonismo a la fotografía y el texto.</em></p>

Consulta la galería completa de capturas en [cybergems.org](https://cybergems.org/es/apps/cyberfeeds#capturas).

---

## 📡 ¿Por qué CyberFeeds?

La mayoría de los lectores RSS son envoltorios web lentos o proyectos abandonados. CyberFeeds está construido desde cero para el **rendimiento y la usabilidad**: los hilos worker mantienen la obtención receptiva, el modo WAL de SQLite maneja miles de artículos con fluidez, y un sistema de notificaciones propio asegura que no te pierdas actualizaciones importantes.

| Necesidad                     | Solución                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Seguir RSS, Atom y Reddit     | Soporte nativo de todos los formatos + subreddits y feeds de usuario de Reddit                                 |
| Leer artículos completos      | Extracción de contenido mediante hilos worker: sin resúmenes truncados                                         |
| Mantente al día               | Notificaciones inteligentes con filtrado por palabras clave, pospuesto (snooze) y soporte multi-monitor        |
| Gestiona bibliotecas grandes  | Listas virtualizadas, búsqueda, estrellas, leído/no leído y limpieza automática                                |
| Migrar desde otro lector      | Importación/exportación OPML con la estructura de carpetas conservada                                          |
| Conserva tus datos            | Base de datos SQLite local: sin nube, sin cuentas, sin rastreo                                                 |
| Sobrevive a un fallo de disco | Copias JSON programadas en la carpeta o unidad que elijas, con rotación automática y restauración desde la app |

---

## ✨ Funciones principales

### 📰 Gestión de feeds

- **Soporte universal de feeds**: RSS, Atom y XML con descubrimiento automático
- **Canales de YouTube**: suscripciones nativas a canales, handles (@name), URL de vídeo y listas de reproducción, con reproducción en la app o en el navegador externo y miniaturas de CDN
- **Integración de Reddit**: soporte nativo de subreddits y feeds de usuario con respaldo RSS/API, mejores vistas previas de imágenes y filtrado automático de publicaciones eliminadas
- **Importación/exportación OPML**: migra tus feeds con la estructura de carpetas conservada
- **Búsqueda de feeds**: filtra la barra lateral por título o URL del feed; las carpetas con coincidencias se expanden automáticamente y un feed recién añadido queda a la vista con desplazamiento automático
- **Configuración rápida**: configuración guiada de primera ejecución: elige idioma, tema y tinte de acento con vista previa en vivo y añade tus primeras fuentes desde sugerencias, una URL propia u OPML
- **Vista previa de feed**: previsualiza el contenido del feed antes de suscribirte
- **Doctor de feeds**: escáner diagnóstico de problemas de conectividad y análisis
- **Sondeo en segundo plano**: intervalos de actualización configurables con pausa/reanudación por feed y por carpeta

### 📖 Gestión de artículos

- **Extracción de contenido completo**: obtiene el artículo completo mediante hilos worker
- **Pestañas de artículos y restauración de sesión**: abre artículos en pestañas en segundo o primer plano, cámbialas desde un menú desplegable y restaura las pestañas abiertas entre sesiones
- **Búsqueda dentro del artículo**: búsqueda rápida de texto (`Ctrl+F`) con resaltado de coincidencias en tiempo real, contador y navegación a la coincidencia siguiente o anterior
- **Encabezado fijo del lector**: barra flotante con el icono de la fuente y el título al hacer scroll, más navegación rápida al inicio
- **Ventana flotante de selección**: busca el texto seleccionado, cópialo o tradúcelo desde los títulos y el cuerpo del artículo sin salir del lector
- **Marcar/destacar**: marca artículos como favoritos
- **Seguimiento de leído/no leído**: sabe de un vistazo qué has leído
- **Eliminación suave**: mueve los artículos a la papelera con purga automática a los 30 días
- **Búsqueda instantánea**: busca artículos mientras escribes o al pulsar Intro; las coincidencias ignoran tildes y mayúsculas
- **Listas virtualizadas y renderizado incremental**: desplazamiento suave en bibliotecas grandes de artículos y carga progresiva por lotes para paneles de notificaciones de gran volumen
- **Múltiples disposiciones**: vistas de tres paneles, dos paneles, un panel y división horizontal

### 🔔 Notificaciones inteligentes

- **Lotes unificados de escaneo**: los artículos detectados en cada ciclo de sondeo se entregan en una sola notificación consolidada, priorizando los más recientes
- **Ventana de notificación personalizada**: notificador integrado con agrupación, botones de acción y protección de pausa al desplazarse
- **Actualizaciones en vivo**: ve los artículos recién obtenidos en una píldora flotante sin perder tu posición en la lista
- **Filtrado por palabras clave**: recibe notificaciones solo de los temas que te importan
- **Historial de notificaciones**: busca avisos anteriores por título, feed o contenido; límite configurable, renderizado progresivo por lotes para más de 1.000 elementos, insignias adaptativas con el acento del tema y avisos recientes en la bandeja
- **Pospuesto (Snooze)**: pausa las notificaciones durante un tiempo configurable
- **Soporte multi-monitor**: elige qué pantalla muestra las notificaciones
- **Alertas de sonido**: sonidos de notificación personalizados
- **Detección de pantalla completa**: suprime las notificaciones durante juegos o vídeos

### 🖥️ Integración con escritorio

- **Barra superior dinámica**: rota saludos contextuales según la hora, contador de artículos sin leer, estado de sincronización, feeds activos y fecha con pausa al pasar el cursor y clic directo
- **Bandeja del sistema**: minimizar a la bandeja, un menú emergente propio con estado de visibilidad, mostrar u ocultar, actualizar feeds, pausar o reanudar feeds, Configuración, insignias de atajo y paneles de Ayuda y Más de CyberGems, además de una animación en el icono durante el sondeo
- **Memoria de ventana multi-monitor**: recuerda automáticamente los límites de la pantalla activa y restaura la ventana en el monitor designado
- **Atajos globales**: accesos configurables (mostrar/ocultar predeterminado: `Alt+Shift+R`)
- **Inicio automático**: opción de iniciar con Windows
- **Actualizaciones automáticas interactivas**: comprobador de actualizaciones integrado con vista previa del changelog, actualización inmediata y opciones de omisión de versión
- **Detección de navegadores personalizados**: descubre automáticamente navegadores instalados (Chrome, Edge, Firefox, Brave, Opera, Vivaldi) o configura un ejecutable personalizado
- **Instalador NSIS temático**: asistente con banner lateral temático, soporte multilingüe y accesos directos limpios

### 🎨 Personalización

- **3 temas armónicos**: CyberFeeds (oscuro predeterminado), Gris (escala de grises sin distracciones) y Claro
- **Diez tintes de acento**: elige el color de acento de los tres temas, cian por defecto; el plateado da cromo monocromo
- **Intensidad de acento**: atenúa el acento del 100 % (tono original) al 0 % (Suave) con un deslizador de vista previa en vivo; las muestras y las vistas previas de tema siguen la intensidad elegida
- **Interruptores modernos de la suite**: conmutadores tipo píldora interactivos con checkmarks táctiles y acentos reactivos al tema
- **Personalización de saludos**: configura tu nombre, usa el título por defecto o déjalo vacío para saludos puros
- **Escala de interfaz**: ajusta rápidamente la escala general desde el panel de bienvenida, con controles independientes detallados de interfaz y lector en Configuración
- **Preferencias de lectura**: tamaño de fuente, interlineado, ancho máximo y conmutador de reproducción de YouTube en la app
- **6 idiomas**: inglés, español, alemán, francés, italiano y portugués (Brasil), con detección automática del idioma del sistema

La redacción en alemán, francés, italiano y portugués (Brasil) aún no ha sido revisada por un hablante nativo. Las correcciones son bienvenidas.

### 💾 Gestión de datos

- **Copias automáticas programadas:** copias JSON de feeds, carpetas, favoritos y configuración al iniciar, a diario, cada semana o cada mes, guardadas en la carpeta predeterminada o en cualquier carpeta y unidad que elijas; las copias antiguas rotan automáticamente
- **Copia y restauración manual:** exporta o importa toda la configuración en un archivo JSON, o consulta, restaura y elimina cualquier copia automática desde Configuración
- **Limpieza automática**: elimina automáticamente artículos leídos antiguos
- **Base de datos SQLite**: almacenamiento local de alto rendimiento con modo WAL

---

## ⬇️ Instalación

### Instalación (recomendada)

1. Descarga el instalador más reciente desde [Releases](https://github.com/CyberGems/CyberFeeds/releases/latest)
2. Ejecuta el instalador `.exe` y sigue el asistente de instalación
3. Inicia CyberFeeds. No necesitas ningún otro requisito: **no** necesitas Node.js ni npm
4. En el primer arranque con la biblioteca vacía, una breve configuración rápida te deja listo: idioma, tema y tinte de acento con vista previa en vivo y tus primeras fuentes (sugerencias, tu propia URL u OPML). Es opcional y solo se ejecuta con un perfil nuevo; las compilaciones de producción no ofrecen un menú para volver a abrirlo.

### 🛡️ Windows SmartScreen

Windows puede mostrar un aviso de SmartScreen la primera vez que ejecutas el instalador de CyberFeeds: esta es una app de hobby sin firmar, así que Windows aún no ha construido reputación para el archivo. Esto es esperado; el código fuente es público para que puedas inspeccionar exactamente qué hace.

Para continuar:

<details>
<summary><strong>Cómo ejecutar el instalador (paso a paso)</strong></summary>

Windows muestra este aviso para cualquier instalador sin un certificado de firma de código de pago; no significa que el archivo sea inseguro. No hagas clic en "No ejecutar":

1. Ejecuta el instalador `CyberFeeds-Setup.exe`. Windows puede mostrar el diálogo azul "Windows protegió tu PC".

![Aviso de Windows SmartScreen](https://cybergems.org/branding/smartscreen-warning.svg)

2. Haz clic en el pequeño enlace **Más información**. El diálogo expandido muestra tu instalador: `CyberFeeds-Setup.exe`.

![Diálogo de SmartScreen tras Más información](https://cybergems.org/branding/smartscreen-runanyway.svg)

3. Haz clic en **Ejecutar de todos modos**. El instalador arranca con normalidad.

Puedes verificar el archivo de forma independiente: compara el SHA con el release de GitHub, escanéalo en VirusTotal o compila desde el código fuente. Más detalles: [guía de SmartScreen en el sitio web](https://cybergems.org/es/download#smartscreen).

</details>

---

## 🧭 Cómo usar la app

CyberFeeds se abre en tu biblioteca de feeds; pulsa `Alt+Shift+R` para mostrarlo u ocultarlo desde cualquier parte.

1. Añade tu primer feed pegando la URL de un blog o sitio de noticias y revisa la **Vista previa** antes de suscribirte.
2. Repite con unos cuantos sitios y ordénalos en carpetas como Noticias, Tecnología o Aficiones.
3. Cada mañana, abre el filtro de **no leídos** para ver solo lo nuevo.

Con la biblioteca vacía, una configuración rápida establece el idioma, el tema, el tinte de acento y tus primeros feeds. No se puede volver a abrir desde Ajustes en las compilaciones de producción. Todo se guarda en una base SQLite local, así que tu biblioteca se queda en tu PC, sin cuenta ni nube.

Consulta [¿Cómo se usa CyberFeeds?](https://github.com/CyberGems/CyberFeeds/wiki/How-Do-You-Use-es) para ver ejemplos cotidianos y las guías completas de la wiki.

---

## 🛠️ Stack tecnológico y arquitectura


### Requisitos del sistema

| Requisito | Mínimo |
|---|---|
| **Sistema operativo** | Windows 10 de 64 bits o posterior |
| **Arquitectura** | x64 |
| **Procesador** | Doble núcleo a 2 GHz o equivalente |
| **Memoria** | 4 GB |
| **Espacio en disco** | ~150 MB |
| **Entorno de ejecución** | Ninguno (Electron incluye todas las dependencias) |
| **Privilegios** | Usuario estándar |

- **Plataforma:** Windows 10/11 x64 (única compilación publicada; los objetivos macOS/Linux existen en la configuración, pero no se compilan ni se prueban en CI)
- **Framework:** Electron 42 + React 19 + TypeScript
- **Build:** electron-vite 5 (Vite 6)
- **Estado:** Zustand 5
- **Base de datos:** better-sqlite3 (modo WAL)
- **Virtualización:** TanStack Virtual
- **Empaquetado:** electron-builder (NSIS)

```
src/
├── main/                  Proceso principal de Electron
│   ├── index.ts           Inicialización de la app, creación de ventanas
│   ├── ipc.ts             Manejadores de canales IPC
│   ├── db.ts              Capa de base de datos SQLite
│   ├── db-file.ts         Nombre de la base de datos y migración heredada
│   ├── feed-parse.ts      Análisis de feeds con cadena de respaldo
│   ├── polling.ts         Orquestación del sondeo en segundo plano
│   ├── tray.ts            Bandeja del sistema, atajos, menú contextual
│   ├── notifications.ts   Ventana de notificaciones propia
│   ├── updater.ts         Ciclo de vida de las actualizaciones automáticas
│   ├── opml.ts            Importación/exportación OPML
│   ├── auto-backup.ts     Copias programadas y rotación
│   ├── recovery.ts        Recuperación ante fallos de arranque y GPU
│   ├── taskbar-settings.ts Ayuda para anclar a la barra de tareas
│   └── workers/
│       ├── feed-fetcher.worker.ts      Obtención paralela de feeds
│       └── content-extractor.worker.ts Extracción de contenido de artículos
├── preload/               API puente del contexto
│   └── index.ts           Exposición de window.api
├── renderer/              Aplicación React
│   ├── notifier/          App React de la ventana de notificaciones
│   ├── tray/              App React del menú de la bandeja
│   ├── tray-pin/          Aviso para anclar a la barra de tareas
│   └── src/
│       ├── components/    Componentes de UI, incluida la ventana flotante de selección
│       ├── hooks/         Custom hooks de React
│       ├── store/         Stores de Zustand
│       └── styles/        CSS global y temas
└── shared/                Código compartido aislado
    ├── types.ts           Interfaces TypeScript compartidas
    ├── locales/           Seis catálogos JSON (en, es, de, fr, it, pt)
    ├── translations.ts    Cargador de catálogos sobre locales/*.json
    ├── reddit.ts          Manejo de URL de Reddit
    └── youtube.ts         Resolución de URL y metadatos de YouTube
```

### Aspectos destacados de la arquitectura

- **Hilos worker**: la obtención de feeds y la extracción de contenido se ejecutan en workers dedicados para mantener el proceso principal receptivo
- **UI optimista**: el estado de los artículos se actualiza al instante en el renderer y luego se sincroniza con el proceso principal
- **Redimensionado por variables CSS**: el redimensionado de columnas/filas actualiza el DOM directamente durante el arrastre (cero re-renderizados de React)
- **Puente de contexto**: superficie estricta de la API de preload sin integración de Node en el renderer
- **SQLite en modo WAL**: lecturas concurrentes de alto rendimiento con escritura anticipada en el registro

### Compilar desde el código fuente (desarrolladores)

Solo necesario si quieres modificar CyberFeeds o compilarlo tú mismo; los usuarios normales pueden omitir esta sección.

#### Requisitos previos

- [Node.js](https://nodejs.org/) 22.18 o superior
- [npm](https://www.npmjs.com/)

#### Desarrollo

```bash
npm install
npm run dev
```

> **Nota:** El script `postinstall` reconstruye automáticamente `better-sqlite3` para la versión actual de Electron.

#### Compilación

```bash
npm run build          # Build de producción
npm run build:win      # Instalador de Windows
npm run build:unpack   # Salida en directorio (sin instalador)
```

#### Calidad de código

```bash
npm run typecheck      # Comprobación de tipos
npm run lint           # Análisis de código
npm run format         # Formato
npm test               # Pruebas unitarias y guards
npm run i18n:check     # Seis catálogos sincronizados
npm run check:inline   # Sin cadenas de UI en línea
npm run installer:check # Cobertura de idiomas del instalador
npm run build:portable # Ejecutable portable (sin instalador)
```

#### Entorno de desarrollo

- `CYBERFEEDS_USER_DATA_DIR` redirige la carpeta de datos de Electron; `npm run shots` y `npm run demo` lo usan para aislar las capturas.
- `PORTABLE_EXECUTABLE_DIR` lo define la compilación portable y coloca los datos en una carpeta `data` junto al ejecutable.
- `CYBERFEEDS_WATCHDOG_TEST=1` ignora los avisos `ui-ready` para probar el vigilante del primer pintado.
- `--hidden` (inicio automático) y `--recover-gpu` (relanzamiento de recuperación) son flags internos, no comandos de usuario.
- `npm run shots -- --langs en,de --themes dark,light` y `npm run demo -- --out <dir> --lang en --theme dark` aceptan opciones de captura.

### 🌍 Ayuda a traducir

¿Encontraste una redacción mejor o un error en una traducción? Abre un pull request contra el catálogo de un idioma en este repositorio. Cambia solo el valor traducido, usa un pull request por idioma y ejecuta la verificación de localización antes de enviarlo. Consulta la [guía de traducciones](https://cybergems.org/es/translations/) o la [ruta del catálogo y el comando](https://github.com/CyberGems/CyberFeeds/wiki/Languages-and-Localization-es).

---

## ⌨️ Atajos de teclado

| Tecla                   | Acción                                                                      | Ámbito              |
| ----------------------- | --------------------------------------------------------------------------- | ------------------- |
| `Alt+Shift+R`           | Mostrar/ocultar CyberFeeds                                                  | Global              |
| `Win+Arriba`            | Maximizar ventana                                                           | Windows             |
| `Alt+M`                 | Abrir el menú Más de la barra de título                                     | Aplicación          |
| `Alt+F` / `F3`          | Buscar texto en el artículo actual                                          | Lector de artículos |
| `Win+Abajo`             | Restaurar una ventana maximizada / minimizar una normal                     | Windows             |
| `Alt+F4`                | Cierra la app, incluso si la X está configurada para minimizar a la bandeja | Aplicación          |
| `Intro` / `Mayús+Intro` | Coincidencia siguiente / anterior                                           | Barra de búsqueda   |
| `Escape`                | Cierra el panel o la barra de búsqueda                                      | Aplicación          |

Los atajos adicionales (Notificaciones, Configuración, Obtener ahora) se configuran en Configuración → Teclado.

---

## ⭐ Dale una estrella a CyberFeeds

¿Te sirve **CyberFeeds**? Deja una ⭐ en GitHub para apoyar el desarrollo y ayudar a más personas a encontrarla.

<p align="center">
  <a href="https://github.com/CyberGems/CyberFeeds">
    <img src="https://cybergems.org/media/star/cyberfeeds-star-es.gif" alt="Dale una estrella a CyberFeeds en GitHub" width="680" />
  </a>
</p>

---

## ❤️ Donar

**CyberFeeds** es 100% gratis y de código abierto. Si te resulta útil, por favor considera [donar](https://cybergems.org/es/donate) o [dar una estrella al repo en GitHub](https://github.com/CyberGems/CyberFeeds) para apoyar el desarrollo continuo. [Lee la historia completa](https://cybergems.org/es/about/) del proyecto. ¡Gracias! 🙏

<p align="center">
  <a href="https://github.com/sponsors/CyberGems"><img src="https://img.shields.io/badge/Sponsor-GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Patrocinar CyberGems en GitHub" /></a>
</p>

<p align="center">
  <a href="https://www.paypal.com/donate/?hosted_button_id=M4PY3UPJA5Y6Q"><img src="https://img.shields.io/badge/Donar-PayPal-0070BA?style=for-the-badge&logo=paypal" alt="Donar con PayPal" /></a>
</p>

<p align="center">
  <a href="https://ko-fi.com/cybergems"><img src="https://img.shields.io/badge/Apóyame_en_Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Apóyame en Ko-fi" /></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/cybergems"><img src="https://img.shields.io/badge/Invítame_a_un_café-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Invítame a un café" /></a>
</p>

<div align="center">

<details>
<summary><b>Donaciones cripto (BTC, ETH, USDT, LTC, DOGE): haz clic para ver las direcciones</b></summary>

| Activo                                                                                                    | Dirección                                                          | QR                                                                                            |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **<img src="resources/donate/btc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;BTC**                   | <pre><code>bc1q5mxzz05nmvsheqzx7970euswta3fksxzcfzag4</code></pre> | <img src="resources/donate/qr-btc.png" width="90" height="90" alt="QR de BTC" />              |
| **<img src="resources/donate/eth.svg" width="18" height="18" alt="" />&nbsp;&nbsp;ETH**                   | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="resources/donate/qr-eth.png" width="90" height="90" alt="QR de ETH" />              |
| **<img src="resources/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (ERC20 / BEP20)** | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="resources/donate/qr-eth.png" width="90" height="90" alt="QR de USDT" />             |
| **<img src="resources/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (TRC20)**         | <pre><code>TSVbSk1HSyZ1NprCnAYiw56ECwXgH887mD</code></pre>         | <img src="resources/donate/qr-usdt-tron.png" width="90" height="90" alt="QR de USDT TRC20" /> |
| **<img src="resources/donate/ltc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;LTC**                   | <pre><code>LWGnEHgcFCE2BRkzLnsdPDD8Y8ZeDK577X</code></pre>         | <img src="resources/donate/qr-ltc.png" width="90" height="90" alt="QR de LTC" />              |
| **<img src="resources/donate/doge.svg" width="18" height="18" alt="" />&nbsp;&nbsp;DOGE**                   | <pre><code>DRJ8XKP6PiSZ2amMWDeBawkfD2Sy2WTBsy</code></pre>         | <img src="resources/donate/qr-doge.png" width="90" height="90" alt="QR de DOGE" />              |

> ⚠️ Envía solo el activo seleccionado en la red indicada. Usar la red incorrecta provocará la pérdida permanente de fondos.

</details>

</div>

---

## 📄 Licencia

CyberFeeds se distribuye bajo los términos de la Licencia Pública General GNU v3.0. Consulta [LICENSE](LICENSE) para el texto completo de la licencia.

Este proyecto usa asistentes de programación con IA. Consulta la [declaración de uso de IA](AI-DISCLOSURE.es.md).

Copyright (C) 2026 CyberGems

---

## ❓ Preguntas frecuentes

Para preguntas frecuentes, guías de solución de problemas e instrucciones detalladas de configuración, visita las [Preguntas frecuentes](https://github.com/CyberGems/CyberFeeds/wiki/FAQ-es) o la [documentación en línea](https://cybergems.org/es/docs/cyberfeeds/FAQ).

---

<div align="center" style="background:#0D0F17; border:1px solid rgba(0,255,255,0.12); border-radius:12px; padding:28px 20px; margin-top:32px;">

### ¡Gracias por usar CyberFeeds! 🎉

Creado por [**CyberGems**](https://cybergems.org/es/)

</div>
<p align="center">
  <a href="https://www.reddit.com/submit?url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcyberfeeds%2F&title=CyberFeeds%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows"><img src="https://img.shields.io/badge/Compartir_en_Reddit-FF4500?style=for-the-badge&logo=reddit&logoColor=white" alt="Compartir en Reddit" /></a>
  &nbsp;<a href="https://twitter.com/intent/tweet?text=CyberFeeds%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows&url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcyberfeeds%2F"><img src="https://img.shields.io/badge/Compartir_en_X-1DA1F2?style=for-the-badge&logo=x&logoColor=white" alt="Compartir en X" /></a>
  &nbsp;<a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcyberfeeds%2F"><img src="https://img.shields.io/badge/Compartir_en_Facebook-1877F2?style=for-the-badge&logo=facebook&logoColor=white" alt="Compartir en Facebook" /></a>
  &nbsp;<a href="mailto:?subject=CyberFeeds%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows&body=CyberFeeds%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows%20https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcyberfeeds%2F"><img src="https://img.shields.io/badge/Compartir_por_Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Compartir por correo" /></a>
  &nbsp;<a href="https://t.me/share/url?url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcyberfeeds%2F&text=CyberFeeds%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows"><img src="https://img.shields.io/badge/Compartir_en_Telegram-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Compartir en Telegram" /></a>
  &nbsp;<a href="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcyberfeeds%2F"><img src="https://img.shields.io/badge/Compartir_en_LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="Compartir en LinkedIn" /></a>
</p>

---

## 🔗 Ver también

Más aplicaciones gratuitas, de código abierto y con la privacidad primero de [**CyberGems**](https://github.com/CyberGems):

|                                      App                                       | Descripción                                                                                                                              |
| :----------------------------------------------------------------------------: | ---------------------------------------------------------------------------------------------------------------------------------------- |
|    🕐&nbsp;[**CyberClock**](https://github.com/CyberGems/CyberClock#readme)    | Reloj de escritorio con analógico y digital, calendario, temporizador, cronómetro y módulo de relajación.                                |
| 🚀&nbsp;[**CyberLauncher**](https://github.com/CyberGems/CyberLauncher#readme) | Lanzador de aplicaciones de Windows con esquinas calientes, programador, monitor de sistema y terminal integrada.                        |
|  💻&nbsp;[**CyberManager**](https://github.com/CyberGems/CyberManager#readme)  | Gestor de tareas ligero y de alto rendimiento, virtualizado y nativo de NT, una potente alternativa al Administrador de Tareas.          |
|    📝&nbsp;[**CyberNotes**](https://github.com/CyberGems/CyberNotes#readme)    | App de notas centrada en la privacidad con texto enriquecido, carpetas, pestañas y almacenamiento local protegido con bcrypt.            |
|    ⚡&nbsp;[**CyberPaste**](https://github.com/CyberGems/CyberPaste#readme)    | Gestor de portapapeles con la privacidad primero para texto, código, imágenes, HTML y archivos.                                          |
|     📸&nbsp;[**CyberSnap**](https://github.com/CyberGems/CyberSnap#readme)     | Suite de captura y anotación de pantalla con herramientas vectoriales, OCR de alta velocidad, grabación de pantalla y selector de color. |
|     ⭐&nbsp;[**CyberTray**](https://github.com/CyberGems/CyberTray#readme)     | Lanzador de bandeja de alto rendimiento con hotspots, monitoreo de sistema, gestor de procesos y una estantería con búsqueda de apps, archivos y enlaces.   |
|   💫&nbsp;[**CyberViewer**](https://github.com/CyberGems/CyberViewer#readme)   | Visor y editor de imágenes completo diseñado para usuarios casuales y avanzados.                                                         |
|     🛡️&nbsp;[**CyberWall**](https://github.com/CyberGems/CyberWall#readme)     | Cortafuegos de Windows fácil de usar con reglas por aplicación en tiempo real gracias al motor kernel WFP.                               |

➡️ **[Todas las aplicaciones en cybergems.org](https://cybergems.org/es/)**
