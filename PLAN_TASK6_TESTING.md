# 🧪 Task 6: Testing - Plan de Implementación

## Resumen

Implementar suite completa de testing que valide:

1. Funciones críticas de base de datos
2. Flow completo end-to-end
3. Comportamiento en sandbox y producción
4. Idempotencia y prevención de duplicados

---

## 1. Setup de Testing

### Dependencias a instalar

```bash
npm install --save-dev jest @testing-library/node supertest
```

**Versiones recomendadas**:

- `jest@^29.0.0` - Test runner
- `supertest@^6.3.0` - Pruebas HTTP
- `@testing-library/node@^1.0.0` - Utilidades de testing

### Configuración de Jest

**Archivo**: `jest.config.js`

```javascript
module.exports = {
  testEnvironment: "node",
  coveragePathIgnorePatterns: [
    "/node_modules/",
    "/responses/",
    "/logs/",
    "/data/",
  ],
  collectCoverageFrom: ["utils/**/*.js", "server.js", "public/app.js"],
  testMatch: ["**/__tests__/**/*.test.js", "**/*.spec.js"],
};
```

### Scripts en package.json

```json
{
  "scripts": {
    "test": "jest --runInBand",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "test:e2e": "jest --testPathPattern=e2e"
  }
}
```

---

## 2. Unit Tests

### Estructura de carpetas

```
__tests__/
├── unit/
│   ├── database.test.js           (CRUD operations)
│   ├── errorHandler.test.js       (Error types, logging)
│   ├── callbackValidation.test.js (Callback validation)
│   └── validation.test.js         (Amount, idempotency key)
└── e2e/
    └── payment-flow.test.js       (Complete flow)
```

### 2.1 Unit Test: Database CRUD

**Archivo**: `__tests__/unit/database.test.js`

```javascript
describe("Database - Preferences", () => {
  let db;
  let testPreferenceId;

  beforeEach(() => {
    db = require("../../utils/database");
  });

  test("createPreference - inserta preference válida", () => {
    const pref = db.createPreference({
      id: "test-id",
      preference_id: "MP-123",
      amount: 1500,
      idempotency_key: "key-123",
    });
    expect(pref.id).toBe("test-id");
    expect(pref.status).toBe("created");
    testPreferenceId = pref.id;
  });

  test("createPreference - previene duplicados por idempotency_key", () => {
    const key = "unique-key-" + Date.now();
    const pref1 = db.createPreference({
      id: "id1",
      preference_id: "MP-1",
      amount: 1000,
      idempotency_key: key,
    });
    const pref2 = db.createPreference({
      id: "id2",
      preference_id: "MP-2",
      amount: 1000,
      idempotency_key: key,
    });
    // Debe retornar la misma preference
    expect(pref2.preference_id).toBe(pref1.preference_id);
  });

  test("getPreferenceById - obtiene preference por ID interno", () => {
    const pref = db.getPreferenceById(testPreferenceId);
    expect(pref).toBeTruthy();
    expect(pref.amount).toBe(1500);
  });

  test("updatePreferenceStatus - actualiza estado", () => {
    db.updatePreferenceStatus("MP-123", "paid");
    const pref = db.getPreferenceByPreferenceId("MP-123");
    expect(pref.status).toBe("paid");
  });

  test("listPreferences - lista con filtros", () => {
    const list = db.listPreferences({ status: "paid", limit: 10, offset: 0 });
    expect(Array.isArray(list)).toBe(true);
  });
});

describe("Database - Payments", () => {
  let db;

  beforeEach(() => {
    db = require("../../utils/database");
  });

  test("createPayment - inserta payment válido", () => {
    const payment = db.createPayment({
      id: "pay-1",
      preference_id: "MP-123",
      payment_id: "MERC-456",
      status: "approved",
      amount: 1500,
      payer_email: "user@test.com",
    });
    expect(payment.payment_id).toBe("MERC-456");
    expect(payment.status).toBe("approved");
  });

  test("getPaymentsByPreferenceId - obtiene payments asociados", () => {
    const payments = db.getPaymentsByPreferenceId("MP-123");
    expect(Array.isArray(payments)).toBe(true);
  });

  test("updatePaymentStatus - actualiza estado de payment", () => {
    db.updatePaymentStatus("pay-1", "rejected");
    const payment = db.getPaymentById("pay-1");
    expect(payment.status).toBe("rejected");
  });
});
```

### 2.2 Unit Test: Error Handler

**Archivo**: `__tests__/unit/errorHandler.test.js`

```javascript
describe("Error Handler", () => {
  const {
    AppError,
    ErrorType,
    Logger,
    RetryManager,
    createValidationError,
    createMercadoPagoError,
  } = require("../../utils/errorHandler");

  test("AppError - crea error con properties correctas", () => {
    const err = new AppError("Test error", ErrorType.VALIDATION_ERROR, 400, {
      field: "amount",
    });
    expect(err.type).toBe(ErrorType.VALIDATION_ERROR);
    expect(err.statusCode).toBe(400);
    expect(err.details.field).toBe("amount");
  });

  test("AppError.toJSON() - oculta detalles en producción", () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const err = new AppError("Error", ErrorType.SERVER_ERROR, 500, {
      sql: "secret",
    });
    const json = err.toJSON();
    expect(json.details).toBeUndefined();
    process.env.NODE_ENV = originalEnv;
  });

  test("createValidationError - retorna AppError con HTTP 400", () => {
    const err = createValidationError("Invalid amount");
    expect(err.statusCode).toBe(400);
    expect(err.type).toBe(ErrorType.VALIDATION_ERROR);
  });

  test("RetryManager.execute() - reintentar en error", async () => {
    let attempts = 0;
    const fn = async () => {
      attempts++;
      if (attempts < 2) throw new Error("Timeout");
      return "success";
    };

    const result = await RetryManager.execute(fn, {
      maxAttempts: 3,
      initialDelay: 10,
    });

    expect(result).toBe("success");
    expect(attempts).toBe(2);
  });

  test("RetryManager.execute() - falla después de max intentos", async () => {
    const fn = async () => {
      throw new Error("Always fails");
    };

    await expect(
      RetryManager.execute(fn, {
        maxAttempts: 2,
        initialDelay: 10,
      }),
    ).rejects.toThrow("Always fails");
  });
});
```

### 2.3 Unit Test: Validación

**Archivo**: `__tests__/unit/validation.test.js`

```javascript
describe("Validation", () => {
  const MIN_AMOUNT = 1;
  const MAX_AMOUNT = 1000000;

  test("isValidAmount - acepta montos válidos", () => {
    expect(isValidAmount(100)).toBe(true);
    expect(isValidAmount(1)).toBe(true);
    expect(isValidAmount(1000000)).toBe(true);
    expect(isValidAmount(49999.99)).toBe(true);
  });

  test("isValidAmount - rechaza montos inválidos", () => {
    expect(isValidAmount(0)).toBe(false);
    expect(isValidAmount(-100)).toBe(false);
    expect(isValidAmount(1000001)).toBe(false);
    expect(isValidAmount(NaN)).toBe(false);
    expect(isValidAmount(null)).toBe(false);
  });

  test("isValidIdempotencyKey - acepta keys válidas", () => {
    const validKey = "a".repeat(64);
    expect(isValidIdempotencyKey(validKey)).toBe(true);
  });

  test("isValidIdempotencyKey - rechaza keys inválidas", () => {
    expect(isValidIdempotencyKey("too-short")).toBe(false);
    expect(isValidIdempotencyKey("x".repeat(101))).toBe(false);
    expect(isValidIdempotencyKey(null)).toBe(false);
    expect(isValidIdempotencyKey("")).toBe(false);
  });
});

// Función para extraer a utils si no existe
function isValidAmount(amount) {
  const num = parseFloat(amount);
  if (isNaN(num)) return false;
  return num >= MIN_AMOUNT && num <= MAX_AMOUNT;
}

function isValidIdempotencyKey(key) {
  if (!key || typeof key !== "string") return false;
  return /^[a-zA-Z0-9-_]{20,100}$/.test(key);
}
```

---

## 3. Integration Tests (E2E)

### 3.1 E2E Test: Complete Payment Flow

**Archivo**: `__tests__/e2e/payment-flow.test.js`

```javascript
const request = require("supertest");
const app = require("../../server");
const db = require("../../utils/database");

describe("E2E - Payment Flow", () => {
  // Limpiar BD antes de cada test
  beforeEach(() => {
    // Podrían truncar tablas aquí
  });

  test("Complete flow: create preference → success callback → verify payment", async () => {
    // 1. Crear preference
    const createRes = await request(app)
      .post("/create_preference")
      .send({
        amount: 2500,
        idempotencyKey: "test-key-" + Date.now(),
      });

    expect(createRes.status).toBe(200);
    expect(createRes.body.init_point).toBeDefined();
    expect(createRes.body.id).toBeDefined();

    const preferenceId = createRes.body.id;

    // 2. Simular callback de pago exitoso
    const callbackRes = await request(app).get("/api/callback/success").query({
      collection_id: "123456789",
      collection_status: "approved",
      external_reference: preferenceId,
    });

    expect(callbackRes.status).toBe(200);
    expect(callbackRes.body.ok).toBe(true);

    // 3. Verificar que preference tiene estado 'paid'
    const prefRes = await request(app).get(`/api/preferences/${preferenceId}`);

    expect(prefRes.status).toBe(200);
    expect(prefRes.body.preference.status).toBe("paid");
  });

  test("Idempotence: crear preference dos veces con same key", async () => {
    const key = "idempotent-" + Date.now();
    const amount = 1500;

    // Primera solicitud
    const res1 = await request(app)
      .post("/create_preference")
      .send({ amount, idempotencyKey: key });

    expect(res1.status).toBe(200);
    const id1 = res1.body.id;

    // Segunda solicitud con misma key
    const res2 = await request(app)
      .post("/create_preference")
      .send({ amount, idempotencyKey: key });

    expect(res2.status).toBe(200);
    // Mercado Pago debería retornar misma preference
    const id2 = res2.body.id;

    // En teoría deberían ser iguales (idempotencia de MP)
    expect(id1).toEqual(id2);
  });

  test("Validation: rechazar monto inválido", async () => {
    const res = await request(app)
      .post("/create_preference")
      .send({ amount: -100 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  test("Rate limiting: rechazar después de 30 requests", async () => {
    for (let i = 0; i < 30; i++) {
      await request(app).post("/create_preference").send({ amount: 100 });
    }

    // Request 31 debería fallar con 429
    const res = await request(app)
      .post("/create_preference")
      .send({ amount: 100 });

    expect(res.status).toBe(429);
  });

  test("Callback failure: cambiar estado a failed", async () => {
    const createRes = await request(app)
      .post("/create_preference")
      .send({ amount: 1000 });

    const preferenceId = createRes.body.id;

    const callbackRes = await request(app).get("/api/callback/failure").query({
      collection_id: "987654321",
      collection_status: "rejected",
      external_reference: preferenceId,
    });

    expect(callbackRes.status).toBe(200);

    const prefRes = await request(app).get(`/api/preferences/${preferenceId}`);

    expect(prefRes.body.preference.status).toBe("failed");
  });
});
```

---

## 4. Coverage Goals

**Objetivo**: Alcanzar mínimo 80% de cobertura

| Archivo                       | Meta | Tipo              |
| ----------------------------- | ---- | ----------------- |
| `utils/errorHandler.js`       | 90%  | Unit              |
| `utils/database.js`           | 85%  | Unit              |
| `utils/callbackValidation.js` | 80%  | Unit              |
| `server.js`                   | 75%  | Integration       |
| `public/app.js`               | 70%  | Manual (frontend) |

---

## 5. Testing en Sandbox vs Producción

### Test: Detectar Sandbox

```javascript
test("Detectar ambiente sandbox", async () => {
  process.env.USE_SANDBOX = "true";
  const res = await request(app)
    .post("/create_preference")
    .send({ amount: 1500 });

  expect(res.body.sandbox_init_point).toBeDefined();
  expect(res.body.preferred_init_point).toContain("sandbox");
});

test("Detectar ambiente producción", async () => {
  process.env.USE_SANDBOX = "false";
  const res = await request(app)
    .post("/create_preference")
    .send({ amount: 1500 });

  expect(res.body.init_point).toBeDefined();
  expect(res.body.preferred_init_point).not.toContain("sandbox");
});
```

---

## 6. Ejecución

```bash
# Todos los tests
npm test

# Watch mode (útil durante desarrollo)
npm run test:watch

# Solo E2E
npm run test:e2e

# Con cobertura
npm run test:coverage

# Test específico
npm test -- database.test.js
```

---

## 7. Checklist

- [ ] Instalar dependencias (jest, supertest)
- [ ] Crear `jest.config.js`
- [ ] Crear `__tests__/` estructura
- [ ] Implementar tests unitarios (database, errorHandler, validation)
- [ ] Implementar tests E2E (payment flow)
- [ ] Tests de idempotencia
- [ ] Tests de rate limiting
- [ ] Tests de callback handling
- [ ] Alcanzar 80%+ cobertura
- [ ] Documentar en README cómo ejecutar tests

---

## 📚 Referencias

- [Jest Documentation](https://jestjs.io/)
- [Supertest Documentation](https://github.com/visionmedia/supertest)
- [Testing Node.js](https://nodejs.org/en/docs/guides/testing/)

---

## 🚀 Próximo Paso

Después de completar Task 6 (Testing), pasar a **Task 7: Configuración de Producción**

- Multi-environment setup
- HTTPS enforcement
- Gzip compression
- Cache headers
- Monitoring (Sentry)
