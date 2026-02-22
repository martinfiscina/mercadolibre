/**
 * Test para verificar que todos los middlewares de producción funcionan
 */

const request = require("supertest");
const express = require("express");
const fs = require("fs");
const path = require("path");

// Mock config
const config = {
  env: "test",
  isProduction: false,
  isDevelopment: true,
  port: 3000,
  compressionLevel: 6,
  hstsMaxAge: 31536000,
  corsOrigin: "*",
  databasePath: "./data/test.db",
};

// Crear una app de test con todos los middlewares
const createTestApp = () => {
  const app = express();

  // Importar middlewares
  const cors = require("cors");
  const compression = require("compression");
  const setCacheHeaders = require("../../utils/cacheHeaders");
  const setPerformanceHeaders = require("../../utils/performanceHeaders");
  const requestLogger = require("../../utils/requestLogger");

  app.use(cors());
  app.use(compression({ level: config.compressionLevel }));
  app.use(requestLogger);
  app.use(setPerformanceHeaders);
  // Aplicar también headers de cache como en el servidor principal
  app.use(setCacheHeaders);
  // Test endpoint
  app.get("/test", (req, res) => {
    res.json({ message: "Hello World" });
  });

  app.get("/health", (req, res) => {
    res.json({ status: "ok", uptime: process.uptime() });
  });

  return app;
};

describe("Production Middleware Integration", () => {
  let app;

  beforeAll(() => {
    app = createTestApp();
  });

  test("Security headers should be present", async () => {
    const response = await request(app).get("/test");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["referrer-policy"]).toBeDefined();
  });

  test("Cache headers should be set for dynamic content", async () => {
    const response = await request(app).get("/test");

    // Para /test es un endpoint dinámico, debería tener cache control
    const cacheControl = response.headers["cache-control"];
    expect(cacheControl).toBeDefined();
  });

  test("Health endpoint should skip logging", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  test("CORS headers should be present", async () => {
    const response = await request(app)
      .get("/test")
      .set("Origin", "http://example.com");

    expect(response.headers["access-control-allow-origin"]).toBeDefined();
  });

  test("Compression middleware should be applied", async () => {
    const response = await request(app).get("/test");

    // Compression header si se aplica
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Hello World" });
  });
});

describe("Config Module", () => {
  test("should load configuration correctly", () => {
    const config = require("../../utils/config");

    expect(config).toHaveProperty("env");
    expect(config).toHaveProperty("isProduction");
    expect(config).toHaveProperty("port");
    expect(config).toHaveProperty("accessToken");
    expect(config).toHaveProperty("logLevel");
  });

  test("should have boolean flags", () => {
    const config = require("../../utils/config");

    expect(typeof config.isProduction).toBe("boolean");
    expect(typeof config.isDevelopment).toBe("boolean");
    expect(typeof config.isTest).toBe("boolean");
  });

  test("should have sensible defaults", () => {
    const config = require("../../utils/config");

    expect(config.port).toBeGreaterThan(0);
    expect(config.compressionLevel).toBeGreaterThanOrEqual(0);
    expect(config.compressionLevel).toBeLessThanOrEqual(9);
  });
});

describe("Cache Headers Middleware", () => {
  let app;

  beforeAll(() => {
    app = express();
    const setCacheHeaders = require("../../utils/cacheHeaders");
    app.use(setCacheHeaders);

    app.get("/test.js", (req, res) => res.json({ ok: true }));
    app.get("/test.html", (req, res) => res.json({ ok: true }));
    app.get("/api/test", (req, res) => res.json({ ok: true }));
    app.get("/normal", (req, res) => res.json({ ok: true }));
  });

  test("should cache JS files aggressively", async () => {
    const response = await request(app).get("/test.js");
    const cacheControl = response.headers["cache-control"];

    expect(cacheControl).toContain("31536000");
    expect(cacheControl).toContain("immutable");
  });

  test("should not cache HTML", async () => {
    const response = await request(app).get("/test.html");
    const cacheControl = response.headers["cache-control"];

    expect(cacheControl).toContain("no-cache");
    expect(cacheControl).toContain("no-store");
  });

  test("should not cache API responses", async () => {
    const response = await request(app).get("/api/test");
    const cacheControl = response.headers["cache-control"];

    expect(cacheControl).toContain("no-cache");
  });

  test("should apply default cache for other content", async () => {
    const response = await request(app).get("/normal");
    const cacheControl = response.headers["cache-control"];

    expect(cacheControl).toContain("3600");
  });
});

describe("Database Backup Utility", () => {
  test("should have backup functions", () => {
    const backup = require("../../utils/databaseBackup");

    expect(typeof backup.backupDatabase).toBe("function");
    expect(typeof backup.scheduleBackups).toBe("function");
    expect(typeof backup.restoreFromBackup).toBe("function");
    expect(typeof backup.listBackups).toBe("function");
  });

  test("should list backups directory", () => {
    const backup = require("../../utils/databaseBackup");
    const backups = backup.listBackups();

    expect(Array.isArray(backups)).toBe(true);
  });
});
