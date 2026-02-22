/**
 * Tests unitarios para database.js
 */

const db = require("../../utils/database");
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

describe("Database - Preferences CRUD", () => {
  let testPreferenceId;
  let testMPPreferenceId;

  test("createPreference - inserta preference válida", () => {
    const result = db.createPreference({
      id: "test-pref-1",
      preference_id: "MP-PREF-001",
      amount: 1500,
      idempotency_key: "key-unique-" + Date.now(),
      init_point: "https://www.mercadopago.com/checkout/v1/...",
      sandbox_init_point: "https://sandbox.mercadopago.com/...",
      user_id: null,
    });

    expect(result).toBeDefined();
    expect(result.id).toBe("test-pref-1");
    expect(result.status).toBe("created");
    expect(result.amount).toBe(1500);

    testPreferenceId = result.id;
    testMPPreferenceId = "MP-PREF-001";
  });

  test("getPreferenceById - obtiene por ID interno", () => {
    const pref = db.getPreferenceById(testPreferenceId);

    expect(pref).toBeTruthy();
    expect(pref.id).toBe(testPreferenceId);
    expect(pref.amount).toBe(1500);
  });

  test("getPreferenceByPreferenceId - obtiene por MP preference_id", () => {
    const pref = db.getPreferenceByPreferenceId(testMPPreferenceId);

    expect(pref).toBeTruthy();
    expect(pref.preference_id).toBe(testMPPreferenceId);
  });

  test("getPreferenceByIdempotencyKey - obtiene por idempotency key", () => {
    const key = "unique-key-" + Date.now();

    db.createPreference({
      id: "test-pref-idem",
      preference_id: "MP-IDEM-001",
      amount: 2000,
      idempotency_key: key,
    });

    const pref = db.getPreferenceByIdempotencyKey(key);
    expect(pref).toBeTruthy();
    expect(pref.idempotency_key).toBe(key);
  });

  test("createPreference - previene duplicados por idempotency_key", () => {
    const key = "dup-test-" + Date.now();

    const pref1 = db.createPreference({
      id: "id-1",
      preference_id: "MP-DUP-1",
      amount: 1000,
      idempotency_key: key,
    });

    const pref2 = db.createPreference({
      id: "id-2",
      preference_id: "MP-DUP-2",
      amount: 1000,
      idempotency_key: key,
    });

    // Deben ser la misma preference
    expect(pref2.preference_id).toBe(pref1.preference_id);
    expect(pref2.id).toBe(pref1.id);
  });

  test("updatePreferenceStatus - actualiza estado", () => {
    db.updatePreferenceStatus(testMPPreferenceId, "paid");
    const pref = db.getPreferenceByPreferenceId(testMPPreferenceId);

    expect(pref.status).toBe("paid");
  });

  test("listPreferences - lista todas", () => {
    const list = db.listPreferences({});

    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThan(0);
  });

  test("listPreferences - filtra por status", () => {
    const list = db.listPreferences({ status: "paid" });

    expect(Array.isArray(list)).toBe(true);
    list.forEach((pref) => {
      expect(pref.status).toBe("paid");
    });
  });

  test("listPreferences - respeta limit y offset", () => {
    const list1 = db.listPreferences({ limit: 2, offset: 0 });
    const list2 = db.listPreferences({ limit: 2, offset: 1 });

    expect(list1.length).toBeLessThanOrEqual(2);
    expect(list2.length).toBeLessThanOrEqual(2);
  });
});

describe("Database - Payments CRUD", () => {
  test("createPayment - inserta payment válido", () => {
    const payment = db.createPayment({
      id: "pay-test-1",
      preference_id: "MP-PREF-001",
      payment_id: "MERC-123456789",
      status: "approved",
      amount: 1500,
      payer_email: "test@example.com",
      payment_type: "credit_card",
    });

    expect(payment).toBeDefined();
    expect(payment.payment_id).toBe("MERC-123456789");
    expect(payment.status).toBe("approved");
    expect(payment.amount).toBe(1500);
  });

  test("getPaymentById - obtiene payment por ID", () => {
    const payment = db.getPaymentById("pay-test-1");

    expect(payment).toBeTruthy();
    expect(payment.payment_id).toBe("MERC-123456789");
  });

  test("getPaymentsByPreferenceId - obtiene payments de preference", () => {
    const payments = db.getPaymentsByPreferenceId("MP-PREF-001");

    expect(Array.isArray(payments)).toBe(true);
    payments.forEach((p) => {
      expect(p.preference_id).toBe("MP-PREF-001");
    });
  });

  test("updatePaymentStatus - actualiza estado", () => {
    db.updatePaymentStatus("pay-test-1", "rejected");
    const payment = db.getPaymentById("pay-test-1");

    expect(payment.status).toBe("rejected");
  });

  test("updatePaymentByPaymentId - actualiza por payment_id de MP", () => {
    db.updatePaymentByPaymentId("MERC-123456789", "charged_back");
    const payment = db.getPaymentById("pay-test-1");

    expect(payment.status).toBe("charged_back");
  });
});

describe("Database - Schema validación", () => {
  test("preferences table existe con columnas correctas", () => {
    const pref = db.createPreference({
      id: "schema-test",
      preference_id: "MP-SCHEMA-1",
      amount: 100,
      idempotency_key: "test-key",
    });

    expect(pref.id).toBe("schema-test");
    expect(pref.preference_id).toBe("MP-SCHEMA-1");
    expect(pref.amount).toBe(100);
    expect(pref.status).toBe("created");
    expect(pref.created_at).toBeDefined();
    expect(pref.updated_at).toBeDefined();
  });

  test("payments table existe con columnas correctas", () => {
    const payment = db.createPayment({
      id: "schema-pay",
      preference_id: "MP-SCHEMA-1",
      payment_id: "MERC-SCHEMA",
      status: "pending",
      amount: 100,
    });

    expect(payment.id).toBe("schema-pay");
    expect(payment.preference_id).toBe("MP-SCHEMA-1");
    expect(payment.status).toBe("pending");
    expect(payment.created_at).toBeDefined();
    expect(payment.updated_at).toBeDefined();
  });
});

describe("Database - Transactions", () => {
  test("database cierra correctamente", () => {
    const tempDbPath = path.join(
      __dirname,
      "..",
      "..",
      "data",
      "temp-close-test.db",
    );
    const tempDb = new Database(tempDbPath);

    expect(() => {
      tempDb.close();
    }).not.toThrow();
  });
});
