/**
 * Setup para Jest - Ejecución antes de todos los tests
 */

// Variables de entorno de testing
process.env.NODE_ENV = "test";
process.env.MP_ACCESS_TOKEN = "TEST_TOKEN";
process.env.PORT = 3001;
process.env.USE_SANDBOX = "true";
// Usar una base de datos separada para los tests
process.env.DATABASE_PATH = "./data/preferences.test.db";

// Suprimir logs durante tests (opcional)
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};
