@echo off
title KOE.CAMPGEAR - Launcher PC
setlocal

set "PHP_EXE="
where php >nul 2>nul && set "PHP_EXE=php"
if not defined PHP_EXE if exist "C:\xampp\php\php.exe" set "PHP_EXE=C:\xampp\php\php.exe"
if not defined PHP_EXE if exist "C:\laragon\bin\php\php-8.3.36-Win32-vs16-x64\php.exe" set "PHP_EXE=C:\laragon\bin\php\php-8.3.36-Win32-vs16-x64\php.exe"

if not defined PHP_EXE (
  echo [ERROR] PHP tidak ditemukan. Pastikan XAMPP atau Laragon terpasang.
  pause
  exit /b 1
)

echo ==================================================
echo   KOE.CAMPGEAR - Menjalankan Backend & Frontend
echo ==================================================
echo   Backend  : http://localhost:8000/api
echo   Frontend : akan terbuka otomatis di browser PC
echo   Akun Admin : admin@koe.com / admin123
echo   Akun User  : user@koe.com  / user123
echo ==================================================

if not exist "%~dp0koe_campgear_backend\.tmp" mkdir "%~dp0koe_campgear_backend\.tmp"
start "KOE Backend (Port 8000)" /D "%~dp0koe_campgear_backend" cmd /k ""%PHP_EXE%" -d display_errors=0 -d upload_tmp_dir=.tmp -S 0.0.0.0:8000 router.php"

cd /d "%~dp0koe-campgear\frontend"
npm run web
