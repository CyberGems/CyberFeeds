!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend

; The language dialog line. electron-builder emits MUI_LANGDLL_DISPLAY from
; .onInit when displayLanguageSelector is true, and reads MUI_LANGDLL_INFO
; for the label under the title. LangDLL draws it on one line, so it stays
; short. Spanish is 3082 here, not 1034: electron-builder maps `es` to
; SpanishInternational.
LangString CF_LANGDLL_INFO 1033 "Applies to the installer only"
LangString CF_LANGDLL_INFO 3082 "Solo se aplica al instalador"
LangString CF_LANGDLL_INFO 1031 "Gilt nur für den Installer"
LangString CF_LANGDLL_INFO 1036 "S'applique uniquement à l'installateur"
LangString CF_LANGDLL_INFO 1040 "Vale solo per il programma di installazione"
LangString CF_LANGDLL_INFO 1046 "Aplica-se apenas ao instalador"
!define MUI_LANGDLL_INFO "$(CF_LANGDLL_INFO)"
