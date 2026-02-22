@echo off
REM docker-setup.cmd - Script para ejecutar la aplicación con Docker Compose (Windows)
REM Uso: docker-setup.cmd [start|stop|restart|build|logs]

setlocal enabledelayedexpansion

set COMMAND=%1
if "%COMMAND%"=="" (
    set COMMAND=start
)

set ENV_FILE=.env

echo.
echo Verificando Docker...
docker --version >nul 2>&1
if errorlevel 1 (
    echo Error: Docker no está instalado
    exit /b 1
)

echo Verificando Docker Compose...
docker-compose --version >nul 2>&1
if errorlevel 1 (
    echo Error: Docker Compose no está instalado
    exit /b 1
)

echo Docker version:
docker --version

echo Docker Compose version:
docker-compose --version

REM Verificar .env
if not exist "%ENV_FILE%" (
    echo.
    echo Advertencia: .env no encontrado. Creando desde .env.example...
    if exist .env.example (
        copy .env.example .env
        echo Por favor completa los valores de .env antes de ejecutar
    ) else (
        echo Error: .env.example no encontrado
        exit /b 1
    )
)

echo.

if "%COMMAND%"=="start" (
    echo Iniciando servicios...
    call docker-compose up -d
    echo.
    echo Servicios iniciados exitosamente!
    echo Aplicación disponible en: http://localhost:3000
    echo Para ver logs: docker-compose logs -f app
) else if "%COMMAND%"=="stop" (
    echo Deteniendo servicios...
    call docker-compose down
    echo Servicios detenidos
) else if "%COMMAND%"=="restart" (
    echo Reiniciando servicios...
    call docker-compose restart
    echo Servicios reiniciados
) else if "%COMMAND%"=="build" (
    echo Construyendo imagen Docker...
    call docker-compose build --no-cache
    echo Imagen construida exitosamente
) else if "%COMMAND%"=="logs" (
    echo Mostrando logs (Presiona Ctrl+C para salir)...
    call docker-compose logs -f app
) else if "%COMMAND%"=="shell" (
    echo Abriendo shell en el contenedor...
    call docker-compose exec app sh
) else if "%COMMAND%"=="test" (
    echo Ejecutando tests dentro del contenedor...
    call docker-compose exec app npm test
) else (
    echo Uso: docker-setup.cmd [comando]
    echo.
    echo Comandos disponibles:
    echo   start    - Iniciar servicios (default)
    echo   stop     - Detener servicios
    echo   restart  - Reiniciar servicios
    echo   build    - Construir imagen Docker
    echo   logs     - Ver logs de la aplicación
    echo   shell    - Abrir shell en el contenedor
    echo   test     - Ejecutar tests
    exit /b 1
)

echo.
endlocal
