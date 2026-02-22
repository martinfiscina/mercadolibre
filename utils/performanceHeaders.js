/**
 * Middleware para headers de performance y seguridad
 */

const config = require("./config");

function setPerformanceHeaders(req, res, next) {
  // Deshabilitar X-Powered-By
  res.removeHeader("X-Powered-By");

  // Content Security Policy básica
  if (config.isProduction) {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.mercadopago.com",
    );
  }

  // X-Content-Type-Options: no sniff
  res.setHeader("X-Content-Type-Options", "nosniff");

  // X-Frame-Options: evitar clickjacking
  res.setHeader("X-Frame-Options", "DENY");

  // X-XSS-Protection
  res.setHeader("X-XSS-Protection", "1; mode=block");

  // Referrer Policy
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // Permissions Policy (Feature Policy)
  res.setHeader(
    "Permissions-Policy",
    "geolocation=(), microphone=(), camera=(), payment=()",
  );

  // Agregar X-Response-Time usando middleware approach (sin `on finish`)
  const startTime = Date.now();
  const originalWrite = res.write;
  const originalEnd = res.end;

  res.write = function (...args) {
    if (!res.headersSent) {
      const duration = Date.now() - startTime;
      res.setHeader("X-Response-Time", `${duration}ms`);
    }
    return originalWrite.apply(res, args);
  };

  res.end = function (...args) {
    if (!res.headersSent) {
      const duration = Date.now() - startTime;
      res.setHeader("X-Response-Time", `${duration}ms`);
    }
    return originalEnd.apply(res, args);
  };

  next();
}

module.exports = setPerformanceHeaders;
