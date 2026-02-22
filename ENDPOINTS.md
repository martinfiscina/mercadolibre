# 📚 API Endpoints Documentation

## Tabla de Contenidos

1. [Endpoints Principales](#endpoints-principales)
2. [Payment Endpoints](#payment-endpoints)
3. [Webhook Endpoints](#webhook-endpoints)
4. [Health & Monitoring](#health--monitoring)
5. [Errores y Respuestas](#errores-y-respuestas)
6. [Ejemplos de Uso](#ejemplos-de-uso)

---

## Endpoints Principales

### GET `/`

Devuelve la página HTML principal con formulario de pago.

**Respuesta**: HTML (200 OK)

```bash
curl http://localhost:3000/
```

### GET `/success`

Página mostrada después de un pago exitoso.

**Respuesta**: HTML (200 OK)

```bash
curl http://localhost:3000/success
```

### GET `/failure`

Página mostrada cuando un pago falla.

**Respuesta**: HTML (200 OK)

```bash
curl http://localhost:3000/failure
```

### GET `/pending`

Página mostrada cuando un pago está pendiente.

**Respuesta**: HTML (200 OK)

```bash
curl http://localhost:3000/pending
```

---

## Payment Endpoints

### POST `/create_preference`

Crea una nueva preference de pago en Mercado Pago.

**Autenticación**: Token MP via variable de entorno

**Rate Limiting**: 30 requests por IP cada 15 minutos

**Request Body**:

```json
{
  "amount": 100.5,
  "email": "customer@example.com",
  "idempotencyKey": "unique-key-12345"
}
```

**Validaciones**:

| Campo            | Validación                 | Ejemplo          |
| ---------------- | -------------------------- | ---------------- |
| `amount`         | Número entre 1 y 1,000,000 | 100.50           |
| `email`          | Email válido               | user@example.com |
| `idempotencyKey` | String 5-255 caracteres    | unique-key-123   |

**Success Response (200 OK)**:

```json
{
  "id": "123456789-abcdef",
  "init_point": "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=123456789-abcdef",
  "sandbox_init_point": "https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=123456789-abcdef",
  "idempotencyKey": "unique-key-12345",
  "created_at": "2024-01-15T10:30:00Z"
}
```

**Error Responses**:

#### 400 - Validación Inválida

Monto fuera de rango:

```json
{
  "error": "El monto debe estar entre 1 y 1,000,000 ARS",
  "status": 400,
  "details": {
    "field": "amount",
    "received": 0.5,
    "minimum": 1,
    "maximum": 1000000
  }
}
```

Email inválido:

```json
{
  "error": "Email inválido",
  "status": 400,
  "details": {
    "field": "email",
    "received": "not-an-email"
  }
}
```

#### 401 - No Autorizado

```json
{
  "error": "Token de Mercado Pago inválido o no configurado",
  "status": 401
}
```

#### 429 - Rate Limit Excedido

```json
{
  "error": "Demasiadas solicitudes de preferences, por favor intenta más tarde",
  "status": 429,
  "retryAfter": 300,
  "limit": 30,
  "window": "15m"
}
```

#### 500 - Error del Servidor

```json
{
  "error": "Error interno del servidor",
  "status": 500,
  "requestId": "req-abc123"
}
```

#### 503 - Servicio No Disponible

```json
{
  "error": "API de Mercado Pago no disponible",
  "status": 503
}
```

**cURL Ejemplo**:

```bash
curl -X POST http://localhost:3000/create_preference \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 99.99,
    "email": "customer@example.com",
    "idempotencyKey": "order-12345-unique"
  }'
```

**JavaScript Ejemplo**:

```javascript
const response = await fetch("http://localhost:3000/create_preference", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    amount: 99.99,
    email: "customer@example.com",
    idempotencyKey: "order-" + Date.now(),
  }),
});

const data = await response.json();
if (response.ok) {
  window.location.href = data.init_point;
} else {
  console.error("Error:", data.error);
}
```

---

## Webhook Endpoints

### POST `/webhook/mercadopago`

Recibe notificaciones de Mercado Pago sobre cambios en pagos.

**Headers Requeridos**:

| Header         | Descripción                             |
| -------------- | --------------------------------------- |
| `X-Signature`  | HMAC-SHA256 para validación (requerido) |
| `Content-Type` | application/json                        |

**Formato X-Signature**:

```
ts=1234567890,v1=abc123...xyz
```

**Request Body**:

```json
{
  "id": "1234567890",
  "live_mode": true,
  "type": "payment",
  "date_created": "2024-01-15T10:30:00Z",
  "user_id": "987654321",
  "resource": {
    "id": "123456789"
  },
  "topic": "payment"
}
```

**Success Response (200 OK)**:

```json
{
  "status": "received",
  "message": "Webhook recibido y procesado"
}
```

**Error Responses**:

#### 400 - Formato Inválido

```json
{
  "error": "Formato de webhook inválido",
  "status": 400
}
```

#### 401 - Firma Inválida

```json
{
  "error": "Firma de validación inválida",
  "status": 401
}
```

#### 500 - Error Procesando

```json
{
  "error": "Error procesando webhook",
  "status": 500,
  "requestId": "req-def456"
}
```

**cURL Ejemplo**:

```bash
# Con firmas apropiadas (generadas por Mercado Pago)
curl -X POST http://localhost:3000/webhook/mercadopago \
  -H "Content-Type: application/json" \
  -H "X-Signature: ts=1234567890,v1=abc123..." \
  -d '{
    "id": "1234567890",
    "live_mode": true,
    "type": "payment",
    "date_created": "2024-01-15T10:30:00Z",
    "user_id": "987654321",
    "resource": {
      "id": "123456789"
    },
    "topic": "payment"
  }'
```

### POST `/webhook/payments`

Endpoint alternativo para recibir notificaciones de pagos.

**Query Parameters**:

| Parámetro | Obligatorio | Descripción                                                |
| --------- | ----------- | ---------------------------------------------------------- |
| `id`      | ✅ Sí       | ID del pago                                                |
| `type`    | ✅ Sí       | Tipo de notificación: payment, plan, subscription, invoice |

**Success Response (200 OK)**:

```json
{
  "status": "received"
}
```

**Error Response**:

```bash
# Parámetros faltantes
curl "http://localhost:3000/webhook/payments"
# Respuesta:
# {
#   "error": "Parámetros requeridos faltantes",
#   "status": 400
# }
```

**cURL Ejemplo**:

```bash
curl -X POST "http://localhost:3000/webhook/payments?id=123456789&type=payment"
```

---

## Health & Monitoring

### GET `/health`

Verificar el estado de la aplicación.

**Respuesta (200 OK)**:

```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00Z",
  "version": "1.0.0",
  "uptime": 12345,
  "database": "connected",
  "memory": {
    "used": 45.5,
    "total": 512.0
  }
}
```

**cURL Ejemplo**:

```bash
curl http://localhost:3000/health

# Uso en monitoreo
while true; do
  curl -s http://localhost:3000/health | jq '.status'
  sleep 30
done
```

---

## Errores y Respuestas

### Tipos de Error

| Código | Tipo               | Descripción            |
| ------ | ------------------ | ---------------------- |
| 400    | BadRequest         | Datos inválidos        |
| 401    | Unauthorized       | No autorizado          |
| 403    | Forbidden          | Acceso denegado        |
| 429    | TooManyRequests    | Rate limit excedido    |
| 500    | InternalError      | Error del servidor     |
| 503    | ServiceUnavailable | Servicio no disponible |

### Estructura de Error Estándar

```json
{
  "error": "Descripción del error",
  "status": 400,
  "timestamp": "2024-01-15T10:30:00Z",
  "requestId": "req-unique-id",
  "details": {
    "field": "nombre_del_campo",
    "received": "valor_recibido",
    "expected": "valor_esperado"
  }
}
```

### Códigos de Error Específicos

**Validación**:

- Amount out of range
- Invalid email format
- Missing required fields
- Payload too large

**Rate Limiting**:

- Too many requests
- Rate limit window: 15 minutes
- Max requests: 30

**Mercado Pago**:

- Invalid access token
- API unavailable
- Invalid preference data

**Database**:

- Connection failed
- Query error
- Transaction failed

---

## Ejemplos de Uso

### Ejemplo 1: Flujo Completo de Pago

```javascript
// 1. Frontend - Crear preference
async function createPayment() {
  const response = await fetch("/create_preference", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: 99.99,
      email: "user@example.com",
      idempotencyKey: "unique-" + Date.now(),
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error);
  }

  const data = await response.json();
  return data.init_point;
}

// 2. Redirigir a checkout
const checkoutUrl = await createPayment();
window.location.href = checkoutUrl;

// 3. Backend recibe webhook (después de pagar)
// POST /webhook/mercadopago con notificación de Mercado Pago
```

### Ejemplo 2: Reintentos con Backoff

```javascript
async function createPreferenceWithRetry(data, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch("/create_preference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(5000), // 5s timeout
      });

      if (response.status === 429) {
        // Rate limit - esperar
        const waitTime = Math.pow(2, attempt) * 1000;
        await new Promise((r) => setTimeout(r, waitTime));
        continue;
      }

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      return await response.json();
    } catch (error) {
      if (attempt === maxRetries) throw error;
      const delay = Math.pow(2, attempt) * 100;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}
```

### Ejemplo 3: Monitoreo de Salud

```bash
#!/bin/bash

# Script para monitorear salud de la API
HEALTH_URL="http://localhost:3000/health"
MAX_RETRIES=3
RETRY_COUNT=0

check_health() {
  response=$(curl -s "$HEALTH_URL")
  status=$(echo $response | jq -r '.status')

  if [ "$status" = "ok" ]; then
    echo "✅ API está saludable"
    RETRY_COUNT=0
  else
    echo "⚠️ API no responde correctamente"
    RETRY_COUNT=$((RETRY_COUNT + 1))

    if [ $RETRY_COUNT -ge $MAX_RETRIES ]; then
      echo "❌ API falla. Reiniciando..."
      docker-compose restart app
      RETRY_COUNT=0
    fi
  fi
}

# Ejecutar cada 30 segundos
while true; do
  check_health
  sleep 30
done
```

### Ejemplo 4: Testing con Jest

```javascript
describe("POST /create_preference", () => {
  it("debe crear preference con datos válidos", async () => {
    const response = await request(app).post("/create_preference").send({
      amount: 100.5,
      email: "test@example.com",
      idempotencyKey: "test-key-123",
    });

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty("id");
    expect(response.body).toHaveProperty("init_point");
  });

  it("debe rechazar monto inválido", async () => {
    const response = await request(app).post("/create_preference").send({
      amount: 0.5, // Menor que el mínimo
      email: "test@example.com",
      idempotencyKey: "test-key-123",
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain("monto");
  });

  it("debe respetar rate limiting", async () => {
    // Hacer 31 requests (límite es 30)
    for (let i = 0; i < 31; i++) {
      const response = await request(app)
        .post("/create_preference")
        .send({
          amount: 100,
          email: `test${i}@example.com`,
          idempotencyKey: `key-${i}`,
        });

      if (i < 30) {
        expect(response.status).toBe(200);
      } else {
        expect(response.status).toBe(429);
      }
    }
  });
});
```

---

## Notas Importantes

1. **Idempotencia**: Usar `idempotencyKey` único para cada transacción
2. **Timeouts**: Configurar timeouts de 5-10 segundos en cliente
3. **Reintentos**: Implementar backoff exponencial para errores 5xx
4. **Webhooks**: Validar siempre la firma HMAC-SHA256
5. **Logging**: Nunca loguear tokens o datos sensibles
6. **HTTPS**: Usar HTTPS en producción
7. **Rate Limiting**: Respetar el límite de 30 req/15min por IP

---

## Recursos Adicionales

- [OpenAPI Spec](openapi.yaml)
- [Deployment Guide](DEPLOYMENT.md)
- [Security Best Practices](SECURITY.md)
- [Mercado Pago API Docs](https://developers.mercadopago.com)

---

**Última actualización**: Enero 2024
