<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberFeeds/main/resources/icon.png" width="120" alt="CyberFeeds">
</p>

## 📰 CyberFeeds {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- changelog-summary:start -->
Adds sidebar feed search with automatic reveal of new feeds, full keyboard navigation across layouts, safer dialogs, proportional notification scaling, and a broad contrast and labeling pass across every theme and language.
<!-- changelog-summary:end -->

> **New to CyberFeeds?** A local-first RSS, Atom, YouTube and Reddit reader designed for speed, privacy, and focused desktop reading.

---

### ✨ Key Features & Highlights

- 🔎 **Feed search**: filter the sidebar by feed title or URL; matching folders expand automatically, and a newly added feed is scrolled into view with its folder expanded.
- ⌨️ **Keyboard everywhere**: article navigation in every layout (including one-panel), tab reordering with Shift+arrows, settings categories with arrows, navigable context menus, visible focus rings, and tooltips that appear for keyboard focus too.
- 🛡️ **Safer confirmations**: destructive dialogs start on the safe button and trap focus; Escape closes only the topmost layer. Clearing history, manual cleanup and shortcut resets confirm first and report failures inline.
- ⚙️ **Settings you can trust**: every field is properly labelled, and invalid numbers, duplicate keywords and save failures show inline errors instead of being silently discarded.
- 🔔 **Notification size controls**: popups scale proportionally from 80% to 130% with a configurable width and a 10-second default duration, and their hover outline stays visible at any size.
- 📰 **Honest reader**: when full-article extraction fails, the reader says so and offers a retry; failed link copies are announced as well.
- 🎨 **Contrast pass**: muted and semantic colors are readable in every theme and tint, layer ordering and scrollbars use measured tokens, and reduced-motion preferences are honored globally.
- 🐛 **Feed fixes**: YouTube and RSS adding fixed, article uniqueness scoped per feed with a migration, and extractor requests no longer hang when a worker fails.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Añade la búsqueda de feeds en la barra lateral con revelado automático de los feeds nuevos, navegación completa por teclado en todos los diseños, diálogos más seguros, escalado proporcional de notificaciones y una amplia pasada de contraste y etiquetas en cada tema e idioma.

> **¿Nuevo en CyberFeeds?** Un lector local-first de RSS, Atom, YouTube y Reddit diseñado para la velocidad, la privacidad y una lectura de escritorio enfocada.

---

### ✨ Novedades destacadas

- 🔎 **Búsqueda de feeds**: filtra la barra lateral por título o URL del feed; las carpetas con coincidencias se expanden automáticamente y un feed recién añadido queda a la vista con su carpeta desplegada.
- ⌨️ **Teclado en todo**: navegación de artículos en todos los diseños (incluido el de un panel), reordenación de pestañas con Shift+flechas, categorías de configuración con flechas, menús contextuales navegables, anillos de foco visibles y tooltips que también aparecen con el foco de teclado.
- 🛡️ **Confirmaciones más seguras**: los diálogos destructivos empiezan en el botón seguro y atrapan el foco; Escape cierra solo la capa superior. Limpiar el historial, la limpieza manual y el restablecimiento de atajos confirman antes e informan los fallos en línea.
- ⚙️ **Configuración fiable**: cada campo tiene su etiqueta asociada, y los números inválidos, las palabras clave duplicadas y los fallos al guardar muestran errores en línea en lugar de descartarse en silencio.
- 🔔 **Tamaño de notificaciones**: las emergentes se escalan proporcionalmente del 80 % al 130 % con ancho configurable y 10 segundos de duración por defecto, y su delineado al pasar el cursor sigue visible a cualquier tamaño.
- 📰 **Lector honesto**: cuando la extracción del artículo completo falla, el lector lo dice y ofrece reintentar; los fallos al copiar enlaces también se anuncian.
- 🎨 **Pasada de contraste**: los colores atenuados y semánticos son legibles en todos los temas y tintes, el orden de capas y las barras de desplazamiento usan tokens medidos, y se respetan las preferencias de movimiento reducido en toda la interfaz.
- 🐛 **Correcciones en feeds**: corregida el alta de YouTube y RSS, unicidad de artículos delimitada por feed con migración, y las solicitudes del extractor ya no quedan colgadas cuando un trabajador falla.

### ℹ️ Antes de instalar

- **Windows:** esta versión aún no está firmada digitalmente. SmartScreen puede avisar antes de ejecutarla: **Más información › Ejecutar de todas formas**. Cuando Smart App Control está activado, Windows rechaza programas sin firmar; consulta la [política de firma de código](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verifica la descarga con los checksums SHA256 que aparecen más abajo.
- **Actualizar desde 1.34.0:** tu biblioteca, carpetas y ajustes se conservan tal cual; no hace falta reinstalar nada.

</details>

---

### ℹ️ Before you install

- **Windows:** this release is not code-signed yet. SmartScreen may ask before it runs: **More info › Run anyway**. Where Smart App Control is on, Windows refuses unsigned programs; see the [code signing policy](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verify the download with the SHA256 checksums below.
- **Upgrading from 1.34.0:** your library, folders and settings carry over unchanged; no reinstall needed.

---

### 📦 Downloads & Packages

> ⬇️ **Direct download:** click a file name to download it now. Same files as in **Assets** at the bottom of this page.

| File | Description | Platform |
| :--- | :--- | :--- |
| **[`CyberFeeds-{{RAW_VERSION}}-setup.exe`](https://github.com/CyberGems/CyberFeeds/releases/download/{{VERSION}}/CyberFeeds-{{RAW_VERSION}}-setup.exe)** | 🚀 **Recommended Installer** (NSIS Assisted Setup with Desktop & Start Menu options) | Windows 10 / 11 (x64) |
| **[`CyberFeeds-{{RAW_VERSION}}-portable.exe`](https://github.com/CyberGems/CyberFeeds/releases/download/{{VERSION}}/CyberFeeds-{{RAW_VERSION}}-portable.exe)** | 💼 **Portable Executable** (Zero install, self-contained data directory) | Windows 10 / 11 (x64) |

---

### 🔐 VirusTotal and SHA256

> 🇺🇸 🛡️ The report opens on VirusTotal and does not download anything. Sometimes one or two antivirus providers flag a safe file while the rest clear it; that is usually a false alarm. Our software is threat-free and the [source code is public](https://github.com/CyberGems/CyberFeeds), so anyone can check it. Compare the SHA-256 below with your download and use only the links on this page.
> 🇪🇸 🛡️ El informe se abre en VirusTotal y no descarga nada. A veces uno o dos proveedores de antivirus marcan un archivo seguro como amenaza, mientras los demás lo dan por limpio; suele ser una falsa alarma. Nuestro software está libre de amenazas y el [código es público](https://github.com/CyberGems/CyberFeeds), cualquiera puede comprobarlo. Compara el SHA-256 de abajo con tu descarga y usa solo los enlaces de esta página.

**Installer**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{INSTALLER_HASH}})

```text
{{INSTALLER_HASH}}
```

**Portable**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{PORTABLE_HASH}})

```text
{{PORTABLE_HASH}}
```

The checksums are also available as a downloadable [SHA256SUMS.txt](https://github.com/CyberGems/CyberFeeds/releases/download/{{VERSION}}/SHA256SUMS.txt).

---

📜 **Full changelog:** browse every version in [CHANGELOG.md](https://github.com/CyberGems/CyberFeeds/blob/main/CHANGELOG.md).

*Crafted with precision by [CyberGems](https://cybergems.org)*
