<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberFeeds/main/resources/icon.png" width="120" alt="CyberFeeds">
</p>

## 📰 CyberFeeds {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- changelog-summary:start -->
Renames its local database to a correctly spelled file and migrates existing data in place, fixes the default names offered when exporting, and adopts the suite's installer identity, which asks testers to reinstall once.
<!-- changelog-summary:end -->

> **New to CyberFeeds?** A local-first RSS, Atom, YouTube and Reddit reader designed for speed, privacy, and focused desktop reading.

---

### ✨ Key Features & Highlights

- 🗂️ **Database file renamed**: the local database is now `CyberFeeds.db`. An existing `cybersfeeds.db` moves over on first start together with its WAL and SHM files, and the app keeps the old name if the rename cannot happen instead of starting empty.
- 📤 **Cleaner export names**: the OPML export and the global backup now suggest `cyberfeeds-export.opml` and `cyberfeeds-backup.json`.
- 🪪 **Suite identifier**: the application identifier is now `com.cybergems.cyberfeeds`, in line with the rest of the suite. Existing installations are not upgraded in place, so uninstall the previous version once.
- 🌍 **Dialogs in your language**: the browser picker, the backup export and import, the backup folder and the notification sound dialogs now follow the chosen language, file-type filters included.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Renombra su base de datos local con la ortografía correcta y migra los datos existentes en el sitio, corrige los nombres por defecto al exportar y adopta la identidad de instalador de la suite, así que los testers tienen que reinstalar una vez.

> **¿Nuevo en CyberFeeds?** Un lector local-first de RSS, Atom, YouTube y Reddit diseñado para la velocidad, la privacidad y una lectura de escritorio enfocada.

---

### ✨ Novedades destacadas

- 🗂️ **Base de datos renombrada**: la base local es ahora `CyberFeeds.db`. Un `cybersfeeds.db` existente se traslada en el primer arranque junto con sus archivos WAL y SHM, y si el renombrado no puede hacerse la aplicación conserva el nombre antiguo en lugar de arrancar vacía.
- 📤 **Nombres de exportación más limpios**: la exportación OPML y la copia global sugieren ahora `cyberfeeds-export.opml` y `cyberfeeds-backup.json`.
- 🪪 **Identificador de la suite**: el identificador de la aplicación es ahora `com.cybergems.cyberfeeds`, en línea con el resto de la suite. Las instalaciones existentes no se actualizan encima, así que desinstala una vez la versión anterior.
- 🌍 **Diálogos en tu idioma**: los diálogos del selector de navegador, la exportación e importación de copias, la carpeta de copias y el sonido de notificación siguen ahora el idioma elegido, filtros de tipo de archivo incluidos.

### ℹ️ Antes de instalar

- **Windows:** esta versión aún no está firmada digitalmente. SmartScreen puede avisar antes de ejecutarla: **Más información › Ejecutar de todas formas**. Cuando Smart App Control está activado, Windows rechaza programas sin firmar; consulta la [política de firma de código](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verifica la descarga con los checksums SHA256 que aparecen más abajo.
- **Actualizar desde 1.33.0:** esta versión cambia el identificador de la aplicación, así que Windows no actualiza encima una instalación existente. Desinstala antes la versión anterior. Tus datos en `%APPDATA%\CyberFeeds` se quedan donde están.

</details>

---

### ℹ️ Before you install

- **Windows:** this release is not code-signed yet. SmartScreen may ask before it runs: **More info › Run anyway**. Where Smart App Control is on, Windows refuses unsigned programs; see the [code signing policy](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verify the download with the SHA256 checksums below.
- **Upgrading from 1.33.0:** this release changes the application identifier, so Windows does not upgrade an existing installation in place. Uninstall the previous version first. Your data in `%APPDATA%\CyberFeeds` stays where it is.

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
