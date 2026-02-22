require("dotenv").config();

// Configuración y utilidades principales
const config = require("./utils/config");
const { Logger } = require("./utils/errorHandler");
const { scheduleBackups } = require("./utils/databaseBackup");
const db = require("./utils/database");
const sentryUtils = require("./utils/sentry");

// App de Express ya configurada (middlewares, rutas, handlers)
const app = require("./app");

const PORT = config.port;

// Iniciar servidor HTTP
const server = app.listen(PORT, () => {
  Logger.info(`Server started at http://localhost:${PORT}`);
  Logger.info(`Environment: ${config.env}`);
  Logger.info(`Node version: ${process.version}`);

  // Iniciar backups automáticos en producción
  if (config.isProduction) {
    scheduleBackups(24); // Backup cada 24 horas
    Logger.info("Database backups scheduled");
  }
});

// Cleanup en caso de cierre del servidor
process.on("SIGINT", () => {
  Logger.info("Server shutting down, closing database...");
  db.close();
  process.exit(0);
});

// Manejo de errores no capturados
process.on("uncaughtException", (error) => {
  Logger.error("Uncaught Exception", error);
  if (config.isProduction) {
    sentryUtils.captureException(error, { fatal: true });
  }
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  Logger.error("Unhandled Rejection", { reason, promise });
  if (config.isProduction) {
    sentryUtils.captureException(new Error(`Unhandled Rejection: ${reason}`));
  }
});

// Exportar la app y el servidor para tests E2E
module.exports = app;
module.exports.server = server;
