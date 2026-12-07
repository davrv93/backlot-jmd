@echo off
rem Abre el Estudio JMD (Windows).  Actualizar: iniciar.bat actualizar
cd /d "%~dp0"
if exist "..\.venv\Scripts\python.exe" ( "..\.venv\Scripts\python.exe" lanzador.py %* & goto :eof )
where py >nul 2>nul && ( py -3 lanzador.py %* & goto :eof )
where python >nul 2>nul && ( python lanzador.py %* & goto :eof )
echo Falta Python 3: instalalo desde python.org o instala Backlot JMD.
pause
