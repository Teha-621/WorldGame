@echo off
setlocal
cd /d "%~dp0"

echo Starting World Order on http://127.0.0.1:4173/
echo Keep this window open while playing.
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo Python was not found. Install Python 3, then run this file again.
    pause
    exit /b 1
)

python -u -m http.server 4173 --bind 127.0.0.1

echo.
echo The server stopped. If there was an error above, send a screenshot of this window.
pause
