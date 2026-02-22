#!/bin/bash

# setup.sh - Script de configuración inicial para Mercado Pago Payment API
# Uso: ./setup.sh [desarrollo|produccion]

set -e

ENVIRONMENT=${1:-desarrollo}
COLOR_GREEN='\033[0;32m'
COLOR_YELLOW='\033[1;33m'
COLOR_RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${COLOR_GREEN}=== Mercado Pago Payment API - Setup ===${NC}"
echo "Entorno: $ENVIRONMENT"
echo ""

# Función para imprimir con color
print_step() {
    echo -e "${COLOR_GREEN}► $1${NC}"
}

print_warning() {
    echo -e "${COLOR_YELLOW}⚠ $1${NC}"
}

print_error() {
    echo -e "${COLOR_RED}✗ $1${NC}"
}

# Verificar que Node.js esté instalado
print_step "Verificando Node.js..."
if ! command -v node &> /dev/null; then
    print_error "Node.js no está instalado. Por favor instala Node.js v18 o superior."
    exit 1
fi
NODE_VERSION=$(node -v)
echo "Versión: $NODE_VERSION"

# Verificar que npm esté instalado
print_step "Verificando npm..."
if ! command -v npm &> /dev/null; then
    print_error "npm no está instalado."
    exit 1
fi
NPM_VERSION=$(npm -v)
echo "Versión: $NPM_VERSION"

# Crear .env si no existe
print_step "Verificando archivo de configuración..."
if [ ! -f .env ]; then
    print_warning ".env no encontrado. Creando desde .env.example..."
    if [ -f .env.example ]; then
        cp .env.example .env
        echo "Archivo .env creado. Por favor completa los valores requeridos."
    else
        print_error ".env.example no encontrado"
        exit 1
    fi
else
    echo ".env ya existe"
fi

# Instalar dependencias
print_step "Instalando dependencias..."
npm install

# Crear directorios necesarios
print_step "Creando directorios..."
mkdir -p logs data backups responses

# Verificar Base de Datos
if [ "$ENVIRONMENT" = "produccion" ]; then
    print_step "Ejecutando migraciones de base de datos..."
    npm run db:migrate 2>/dev/null || echo "No hay migraciones configuradas"
else
    print_step "Inicializando base de datos de desarrollo..."
    npm run db:init 2>/dev/null || echo "No hay inicialización configurada"
fi

# Ejecutar tests si es desarrollo
if [ "$ENVIRONMENT" = "desarrollo" ]; then
    print_step "Ejecutando tests..."
    npm test || print_warning "Algunos tests fallaron. Revisa el output anterior."
fi

echo ""
print_step "Setup completado exitosamente!"
echo ""

if [ "$ENVIRONMENT" = "desarrollo" ]; then
    echo "Próximos pasos:"
    echo "1. Completa las variables de entorno en .env"
    echo "2. npm start          - Inicia el servidor en desarrollo"
    echo "3. npm run test:watch - Ejecuta tests en modo watch"
    echo "4. npm run test:e2e   - Ejecuta tests E2E"
else
    echo "Próximos pasos:"
    echo "1. Verifica que todas las variables de entorno estén configuradas"
    echo "2. npm start          - Inicia el servidor en producción"
fi

echo ""
echo "Para más información, lee README.md o DEPLOYMENT.md"
