@echo off
REM setup.cmd - Script de configuración inicial para Mercado Pago Payment API (Windows)
REM Uso: setup.cmd [desarrollo|produccion]

setlocal enabledelayedexpansion

set ENVIRONMENT=%1
if "%ENVIRONMENT%"=="" (
    set ENVIRONMENT=desarrollo
)

echo ============================================
echo Mercado Pago Payment API - Setup
echo ============================================
echo Entorno: %ENVIRONMENT%
echo.

REM Verificar que Node.js esté instalado
echo Verificando Node.js...
node -v >nul 2>&1
if errorlevel 1 (
    echo Error: Node.js no está instalado.
    echo Por favor instala Node.js v18 o superior desde https://nodejs.org
    exit /b 1
)
for /f "tokens=*" %%i in ('node -v') do set NODE_VERSION=%%i
echo Versión: %NODE_VERSION%

REM Verificar que npm esté instalado
echo Verificando npm...
npm -v >nul 2>&1
if errorlevel 1 (
    echo Error: npm no está instalado.
    exit /b 1
)
for /f "tokens=*" %%i in ('npm -v') do set NPM_VERSION=%%i
echo Versión: %NPM_VERSION%
echo.

REM Crear .env si no existe
echo Verificando archivo de configuración...
if not exist .env (
    echo Advertencia: .env no encontrado. Creando desde .env.example...
    if exist .env.example (
        copy .env.example .env
        echo Archivo .env creado. Por favor completa los valores requeridos.
    ) else (
        echo Error: .env.example no encontrado
        exit /b 1
    )
) else (
    echo .env ya existe
)
echo.

REM Instalar dependencias
echo Instalando dependencias...
call npm install
if errorlevel 1 (
    echo Error durante la instalación de dependencias
    exit /b 1
)
echo.

REM Crear directorios necesarios
echo Creando directorios...
if not exist logs mkdir logs
if not exist data mkdir data
if not exist backups mkdir backups
if not exist responses mkdir responses
echo.

REM Verificar Base de Datos
if "%ENVIRONMENT%"=="produccion" (
    echo Ejecutando migraciones de base de datos...
    call npm run db:migrate >nul 2>&1
) else (
    echo Inicializando base de datos de desarrollo...
    call npm run db:init >nul 2>&1
)
echo.

REM Ejecutar tests si es desarrollo
if "%ENVIRONMENT%"=="desarrollo" (
    echo Ejecutando tests...
    call npm test
    if errorlevel 1 (
        echo Advertencia: Algunos tests fallaron. Revisa el output anterior.
    )
)
echo.

echo ============================================
echo Setup completado exitosamente!
echo ============================================
echo.

if "%ENVIRONMENT%"=="desarrollo" (
    echo Próximos pasos:
    echo 1. Completa las variables de entorno en .env
    echo 2. npm start          - Inicia el servidor en desarrollo
    echo 3. npm run test:watch - Ejecuta tests en modo watch
    echo 4. npm run test:e2e   - Ejecuta tests E2E
) else (
    echo Próximos pasos:
    echo 1. Verifica que todas las variables de entorno estén configuradas
    echo 2. npm start          - Inicia el servidor en producción
)

echo.
echo Para más información, lee README.md o DEPLOYMENT.md
echo.

endlocal
