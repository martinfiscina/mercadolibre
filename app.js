require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const { exec } = require("child_process");
const cors = require("cors");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");
const validator = require("validator");
const compression = require("compression");

// Importar utilidades de configuración
const config = require("./utils/config");
const { enforceHttps } = require("./utils/httpsRedirect");
const setCacheHeaders = require("./utils/cacheHeaders");
const setPerformanceHeaders = require("./utils/performanceHeaders");
const requestLogger = require("./utils/requestLogger");
const sentryUtils = require("./utils/sentry");

// Importar base de datos, error handling y cliente de Mercado Pago
const db = require("./utils/database");
const { validateMercadoPagoCallback } = require("./utils/callbackValidation");
const {
  Logger,
  AppError,
  RetryManager,
  ErrorType,
  createValidationError,
  createMercadoPagoError,
  createDatabaseError,
  createCallbackError,
  errorHandlerMiddleware,
} = require("./utils/errorHandler");
const mpClient = require("./utils/mercadoPagoClient");

const app = express();
const PORT = config.port;

// Cache de app (si fuera necesario en el futuro) - actualmente gestionado dentro de utils/mercadoPagoClient

// Configuración de rate limiting para prevenir abuso
const createPreferenceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 30, // máximo 30 solicitudes por IP
  message: "Demasiadas solicitudes de preferences, por favor intenta más tarde",
  standardHeaders: true,
  legacyHeaders: false,
});

// Inicializar Sentry (si está configurado)
sentryUtils.initSentry(app);

// Middleware de seguridad y performance en orden correcto:
// 1. CORS primero (antes de otras headers)
app.use(cors());

// 2. Compression para reducir tamaño de respuestas
app.use(compression({ level: config.compressionLevel }));

// 3. Enforce HTTPS en producción
if (config.isProduction) {
  app.use(enforceHttps);
}

// 4. Request logging
app.use(requestLogger);

// 5. Security headers
app.use(setPerformanceHeaders);

// 6. Static files con cache headers
app.use(express.static(path.join(__dirname, "public")));

// 7. Limites de payload
app.use(express.json({ limit: "10kb" })); // Limitar tamaño de payload
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

// 8. Cache headers para respuestas dinámicas
app.use(setCacheHeaders);

const ACCESS_TOKEN = config.accessToken || "";
if (!ACCESS_TOKEN) {
  console.warn(
    "No MP_ACCESS_TOKEN encontrado. Coloca tu token en .env para crear preferencias reales.",
  );
}

// Constantes de validación
const MIN_AMOUNT = 1; // ARS 1
const MAX_AMOUNT = 1000000; // ARS 1,000,000

// Función para validar idempotencyKey
function isValidIdempotencyKey(key) {
  if (!key || typeof key !== "string") return false;
  // Debe ser un string alfanumérico o UUID
  return /^[a-zA-Z0-9-_]{20,100}$/.test(key);
}

// Función para validar monto
function isValidAmount(amount) {
  const num = parseFloat(amount);
  if (isNaN(num)) return false;
  return num >= MIN_AMOUNT && num <= MAX_AMOUNT;
}

// Endpoint para crear una preference simple con precio fijo (o recibido en body)
app.post(
  "/create_preference",
  createPreferenceLimiter,
  async (req, res, next) => {
    try {
      // 1. VALIDACIÓN: Verificar que el monto sea válido
      const rawAmount = req.body.amount || 1500;

      if (!isValidAmount(rawAmount)) {
        Logger.warn("Invalid amount received", {
          amount: rawAmount,
          min: MIN_AMOUNT,
          max: MAX_AMOUNT,
        });
        throw createValidationError(
          `El monto debe estar entre ${MIN_AMOUNT} y ${MAX_AMOUNT} ARS`,
          { amount: rawAmount },
        );
      }

      const servicePrice = parseFloat(rawAmount);

      // 2. VALIDACIÓN: Verificar idempotencyKey si se proporciona
      let idempotencyKey = req.body.idempotencyKey;
      if (idempotencyKey) {
        if (!isValidIdempotencyKey(idempotencyKey)) {
          Logger.warn("Invalid idempotency key format", { idempotencyKey });
          throw createValidationError(
            "idempotencyKey debe ser un string alfanumérico de 20-100 caracteres",
            { idempotencyKey },
          );
        }
      } else {
        // Generar un ID único basado en: monto + timestamp del servidor
        const timestamp = Math.floor(Date.now() / 1000);
        idempotencyKey = crypto
          .createHash("sha256")
          .update(`${servicePrice}-${timestamp}-${Math.random()}`)
          .digest("hex")
          .substring(0, 64);
      }

      const preference = {
        items: [
          {
            title: "Servicio simple",
            unit_price: servicePrice,
            quantity: 1,
            currency_id: "ARS",
          },
        ],
        payer: {
          name: "Cliente de prueba",
          surname: "Apellido",
          email: "test_user@example.com",
        },
        back_urls: {
          success: "http://localhost:" + PORT + "/success.html",
          failure: "http://localhost:" + PORT + "/failure.html",
          pending: "http://localhost:" + PORT + "/pending.html",
        },
        back_url: {
          success: "http://localhost:" + PORT + "/success.html",
          failure: "http://localhost:" + PORT + "/failure.html",
          pending: "http://localhost:" + PORT + "/pending.html",
        },
        auto_return: "approved",
      };

      Logger.debug("Creating preference", {
        amount: servicePrice,
        idempotencyKey: idempotencyKey.substring(0, 8) + "...",
      });

      try {
        const successUrl =
          (preference.back_urls && preference.back_urls.success) ||
          (preference.back_url && preference.back_url.success);
        if (
          preference.auto_return === "approved" &&
          successUrl &&
          successUrl.startsWith("http://") &&
          ACCESS_TOKEN &&
          ACCESS_TOKEN.startsWith("APP_USR")
        ) {
          Logger.warn(
            "Removing auto_return due to production token with non-HTTPS URLs",
          );
          delete preference.auto_return;
        }
      } catch (e) {
        Logger.warn("Warning checking auto_return/URLs", { error: e.message });
      }

      // Crear preference usando el cliente centralizado (con stub en tests)
      const response = await mpClient.createPreferenceWithIdempotency(
        preference,
        idempotencyKey,
        { amount: servicePrice },
      );

      // El cliente REST del SDK devuelve el JSON de la API (init_point en raíz)
      const init_point =
        response.init_point || (response.body && response.body.init_point);
      const sandbox_init_point =
        response.sandbox_init_point ||
        (response.body && response.body.sandbox_init_point);
      const id =
        response.id ||
        response.preference_id ||
        (response.body && response.body.id);
      // Decide preferred init point: permite forzar sandbox con USE_SANDBOX env var.
      let useSandbox;
      if (process.env.USE_SANDBOX === "true") {
        useSandbox = true;
      } else if (process.env.USE_SANDBOX === "false") {
        useSandbox = false;
      } else {
        // fallback: detectar automáticamente (una vez) creando una preference mínima
        try {
          useSandbox = await mpClient.detectSandbox();
        } catch (e) {
          Logger.warn("Error detecting sandbox, defaulting to production", {
            error: e.message,
          });
          useSandbox = false;
        }
      }

      const preferred_init_point = useSandbox
        ? sandbox_init_point || init_point
        : init_point || sandbox_init_point;
      // Guardar la última respuesta en un archivo para depuración local y un historial
      try {
        const payload = {
          init_point,
          sandbox_init_point,
          preferred_init_point,
          id,
          idempotencyKey,
          amount: servicePrice,
          timestamp: new Date().toISOString(),
          raw: response,
        };
        fs.writeFileSync(
          path.join(__dirname, "last_response.json"),
          JSON.stringify(payload, null, 2),
          "utf8",
        );
        const responsesDir = path.join(__dirname, "responses");
        if (!fs.existsSync(responsesDir)) fs.mkdirSync(responsesDir);
        const ts = new Date().toISOString().replace(/[:.]/g, "-");
        const safeId = (id || "pref").replace(/[^a-zA-Z0-9-_]/g, "");
        const filename = path.join(responsesDir, `${ts}-${safeId}.json`);
        fs.writeFileSync(filename, JSON.stringify(payload, null, 2), "utf8");

        // Si AUTO_OPEN=true, intentar abrir preferred_init_point en el navegador del host
        try {
          const autoOpen = process.env.AUTO_OPEN === "true";
          if (autoOpen && preferred_init_point) {
            const url = preferred_init_point;
            const platform = process.platform;
            let cmd;
            if (platform === "win32") {
              cmd = `start "" "${url}"`;
            } else if (platform === "darwin") {
              cmd = `open "${url}"`;
            } else {
              cmd = `xdg-open "${url}"`;
            }
            exec(cmd, (err) => {
              if (err)
                Logger.warn("Error auto-opening URL", { error: err.message });
            });
          }
        } catch (e) {
          Logger.warn("Error in auto-open", { error: e.message });
        }
      } catch (e) {
        Logger.warn("Error saving response files", { error: e.message });
      }

      // Guardar preference en base de datos con retry
      try {
        await RetryManager.execute(
          async () => {
            // Usar el mismo ID de la preference de Mercado Pago como ID interno
            const dbId = id;
            db.createPreference({
              id: dbId,
              preference_id: id,
              amount: servicePrice,
              idempotency_key: idempotencyKey,
              init_point,
              sandbox_init_point,
              user_id: null,
            });
          },
          {
            maxAttempts: 2,
            initialDelay: 200,
            context: { operation: "save_preference_db" },
          },
        );
        Logger.info("Preference saved to database", { preference_id: id });
      } catch (dbErr) {
        Logger.error("Error saving preference to database", {
          error: dbErr.message,
        });
        // No fallar la respuesta si falla la BD
      }

      Logger.info("Preference created successfully", {
        preference_id: id,
        amount: servicePrice,
      });

      return res.json({
        init_point,
        sandbox_init_point,
        preferred_init_point,
        id,
        raw: response,
      });
    } catch (err) {
      next(err);
    }
  },
);

// Ruta de preview: devuelve el objeto preference que se enviaría a Mercado Pago
app.post("/preview_preference", (req, res) => {
  try {
    // Validar monto
    const rawAmount = req.body.amount || 1500;
    if (!isValidAmount(rawAmount)) {
      return res.status(400).json({
        error: "Monto inválido",
        details: `El monto debe estar entre ${MIN_AMOUNT} y ${MAX_AMOUNT} ARS`,
      });
    }

    const servicePrice = parseFloat(rawAmount);
    const preference = {
      items: [
        {
          title: "Servicio simple",
          unit_price: servicePrice,
          quantity: 1,
          currency_id: "ARS",
        },
      ],
      payer: {
        name: "Cliente de prueba",
        surname: "Apellido",
        email: "test_user@example.com",
      },
      back_urls: {
        success: "http://localhost:" + PORT + "/success.html",
        failure: "http://localhost:" + PORT + "/failure.html",
        pending: "http://localhost:" + PORT + "/pending.html",
      },
      back_url: {
        success: "http://localhost:" + PORT + "/success.html",
        failure: "http://localhost:" + PORT + "/failure.html",
        pending: "http://localhost:" + PORT + "/pending.html",
      },
      auto_return: "approved",
    };
    return res.json({ preference });
  } catch (err) {
    console.error("Error en preview_preference:", err.message);
    return res.status(500).json({
      error: "Error generando preview",
      details: err.message,
    });
  }
});

// ============ ENDPOINTS DE GESTIÓN DE ESTADO ============

// GET /preferences/:id - Obtener estado de una preference
app.get("/api/preferences/:id", (req, res) => {
  try {
    const { id } = req.params;

    // Buscar por preference_id de Mercado Pago o por nuestro ID interno
    let preference = db.getPreferenceByPreferenceId(id);
    if (!preference) {
      preference = db.getPreferenceById(id);
    }

    if (!preference) {
      return res.status(404).json({
        error: "Preference no encontrada",
        id,
      });
    }

    // Obtener pagos asociados
    const payments = db.getPaymentsByPreferenceId(preference.preference_id);

    return res.json({
      preference: {
        id: preference.id,
        preference_id: preference.preference_id,
        amount: preference.amount,
        status: preference.status,
        created_at: preference.created_at,
        updated_at: preference.updated_at,
      },
      payments,
    });
  } catch (err) {
    console.error("Error obteniendo preference:", err.message);
    return res.status(500).json({
      error: "Error obteniendo preference",
      details: err.message,
    });
  }
});

// GET /api/preferences - Listar preferences
app.get("/api/preferences", (req, res) => {
  try {
    const { status, limit, offset } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (limit) {
      filter.limit = Math.min(parseInt(limit) || 50, 100);
      filter.offset = parseInt(offset) || 0;
    }

    const preferences = db.listPreferences(filter);

    return res.json({
      total: preferences.length,
      preferences: preferences.map((p) => ({
        id: p.id,
        preference_id: p.preference_id,
        amount: p.amount,
        status: p.status,
        created_at: p.created_at,
        updated_at: p.updated_at,
      })),
    });
  } catch (err) {
    console.error("Error listando preferences:", err.message);
    return res.status(500).json({
      error: "Error listando preferences",
      details: err.message,
    });
  }
});

// ============ ENDPOINTS DE CALLBACKS (RETORNO DE PAGO) ============

// GET /api/callback/success - Callback de pago exitoso
app.get("/api/callback/success", (req, res) => {
  try {
    const {
      collection_id,
      collection_status,
      external_reference,
      merchant_order_id,
    } = req.query;

    // Validar parámetros del callback
    const validation = validateMercadoPagoCallback(req.query);
    if (!validation.valid) {
      console.warn("Callback inválido:", validation.error);
      return res.status(400).json({
        error: "Parámetros de callback inválidos",
        details: validation.error,
      });
    }

    console.log("Callback de pago exitoso recibido:", {
      collection_id,
      collection_status,
      external_reference,
    });

    // Guardar información del callback
    const callbackInfo = {
      type: "success",
      received_at: new Date().toISOString(),
      query: req.query,
      collection_id,
      collection_status,
      merchant_order_id,
    };

    const callbacksDir = path.join(__dirname, "responses", "callbacks");
    if (!fs.existsSync(callbacksDir))
      fs.mkdirSync(callbacksDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = path.join(
      callbacksDir,
      `${ts}-success-${collection_id}.json`,
    );
    fs.writeFileSync(filename, JSON.stringify(callbackInfo, null, 2), "utf8");

    // Actualizar estado de preference si existe
    if (external_reference) {
      const preference = db.getPreferenceByPreferenceId(external_reference);
      if (preference) {
        db.updatePreferenceStatus(external_reference, "paid");
      }
    }

    return res.json({
      ok: true,
      message: "Callback recibido y procesado",
      collection_id,
    });
  } catch (err) {
    console.error("Error procesando callback de éxito:", err.message);
    return res.status(500).json({
      error: "Error procesando callback",
      details: err.message,
    });
  }
});

// GET /api/callback/failure - Callback de pago fallido
app.get("/api/callback/failure", (req, res) => {
  try {
    const { collection_id, collection_status, external_reference } = req.query;

    console.log("Callback de pago fallido recibido:", {
      collection_id,
      collection_status,
      external_reference,
    });

    const callbackInfo = {
      type: "failure",
      received_at: new Date().toISOString(),
      query: req.query,
      collection_id,
      collection_status,
    };

    const callbacksDir = path.join(__dirname, "responses", "callbacks");
    if (!fs.existsSync(callbacksDir))
      fs.mkdirSync(callbacksDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = path.join(
      callbacksDir,
      `${ts}-failure-${collection_id}.json`,
    );
    fs.writeFileSync(filename, JSON.stringify(callbackInfo, null, 2), "utf8");

    // Actualizar estado de preference
    if (external_reference) {
      const preference = db.getPreferenceByPreferenceId(external_reference);
      if (preference) {
        db.updatePreferenceStatus(external_reference, "failed");
      }
    }

    return res.json({
      ok: true,
      message: "Callback de fallo recibido y procesado",
      collection_id,
    });
  } catch (err) {
    console.error("Error procesando callback de fallo:", err.message);
    return res.status(500).json({
      error: "Error procesando callback",
      details: err.message,
    });
  }
});

// GET /api/callback/pending - Callback de pago pendiente
app.get("/api/callback/pending", (req, res) => {
  try {
    const { collection_id, collection_status, external_reference } = req.query;

    console.log("Callback de pago pendiente recibido:", {
      collection_id,
      collection_status,
      external_reference,
    });

    const callbackInfo = {
      type: "pending",
      received_at: new Date().toISOString(),
      query: req.query,
      collection_id,
      collection_status,
    };

    const callbacksDir = path.join(__dirname, "responses", "callbacks");
    if (!fs.existsSync(callbacksDir))
      fs.mkdirSync(callbacksDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = path.join(
      callbacksDir,
      `${ts}-pending-${collection_id}.json`,
    );
    fs.writeFileSync(filename, JSON.stringify(callbackInfo, null, 2), "utf8");

    // Actualizar estado de preference
    if (external_reference) {
      const preference = db.getPreferenceByPreferenceId(external_reference);
      if (preference) {
        db.updatePreferenceStatus(external_reference, "pending");
      }
    }

    return res.json({
      ok: true,
      message: "Callback de pendiente recibido y procesado",
      collection_id,
    });
  } catch (err) {
    console.error("Error procesando callback de pendiente:", err.message);
    return res.status(500).json({
      error: "Error procesando callback",
      details: err.message,
    });
  }
});

// Endpoint para recibir webhooks/notifications de Mercado Pago
app.post("/webhook", async (req, res) => {
  try {
    const info = {
      received_at: new Date().toISOString(),
      headers: req.headers,
      query: req.query,
      body: req.body,
    };

    const topic = (
      req.query.topic ||
      req.query.type ||
      req.body.type ||
      req.body.topic ||
      req.body.action ||
      ""
    ).toString();
    const id =
      req.query.id ||
      req.body.id ||
      (req.body.data && req.body.data.id) ||
      null;

    let fetched = null;
    if (id) {
      const result = await mpClient.fetchByTopicAndId(topic, id);
      fetched = result.fetched;
      if (result.error) {
        info.fetchError = result.error;
      }
    } else {
      info.note = "No id provided in webhook payload/query";
    }

    info.fetched = fetched;

    // Guardar payload en responses/webhooks
    const webhooksDir = path.join(__dirname, "responses", "webhooks");
    if (!fs.existsSync(webhooksDir))
      fs.mkdirSync(webhooksDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const safeId = (id || "no-id").toString().replace(/[^a-zA-Z0-9-_]/g, "");
    const filename = path.join(webhooksDir, `${ts}-${safeId}.json`);
    fs.writeFileSync(filename, JSON.stringify(info, null, 2), "utf8");

    // Procesar y guardar pago en BD si es un webhook de pago
    if (fetched && fetched.id) {
      try {
        const paymentData = {
          id: `${fetched.id}`, // ID interno para el pago
          preference_id: fetched.preference_id,
          payment_id: fetched.id,
          status: fetched.status || "pending",
          amount: fetched.transaction_amount || null,
          payer_email:
            fetched.payer && fetched.payer.email ? fetched.payer.email : null,
          payment_type:
            fetched.payment_method && fetched.payment_method.type
              ? fetched.payment_method.type
              : null,
          webhook_data: fetched,
        };

        // Actualizar pago existente o crear uno nuevo
        const existing = db.getPaymentById(paymentData.id);
        if (existing) {
          db.updatePaymentStatus(paymentData.id, paymentData.status);
        } else {
          db.createPayment(paymentData);
        }

        // Actualizar estado de preference
        const preference = db.getPreferenceByPreferenceId(
          fetched.preference_id,
        );
        if (preference && fetched.status) {
          db.updatePreferenceStatus(
            fetched.preference_id,
            fetched.status === "approved" ? "paid" : fetched.status,
          );
        }

        console.log(`Payment ${fetched.id} guardado/actualizado en BD`);
      } catch (dbErr) {
        console.warn("Error procesando pago en BD:", dbErr.message);
        // No fallar el webhook si falla la BD
      }
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(
      "Error procesando webhook:",
      err && err.message ? err.message : err,
    );
    return res
      .status(500)
      .json({ ok: false, error: err && err.message ? err.message : err });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: config.env,
    uptime: process.uptime(),
  });
});

// Sentry error handler (debe estar antes del error handler genérico)
sentryUtils.addErrorHandler(app);

// Error handler middleware (debe estar al final)
app.use(errorHandlerMiddleware);

module.exports = app;
