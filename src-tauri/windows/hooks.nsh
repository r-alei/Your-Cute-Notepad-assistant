; Adds an optional Windows startup page to the NSIS installer.
; The official autostart plugin uses the same HKCU Run entry from inside Ralle.
!include nsDialogs.nsh

Var RalleAutostartCheckbox
Var RalleAutostartState

Page custom RalleAutostartPage RalleAutostartPageLeave

Function RalleAutostartPage
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 28u "Başlangıç ayarı"
  Pop $0
  CreateFont $1 "$(^Font)" "12" "700"
  SendMessage $0 ${WM_SETFONT} $1 0

  ${NSD_CreateLabel} 0 32u 100% 24u "Ralle'nin bilgisayarını açtığında kendiliğinden başlamasını seçebilirsin."
  Pop $0

  ${NSD_CreateCheckbox} 0 68u 100% 14u "Windows açıldığında Ralle'yi başlat"
  Pop $RalleAutostartCheckbox
  ${NSD_Check} $RalleAutostartCheckbox

  nsDialogs::Show
FunctionEnd

Function RalleAutostartPageLeave
  ${NSD_GetState} $RalleAutostartCheckbox $RalleAutostartState
FunctionEnd

!macro NSIS_HOOK_POSTINSTALL
  ${If} $RalleAutostartState == ""
  ${OrIf} $RalleAutostartState == ${BST_CHECKED}
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Ralle" '"$INSTDIR\ralle.exe"'
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Ralle"
!macroend
