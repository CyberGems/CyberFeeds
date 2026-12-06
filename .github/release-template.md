<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberFeeds/main/resources/icon.png" width="120" alt="CyberFeeds">
</p>

## 📰 CyberFeeds {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- changelog-summary:start -->
Speaks six languages end to end, from the interface to the installer, adds eight accent tints with cyan as the default, introduces an animated tray-pinning guide, and gives update notices their own setting.
<!-- changelog-summary:end -->

> **New to CyberFeeds?** A local-first RSS and Atom reader designed for speed, privacy, and focused desktop reading.

---

### ✨ Key Features & Highlights

- 🌍 **Six languages, interface and installer**: English, Spanish, German, French, Italian and Portuguese (Brazil) now cover every label, message and tooltip, with plurals that follow each language and a language picker in Settings. The Windows installer offers the same six languages before it starts.
- 🎨 **Eight accent tints**: cyan, pink, green, orange, violet, blue, red and mint, with cyan as the default. Each one repaints the dark and the pale faces and is measured at 4.5:1 or better on every surface.
- 📌 **Tray-pinning guide**: an animated tip shows how to pin the app to the taskbar or to the Windows 10 tray icon list, and can be dismissed for good.
- 🪟 **Predictable window gestures**: Win+Up maximizes only, Win+Down restores or minimizes, Alt+F4 always closes, and the Minimize shortcut chip hides while the window is maximized.
- 🔔 **Update notices you control**: automatic update notices are now a setting, manual downloads stay actionable when they are off, and the floating notice carries the whole update flow.
- 🧰 **Tidier tray tooltip**: the tooltip is truncated with an ellipsis at 63 characters instead of growing without a limit.
- 👁️ **Readable colours**: muted and semantic tones were raised to legible levels across the dark, gray and light faces.
- 🔐 **Verifiable downloads**: every release now ships `SHA256SUMS.txt` next to the installer and the portable build.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Habla seis idiomas de principio a fin, de la interfaz al instalador, añade ocho tintes de acento con cian por defecto, incluye una guía animada para anclar en la bandeja y da a los avisos de actualización su propio ajuste.

> **¿Nuevo en CyberFeeds?** Un lector de RSS y Atom local-first diseñado para la velocidad, la privacidad y una lectura de escritorio enfocada.

---

### ✨ Novedades destacadas

- 🌍 **Seis idiomas, interfaz e instalador**: inglés, español, alemán, francés, italiano y portugués (Brasil) cubren ya cada etiqueta, mensaje y tooltip, con plurales que siguen cada lengua y un selector de idioma en la configuración. El instalador de Windows ofrece esos mismos seis idiomas antes de comenzar.
- 🎨 **Ocho tintes de acento**: cian, rosa, verde, naranja, violeta, azul, rojo y menta, con cian por defecto. Cada uno repinta la cara oscura y la clara y se mide en 4.5:1 o mejor sobre todas las superficies.
- 📌 **Guía para anclar en la bandeja**: un consejo animado muestra cómo anclar la aplicación a la barra de tareas o a la lista de iconos de la bandeja de Windows 10, y puede descartarse de forma permanente.
- 🪟 **Gestos de ventana predecibles**: Win+Arriba solo maximiza, Win+Abajo restaura o minimiza, Alt+F4 siempre cierra y el atajo de Minimizar se oculta mientras la ventana está maximizada.
- 🔔 **Avisos de actualización bajo tu control**: los avisos automáticos son ahora un ajuste, las descargas manuales siguen disponibles cuando están desactivados y el aviso flotante concentra todo el flujo de actualización.
- 🧰 **Tooltip de bandeja más ordenado**: el tooltip se recorta con puntos suspensivos a 63 caracteres en lugar de crecer sin límite.
- 👁️ **Colores legibles**: los tonos atenuados y semánticos se elevaron a niveles legibles en las caras oscura, gris y clara.
- 🔐 **Descargas verificables**: cada versión incluye ahora `SHA256SUMS.txt` junto al instalador y a la versión portable.

### ℹ️ Antes de instalar

- **Windows:** esta versión aún no está firmada digitalmente. SmartScreen puede avisar antes de ejecutarla: **Más información › Ejecutar de todas formas**. Cuando Smart App Control está activado, Windows rechaza programas sin firmar; consulta la [política de firma de código](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verifica la descarga con los checksums SHA256 que aparecen más abajo.

</details>

---

### ℹ️ Before you install

- **Windows:** this release is not code-signed yet. SmartScreen may ask before it runs: **More info › Run anyway**. Where Smart App Control is on, Windows refuses unsigned programs; see the [code signing policy](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verify the download with the SHA256 checksums below.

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
