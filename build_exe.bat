@echo off
cd /d "%~dp0"
echo Building Lumiose-Pad.exe...
if exist ".venv\Scripts\python.exe" (
  set PY=".venv\Scripts\python.exe"
) else (
  set PY=python
)
%PY% -m PyInstaller --noconfirm --onefile --windowed --name "Lumiose-Pad" --icon "%~dp0lumiose_pad.ico" --distpath "." --workpath "build_tmp" --specpath "build_tmp" --hidden-import "pystray._win32" --hidden-import "PIL._tkinter_finder" --collect-all "webview" desktop_app.py
if %ERRORLEVEL% NEQ 0 (
  echo Build FAILED!
  pause
  exit /b 1
)
rmdir /s /q build_tmp 2>nul
echo.
echo SUCCESS! Lumiose-Pad.exe is ready!
