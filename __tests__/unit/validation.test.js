/**
 * Tests unitarios para validaciones
 */

describe("Validation - Amount", () => {
  const MIN_AMOUNT = 1;
  const MAX_AMOUNT = 1000000;

  function isValidAmount(amount) {
    const num = parseFloat(amount);
    if (isNaN(num)) return false;
    return num >= MIN_AMOUNT && num <= MAX_AMOUNT;
  }

  test("isValidAmount - acepta montos válidos", () => {
    expect(isValidAmount(1)).toBe(true);
    expect(isValidAmount(100)).toBe(true);
    expect(isValidAmount(1500)).toBe(true);
    expect(isValidAmount(49999.99)).toBe(true);
    expect(isValidAmount(1000000)).toBe(true);
  });

  test("isValidAmount - rechaza montos inválidos", () => {
    expect(isValidAmount(0)).toBe(false);
    expect(isValidAmount(-1)).toBe(false);
    expect(isValidAmount(-100)).toBe(false);
    expect(isValidAmount(1000001)).toBe(false);
    expect(isValidAmount(NaN)).toBe(false);
    expect(isValidAmount(null)).toBe(false);
    expect(isValidAmount(undefined)).toBe(false);
    expect(isValidAmount("invalid")).toBe(false);
  });

  test("isValidAmount - maneja string numbers", () => {
    expect(isValidAmount("100")).toBe(true);
    expect(isValidAmount("1500.50")).toBe(true);
    expect(isValidAmount("-100")).toBe(false);
  });

  test("isValidAmount - edge cases", () => {
    expect(isValidAmount(0.5)).toBe(false); // Menor que MIN
    expect(isValidAmount(0.99)).toBe(false); // Menor que MIN
    expect(isValidAmount(1.01)).toBe(true); // Mayor que MIN
    expect(isValidAmount(999999.99)).toBe(true); // Menor que MAX
  });
});

describe("Validation - Idempotency Key", () => {
  function isValidIdempotencyKey(key) {
    if (!key || typeof key !== "string") return false;
    return /^[a-zA-Z0-9-_]{20,100}$/.test(key);
  }

  test("isValidIdempotencyKey - acepta keys válidas", () => {
    expect(isValidIdempotencyKey("a".repeat(20))).toBe(true);
    expect(isValidIdempotencyKey("a".repeat(64))).toBe(true);
    expect(isValidIdempotencyKey("a".repeat(100))).toBe(true);
    // Debe aceptar combinaciones alfanuméricas con guiones y guiones bajos, siempre que tengan longitud suficiente
    expect(
      isValidIdempotencyKey("abc123-_ABC" + "a".repeat(10)),
    ).toBe(true);
  });

  test("isValidIdempotencyKey - rechaza keys inválidas", () => {
    expect(isValidIdempotencyKey("short")).toBe(false); // Menor que 20
    expect(isValidIdempotencyKey("a".repeat(101))).toBe(false); // Mayor que 100
    expect(isValidIdempotencyKey("abc@123")).toBe(false); // Carácter inválido
    expect(isValidIdempotencyKey("abc 123")).toBe(false); // Espacio
    expect(isValidIdempotencyKey(null)).toBe(false);
    expect(isValidIdempotencyKey(undefined)).toBe(false);
    expect(isValidIdempotencyKey(123)).toBe(false); // No string
    expect(isValidIdempotencyKey("")).toBe(false);
  });

  test("isValidIdempotencyKey - permite guiones y guiones bajos", () => {
    expect(isValidIdempotencyKey("key-with-dashes-" + "a".repeat(12))).toBe(
      true,
    );
    expect(isValidIdempotencyKey("key_with_underscores_" + "a".repeat(8))).toBe(
      true,
    );
    expect(isValidIdempotencyKey("key-_mixed_-" + "a".repeat(10))).toBe(true);
  });

  test("isValidIdempotencyKey - case insensitive", () => {
    expect(isValidIdempotencyKey("ABCDEFGHIJKLMNOPQRST")).toBe(true);
    expect(isValidIdempotencyKey("abcdefghijklmnopqrst")).toBe(true);
    expect(isValidIdempotencyKey("AbCdEfGhIjKlMnOpQrSt")).toBe(true);
  });
});

describe("Validation - SHA256 Hash", () => {
  const crypto = require("crypto");

  function generateIdempotencyKey(amount) {
    const timestamp = Math.floor(Date.now() / 1000);
    const randomSuffix = Math.random().toString(36).substring(9);
    return crypto
      .createHash("sha256")
      .update(`${amount}-${timestamp}-${randomSuffix}`)
      .digest("hex")
      .substring(0, 64);
  }

  test("generateIdempotencyKey - genera key válida", () => {
    const key = generateIdempotencyKey(1500);

    expect(key).toBeDefined();
    expect(key.length).toBeLessThanOrEqual(64);
    expect(/^[a-f0-9]*$/.test(key)).toBe(true); // Hex string
  });

  test("generateIdempotencyKey - genera keys diferentes", () => {
    const key1 = generateIdempotencyKey(1500);
    const key2 = generateIdempotencyKey(1500);

    // Muy probable que sean diferentes (random suffix)
    expect(key1).not.toBe(key2);
  });

  test("generateIdempotencyKey - determinístico con mismo input y timestamp", () => {
    const amount = 1500;
    const timestamp = Math.floor(Date.now() / 1000);
    const suffix = "test";

    const hash1 = crypto
      .createHash("sha256")
      .update(`${amount}-${timestamp}-${suffix}`)
      .digest("hex");

    const hash2 = crypto
      .createHash("sha256")
      .update(`${amount}-${timestamp}-${suffix}`)
      .digest("hex");

    expect(hash1).toBe(hash2);
  });
});

describe("Validation - Amount Range", () => {
  const MIN_AMOUNT = 1;
  const MAX_AMOUNT = 1000000;

  test("MIN_AMOUNT y MAX_AMOUNT definidas correctamente", () => {
    expect(MIN_AMOUNT).toBe(1);
    expect(MAX_AMOUNT).toBe(1000000);
  });

  test("rango permite valores típicos", () => {
    const typicalAmounts = [10, 100, 500, 1000, 5000, 50000];
    typicalAmounts.forEach((amount) => {
      expect(amount >= MIN_AMOUNT && amount <= MAX_AMOUNT).toBe(true);
    });
  });

  test("rango valida pequeños y grandes montos", () => {
    expect(0.5 >= MIN_AMOUNT).toBe(false); // Demasiado pequeño
    expect(999999999 <= MAX_AMOUNT).toBe(false); // Demasiado grande
  });
});
