/**
 * Middleware para establecer headers de cache inteligentes
 */

const config = require("./config");

function setCacheHeaders(req, res, next) {
  // Assets estáticos (CSS, JS, imagenes): cache agresivo (1 año)
  if (
    /\.(jpg|jpeg|png|gif|ico|css|js|svg|woff|woff2|ttf|eot)(\?.*)?$/.test(
      req.path,
    )
  ) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    return next();
  }

  // HTML: nunca cachear (siempre fresco)
  if (
    req.path.endsWith(".html") ||
    (req.path === "/" && !req.path.includes("."))
  ) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    return next();
  }

  // API endpoints: no cachear
  if (req.path.startsWith("/api") || req.path.startsWith("/webhook")) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    return next();
  }

  // Por defecto: cache privado pero validar
  res.setHeader("Cache-Control", "private, max-age=3600"); // 1 hora

  next();
}

module.exports = setCacheHeaders;
