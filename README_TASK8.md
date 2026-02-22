# 🛒 Mercado Pago Payment API

![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)
![Node](https://img.shields.io/badge/node-v18%2B-success.svg)

API robusta y segura para procesar pagos con Mercado Pago. Incluye validaciones, retry logic, webhooks, Docker support y documentación completa.

## 📑 Tabla de Contenidos

- [Características](#características)
- [Quick Start](#quick-start)
- [Instalación](#instalación)
- [Configuración](#configuración)
- [Uso](#uso)
- [API Documentation](#api-documentation)
- [Docker](#docker)
- [Testing](#testing)
- [Seguridad](#seguridad)
- [Troubleshooting](#troubleshooting)
- [Contribución](#contribución)

---

## ✨ Características

### 🎯 Core Payment Features

- ✅ Crear preferences de pago con Mercado Pago API
- ✅ Soporte para Checkout Pro y Wallet Connect
- ✅ Validación de montos (1 - 1,000,000 ARS)
- ✅ Procesamiento de webhooks con validación HMAC-SHA256
- ✅ Páginas de retorno personalizadas (success, failure, pending)

### 🔒 Security

- ✅ Rate limiting (30 req/15min por IP)
- ✅ Validación de firma HMAC-SHA256 para webhooks
- ✅ Idempotencia para prevenir pagos duplicados
- ✅ Encriptación de datos sensibles en logs
- ✅ HTTPS obligatorio en producción
- ✅ Helmet.js para headers de seguridad
- ✅ Protección contra payloads grandes (10KB máx)

### 🛡️ Error Handling & Reliability

- ✅ Sistema de logging centralizado
- ✅ Retry logic con backoff exponencial
- ✅ Manejo de errores específico por tipo
- ✅ Health checks y monitoreo
- ✅ Persistencia en SQLite

### 📦 DevOps & Deployment

- ✅ Docker & Docker Compose ready
- ✅ Multi-stage Docker builds
- ✅ Nginx reverse proxy (optional)
- ✅ Environment-based configuration
- ✅ Health checks integrados
- ✅ Logging a stdout/archivo

### 🧪 Quality Assurance

- ✅ 59+ test cases
- ✅ Cobertura de código
- ✅ Tests unitarios, integración y E2E
- ✅ Mock de APIs externas
- ✅ Escenarios de concurrencia

### 📊 User Experience

- ✅ Interfaz responsiva (mobile-first)
- ✅ Toast notifications
- ✅ Validación en tiempo real
- ✅ Spinners y animaciones
- ✅ Mensajes de error amigables

---

## 🚀 Quick Start

### 1. Requisitos

- **Node.js**: v18+
- **npm**: v8+
- **Mercado Pago**: Cuenta con access token

### 2. Clonar & Instalar

```bash
git clone <repo>
cd mercadolibre
npm install
```

### 3. Configurar `.env`

```bash
# Copiar desde ejemplo
cp .env.example .env

# Editar con tus valores
# MP_ACCESS_TOKEN=Tu_token_de_Mercado_Pago
```

### 4. Ejecutar

```bash
# Desarrollo
npm start

# Production
NODE_ENV=production npm start

# Con Docker
docker-compose up
```

Abre http://localhost:3000 en tu navegador.

---

## 📦 Instalación

### Instalación Local

```bash
# 1. Clonar repositorio
git clone <repo>
cd mercadolibre

# 2. Usar script de setup (recomendado)
# En Linux/Mac:
chmod +x setup.sh
./setup.sh desarrollo

# En Windows:
setup.cmd desarrollo

# O manual:
npm install
mkdir -p logs data backups responses
```

### Instalación con Docker

```bash
# Build image
docker build -t mercadopago-app:1.0.0 .

# Run container
docker run -p 3000:3000 \
  -e MP_ACCESS_TOKEN=your_token \
  mercadopago-app:1.0.0
```

---

## ⚙️ Configuración

### Variables de Entorno

Copia `.env.example` a `.env`:

```env
# === API Keys ===
MP_ACCESS_TOKEN=your_mp_access_token_here
MP_PUBLIC_KEY=your_mp_public_key_here
MP_WEBHOOK_SECRET=your_webhook_secret

# === Server ===
NODE_ENV=development          # development | production | staging
PORT=3000
HOST=0.0.0.0
LOG_LEVEL=info               # error | warn | info | debug

# === Feature Flags ===
USE_SANDBOX=true             # true | false
AUTO_OPEN=false              # Open browser after preference creation
ENABLE_SENTRY=false          # Error tracking

# === Rate Limiting ===
RATE_LIMIT_WINDOW_MS=900000  # 15 minutos
RATE_LIMIT_MAX_REQUESTS=30   # Requests por window

# === Sentry (opcional) ===
SENTRY_DSN=
```

### Configuración por Ambiente

#### Development (.env)

```env
NODE_ENV=development
LOG_LEVEL=debug
USE_SANDBOX=true
AUTO_OPEN=true
```

#### Production (.env.production)

```env
NODE_ENV=production
LOG_LEVEL=warn
USE_SANDBOX=false
AUTO_OPEN=false
ENABLE_SENTRY=true
SENTRY_DSN=https://...
```

---

## 💻 Uso

### Crear Preference

```bash
curl -X POST http://localhost:3000/create_preference \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 100.50,
    "email": "customer@example.com",
    "idempotencyKey": "unique-key-123"
  }'
```

Respuesta:

```json
{
  "id": "123456789-abcdef",
  "init_point": "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=...",
  "idempotencyKey": "unique-key-123",
  "created_at": "2024-01-15T10:30:00Z"
}
```

### Webhook

Mercado Pago enviará notificaciones a:

```
POST https://api.example.com/webhook/mercadopago
```

Header requerido: `X-Signature` (HMAC-SHA256)

### Health Check

```bash
curl http://localhost:3000/health

# Respuesta
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00Z",
  "version": "1.0.0",
  "uptime": 1234
}
```

---

## 📚 API Documentation

### OpenAPI/Swagger

La especificación completa está en `openapi.yaml`:

```bash
# Convertir a HTML (usando swagger-cli)
npm install -g @apidevtools/swagger-cli
swagger-cli bundle openapi.yaml -o openapi.html
```

O ver en línea: https://editor.swagger.io (cargar `openapi.yaml`)

### Endpoints

| Método | Ruta                   | Descripción                |
| ------ | ---------------------- | -------------------------- |
| `GET`  | `/`                    | Página principal           |
| `GET`  | `/health`              | Health check               |
| `POST` | `/create_preference`   | Crear preference           |
| `POST` | `/webhook/mercadopago` | Webhook de Mercado Pago    |
| `POST` | `/webhook/payments`    | Webhook alternativo        |
| `GET`  | `/success`             | Página de pago exitoso     |
| `GET`  | `/failure`             | Página de pago fallido     |
| `GET`  | `/pending`             | Página de estado pendiente |

Para documentación detallada, ver [ENDPOINTS.md](ENDPOINTS.md).

---

## 🐳 Docker

### Construcción

```bash
# Build
docker build -t mercadopago-app:1.0.0 .

# Verificar
docker images | grep mercadopago
```

### Ejecución Local

```bash
# Iniciar con docker-compose
docker-compose up -d

# Ver logs
docker-compose logs -f app

# Ver estado
docker-compose ps

# Entrar en contenedor
docker-compose exec app sh

# Detener
docker-compose down
```

### Docker Compose Script

```bash
# Linux/Mac
chmod +x docker-setup.sh
./docker-setup.sh start   # Iniciar
./docker-setup.sh stop    # Detener
./docker-setup.sh logs    # Ver logs
./docker-setup.sh shell   # Abrir shell

# Windows
docker-setup.cmd start
docker-setup.cmd stop
docker-setup.cmd logs
```

### Deployment a Producción

Ver [DEPLOYMENT.md](DEPLOYMENT.md) para:

- AWS, GCP, Azure
- Kubernetes
- Heroku
- Digital Ocean
- VPS personalizado

---

## 🧪 Testing

### Ejecutar Tests

```bash
# Todos los tests
npm test

# Watch mode (rerun on changes)
npm run test:watch

# Solo unitarios
npm run test:unit

# Solo E2E
npm run test:e2e

# Con cobertura
npm run test:coverage
```

### Suite de Tests

```
✓ Error Handler Tests (10 tests)
  - AppError creation
  - Error type classification
  - Status code mapping
  - User message generation

✓ Database Tests (14 tests)
  - CRUD operations
  - Transaction handling
  - Concurrent writes
  - Data validation

✓ Validation Tests (15 tests)
  - Amount validation (1-1,000,000 ARS)
  - Email validation
  - Idempotency key format
  - Rate limiting

✓ E2E Payment Flow Tests (20+ tests)
  - Crear preference
  - Procesar webhook
  - Retry logic
  - Callback handling
```

### Cobertura de Código

```bash
npm run test:coverage

# Genera: coverage/
# - coverage/index.html (abrir en navegador)
# - coverage/lcov.info (para CI/CD)
```

Objetivo: >80% cobertura

---

## 🔒 Seguridad

### Best Practices Implementadas

1. **Authentication**
   - ✅ Token validation via MP_ACCESS_TOKEN
   - ✅ API key header support
   - ✅ Webhook signature verification

2. **Input Validation**
   - ✅ Amount range (1-1,000,000 ARS)
   - ✅ Email format
   - ✅ Payload size limits (10KB)
   - ✅ Type checking

3. **Rate Limiting**
   - ✅ Per-IP rate limiting
   - ✅ Configurable window & max requests
   - ✅ Graceful error responses

4. **Data Protection**
   - ✅ Sensitive data redaction in logs
   - ✅ Secure password hashing (if needed)
   - ✅ SQL injection prevention
   - ✅ XSS protection (Helmet.js)

5. **Transport Security**
   - ✅ HTTPS enforcement in production
   - ✅ HSTS headers
   - ✅ CSP headers
   - ✅ Secure cookies

6. **Monitoring**
   - ✅ Request logging
   - ✅ Error tracking (Sentry)
   - ✅ Health checks
   - ✅ Audit logs

### Security Checklist

- [ ] Update `MP_ACCESS_TOKEN` from Mercado Pago
- [ ] Generate unique `MP_WEBHOOK_SECRET`
- [ ] Set `NODE_ENV=production`
- [ ] Enable HTTPS (use nginx/load balancer)
- [ ] Configure firewall rules
- [ ] Setup monitoring & alerting
- [ ] Regular backups configured
- [ ] Security headers verified
- [ ] Dependencies up to date (`npm audit`)
- [ ] Secrets in environment variables (not in code)

---

## 🆘 Troubleshooting

### "MP_ACCESS_TOKEN no definido"

```bash
# Verificar que esté en .env
grep MP_ACCESS_TOKEN .env

# Si no existe:
echo "MP_ACCESS_TOKEN=your_token" >> .env
```

### "Connection refused"

```bash
# Verificar que el puerto esté disponible
netstat -tulpn | grep 3000

# O ejecutar en puerto diferente
PORT=3001 npm start
```

### "Rate limit exceeded"

```bash
# Esperar 15 minutos o cambiar límite en .env
RATE_LIMIT_MAX_REQUESTS=100
```

### "Database locked"

```bash
# Solución SQLite
rm data/payments.db
npm start  # Recreará la BD

# En Docker
docker-compose exec app rm /app/data/payments.db
docker-compose restart
```

### "Tests fallando"

```bash
# Ejecutar con verbose
npm test -- --verbose

# Ver logs
npm test -- --detectOpenHandles

# Debug específico
npm test -- test-file-name.test.js
```

Para más ayuda: [TROUBLESHOOTING.md](TROUBLESHOOTING.md)

---

## 📖 Documentación Adicional

- **[DEPLOYMENT.md](DEPLOYMENT.md)** - Guía de deployment a producción
- **[openapi.yaml](openapi.yaml)** - Especificación OpenAPI/Swagger
- **[ENDPOINTS.md](ENDPOINTS.md)** - Referencia detallada de endpoints
- **[SECURITY.md](SECURITY.md)** - Guía de seguridad
- **[CHANGELOG.md](CHANGELOG.md)** - Historial de cambios

---

## 🤝 Contribución

Contribuciones bienvenidas. Por favor:

1. Fork el repositorio
2. Crea una rama (`git checkout -b feature/amazing-feature`)
3. Commit cambios (`git commit -m 'Add amazing feature'`)
4. Push a la rama (`git push origin feature/amazing-feature`)
5. Abre un Pull Request

### Código de Conducta

- Sé respetuoso
- Prueba tu código
- Actualiza documentación
- Sigue el estilo existente

---

## 📄 Licencia

Este proyecto está bajo licencia MIT. Ver [LICENSE](LICENSE) para detalles.

---

## 📞 Soporte

- 📧 Email: support@example.com
- 💬 GitHub Issues: [Reportar bug](https://github.com/issue)
- 📚 Documentación: [Ver docs](DEPLOYMENT.md)

---

## 🎉 Changelog

### v1.0.0 (2024-01-15)

- ✅ API inicial con endpoints core
- ✅ Webhook processing
- ✅ Docker support
- ✅ Comprehensive testing (59+ tests)
- ✅ Security features (rate limiting, validation)
- ✅ Documentation (OpenAPI, Deployment guide)

Ver [CHANGELOG.md](CHANGELOG.md) para historial completo.

---

**Última actualización**: Enero 2024  
**Estado**: Production Ready ✅
