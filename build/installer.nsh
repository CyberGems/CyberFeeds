!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend

; The dialog title is a fixed literal, not a LangString: NSIS resolves
; `$(Name)` once when the installer starts and caches it, so a translated
; title would keep the launch language even after a choice in this dialog.
!define MUI_LANGDLL_WINDOWTITLE "CyberFeeds"

LangString CF_LANGDLL_INFO 1033 "Select the installer language.$\r$\nIt applies to the installer only."
LangString CF_LANGDLL_INFO 1031 "Wählen Sie die Sprache des Installers.$\r$\nSie gilt nur für den Installer."
LangString CF_LANGDLL_INFO 1036 "Choisissez la langue de l'installateur.$\r$\nElle s'applique uniquement à l'installateur."
LangString CF_LANGDLL_INFO 1040 "Scegli la lingua del programma di installazione.$\r$\nVale solo per il programma di installazione."
LangString CF_LANGDLL_INFO 1046 "Selecione o idioma do instalador.$\r$\nAplica-se apenas ao instalador."
LangString CF_LANGDLL_INFO 3082 "Selecciona el idioma del instalador.$\r$\nSolo se aplica al instalador."
!define MUI_LANGDLL_INFO "$(CF_LANGDLL_INFO)"
