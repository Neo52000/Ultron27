@echo off
setlocal
echo ULTRON27 - Diagnostic local. Aucune elevation. Duree maximale 60 s.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -File "%~dp0intelligence\pc-portable.ps1"
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Diagnostic indisponible. Ne pas desactiver les protections Windows.
pause
exit /b %result%
