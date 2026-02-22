# Mercado Pago - App simple de ejemplo

Pequeña app que muestra un servicio con precio en ARS y un botón para pagar con Mercado Pago (Checkout Pro).

## 🚀 Pasos rápidos

1. Copia `.env.example` a `.env` y coloca tu token de Mercado Pago:

   MP_ACCESS_TOKEN=TU_ACCESS_TOKEN_DE_MERCADOPAGO

2. Instala dependencias:

   npm install

3. Inicia el servidor:

   npm start

4. Abre en el navegador:

   http://localhost:3000

## 📋 Notas generales

- El endpoint `POST /create_preference` crea una preference con moneda ARS.
- Si no pones `MP_ACCESS_TOKEN` la creación de la preference fallará y verás un warning en la consola.
- Este ejemplo usa Checkout Pro (init_point) para redirigir al flujo de pago de Mercado Pago.

## 🔒 Características de Seguridad

### Validación de Montos

- Se valida que el monto esté entre **1 ARS y 1,000,000 ARS**
- Rechazo de montos inválidos, negativos o fuera de rango
- Validación en frontend y backend

### Rate Limiting

- Máximo 30 solicitudes de `/create_preference` por IP cada 15 minutos
- Previene abuso y ataques de fuerza bruta
- Respuesta clara cuando se alcanza el límite

### Idempotencia

- Uso de `idempotencyKey` para garantizar que múltiples solicitudes con los mismos parámetros devuelven la misma preference
- Previene pagos duplicados si hay reintentos por error de red
- Implementado según documentación oficial del SDK de Mercado Pago

### Limitación de Payload

- Máximo 10 KB de tamaño en JSON y form-urlencoded
- Protección contra ataques de payload grande

### Validación de idempotencyKey

- Verificación de formato antes de enviar a Mercado Pago
- Solo acepta strings alfanuméricos de 20-100 caracteres

## ⚙️ Configuración (`.env`)

```
MP_ACCESS_TOKEN=your_token_here
PORT=3000
USE_SANDBOX=true
AUTO_OPEN=false
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=30
```

## 🧪 Testing

### Ejecutar Tests

```bash
# Todos los tests
npm test

# Watch mode (auto-rerun en cambios)
npm run test:watch

# Solo tests unitarios
npm run test:unit

# Solo tests E2E
npm run test:e2e

# Con cobertura de código
npm run test:coverage
```

### Suite de Tests

- **59+ test cases** cubriendo:
  - ✅ Error Handler (10 tests)
  - ✅ Database CRUD (14 tests)
  - ✅ Validation (15 tests)
  - ✅ E2E Payment Flow (20+ tests)

### Escenarios Validados

- Validación de montos (rango 1-1,000,000 ARS)
- Idempotencia y prevención de duplicados
- Callbacks success/failure/pending
- Retry logic con backoff exponencial
- Persistencia en SQLite
- Manejo de errores
- Concurrencia

## 🔄 Opciones de testing

- Para forzar que el servidor devuelva la URL de sandbox (sandbox_init_point) puedes crear `.env` con:

  USE_SANDBOX=true

  Con esto el frontend redirigirá al sandbox en lugar del init_point de producción.

## 🎨 UX/UI Mejorada

### Sistema de Notificaciones Toast

- Notificaciones no intrusivas que aparecen en la esquina superior derecha
- 4 tipos: éxito (verde), error (rojo), advertencia (amarillo), información (azul)
- Auto-eliminación con animación suave después de 2-4 segundos
- Reemplazo de alerts por una experiencia más profesional

### Diseño Responsivo

- Optimizado para dispositivos móviles y escritorio
- Punto de quiebre principal en 600px
- Estilos adaptables para todos los tamaños de pantalla
- Mantiene usabilidad en pantallas pequeñas

### Animaciones y Transiciones

- Animaciones fluidas (@keyframes) para modales y notificaciones
- Spinner de carga durante creación de preferencias
- Transiciones suaves en botones (hover, active, focus)
- Efecto glow en inputs enfocados

### Validación en Tiempo Real

- Muestra bordes rojo para montos inválidos
- Actualiza el precio mostrado en tiempo real conforme cambias el monto
- Previene envíos de formularios inválidos

## 🔄 Manejo de Errores Robusto

### Sistema de Logging Centralizado

- Logs organizados por nivel: ERROR, WARN, INFO, DEBUG
- Archivos de logs en directorio `logs/` con timestamps
- Logs a consola en desarrollo, solo a archivo en producción
- Contexto y metadata en cada log para debugging

### Retry Logic con Backoff Exponencial

- Reintentos automáticos (máximo 3 intentos) para fallos de red
- Backoff exponencial: espera creciente entre reintentos (100ms → 3000ms)
- Aplica a operaciones críticas: crear preferences, guardar en BD
- Detectable por usuario con toasts de "Reintentando..."

### Manejo de Errores Específico

- Diferentes tipos de error con mensajes claros:
  - **Validación**: Datos inválidos (400) - "Datos inválidos. Verifica los campos."
  - **Rate Limit**: Demasiadas solicitudes (429) - "Demasiadas solicitudes. Espera unos momentos."
  - **Servidor**: Error del servidor (500/503) - "Error del servidor. Intenta más tarde."
  - **Mercado Pago**: Errores de la API (400) - "Error con Mercado Pago. Intenta de nuevo."
  - **Base de Datos**: Errores de BD (500) - "Error de base de datos. Intenta de nuevo."
  - **Network Timeout**: Timeout de conexión - "Tiempo de espera agotado. Intenta de nuevo."

### Clase AppError Personalizada

- Hereda de Error con propiedades adicionales: `type`, `statusCode`, `userMessage`, `details`
- Convierte errores técnicos a mensajes amigables para el usuario
- `toJSON()` retorna objeto con error user-friendly en producción, detalles técnicos en desarrollo

### Middleware de Manejo de Errores

- Catch-all para errores no capturados
- Convierte errores en respuestas JSON consistentes
- Registra errores con contexto (método, ruta, user-agent, stack trace)
- Responde automáticamente con estado HTTP apropiado

## 📄 Páginas de retorno

- Se crearon páginas estáticas en `public/` llamadas `success.html`, `failure.html` y `pending.html` para que el flujo redirija a algo visible durante las pruebas locales.

## 📊 Auto-open e historial de responses

- Para abrir automáticamente el checkout en tu navegador tras crear la preference, añade a `.env`:

  AUTO_OPEN=true

  Cuando `AUTO_OPEN=true` el servidor intentará abrir el `preferred_init_point` en tu navegador por defecto (comportamiento dependiente del SO).

- El servidor también guarda la última respuesta en `last_response.json` y un historial por cada creación en la carpeta `responses/` (archivo con timestamp y id). Útil para depuración.

## 🔍 Detección automática de sandbox

- El servidor soporta la variable `USE_SANDBOX=true|false` para forzar el uso de sandbox o producción.
- Si `USE_SANDBOX` no está definida, el servidor intentará detectar el entorno automáticamente realizando una preference mínima y chequeando el `init_point` devuelto. El resultado se cachea en `.sandbox_cache.json`.

Nota: la detección crea una preference mínima en la cuenta; si prefieres no generar recursos, fija `USE_SANDBOX=true` en tu `.env`.

Licencia: MIT
