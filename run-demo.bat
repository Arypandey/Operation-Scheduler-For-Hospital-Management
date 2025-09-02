@echo off
setlocal enableextensions
cd /d "%~dp0"

echo Starting local server on http://127.0.0.1:8000

rem Start the server in this window
npx --yes http-server -p 8000 -c-1 .

endlocal
