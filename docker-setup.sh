#!/bin/bash

# docker-setup.sh - Script para ejecutar la aplicación con Docker Compose
# Uso: ./docker-setup.sh [start|stop|restart|build|logs]

set -e

COMMAND=${1:-start}
ENV_FILE=.env

# Colores
COLOR_GREEN='\033[0;32m'
COLOR_YELLOW='\033[1;33m'
COLOR_RED='\033[0;31m'
NC='\033[0m'

print_step() {
    echo -e "${COLOR_GREEN}► $1${NC}"
}

print_warning() {
    echo -e "${COLOR_YELLOW}⚠ $1${NC}"
}

print_error() {
    echo -e "${COLOR_RED}✗ $1${NC}"
}

# Verificar Docker
if ! command -v docker &> /dev/null; then
    print_error "Docker no está instalado"
    exit 1
fi

# Verificar Docker Compose
if ! command -v docker-compose &> /dev/null; then
    print_error "Docker Compose no está instalado"
    exit 1
fi

print_step "Docker version: $(docker --version)"
print_step "Docker Compose version: $(docker-compose --version)"

# Verificar .env
if [ ! -f "$ENV_FILE" ]; then
    print_warning ".env no encontrado. Creando desde .env.example..."
    if [ -f .env.example ]; then
        cp .env.example .env
        print_warning "Por favor completa los valores de .env antes de ejecutar"
    else
        print_error ".env.example no encontrado"
        exit 1
    fi
fi

case "$COMMAND" in
    start)
        print_step "Iniciando servicios..."
        docker-compose up -d
        echo ""
        print_step "Servicios iniciados exitosamente!"
        print_step "Aplicación disponible en: http://localhost:3000"
        print_step "Logs: docker-compose logs -f app"
        ;;
    stop)
        print_step "Deteniendo servicios..."
        docker-compose down
        print_step "Servicios detenidos"
        ;;
    restart)
        print_step "Reiniciando servicios..."
        docker-compose restart
        print_step "Servicios reiniciados"
        ;;
    build)
        print_step "Construyendo imagen Docker..."
        docker-compose build --no-cache
        print_step "Imagen construida exitosamente"
        ;;
    logs)
        print_step "Mostrando logs (Presiona Ctrl+C para salir)..."
        docker-compose logs -f app
        ;;
    shell)
        print_step "Abriendo shell en el contenedor..."
        docker-compose exec app sh
        ;;
    test)
        print_step "Ejecutando tests dentro del contenedor..."
        docker-compose exec app npm test
        ;;
    *)
        echo "Uso: ./docker-setup.sh [comando]"
        echo ""
        echo "Comandos disponibles:"
        echo "  start    - Iniciar servicios (default)"
        echo "  stop     - Detener servicios"
        echo "  restart  - Reiniciar servicios"
        echo "  build    - Construir imagen Docker"
        echo "  logs     - Ver logs de la aplicación"
        echo "  shell    - Abrir shell en el contenedor"
        echo "  test     - Ejecutar tests"
        exit 1
        ;;
esac
