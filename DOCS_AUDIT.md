# Auditoría de documentación de CyberFeeds

Fecha: 2026-12-06. Repo: `C:/CyberGems/CyberFeeds` (versión `1.34.0`, commit `4feafed`).

**Alcance revisado:** `README.md`, `README.es.md`, `CHANGELOG.md`, `PRIVACY.md`, `PRIVACY.es.md`, `AI-DISCLOSURE.md`, `AI-DISCLOSURE.es.md`, `AGENTS.md`, `.github/release-template.md`, los manifiestos `winget-*.yaml`, `docs/` (solo capturas), y las guías enlazadas desde el README en la checkout local `C:/CyberGems/CyberFeeds.wiki`.

**Estado (2026-12-06):** Carlos aprobó aplicar las 21 propuestas, incluida la wiki local y la documentación de los flags internos. Las correcciones ya están aplicadas en este repo y en `C:/CyberGems/CyberFeeds.wiki`; no se ha tocado código de la aplicación. `AGENTS.md` se actualizó en local, pero está excluido de git (`.git/info/exclude`), así que ese cambio no se versiona ni se pushea.

**Prioridades:** P1 = dato falso que afecta a instalación o a datos del usuario; P2 = flujo de trabajo o feature incorrecta; P3 = desactualización visible o falta de cobertura; P4 = detalle de redacción.

**Convención de conteo:** cada ID (`D-01`...) es un problema. Cuando el mismo problema aparece en inglés y español, o en README y wiki, se agrupa en una sola entrada con todas sus ubicaciones.

---

## P1

### D-01. Requisito de Node.js obsoleto (18+ frente a 22.18+)

- **Ubicaciones:** `README.md:282`, `README.es.md:282`, wiki `Installation-and-Setup.md:62`, `Installation-and-Setup-es.md:62`.
- **Qué está mal:** ambos README y ambas guías dicen `Node.js 18+`. `package.json:8` declara `"node": ">=22.18"` y `.github/workflows/release.yml:34` fija `node-version: 22.18`. Un desarrollador que siga la documentación con Node 18 incurrirá en unsupported engine.
- **Texto propuesto (EN):** `- [Node.js](https://nodejs.org/) 22.18+`
- **Texto propuesto (ES):** `- [Node.js](https://nodejs.org/) 22.18 o superior`
- **Texto propuesto (wiki):** celda `**Node.js** | 22.18+` / `**Node.js** | 22.18 o superior`.

### D-02. El asistente de bienvenida ya no se puede reabrir en producción

- **Ubicaciones:** `README.md:184` y `:221`, `README.es.md:184` y `:221`, wiki `Installation-and-Setup.md:53`, `Installation-and-Setup-es.md:53`, `Settings.md:16`, `Settings-es.md:16`.
- **Qué está mal:** se afirma que se puede reabrir desde Ajustes/Configuración → General. `src/renderer/src/components/SettingsPanel.tsx:1450` oculta esa tarjeta tras `import.meta.env.DEV`, y `CHANGELOG.md:169` documentó el cambio en v1.30.0: en producción solo existe el flujo real de primer arranque.
- **Texto propuesto (README EN, línea 184):** `It is skippable and runs only on a fresh profile; production builds have no menu entry to reopen it.`
- **Texto propuesto (README ES, línea 184):** `Es opcional y solo se ejecuta con un perfil nuevo; las compilaciones de producción no ofrecen un menú para volver a abrirlo.`
- **Texto propuesto (README EN, línea 221):** `On an empty library a welcome wizard sets the language, the theme and your first feeds. It cannot be reopened from Settings in production builds.`
- **Texto propuesto (wiki `Settings.md:16`):** `| **Welcome wizard** | Production shows the wizard only on first run with an empty library; the preview button is development-only |`
- **Texto propuesto (wiki `Settings-es.md:16`):** `| **Asistente de bienvenida** | En producción solo aparece en el primer arranque con la biblioteca vacía; la vista previa es solo de desarrollo |`

### D-03. La wiki sigue indicando el nombre antiguo de la base de datos

- **Ubicaciones:** wiki `Installation-and-Setup.md:130-131`, `Installation-and-Setup-es.md:130-131`.
- **Qué está mal:** `%APPDATA%\CyberFeeds\cybersfeeds.db` (y sus `.db-wal`/`.db-shm`) es el nombre con error ortográfico. `src/main/db-file.ts:6` usa `CyberFeeds.db` desde v1.34.0 (`CHANGELOG.md:9`). `PRIVACY.md:5` ya está correcto.
- **Texto propuesto (EN):** ``| **Database and settings** | `%APPDATA%\CyberFeeds\CyberFeeds.db` |`` y ``| **Database sidecar files** | `%APPDATA%\CyberFeeds\CyberFeeds.db-wal` y `%APPDATA%\CyberFeeds\CyberFeeds.db-shm` while the app is running |``
- **Nota a añadir:** ``An older `cybersfeeds.db` is migrated automatically on startup.``
- **Texto propuesto (ES):** equivalente con `CyberFeeds.db-wal` / `CyberFeeds.db-shm` y ``Un `cybersfeeds.db` anterior se migra automáticamente al arrancar.``

### D-04. La wiki niega la existencia del build portable

- **Ubicaciones:** wiki `Installation-and-Setup.md:135`, `Installation-and-Setup-es.md:135`.
- **Qué está mal:** `A portable build is not included in the release packages` / `Los paquetes de versión no incluyen una compilación portable`. `electron-builder.yml:21` define el objetivo `portable`, `package.json:27` tiene `build:portable`, `.github/release-template.md:67` enlaza `CyberFeeds-{{RAW_VERSION}}-portable.exe` y `release.yml:156` sube `dist/*.exe`.
- **Texto propuesto (EN):** ``Releases include both the assisted NSIS installer and a portable executable (`CyberFeeds-{version}-portable.exe`).``
- **Texto propuesto (ES):** ``Las versiones incluyen tanto el instalador NSIS asistido como un ejecutable portable (`CyberFeeds-{version}-portable.exe`).``

---

## P2

### D-05. La wiki pide reiniciar tras cambiar atajos

- **Ubicaciones:** wiki `FAQ.md:184`, `FAQ-es.md:184`.
- **Qué está mal:** `Restart CyberFeeds after changing hotkeys` / `Reinicia CyberFeeds después de cambiar los atajos`. `src/main/ipc.ts:1290-1298` llama a `rebuildTrayMenu()` y `rebuildGlobalShortcuts()` al guardar; el cambio se aplica en caliente.
- **Texto propuesto (EN):** `- Changes apply immediately. If a hotkey does not fire, check for conflicts with other applications.`
- **Texto propuesto (ES):** `- Los cambios se aplican al instante. Si un atajo no responde, comprueba conflictos con otras aplicaciones.`

### D-06. `AGENTS.md` describe un set de temas incompleto

- **Ubicación:** `AGENTS.md:53`.
- **Qué está mal:** ``Theme: the renderer theme set (`dark`, `light`)`` contradice `AGENTS.md:129-135` y el catálogo (`dark`, `grayscale`, `light`). La guía induce a implementar solo dos temas.
- **Texto propuesto:** ``Theme: the renderer theme set (`dark`, `grayscale`, `light`).``

### D-07. La tabla de plataformas promete macOS y Linux sin builds publicados

- **Ubicaciones:** `README.md:229`, `README.es.md:229`, wiki `FAQ.md:18`, `FAQ-es.md:18`.
- **Qué está mal:** `Platform: Windows (primary target), macOS, Linux` / `Plataforma: Windows (objetivo principal), macOS, Linux`. Los badges y `.github/workflows/release.yml:48` solo producen Windows (`electron-builder --win`); no hay scripts `build:mac`/`build:linux` ni artifacts en la plantilla de release. Los objetivos mac/linux existen en `electron-builder.yml` pero no se construyen ni se verifican en CI.
- **Texto propuesto (README EN):** `- **Platform:** Windows 10/11 x64 (only published build; macOS/Linux targets exist in the packaging config but are not built or tested in CI)`
- **Texto propuesto (README ES):** `- **Plataforma:** Windows 10/11 x64 (única compilación publicada; los objetivos macOS/Linux existen en la configuración, pero no se compilan ni se prueban en CI)`
- **Texto propuesto (FAQ EN):** `CyberFeeds currently publishes Windows x64 builds only. macOS and Linux targets exist in the packaging config but are not part of CI or releases.`

### D-08. La wiki señala el archivo equivocado para traducir

- **Ubicaciones:** wiki `FAQ.md:204`, `FAQ-es.md:204`.
- **Qué está mal:** `` UI strings are in `src/shared/translations.ts` `` / `` Los textos de la interfaz están en `src/shared/translations.ts` ``. Ese archivo solo carga los seis catálogos; las cadenas están en `src/shared/locales/{en,es,de,fr,it,pt}.json`. La propia wiki `Languages-and-Localization.md:41` ya indica la ruta correcta.
- **Texto propuesto (EN):** ``UI strings live in `src/shared/locales/<language>.json` (English is the reference); `src/shared/translations.ts` only maps language codes to those catalogs. Submit one pull request per catalog.``
- **Texto propuesto (ES):** ``Los textos están en `src/shared/locales/<language>.json` (el inglés es la referencia); `src/shared/translations.ts` solo asocia códigos de idioma con esos catálogos. Envía un pull request por catálogo.``

### D-09. Ruta inexistente «Settings → Reading Preferences»

- **Ubicaciones:** wiki `FAQ.md:39`, `Article-Management.md:98`, `YouTube.md:35` y sus espejos `FAQ-es.md:39`, `Article-Management-es.md:98`, `YouTube-es.md:35`.
- **Qué está mal:** no existe la pestaña «Reading Preferences». La opción `autoPlayYouTube` está en General (`en.json: settings.general.autoPlayYouTube`, `SettingsPanel.tsx:1430+`).
- **Texto propuesto (EN):** `Settings → General → Auto-play YouTube videos in CyberFeeds`
- **Texto propuesto (ES):** `Configuración → General → Reproducir videos de YouTube en CyberFeeds`

### D-10. La política de release enumera mal los artifacts y describe un flujo de notas que CI sobrescribe

- **Ubicaciones:** `AGENTS.md:300-306` (lista `Required release assets` y el párrafo `Prefer creating/updating the GitHub Release notes first in draft mode...`).
- **Qué está mal:** la lista omite el portable `.exe`, los tres manifiestos winget y `SHA256SUMS.txt`, todos subidos por `release.yml:155-196` y prometidos en `.github/release-template.md:67,88`. Además, `release.yml:151-153` fija `draft: true` y `body_path: ./release_notes.md`, por lo que CI regenera el cuerpo desde `.github/release-template.md`; la instrucción de escribir primero las notas en el borrador de GitHub es engañosa.
- **Texto propuesto (lista):** `setup.exe`, `setup.exe.blockmap`, `latest.yml`, `CyberFeeds-X.Y.Z-portable.exe`, `CyberGems.CyberFeeds.yaml`, `CyberGems.CyberFeeds.locale.en-US.yaml`, `CyberGems.CyberFeeds.installer.yaml`, `SHA256SUMS.txt`.
- **Texto propuesto (párrafo):** ``The source of truth for release notes is .github/release-template.md: CI renders it into release_notes.md and overwrites the draft body. Update the template and CHANGELOG.md before tagging; CI creates the draft release and uploads every artifact listed above. Verify with `gh release view vX.Y.Z` after the workflow finishes.``

### D-11. Variables de entorno y flags sin documentar

- **Ubicaciones:** `src/main/index.ts:37` (`CYBERFEEDS_USER_DATA_DIR`), `:46` (`PORTABLE_EXECUTABLE_DIR`), `:351` (`CYBERFEEDS_WATCHDOG_TEST`); `src/main/recovery.ts:63` (`--recover-gpu`); `src/main/index.ts:221` e `ipc.ts:150` (`--hidden`); `scripts/capture-shots.mjs:25-35` (`--out`, `--langs`, `--themes`), `scripts/record-demo.mjs:28-34` (`--out`, `--lang`, `--theme`, `--fps`, `--width`).
- **Qué está mal:** ninguna guía del repo explica estas variables ni estos flags; `scripts/capture-shots.mjs:102` usa la primera para aislar perfiles, y los scripts de captura/grabación tienen opciones que nadie documenta. No es un fallo de ejecución, pero sí una laguna de documentación para desarrolladores y QA.
- **Texto propuesto (sección nueva para README, bajo Building from Source):**

```markdown
#### Developer environment

- `CYBERFEEDS_USER_DATA_DIR` redirects the Electron user-data folder; `npm run shots` and `npm run demo` use it to keep captures isolated.
- `PORTABLE_EXECUTABLE_DIR` is set by the portable build and places user data in a `data` folder next to the executable.
- `CYBERFEEDS_WATCHDOG_TEST=1` ignores `ui-ready` acknowledgements to exercise the first-paint watchdog.
- `--hidden` (autostart) and `--recover-gpu` (recovery relaunch) are internal flags, not user commands.
- `npm run shots -- --langs en,de --themes dark,light` and `npm run demo -- --out <dir> --lang en --theme dark` accept capture options.
```

---

## P3

### D-12. La sección de desarrollo omite los comandos de verificación y el build portable

- **Ubicaciones:** `README.md:294-308`, `README.es.md:294-308`.
- **Qué está mal:** se documentan `build`, `build:win`, `build:unpack`, `typecheck`, `lint` y `format`, pero no `npm test`, `i18n:check`, `check:inline`, `installer:check` ni `build:portable`. Estos cuatro guards son obligatorios en `.github/workflows/smoke.yml:22-28` y en `AGENTS.md:31-35`.
- **Texto propuesto (bloque adicional):**

```bash
npm test                 # unit and guard checks
npm run i18n:check       # six catalogs in sync
npm run check:inline     # no inline UI strings
npm run installer:check  # installer language coverage
npm run build:portable   # portable executable (no installer)
```

### D-13. El mapa de `src/`describe una arquitectura de dos idiomas y omite ventanas actuales

- **Ubicaciones:** `README.md:237-266`, `README.es.md:237-266` (línea 263 en particular).
- **Qué está mal:** `translations.ts    EN/ES UI strings` ya no es cierto: hay seis catálogos JSON. El árbol tampoco menciona `renderer/tray/`, `renderer/tray-pin/`, ni módulos main presentes como `auto-backup.ts`, `db-file.ts`, `recovery.ts` y `taskbar-settings.ts`.
- **Texto propuesto:** sustituir la línea de `translations.ts` por `locales/            Six JSON catalogs (en, es, de, fr, it, pt)` y `translations.ts    Catalog loader over locales/*.json`; añadir bajo `renderer/`: `├── notifier/   Notification window React app`, `├── tray/       Tray menu React window`, `├── tray-pin/   Taskbar pin-tip window`.

### D-14. La ruta «Settings → Maintenance» para Feeds Doctor no existe

- **Ubicaciones:** wiki `FAQ.md:47`, `FAQ.md:156`, `Feed-Management.md:154` y espejos `FAQ-es.md:47`, `FAQ-es.md:156`, `Feed-Management-es.md:154`.
- **Qué está mal:** no hay pestaña Maintenance. `DoctorPanel` se abre desde la barra lateral, desde el menú Más de la barra de título y desde `SettingsPanel.tsx:3645` dentro de Backup & Data → Storage & Diagnostics.
- **Texto propuesto (EN):** `Open Feeds Doctor from the sidebar, the title-bar More menu, or Settings → Backup & Data → Storage & Diagnostics.`
- **Texto propuesto (ES):** `Abre el Doctor de fuentes desde la barra lateral, el menú Más de la barra de título o Configuración → Respaldo y Datos → Almacenamiento y diagnóstico.`

### D-15. Ruta «Settings → Data → Import OPML» inexacta

- **Ubicaciones:** wiki `FAQ.md:43`, `FAQ-es.md:43`.
- **Qué está mal:** la pestaña se llama `Backup & Data` (`Respaldo y Datos` en español), no `Data`.
- **Texto propuesto (EN):** `In CyberFeeds: Settings → Backup & Data → Import OPML`
- **Texto propuesto (ES):** `En CyberFeeds: Configuración → Respaldo y Datos → Importar OPML`

### D-16. Nombre antiguo de un feature de filtros

- **Ubicaciones:** wiki `Settings.md:53`, `Settings-es.md:53`.
- **Qué está mal:** `Muted Topics (Rules)` / `Temas silenciados (reglas)` frente a las etiquetas reales `Noise & Mute Rules` / `Reglas de ruido y silenciado` (`en.json`/`es.json: settings.filters.muteTitle`).
- **Texto propuesto (EN):** `| **Noise & Mute Rules** | Automatically hide or mark as read articles matching specific keywords |`
- **Texto propuesto (ES):** `| **Reglas de ruido y silenciado** | Oculta automáticamente o marca como leídos los artículos que coinciden con palabras clave |`

### D-17. El README no advierte qué idiomas no tienen revisión nativa

- **Ubicaciones:** `README.md:166`, `README.es.md:166`; requisito en `AGENTS.md:42`.
- **Qué está mal:** «every language covers all keys and passes the automated checks» es verdad (`npm run i18n:check` verifica 860 claves en seis catálogos, ejecutado el 2026-12-06), pero `AGENTS.md:42` exige declarar en el README que alemán, francés, italiano y portugués (Brasil) no tienen revisor nativo. La comprobación automática no evalúa la calidad de la redacción.
- **Texto propuesto (EN):** `Wording in German, French, Italian and Portuguese (Brazil) has not been reviewed by a native speaker yet. Corrections are welcome.`
- **Texto propuesto (ES):** `La redacción en alemán, francés, italiano y portugués (Brasil) aún no ha sido revisada por un hablante nativo. Las correcciones son bienvenidas.`

### D-18. La declaración de IA afirma que se compila en cada push

- **Ubicaciones:** `AI-DISCLOSURE.md:9-11`, `AI-DISCLOSURE.es.md:9-12`.
- **Qué está mal:** `Automated checks (builds, tests and repository conventions) run in CI on every push` / `Las comprobaciones automatizadas (compilaciones, pruebas y convenciones del repositorio) se ejecutan en CI en cada push`. `.github/workflows/smoke.yml` ejecuta lint, typecheck, guards y tests en push/PR, pero no `npm run build`; el empaquetado solo ocurre en `release.yml` al publicar un tag.
- **Texto propuesto (EN):** `Automated checks (lint, type checks, tests, localization and repository conventions) run in CI on every push; installers are built when a version tag is pushed. They complement, not replace, human review.`
- **Texto propuesto (ES):** `Las comprobaciones automatizadas (lint, tipos, pruebas, localización y convenciones del repositorio) se ejecutan en CI en cada push; los instaladores se compilan al publicar una etiqueta de versión. Complementan, pero no sustituyen, la revisión humana.`

### D-19. Dos encabezados siguen en inglés en el README español

- **Ubicaciones:** `README.es.md:34`, `README.es.md:51`.
- **Qué está mal:** `## 📑 Table of Contents` y `<summary><strong>🔗 Related links (outside this README)</strong></summary>` no están traducidos, a diferencia del resto del archivo.
- **Texto propuesto:** `## 📑 Índice` y `<summary><strong>🔗 Enlaces relacionados (fuera de este README)</strong></summary>`. Si se cambia el encabezado, actualizar los anclas de las líneas 36-48.

### D-20. Falta una entrada del CHANGELOG 1.34.0

- **Ubicación:** `CHANGELOG.md:5-15` (sección `1.34.0`).
- **Qué está mal:** el commit `4feafed` (2026-12-06, posterior a la entrada de release) cambia las etiquetas de monitores en Ajustes para que sigan el idioma de la interfaz; es un cambio visible y no aparece en la lista EN ni en la ES.
- **Texto propuesto (EN):** `- Show monitor names and dimensions in Settings from the selected language instead of fixed English labels.`
- **Texto propuesto (ES):** `- Muestra los nombres y las dimensiones de los monitores en Ajustes en el idioma elegido, en lugar de etiquetas fijas en inglés.`

### D-21. La plantilla de release describe el producto como solo RSS/Atom

- **Ubicaciones:** `.github/release-template.md:15` y `:33` (bloque español).
- **Qué está mal:** `A local-first RSS and Atom reader...` / `Un lector de RSS y Atom local-first...` omite YouTube y Reddit, que son features principales en ambos README.
- **Texto propuesto (EN):** `A local-first RSS, Atom, YouTube and Reddit reader designed for speed, privacy, and focused desktop reading.`
- **Texto propuesto (ES):** `Un lector local-first de RSS, Atom, YouTube y Reddit diseñado para la velocidad, la privacidad y una lectura de escritorio enfocada.`

---

## Comprobaciones sin incidencias

- **Enlaces locales:** todos los `href`/`src` relativos de los archivos Markdown del repo apuntan a archivos existentes (`README.es.md`, `PRIVACY*.md`, `docs/screenshots/*.png`, `resources/donate/*`, `LICENSE`, `AI-DISCLOSURE*.md`). No hay rutas rotas.
- **Enlaces externos:** verificados los 90+ URLs de README, PRIVACY y AI-DISCLOSURE. Todos devuelven 200 salvo `npmjs.com`, `paypal.com` y `buymeacoffee.com`, que devuelven 403 por protección anti-bot, no por enlace roto. Las páginas de la wiki enlazadas desde el README existen.
- **Enlaces internos de la wiki:** todas las referencias relativas entre páginas de `CyberFeeds.wiki` resuelven a archivos existentes.
- **Capturas:** `docs/screenshots/{main,welcome}-{en,es}.png` coinciden con las descripciones del README (vista oscura de tres paneles, tarjetas con portada y panel «Your reading space» con atajos). `reader-{en,es}.png` también son coherentes, aunque ningún README las referencia; es una oportunidad opcional, no un defecto.
- **Estado de idiomas:** `npm run i18n:check` pasa; seis catálogos con 860 claves de referencia cada uno.
- **CHANGELOG:** orden de versiones y fechas correcto; la ruta `releases/latest` se usa en los documentos de usuario, sin versiones fijas indebidas.
- **Config VALUES:** `winget-*.yaml` usa placeholders `{{VERSION}}`, `{{TAG}}`, `{{INSTALLER_HASH}}` que `release.yml:112-130` sustituye; no hay archivos `.env.example` ni configuraciones de ejemplo obsoletas en el repo.

---

## Resumen por categoría

| Categoría | Problemas | IDs |
|---|---:|---|
| Requisitos e instalación | 2 | D-01, D-07 |
| Features renombradas/eliminadas y rutas de UI | 6 | D-02, D-03, D-09, D-14, D-15, D-16 |
| Atajos / hotkeys | 1 | D-05 |
| Variables de entorno y flags | 1 | D-11 |
| Build, release y CI | 4 | D-04, D-10, D-12, D-18 |
| Guías de desarrollo | 1 | D-06 |
| Arquitectura y rutas de código | 2 | D-08, D-13 |
| Localización de la documentación | 2 | D-17, D-19 |
| CHANGELOG y notas de release | 2 | D-20, D-21 |
| **Total** | **21** | D-01 a D-21 |

---

## Propuestas y lo que necesito de ti

1. Confirma si aplico las correcciones en el mismo orden de prioridad y si la wiki (`C:/CyberGems/CyberFeeds.wiki`) entra en el alcance; son repositorios distintos, así que cada cambio llevaría su propio commit y push.
2. Dime si los flags `--hidden` y `--recover-gpu` deben quedar marcados como internos (texto propuesto) o prefieres no mencionarlos.
3. Valida que el mínimo soportado sea Node 22.18 antes de que cambie `README`, la wiki y cualquier documentación futura.
