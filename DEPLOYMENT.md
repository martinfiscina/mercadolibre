# 📦 Guía de Deployment - Mercado Pago Payment API

## Tabla de Contenidos

1. [Preparación](#preparación)
2. [Deployment Local](#deployment-local)
3. [Deployment con Docker](#deployment-con-docker)
4. [Deployment en Producción](#deployment-en-producción)
5. [Monitoreo y Mantenimiento](#monitoreo-y-mantenimiento)
6. [Troubleshooting](#troubleshooting)

---

## Preparación

### Pre-requisitos

- **Node.js**: v18 o superior
- **npm**: v8 o superior
- **Docker**: v20+ (para deployment con containers)
- **Docker Compose**: v2+ (para orquestación)

### Verificar Instalación

```bash
node -v    # v18.x.x o superior
npm -v     # 8.x.x o superior
docker --version
docker-compose --version
```

### Clonar el Repositorio

```bash
git clone <repository-url>
cd mercadolibre
```

---

## Deployment Local

### 1. Setup Inicial

**En Linux/Mac:**

```bash
chmod +x setup.sh
./setup.sh desarrollo
```

**En Windows:**

```cmd
setup.cmd desarrollo
```

### 2. Configurar Variables de Entorno

Copia `.env.example` a `.env` y completa:

```bash
# API de Mercado Pago
MP_ACCESS_TOKEN=your_access_token_here
MP_PUBLIC_KEY=your_public_key_here

# Webhook
MP_WEBHOOK_SECRET=your_webhook_secret

# Aplicación
NODE_ENV=development
PORT=3000
HOST=localhost

# Logging
LOG_LEVEL=debug

# Sentry (opcional)
SENTRY_DSN=
```

### 3. Instalar Dependencias

```bash
npm install
```

### 4. Inicializar Base de Datos

```bash
# Crear tablas y índices
node utils/database.js

# O si tienes un script de inicialización
npm run db:init
```

### 5. Ejecutar en Desarrollo

```bash
npm start
```

La aplicación estará disponible en: `http://localhost:3000`

### 6. Verificar Salud

```bash
curl http://localhost:3000/health
# Respuesta esperada:
# {
#   "status": "ok",
#   "timestamp": "2024-01-15T10:30:00Z",
#   "version": "1.0.0",
#   "uptime": 1234
# }
```

---

## Deployment con Docker

### 1. Construir Imagen

```bash
# Opción 1: Usando script
./docker-setup.sh build

# Opción 2: Comando directo
docker build -t mercadopago-app:1.0.0 .
```

### 2. Configurar Docker Compose

Crea/actualiza `.env` con variables requeridas:

```env
MP_ACCESS_TOKEN=your_token
MP_PUBLIC_KEY=your_key
MP_WEBHOOK_SECRET=your_secret
NODE_ENV=production
LOG_LEVEL=info
```

### 3. Iniciar Servicios

```bash
# Opción 1: Usando script
./docker-setup.sh start

# Opción 2: Comando directo
docker-compose up -d
```

### 4. Verificar Estado

```bash
# Ver logs
docker-compose logs -f app

# Verificar salud
docker exec mercadopago-app curl http://localhost:3000/health

# Ver procesos
docker-compose ps
```

### 5. Ejecutar Comandos en Contenedor

```bash
# Tests
docker-compose exec app npm test

# Shell interactivo
docker-compose exec app sh

# Ver logs del contenedor
docker logs -f mercadopago-app
```

### 6. Detener Servicios

```bash
# Opción 1
./docker-setup.sh stop

# Opción 2
docker-compose down
```

---

## Deployment en Producción

### 1. Pre-deployment Checklist

- [ ] Todas las variables de entorno configuradas
- [ ] Base de datos migrada y respaldada
- [ ] Tests pasando (`npm test`)
- [ ] Logs configurados y dirigidos a archivo
- [ ] SSL/TLS certificados listos
- [ ] Webhook secret configurado
- [ ] Rate limiting ajustado según tráfico esperado
- [ ] Backups automáticos configurados
- [ ] Monitoring y alertas configurados

### 2. Preparar Servidor

**Instalación de Docker en Ubuntu/Debian:**

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose

# Agregar usuario actual al grupo docker
sudo usermod -aG docker $USER

# Reiniciar sesión
newgrp docker
```

### 3. Preparar Directorio de Producción

```bash
# Crear estructura
mkdir -p /opt/mercadopago-app
cd /opt/mercadopago-app

# Copiar archivos
git clone <repo> .
# O
scp -r ./* user@server:/opt/mercadopago-app/

# Configurar permisos
chmod 755 *.sh
chmod 600 .env
```

### 4. Configurar Nginx como Reverse Proxy

Crea `nginx.conf`:

```nginx
upstream app {
    server app:3000;
}

server {
    listen 80;
    server_name api.example.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.example.com;

    ssl_certificate /etc/nginx/ssl/cert.pem;
    ssl_certificate_key /etc/nginx/ssl/key.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    gzip on;
    gzip_types text/plain text/css application/json;

    location / {
        proxy_pass http://app;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;

        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Health check endpoint
    location /health {
        proxy_pass http://app;
        access_log off;
    }
}
```

### 5. Configurar Servicios con Systemd (sin Docker)

Crea `/etc/systemd/system/mercadopago-app.service`:

```ini
[Unit]
Description=Mercado Pago Payment API
After=network.target

[Service]
Type=simple
User=appuser
WorkingDirectory=/opt/mercadopago-app
ExecStart=/usr/bin/node /opt/mercadopago-app/server.js
Restart=on-failure
RestartSec=10
Environment="NODE_ENV=production"
Environment="PORT=3000"

StandardOutput=append:/var/log/mercadopago-app/access.log
StandardError=append:/var/log/mercadopago-app/error.log

[Install]
WantedBy=multi-user.target
```

Habilitar e iniciar:

```bash
sudo systemctl daemon-reload
sudo systemctl enable mercadopago-app
sudo systemctl start mercadopago-app
sudo systemctl status mercadopago-app
```

### 6. Deployment con Docker en Producción

```bash
# Crear red
docker network create mercadopago-network

# Usar docker-compose con perfil producción
docker-compose --profile production up -d

# Verificar
docker-compose ps
curl https://api.example.com/health
```

### 7. Configurar Backups Automáticos

Script `backup.sh`:

```bash
#!/bin/bash
BACKUP_DIR="/backups/mercadopago"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

# Backup base de datos
docker exec mercadopago-app sqlite3 /app/data/payments.db \
    ".backup '$BACKUP_DIR/db_backup_$TIMESTAMP.db'"

# Backup logs
tar -czf "$BACKUP_DIR/logs_backup_$TIMESTAMP.tar.gz" /var/log/mercadopago-app/

# Mantener solo últimos 7 días
find $BACKUP_DIR -mtime +7 -delete
```

Agregar a crontab:

```bash
# Backup cada día a las 2 AM
0 2 * * * /opt/mercadopago-app/backup.sh
```

### 8. Configurar Logging

Opciones en `docker-compose.yml`:

```yaml
logging:
  driver: "json-file"
  options:
    max-size: "10m"
    max-file: "3"
```

O usar ELK Stack / CloudWatch:

```yaml
logging:
  driver: awslogs
  options:
    awslogs-group: "/ecs/mercadopago-app"
    awslogs-region: "us-east-1"
    awslogs-stream-prefix: "ecs"
```

---

## Monitoreo y Mantenimiento

### 1. Health Checks Regulares

```bash
# Script de monitoreo
while true; do
    curl -f http://localhost:3000/health || \
        echo "❌ Aplicación NO RESPONDE" && \
        systemctl restart mercadopago-app
    sleep 300  # Cada 5 minutos
done
```

### 2. Monitoreo de Logs

```bash
# En tiempo real
docker-compose logs -f app

# Últimas N líneas
docker-compose logs --tail=100 app

# Con filtro
docker-compose logs app | grep ERROR
```

### 3. Métricas de Rendimiento

```bash
# CPU y memoria
docker stats mercadopago-app

# Uso de disco
du -sh /app/data /app/logs

# Conexiones de red
netstat -tulpn | grep 3000
```

### 4. Actualizaciones

```bash
# Detener aplicación
docker-compose down

# Actualizar código
git pull origin main

# Reconstruir
docker-compose build --no-cache

# Reiniciar
docker-compose up -d

# Verificar
docker-compose logs -f app
```

### 5. Rollback en Caso de Error

```bash
# Guardar versión actual como backup
docker tag mercadopago-app:latest mercadopago-app:backup-$(date +%s)

# Restaurar versión anterior
docker tag mercadopago-app:backup-1234567890 mercadopago-app:latest
docker-compose restart
```

---

## Troubleshooting

### Problema: "Connection refused"

```bash
# Verificar si el puerto está en uso
netstat -tulpn | grep 3000

# Verificar logs
docker-compose logs app | grep -i error

# Reiniciar
docker-compose restart
```

### Problema: "Out of memory"

```bash
# Ver uso de memoria
docker stats

# Aumentar límites en docker-compose.yml
services:
  app:
    deploy:
      resources:
        limits:
          memory: 512M
        reservations:
          memory: 256M
```

### Problema: "Database locked"

```bash
# SQLite issue - verificar permisos
chmod 755 /app/data
chmod 644 /app/data/payments.db

# Reiniciar aplicación
docker-compose restart app
```

### Problema: "Rate limit exceeded"

```bash
# Aumentar límites en app.js
const createPreferenceLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,  // Aumentar de 30 a 100
});
```

### Problema: Webhook no recibido

```bash
# Verificar URL pública
curl https://api.example.com/webhook/mercadopago

# Verificar logs
docker-compose logs app | grep -i webhook

# Verificar firewall
sudo ufw allow 443/tcp
```

### Verificar Configuración

```bash
# Ver variables de entorno
docker-compose exec app env | grep MP_

# Ver estado de la base de datos
docker-compose exec app sqlite3 data/payments.db ".tables"

# Test de conectividad
docker-compose exec app curl http://localhost:3000/health
```

---

## Documentos Relacionados

- [README.md](README.md) - Guía general
- [openapi.yaml](openapi.yaml) - Especificación API
- [CHANGELOG_ERRORES_ROBUSTO.md](CHANGELOG_ERRORES_ROBUSTO.md) - Historial de errores

---

## Soporte

Para reportar problemas o solicitar ayuda:

1. Revisa los logs: `docker-compose logs -f app`
2. Verifica [Troubleshooting](#troubleshooting)
3. Abre un issue en GitHub con detalles del error
4. Contacta al equipo de soporte

---

**Última actualización**: Enero 2024
**Versión**: 1.0.0
