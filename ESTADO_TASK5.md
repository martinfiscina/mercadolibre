# 📊 Estado de Implementación - Task 5: Manejo de Errores Robusto

## ✅ COMPLETADO

### 1. Sistema de Logging Centralizado

**Ubicación**: `utils/errorHandler.js` (Clase Logger)

```
logs/
├── error.log      (errores del servidor)
├── warn.log       (advertencias)
├── info.log       (información general)
└── debug.log      (solo en desarrollo)
```

**Formato JSON** con timestamp, nivel, mensaje y contexto:

```json
{
  "timestamp": "2025-01-31T10:30:45.123Z",
  "level": "ERROR",
  "message": "Error creando preference",
  "context": { "amount": 1500, "errorType": "MERCADO_PAGO_ERROR" },
  "pid": 12345
}
```

### 2. Retry Logic con Backoff Exponencial

**Ubicación**: `utils/errorHandler.js` (Clase RetryManager)

**Backend**:

- `RetryManager.execute(fn, options)` en `/create_preference`
- 3 intentos máximo (configurable)
- Backoff: 500ms → 1000ms → 3000ms
- Retryable: timeout de red, 429 (rate limit), 503 (server error)

**Frontend**:

- `retryFetch(url, options, maxAttempts)` en `app.js`
- Detectable por usuario con toasts "Reintentando (1/3)..."
- Manejo específico de 429, 503, errores de conexión

### 3. Tipos de Error Específicos

**Ubicación**: `utils/errorHandler.js` (Enum ErrorType)

| Tipo               | HTTP | Mensaje del Usuario                             |
| ------------------ | ---- | ----------------------------------------------- |
| VALIDATION_ERROR   | 400  | "Datos inválidos. Verifica los campos."         |
| RATE_LIMIT_ERROR   | 429  | "Demasiadas solicitudes. Espera unos momentos." |
| MERCADO_PAGO_ERROR | 400  | "Error con Mercado Pago. Intenta de nuevo."     |
| DATABASE_ERROR     | 500  | "Error de base de datos. Intenta de nuevo."     |
| NETWORK_TIMEOUT    | 503  | "Tiempo de espera agotado. Intenta de nuevo."   |
| SERVER_ERROR       | 500  | "Error del servidor. Intenta más tarde."        |
| CALLBACK_ERROR     | 400  | "Error procesando el pago. Contacta soporte."   |

### 4. Clase AppError Personalizada

**Ubicación**: `utils/errorHandler.js`

```javascript
new AppError(message, type, statusCode, details);
```

**Propiedades**:

- `message`: Mensaje técnico
- `type`: ErrorType enum
- `statusCode`: HTTP status code
- `userMessage`: Mensaje user-friendly
- `details`: Contexto adicional
- `timestamp`: ISO timestamp

**Método toJSON()**:

- Producción: Solo `error`, `type`, `timestamp`
- Desarrollo: Incluye `message`, `details` técnicos

### 5. Middleware de Error Handler

**Ubicación**: `server.js` (al final, antes de listen)

```javascript
app.use(errorHandlerMiddleware);
```

**Responsabilidades**:

- Catch-all para AppError y errores generales
- Loguea contexto: método, ruta, IP, user-agent, stack trace
- Manejo especial para 429 (rate limit)
- Respuesta JSON consistente

**Ejemplo de respuesta**:

```json
{
  "error": "Datos inválidos. Verifica los campos.",
  "type": "VALIDATION_ERROR",
  "timestamp": "2025-01-31T10:30:45.123Z"
}
```

### 6. Integración Backend

**Ubicación**: `server.js`

**Cambios**:

1. ✅ Importar `errorHandler` module
2. ✅ Usar `createValidationError()` en validaciones
3. ✅ Usar `RetryManager.execute()` para operaciones críticas
4. ✅ Logguear con `Logger.info()`, `Logger.warn()`, `Logger.error()`
5. ✅ Pasar errores a `next(err)` en handlers async
6. ✅ Agregar middleware final: `app.use(errorHandlerMiddleware)`

**Endpoints actualizados**:

- `POST /create_preference` - Validación, reintentos, logging

### 7. Integración Frontend

**Ubicación**: `public/app.js`

**Nueva función**: `retryFetch(url, options, maxAttempts)`

```javascript
// Ejemplo de uso
const res = await retryFetch(
  "/create_preference",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount, idempotencyKey }),
  },
  3,
);
```

**Comportamiento**:

- Reintentos automáticos en errores de red
- Espera entre reintentos (100ms → 1000ms → 3000ms)
- Toast de "Reintentando (N/3)..." visible al usuario
- Mensajes específicos por status code (400, 429, 500/503)

**Payment Handler actualizado**:

- Usa `retryFetch` en lugar de `fetch` directo
- Mensajes de error más descriptivos
- Duración de toasts de error: 5 segundos (más largo)

---

## 📋 Métricas de Implementación

| Componente            | Líneas | Función              |
| --------------------- | ------ | -------------------- |
| `errorHandler.js`     | ~350   | Módulo centralizado  |
| `Logger`              | ~100   | Sistema de logging   |
| `RetryManager`        | ~80    | Retry logic          |
| `AppError`            | ~40    | Error personalizado  |
| `Middleware`          | ~50    | Catch-all errors     |
| `server.js` (cambios) | ~50    | Integración backend  |
| `app.js` (cambios)    | ~80    | Integración frontend |

**Total de código nuevo**: ~350 líneas

---

## 🧪 Cómo Probar

### 1. Verificar Logging

```bash
# Ver archivo de errores en tiempo real
tail -f logs/error.log

# Ver todos los logs
tail -f logs/*.log
```

### 2. Simular Error de Validación

```bash
curl -X POST http://localhost:3000/create_preference \
  -H "Content-Type: application/json" \
  -d '{"amount": -100}'

# Debería ver en logs/error.log:
# "Invalid amount received" con amount: -100
```

### 3. Simular Rate Limit

```bash
# Hacer 35 requests rápidamente (límite es 30 en 15 min)
for i in {1..35}; do
  curl -X POST http://localhost:3000/create_preference \
    -H "Content-Type: application/json" \
    -d '{"amount": 100}'
done

# Request 31-35 retornarán 429
# Se verá en logs/warn.log: "Rate limit exceeded"
```

### 4. Simular Timeout de Conexión (Frontend)

```javascript
// En devtools console
fetch("/create_preference", {
  method: "POST",
  signal: AbortSignal.timeout(1), // Timeout de 1ms
});
// Debería reintentar automáticamente
// 3 toasts de "Reintentando (1/3)..." → "Reintentando (2/3)..." → "Reintentando (3/3)..."
// Luego: toast de error "Error de conexión..."
```

---

## 🔗 Flujo Completo de Error

```
┌─ Error ocurre en endpoint
│
├─ throw createValidationError() / AppError()
│ └─ AppError loguea automáticamente en logs/error.log
│
├─ Alcanza errorHandlerMiddleware()
│ └─ Loguea contexto adicional (ruta, IP, etc.)
│
├─ Responde con JSON
│ ├─ Dev: { error, type, message, details, timestamp }
│ └─ Prod: { error, type, timestamp }
│
└─ Frontend recibe error
   ├─ retryFetch intenta reintentar (si es retryable)
   ├─ Si retryable y falla: Toast "Reintentando (N/3)..."
   └─ Si no retryable: Toast de error con mensaje específico
```

---

## 📚 Archivos Modificados/Creados

| Archivo                        | Estado        | Cambios                           |
| ------------------------------ | ------------- | --------------------------------- |
| `utils/errorHandler.js`        | ✨ CREADO     | Módulo completo de error handling |
| `CHANGELOG_ERRORES_ROBUSTO.md` | ✨ CREADO     | Documentación detallada           |
| `server.js`                    | 🔧 MODIFICADO | Integración de error handler      |
| `public/app.js`                | 🔧 MODIFICADO | Retry logic frontend              |
| `README.md`                    | 🔧 MODIFICADO | Sección de error handling         |

---

## 🎯 Checklist de Validación

- ✅ Logging centralizado en archivos
- ✅ Retry logic con backoff exponencial
- ✅ Tipos de error específicos
- ✅ Clase AppError personalizada
- ✅ Middleware de error handler
- ✅ Integración en backend
- ✅ Integración en frontend
- ✅ Toasts informativos de reintentos
- ✅ Mensajes de error amigables
- ✅ No hay errores sintácticos

---

## 🚀 Próximo Paso

**Task 6: Testing**

- Unit tests para funciones de BD
- E2E tests para flow completo
- Cobertura de sandbox vs producción
- Validación de idempotencia
