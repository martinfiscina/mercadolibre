/**
 * Tests unitarios para errorHandler.js
 */

const {
  Logger,
  AppError,
  ErrorType,
  RetryManager,
  createValidationError,
  createMercadoPagoError,
  createDatabaseError,
} = require("../../utils/errorHandler");

describe("ErrorHandler - AppError", () => {
  test("crea AppError con properties correctas", () => {
    const err = new AppError("Test error", ErrorType.VALIDATION_ERROR, 400, {
      field: "amount",
    });

    expect(err.message).toBe("Test error");
    expect(err.type).toBe(ErrorType.VALIDATION_ERROR);
    expect(err.statusCode).toBe(400);
    expect(err.details.field).toBe("amount");
    expect(err.timestamp).toBeDefined();
  });

  test("toJSON retorna userMessage en cualquier ambiente", () => {
    const err = new AppError("Technical message", ErrorType.SERVER_ERROR, 500);

    const json = err.toJSON();
    expect(json.error).toBeDefined();
    expect(json.type).toBe(ErrorType.SERVER_ERROR);
    expect(json.timestamp).toBeDefined();
  });

  test("createValidationError retorna AppError con HTTP 400", () => {
    const err = createValidationError("Amount is invalid", { amount: -100 });

    expect(err.statusCode).toBe(400);
    expect(err.type).toBe(ErrorType.VALIDATION_ERROR);
    expect(err.details.amount).toBe(-100);
  });

  test("createMercadoPagoError retorna AppError con HTTP 400", () => {
    const err = createMercadoPagoError("API error", { code: "ERR_API" });

    expect(err.statusCode).toBe(400);
    expect(err.type).toBe(ErrorType.MERCADO_PAGO_ERROR);
  });

  test("createDatabaseError retorna AppError con HTTP 500", () => {
    const err = createDatabaseError("Query failed");

    expect(err.statusCode).toBe(500);
    expect(err.type).toBe(ErrorType.DATABASE_ERROR);
  });
});

describe("ErrorHandler - RetryManager", () => {
  test("ejecuta función exitosa sin reintentos", async () => {
    let attempts = 0;
    const fn = async () => {
      attempts++;
      return "success";
    };

    const result = await RetryManager.execute(fn, {
      maxAttempts: 3,
      initialDelay: 10,
    });

    expect(result).toBe("success");
    expect(attempts).toBe(1);
  });

  test("reintentos en error transitorio", async () => {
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

  test("falla después de max intentos", async () => {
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

  test("backoff exponencial entre reintentos", async () => {
    const startTime = Date.now();
    let attempts = 0;

    const fn = async () => {
      attempts++;
      if (attempts < 2) throw new Error("Retry me");
      return "ok";
    };

    await RetryManager.execute(fn, {
      maxAttempts: 2,
      initialDelay: 50,
      maxDelay: 100,
    });

    const elapsed = Date.now() - startTime;
    // Debe haber esperado mínimo initialDelay (50ms)
    expect(elapsed).toBeGreaterThanOrEqual(40);
  });

  test("no reintentar errores no-retryables", async () => {
    let attempts = 0;
    const err = new AppError(
      "Validation error",
      ErrorType.VALIDATION_ERROR,
      400,
    );

    const fn = async () => {
      attempts++;
      throw err;
    };

    await expect(
      RetryManager.execute(fn, {
        maxAttempts: 3,
        initialDelay: 10,
        retryableErrors: [ErrorType.NETWORK_TIMEOUT], // No incluye VALIDATION_ERROR
      }),
    ).rejects.toThrow();

    // Debe fallar en primer intento
    expect(attempts).toBe(1);
  });
});

describe("ErrorHandler - Logger", () => {
  test("Logger.error registra error", () => {
    expect(() => {
      Logger.error("Test error message", { context: "value" });
    }).not.toThrow();
  });

  test("Logger.info registra info", () => {
    expect(() => {
      Logger.info("Test info message", { context: "value" });
    }).not.toThrow();
  });

  test("Logger.warn registra warning", () => {
    expect(() => {
      Logger.warn("Test warning message", { context: "value" });
    }).not.toThrow();
  });

  test("Logger.debug registra debug", () => {
    expect(() => {
      Logger.debug("Test debug message", { context: "value" });
    }).not.toThrow();
  });
});

describe("ErrorHandler - ErrorType enum", () => {
  test("contiene todos los tipos de error esperados", () => {
    const expectedTypes = [
      "NETWORK_TIMEOUT",
      "VALIDATION_ERROR",
      "SERVER_ERROR",
      "MERCADO_PAGO_ERROR",
      "DATABASE_ERROR",
      "RATE_LIMIT_ERROR",
      "CALLBACK_ERROR",
    ];

    expectedTypes.forEach((type) => {
      expect(ErrorType[type]).toBe(type);
    });
  });
});
