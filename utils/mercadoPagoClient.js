const mp = require("mercadopago");
const config = require("./config");
const detectSandboxWithPreference = require("./detectSandbox");
const { Logger, RetryManager, ErrorType } = require("./errorHandler");

// Inicializar cliente según SDK v2.x
const { MercadoPagoConfig, Preference, Payment, MerchantOrder } = mp;

const ACCESS_TOKEN = config.accessToken || "";

const client = new MercadoPagoConfig({
  accessToken: ACCESS_TOKEN,
  options: { timeout: 5000 },
});

const preferenceApi = new Preference(client);
const paymentApi = new Payment(client);
const merchantOrderApi = new MerchantOrder(client);

// Cache en memoria para preferencias simuladas en entorno de test (idempotencia)
const testPreferenceCache = config.isTest ? new Map() : null;

/**
 * Crea una preference en Mercado Pago (o stub en tests) respetando idempotencia.
 * Devuelve el objeto de respuesta del SDK (o el stub equivalente).
 */
async function createPreferenceWithIdempotency(preference, idempotencyKey, ctx) {
  const context = {
    operation: "create_preference",
    ...(ctx || {}),
  };

  // En tests no llamamos a la API real
  if (config.isTest) {
    if (testPreferenceCache && testPreferenceCache.has(idempotencyKey)) {
      return testPreferenceCache.get(idempotencyKey);
    }

    const fakeId = `TEST-PREF-${Date.now()}`;
    const response = {
      id: fakeId,
      init_point: "https://www.mercadopago.com/checkout/test",
      sandbox_init_point: "https://sandbox.mercadopago.com/checkout/test",
    };

    if (testPreferenceCache) {
      testPreferenceCache.set(idempotencyKey, response);
    }

    return response;
  }

  // Producción / desarrollo: usar SDK real con retry
  return RetryManager.execute(
    async () => {
      return await preferenceApi.create({
        body: preference,
        requestOptions: { idempotencyKey },
      });
    },
    {
      maxAttempts: 3,
      initialDelay: 500,
      maxDelay: 3000,
      retryableErrors: [ErrorType.NETWORK_TIMEOUT],
      context,
    },
  );
}

/**
 * Detecta si se debe usar sandbox, delegando en detectSandboxWithPreference.
 */
async function detectSandbox() {
  return detectSandboxWithPreference(preferenceApi, {
    cacheFile: true,
  });
}

/**
 * Obtiene información desde Mercado Pago a partir de topic + id para webhooks.
 * En tests devuelve un objeto stub y no llama a la API real.
 */
async function fetchByTopicAndId(topic, id) {
  if (!id) return { fetched: null, error: null };

  const topicLower = (topic || "").toString().toLowerCase();

  // En entorno de test devolvemos un objeto mínimo sin ir a la red
  if (config.isTest) {
    return {
      fetched: {
        id,
        preference_id: `TEST-PREF-${id}`,
        status: "approved",
        transaction_amount: 1000,
        payer: { email: "test@example.com" },
        payment_method: { type: "credit_card" },
      },
      error: null,
    };
  }

  try {
    if (topicLower.includes("payment")) {
      const fetched = await paymentApi.get({ id });
      return { fetched, error: null };
    }

    if (topicLower.includes("merchant") || topicLower.includes("merchant_order")) {
      const fetched = await merchantOrderApi.get({ merchantOrderId: id });
      return { fetched, error: null };
    }

    // Fallback: intentar payment y luego merchant order
    try {
      const fetched = await paymentApi.get({ id });
      return { fetched, error: null };
    } catch (e1) {
      try {
        const fetched = await merchantOrderApi.get({ merchantOrderId: id });
        return { fetched, error: null };
      } catch (e2) {
        return { fetched: null, error: e2 && e2.message ? e2.message : e2 };
      }
    }
  } catch (err) {
    return { fetched: null, error: err && err.message ? err.message : err };
  }
}

module.exports = {
  createPreferenceWithIdempotency,
  detectSandbox,
  fetchByTopicAndId,
};
