' THE LAB: abre el juego en su propia ventana, sin consola.
' Si el codigo ha cambiado, lo compila antes (tarda unos segundos).
' Al cerrar la ventana del juego, el servidor se para solo.
' Si algo falla, los mensajes quedan en thelab.log.

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
shell.CurrentDirectory = fso.GetParentFolderName(WScript.ScriptFullName)

If shell.Run("cmd /c where node >nul 2>nul", 0, True) <> 0 Then
  MsgBox "No se encuentra Node.js. Se puede instalar desde https://nodejs.org", 16, "THE LAB"
  WScript.Quit 1
End If

' 0 = ventana oculta; True = esperar, para poder avisar si termina con error.
If shell.Run("node scripts\play.mjs", 0, True) <> 0 Then
  MsgBox "No se ha podido abrir THE LAB. Los detalles estan en thelab.log", 16, "THE LAB"
End If
