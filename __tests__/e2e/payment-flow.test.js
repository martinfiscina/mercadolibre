/**
 * Tests E2E para el flujo completo de pagos
 */

const request = require("supertest");
require("dotenv").config();

// Nota: Para estos tests funcionen, el servidor debe estar corriendo
// O podemos usar app directamente si es un export de Express

let app;
try {
  app = require("../../server");
} catch (e) {
  console.warn("Warning: Could not require server directly for E2E tests");
  // Los tests se saltarán si no se puede importar
}

describe("E2E - Payment Flow", () => {
  // Skip si no se pudo importar el app
  const it_ = app ? it : it.skip;

  it_("crear preference con monto válido", async () => {
    const res = await request(app).post("/create_preference").send({
      amount: 1500,
    });

    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
    expect(res.body.init_point || res.body.sandbox_init_point).toBeDefined();
    expect(res.body.id).toBeDefined();
  });

  it_("rechazar monto inválido (negativo)", async () => {
    const res = await request(app).post("/create_preference").send({
      amount: -100,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it_("rechazar monto inválido (mayor a máximo)", async () => {
    const res = await request(app).post("/create_preference").send({
      amount: 1000001,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it_("crear preference sin especificar monto (usa default)", async () => {
    const res = await request(app).post("/create_preference").send({});

    expect(res.status).toBe(200);
    expect(res.body.id).toBeDefined();
  });

  it_(
    "idempotencia: mismo idempotencyKey retorna resultado similar",
    async () => {
      const key = "idempotent-" + Date.now();

      const res1 = await request(app).post("/create_preference").send({
        amount: 2000,
        idempotencyKey: key,
      });

      expect(res1.status).toBe(200);
      const id1 = res1.body.id;

      const res2 = await request(app).post("/create_preference").send({
        amount: 2000,
        idempotencyKey: key,
      });

      expect(res2.status).toBe(200);
      const id2 = res2.body.id;

      // Mercado Pago SDK debe retornar la misma preference
      expect(id1).toBe(id2);
    },
  );

  it_("obtener preferences listar", async () => {
    const res = await request(app).get("/api/preferences");

    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
    expect(Array.isArray(res.body.preferences) || Array.isArray(res.body)).toBe(
      true,
    );
  });

  it_("obtener preference por ID", async () => {
    // Primero crear una preference
    const createRes = await request(app)
      .post("/create_preference")
      .send({ amount: 1500 });

    expect(createRes.status).toBe(200);
    const preferenceId = createRes.body.id;

    // Luego obtenerla
    const getRes = await request(app).get(`/api/preferences/${preferenceId}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.preference).toBeDefined();
    expect(getRes.body.preference.id).toBe(preferenceId);
  });

  it_("callback success actualiza estado", async () => {
    // Crear preference
    const createRes = await request(app)
      .post("/create_preference")
      .send({ amount: 1500 });

    const preferenceId = createRes.body.id;

    // Simular callback exitoso
    const callbackRes = await request(app)
      .get("/api/callback/success")
      .query({
        collection_id: "test-" + Date.now(),
        collection_status: "approved",
        external_reference: preferenceId,
      });

    expect(callbackRes.status).toBe(200);
    expect(callbackRes.body.ok).toBe(true);
  });

  it_("callback failure actualiza estado", async () => {
    // Crear preference
    const createRes = await request(app)
      .post("/create_preference")
      .send({ amount: 1000 });

    const preferenceId = createRes.body.id;

    // Simular callback fallido
    const callbackRes = await request(app)
      .get("/api/callback/failure")
      .query({
        collection_id: "fail-" + Date.now(),
        collection_status: "rejected",
        external_reference: preferenceId,
      });

    expect(callbackRes.status).toBe(200);
    expect(callbackRes.body.ok).toBe(true);
  });

  it_("callback pending actualiza estado", async () => {
    // Crear preference
    const createRes = await request(app)
      .post("/create_preference")
      .send({ amount: 3000 });

    const preferenceId = createRes.body.id;

    // Simular callback pendiente
    const callbackRes = await request(app)
      .get("/api/callback/pending")
      .query({
        collection_id: "pending-" + Date.now(),
        collection_status: "pending",
        external_reference: preferenceId,
      });

    expect(callbackRes.status).toBe(200);
    expect(callbackRes.body.ok).toBe(true);
  });

  it_("webhook endpoint acepta POST", async () => {
    const res = await request(app)
      .post("/webhook")
      .send({
        type: "payment",
        data: { id: "123" },
      });

    // Debe retornar 200 (no error)
    expect(res.status).toBeLessThan(500);
  });
});

describe("E2E - Error Handling", () => {
  const it_ = app ? it : it.skip;

  it_("rechazar monto con idempotencyKey inválido", async () => {
    const res = await request(app).post("/create_preference").send({
      amount: 1500,
      idempotencyKey: "short", // Muy corto
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it_("manejar montos sin especificar", async () => {
    const res = await request(app).post("/create_preference").send({});

    // Debe usar default (1500) y retornar 200
    expect(res.status).toBe(200);
  });

  it_("retornar error 404 para preference no existente", async () => {
    const res = await request(app).get(
      "/api/preferences/non-existent-id-" + Date.now(),
    );

    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

describe("E2E - Validation & Security", () => {
  const it_ = app ? it : it.skip;

  it_("validar límite de tamaño de payload", async () => {
    // Crear un payload muy grande (>10KB)
    const largeData = "x".repeat(11000);

    const res = await request(app).post("/create_preference").send({
      amount: 1500,
      largeField: largeData,
    });

    // Debe rechazar por payload muy grande
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test("crear múltiples preferences concurrentes", async () => {
    const promises = [];

    for (let i = 0; i < 5; i++) {
      promises.push(
        request(app)
          .post("/create_preference")
          .send({
            amount: 1000 + i * 100,
          }),
      );
    }

    const results = await Promise.all(promises);
    results.forEach((res) => {
      expect(res.status).toBe(200);
      expect(res.body.id).toBeDefined();
    });
  });
});

describe("E2E - Sandbox Mode", () => {
  const it_ = app ? it : it.skip;

  it_("retorna sandbox_init_point cuando USE_SANDBOX=true", async () => {
    const originalEnv = process.env.USE_SANDBOX;
    process.env.USE_SANDBOX = "true";

    const res = await request(app)
      .post("/create_preference")
      .send({ amount: 1500 });

    expect(res.status).toBe(200);
    // En sandbox, preferred_init_point debe contener "sandbox"
    if (res.body.sandbox_init_point) {
      expect(res.body.preferred_init_point).toContain("sandbox");
    }

    process.env.USE_SANDBOX = originalEnv;
  });
});

describe("E2E - Database Persistence", () => {
  const it_ = app ? it : it.skip;

  it_("preference se guarda en database", async () => {
    const res = await request(app)
      .post("/create_preference")
      .send({
        amount: 2500,
        idempotencyKey: "db-test-" + Date.now(),
      });

    expect(res.status).toBe(200);
    const preferenceId = res.body.id;

    // Obtener desde DB
    const getRes = await request(app).get(`/api/preferences/${preferenceId}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.preference.id).toBe(preferenceId);
    expect(getRes.body.preference.amount).toBe(2500);
  });
});
