@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Can cai Node.js 20 tro len de chay ban xem thu. & pause & exit /b 1)
start "Temporal Odyssey" cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:8093/#/adventure/laclong"
node scripts\preview-adventure.cjs
if errorlevel 1 pause
