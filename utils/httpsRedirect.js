/**
 * Middleware para forzar HTTPS en producción
 */

const { Logger } = require("./errorHandler");
const config = require("./config");

function enforceHttps(req, res, next) {
  // En producción, redirigir HTTP a HTTPS
  if (config.isProduction && config.httpsRedirect) {
    // Verificar header x-forwarded-proto (usado por proxies/load balancers)
    const protocol = req.header("x-forwarded-proto") || req.protocol;

    if (protocol !== "https") {
      const redirectUrl = `https://${req.header("host")}${req.url}`;
      Logger.info("Redirecting to HTTPS", {
        from: `http://${req.header("host")}${req.url}`,
        to: redirectUrl,
      });
      return res.redirect(301, redirectUrl);
    }
  }

  // Agregar HSTS header
  if (config.isProduction) {
    res.setHeader(
      "Strict-Transport-Security",
      `max-age=${config.hstsMaxAge}; includeSubDomains; preload`,
    );
  }

  next();
}

module.exports = enforceHttps;
