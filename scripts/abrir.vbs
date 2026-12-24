' Abre Mi Closet en una ventana propia, sin internet.
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "node """ & dir & "\servidor.mjs""", 0, False
WScript.Sleep 900
sh.Run "chrome.exe --app=http://localhost:4180", 1, False
