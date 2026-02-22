/**
 * Integración con Sentry para error monitoring
 */

const config = require("./config");
let Sentry = null;

// Solo importar Sentry si está disponible
try {
  if (config.sentryDsn) {
    Sentry = require("@sentry/node");
  }
} catch (e) {
  // Sentry no está instalado
}

function initSentry(app) {
  if (!Sentry || !config.sentryDsn) {
    return;
  }

  Sentry.init({
    dsn: config.sentryDsn,
    environment: config.env,
    tracesSampleRate: config.isProduction ? 0.1 : 1.0,
    attachStacktrace: true,
    maxBreadcrumbs: 50,
    debug: !config.isProduction,
  });

  // RequestHandler debe ser lo primero
  app.use(Sentry.Handlers.requestHandler());
}

function captureException(error, context = {}) {
  if (!Sentry || !config.sentryDsn) {
    return;
  }

  Sentry.captureException(error, {
    contexts: { app: context },
  });
}

function captureMessage(message, level = "info") {
  if (!Sentry || !config.sentryDsn) {
    return;
  }

  Sentry.captureMessage(message, level);
}

function addErrorHandler(app) {
  if (!Sentry || !config.sentryDsn) {
    return;
  }

  // ErrorHandler debe ser lo último antes de error handling
  app.use(Sentry.Handlers.errorHandler());
}

module.exports = {
  initSentry,
  captureException,
  captureMessage,
  addErrorHandler,
  getSentry: () => Sentry,
};
