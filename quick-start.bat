@echo off
setlocal enableextensions enabledelayedexpansion
chcp 65001 >nul

REM Move to this script's directory so relative paths work even when double-clicked
cd /d "%~dp0"

echo 🚀 Welcome to Secure Document Share!
echo ======================================
echo.

REM Resolve Node.js absolute paths (works even if PATH is missing)
set "NODE_DIR=%ProgramFiles%\nodejs"
if not exist "%NODE_DIR%\node.exe" (
  set "NODE_DIR=%ProgramFiles(x86)%\nodejs"
)
set "NODE_EXE=%NODE_DIR%\node.exe"
set "NPM_CMD=%NODE_DIR%\npm.cmd"
set "NPX_CMD=%NODE_DIR%\npx.cmd"

REM Fallback to PATH-provided commands if absolute ones are missing
if not exist "%NODE_EXE%" set "NODE_EXE=node"
if not exist "%NPM_CMD%" set "NPM_CMD=npm"
if not exist "%NPX_CMD%" set "NPX_CMD=npx"

REM Check if Node.js is installed
"%NODE_EXE%" --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js is not installed or not found.
    echo    Install from: https://nodejs.org/
    pause
    exit /b 1
)

REM Show versions
for /f "usebackq tokens=*" %%v in (`"%NODE_EXE%" -v`) do set NODEV=%%v
for /f "usebackq tokens=*" %%v in (`"%NPM_CMD%" -v 2^>nul`) do set NPMV=%%v

echo ✅ Node.js %NODEV%
if defined NPMV (
  echo ✅ npm %NPMV%
) else (
  echo ⚠️  npm not detected on PATH; attempting absolute path usage
)

echo.

REM Ensure .env exists
if not exist .env (
    echo 📝 Creating environment file...
    if exist env.example (
        copy /y env.example .env >nul
        echo ✅ Environment file created from env.example
        echo ⚠️  Please edit .env with your Firebase configuration later
    ) else (
        echo ❌ env.example file not found. Please create .env manually.
        REM Not fatal for dev start; continue
    )
) else (
    echo ✅ Environment file (.env) already exists
)

echo.

echo 📦 Installing dependencies (legacy peer deps for max compatibility)...
"%NPM_CMD%" install --legacy-peer-deps
if %errorlevel% neq 0 (
    echo ❌ npm install failed. Retrying once with --force...
    "%NPM_CMD%" install --force --legacy-peer-deps
    if %errorlevel% neq 0 (
        echo ❌ Dependency installation failed.
        pause
        exit /b 1
    )
)

echo ✅ Dependencies installed successfully

echo.

REM Start development server
if "%1"=="--demo" (
    echo 🎭 Starting in DEMO MODE...
)

echo 🚀 Starting development server (nodemon)...
"%NPX_CMD%" nodemon server.js
if %errorlevel% neq 0 (
    echo ⚠️  nodemon failed or is unavailable. Starting with plain node...
    "%NODE_EXE%" server.js
)

echo.
echo 🎉 Setup complete! Happy coding! 🚀
pause
endlocal
