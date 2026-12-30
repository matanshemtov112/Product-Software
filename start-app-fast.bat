@echo off
rem הפעלה מהירה של התוכנה במחשב: בונה גרסה מוכנה (רק אחרי עדכון) ומפעילה אותה.
rem מהיר פי 5-10 מ-npm run dev. הכתובת: http://localhost:3000
cd /d "%~dp0"
set "HEAD="
set "BUILT="
for /f %%i in ('git rev-parse HEAD') do set "HEAD=%%i"
if exist ".next\built-from.txt" set /p BUILT=<".next\built-from.txt"
if not "%HEAD%"=="%BUILT%" (
  echo Building the app after an update, this takes a minute or two...
  call npm run build || (echo Build failed & pause & exit /b 1)
  > ".next\built-from.txt" echo %HEAD%
)
start "" http://localhost:3000
call npm run start -- -p 3000
pause
