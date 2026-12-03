!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend

; The installer language dialog. MUI defaults the title to "Installer
; Language" and the text to a single English line, so both are set here
; for every shipped locale. The text uses two lines because LangDLL
; reserves a 140x27 box above the dropdown and draws at its top, which
; leaves a visible gap with one short line.
LangString CF_LANGDLL_TITLE 1033 "CyberFeeds Setup"
LangString CF_LANGDLL_TITLE 1031 "CyberFeeds-Installation"
LangString CF_LANGDLL_TITLE 1036 "Installation de CyberFeeds"
LangString CF_LANGDLL_TITLE 1040 "Installazione di CyberFeeds"
LangString CF_LANGDLL_TITLE 1046 "Instalador do CyberFeeds"
LangString CF_LANGDLL_TITLE 3082 "Instalador de CyberFeeds"
!define MUI_LANGDLL_WINDOWTITLE "$(CF_LANGDLL_TITLE)"

LangString CF_LANGDLL_INFO 1033 "Select the installer language.$\r$\nIt applies to the installer only."
LangString CF_LANGDLL_INFO 1031 "Wählen Sie die Sprache des Installers.$\r$\nSie gilt nur für den Installer."
LangString CF_LANGDLL_INFO 1036 "Choisissez la langue de l'installateur.$\r$\nElle s'applique uniquement à l'installateur."
LangString CF_LANGDLL_INFO 1040 "Scegli la lingua del programma di installazione.$\r$\nVale solo per il programma di installazione."
LangString CF_LANGDLL_INFO 1046 "Selecione o idioma do instalador.$\r$\nAplica-se apenas ao instalador."
LangString CF_LANGDLL_INFO 3082 "Selecciona el idioma del instalador.$\r$\nSolo se aplica al instalador."
!define MUI_LANGDLL_INFO "$(CF_LANGDLL_INFO)"
