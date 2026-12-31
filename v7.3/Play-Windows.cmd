@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto python
py -3 play.py
goto end
:python
python play.py
:end
if errorlevel 1 pause
