# Cambios - Manejo de Errores Robusto

## Resumen

Implementación de un sistema robusto de manejo de errores con:

- Logging centralizado en archivos
- Retry logic con backoff exponencial
- Tipos de error específicos con mensajes amigables
- Middleware de manejo de errores
- Integración en frontend y backend

## Archivos Creados

### 1. `utils/errorHandler.js` (~350 líneas)

Módulo centralizado de error handling que proporciona:

#### Clases y Enumeraciones

- **ErrorType**: Enum con tipos de error
  - `NETWORK_TIMEOUT`
  - `VALIDATION_ERROR`
  - `SERVER_ERROR`
  - `MERCADO_PAGO_ERROR`
  - `DATABASE_ERROR`
  - `RATE_LIMIT_ERROR`
  - `CALLBACK_ERROR`

- **Logger**: Sistema de logging centralizado
  - `log(level, message, context)` - Registra a consola + archivo
  - `error()`, `warn()`, `info()`, `debug()` - Métodos específicos
  - Archivos en directorio `logs/` con timestamps
  - Diferente comportamiento development/production

- **AppError**: Clase de error personalizada (extends Error)
  - Propiedades: `type`, `statusCode`, `userMessage`, `details`, `timestamp`
  - `toJSON()` - Retorna mensaje user-friendly (+ detalles en dev)
  - Loguea automáticamente

- **RetryManager**: Manejador de reintentos
  - `execute(fn, options)` - Ejecuta función con retry
  - Backoff exponencial: `initialDelay * 2^(attempt-1)`
  - Configurables: `maxAttempts`, `initialDelay`, `maxDelay`, `retryableErrors`
  - Loguea cada intento

#### Funciones de Error Específicas

- `createNetworkError(message, details)` - Error 503
- `createValidationError(message, details)` - Error 400
- `createMercadoPagoError(message, details)` - Error 400
- `createDatabaseError(message, details)` - Error 500
- `createCallbackError(message, details)` - Error 400

#### Middleware Express

- `errorHandlerMiddleware(err, req, res, next)` - Catch-all final
  - Distingue entre AppError y errores generales
  - Loguea contexto completo (método, ruta, IP, user-agent)
  - Responde con JSON consistente
  - Manejo especial para 429 (rate limit)

#### Directorio de Logs

Ubicación: `logs/` (auto-creado)

- `logs/error.log` - Errores
- `logs/warn.log` - Advertencias
- `logs/info.log` - Información
- `logs/debug.log` - Debug (dev only)

Formato de cada línea:

```json
{
  "timestamp": "2025-01-31T10:30:45.123Z",
  "level": "ERROR",
  "message": "Error message",
  "context": { "key": "value" },
  "pid": 12345
}
```

## Archivos Modificados

### 1. `server.js`

#### Cambios

1. **Importar error handler**

   ```javascript
   const {
     Logger,
     AppError,
     RetryManager,
     ErrorType,
     createValidationError,
     // ... más funciones
     errorHandlerMiddleware,
   } = require("./utils/errorHandler");
   ```

2. **POST /create_preference**
   - Reemplazar `try/catch` genérico con `AppError`
   - Usar `RetryManager.execute()` para crear preferences
   - Usar `RetryManager.execute()` para guardar en BD
   - Loguear con `Logger.info()`, `Logger.warn()`, `Logger.error()`
   - Pasar errores a `next(err)` para middleware

3. **Agregar middleware final**

   ```javascript
   app.use(errorHandlerMiddleware);
   ```

4. **Logging en shutdown**
   ```javascript
   Logger.info("Server shutting down, closing database...");
   ```

#### Ejemplo - Validación de monto

```javascript
// Antes
if (!isValidAmount(rawAmount)) {
  return res.status(400).json({
    error: "Monto inválido",
    details: `El monto debe estar entre ${MIN_AMOUNT} y ${MAX_AMOUNT} ARS`,
  });
}

// Después
if (!isValidAmount(rawAmount)) {
  Logger.warn("Invalid amount received", {
    amount: rawAmount,
    min: MIN_AMOUNT,
    max: MAX_AMOUNT,
  });
  throw createValidationError(
    `El monto debe estar entre ${MIN_AMOUNT} y ${MAX_AMOUNT} ARS`,
    { amount: rawAmount },
  );
}
```

#### Ejemplo - Crear preference con reintentos

```javascript
// Usar retry logic
const response = await RetryManager.execute(
  async () => {
    return await preferenceApi.create({
      body: preference,
      requestOptions: { idempotencyKey },
    });
  },
  {
    maxAttempts: 3,
    initialDelay: 500,
    maxDelay: 3000,
    retryableErrors: [ErrorType.NETWORK_TIMEOUT],
    context: { operation: "create_preference", amount: servicePrice },
  },
);
```

### 2. `public/app.js`

#### Nuevas Funciones

1. **retryFetch(url, options, maxAttempts = 3)**
   - Reintentos con backoff exponencial (frontend)
   - Maneja 429, 503 específicamente
   - Errores de red retry automático
   - Muestra toasts de "Reintentando..."

#### Cambios en Payment Handler

1. **Usar retryFetch**

   ```javascript
   const res = await retryFetch(
     "/create_preference",
     {
       /* options */
     },
     3, // maxAttempts
   );
   ```

2. **Mensajes de error específicos**
   - 400: "Datos inválidos: [error]"
   - 429: "Demasiadas solicitudes. Por favor, espera un momento."
   - 500/503: "Error del servidor. Intenta nuevamente."
   - Otros: Message genérico

3. **Duración de toasts extendida**
   ```javascript
   showToast(`Error: ${err.message}`, "error", 5000); // 5 segundos
   ```

## Flujo de Error Completo

### En el Backend

1. Error ocurre → `throw AppError(...)`
2. AppError loguea automáticamente
3. Alcanza `errorHandlerMiddleware`
4. Middleware loguea contexto adicional (ruta, IP, etc.)
5. Responde con `{ error: "mensaje amigable", type: "...", ... }`

### En el Frontend

1. Error en fetch → `catch` en retryFetch
2. Si es retryable (429, 503, network) → reintentar
3. Si falla finalmente → mostrar toast con error
4. Toast se auto-elimina después de 5 segundos

## Configuración

No requiere configuración especial. El sistema funciona out-of-the-box:

- Logs se guardan automáticamente en `logs/`
- Reintentos automáticos
- Mensajes adaptados al nivel de error

## Testing

### Verificar logs

```bash
ls logs/        # Ver archivos de log
tail -f logs/error.log    # Ver errores en tiempo real
```

### Simular errores

```bash
# Monto inválido
curl -X POST http://localhost:3000/create_preference \
  -H "Content-Type: application/json" \
  -d '{"amount": -100}'

# Sin monto
curl -X POST http://localhost:3000/create_preference \
  -H "Content-Type: application/json" \
  -d '{}'

# Rate limit (>30 en 15 min)
for i in {1..35}; do
  curl -X POST http://localhost:3000/create_preference \
    -H "Content-Type: application/json" \
    -d '{"amount": 100}'
done
```

## Beneficios

1. **Mejor debugging**: Logs detallados con contexto
2. **Mejor UX**: Mensajes claros sin tomar el sitio
3. **Más resiliente**: Reintentos automáticos
4. **Consistencia**: Todos los errores siguen el mismo patrón
5. **Seguridad**: Datos sensibles no expuestos en producción
6. **Monitoreo**: Fácil análisis de logs para detectar problemas

## Próximos Pasos

- **Task 6**: Agregar tests unitarios y E2E
- **Task 7**: Configuración para producción (gzip, cache, etc.)
- **Task 8**: Documentación API completa
