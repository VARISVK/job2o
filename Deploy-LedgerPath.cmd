@echo off
setlocal
cd /d "%~dp0"
echo Deploy Job2O to ledgerpath-9d4f4 on Firebase.
echo This publishes the app and replaces Firestore rules for this dedicated project.
echo A new default database will use Mumbai if none exists.
echo First enable Authentication - Email/Password in the Firebase console.
choice /m "Proceed"
if errorlevel 2 exit /b 1
if not exist node_modules\firebase-tools\lib\bin\firebase.js (
 call npm ci --no-fund --no-audit
 if errorlevel 1 goto finish
)
node deploy.cjs
:finish
pause
