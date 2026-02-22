/**
 * Configuración centralizada por ambiente
 */

module.exports = {
  // Ambiente
  env: process.env.NODE_ENV || "development",
  isProduction: process.env.NODE_ENV === "production",
  isDevelopment: process.env.NODE_ENV === "development",
  isTest: process.env.NODE_ENV === "test",

  // Server
  port: parseInt(process.env.PORT || 3000),
  host: process.env.HOST || "localhost",

  // Mercado Pago
  accessToken: process.env.MP_ACCESS_TOKEN,
  useSandbox: process.env.USE_SANDBOX === "true",
  autoOpen: process.env.AUTO_OPEN === "true",

  // Logging
  logLevel:
    process.env.LOG_LEVEL ||
    (process.env.NODE_ENV === "production" ? "info" : "debug"),

  // HTTPS & Security
  httpsRedirect: process.env.HTTPS_REDIRECT === "true",
  hstsMaxAge: parseInt(process.env.HSTS_MAX_AGE || "31536000"), // 1 año
  corsOrigin: process.env.CORS_ORIGIN || "*",

  // Rate Limiting
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"), // 15 min
  rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "30"),

  // Monitoring
  sentryDsn: process.env.SENTRY_DSN,

  // Compression
  compressionLevel: parseInt(process.env.COMPRESSION_LEVEL || "6"),
  compressionThreshold: parseInt(process.env.COMPRESSION_THRESHOLD || "1024"),

  // Database
  databasePath:
    process.env.DATABASE_PATH ||
    (process.env.NODE_ENV === "test"
      ? "./data/preferences.test.db"
      : "./data/preferences.db"),
};
