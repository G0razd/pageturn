!define BOOK_CLASS "Pageturn.Book"

!macro EachBookType Do
  !insertmacro ${Do} "mobi"
  !insertmacro ${Do} "azw"
  !insertmacro ${Do} "prc"
  !insertmacro ${Do} "azw3"
  !insertmacro ${Do} "epub"
  !insertmacro ${Do} "fb2"
  !insertmacro ${Do} "fbz"
  !insertmacro ${Do} "pdf"
  !insertmacro ${Do} "djvu"
  !insertmacro ${Do} "djv"
  !insertmacro ${Do} "cbz"
  !insertmacro ${Do} "cbr"
  !insertmacro ${Do} "zip"
  !insertmacro ${Do} "rar"
  !insertmacro ${Do} "txt"
  !insertmacro ${Do} "text"
  !insertmacro ${Do} "html"
  !insertmacro ${Do} "htm"
  !insertmacro ${Do} "xhtml"
  !insertmacro ${Do} "docx"
  !insertmacro ${Do} "docm"
  !insertmacro ${Do} "dotx"
  !insertmacro ${Do} "dotm"
  !insertmacro ${Do} "odt"
  !insertmacro ${Do} "rtf"
  !insertmacro ${Do} "doc"
!macroend

!macro OfferBookType Extension
  WriteRegStr SHCTX "Software\Classes\.${Extension}\OpenWithProgids" "${BOOK_CLASS}" ""
!macroend

!macro WithdrawBookType Extension
  DeleteRegValue SHCTX "Software\Classes\.${Extension}\OpenWithProgids" "${BOOK_CLASS}"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\${BOOK_CLASS}" "" "Pageturn"
  WriteRegStr SHCTX "Software\Classes\${BOOK_CLASS}\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr SHCTX "Software\Classes\${BOOK_CLASS}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  !insertmacro EachBookType OfferBookType
  WriteRegStr SHCTX "Software\Classes\.pageturn" "" "${BOOK_CLASS}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro EachBookType WithdrawBookType
  DeleteRegKey SHCTX "Software\Classes\.pageturn"
  DeleteRegKey SHCTX "Software\Classes\${BOOK_CLASS}"
!macroend
