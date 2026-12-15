@echo off
setlocal
chcp 65001 >nul
set "STATE=%LOCALAPPDATA%\PaperRulerAutoGit"
if not exist "%STATE%" mkdir "%STATE%"
"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0auto-github.ps1" -RepoPath "%~dp0.." >> "%STATE%\scheduler.log" 2>&1
endlocal