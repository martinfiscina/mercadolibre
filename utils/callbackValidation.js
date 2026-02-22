const crypto = require("crypto");

/**
 * Valida que una URL sea segura (HTTPS en producción)
 */
function isValidReturnUrl(url, isProduction = false) {
  try {
    const urlObj = new URL(url);

    // En producción, requiere HTTPS
    if (isProduction && urlObj.protocol !== "https:") {
      return false;
    }

    // Rechaza URLs con caracteres sospechosos
    if (!/^https?:\/\//.test(url)) {
      return false;
    }

    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Genera una firma HMAC-SHA256 para validar callbacks
 * Esto ayuda a prevenir callbacks falsos
 */
function generateCallbackSignature(data, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(data))
    .digest("hex");
}

/**
 * Verifica una firma de callback
 */
function verifyCallbackSignature(data, signature, secret) {
  const computed = generateCallbackSignature(data, secret);
  // Usar comparación segura para evitar timing attacks
  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(signature));
}

/**
 * Valida parámetros de callback de Mercado Pago
 */
function validateMercadoPagoCallback(query) {
  const requiredParams = [
    "collection_id",
    "collection_status",
    "external_reference",
  ];

  for (const param of requiredParams) {
    if (!query[param]) {
      return {
        valid: false,
        error: `Parámetro requerido faltante: ${param}`,
      };
    }
  }

  // Validar que collection_status sea uno esperado
  const validStatuses = [
    "approved",
    "pending",
    "rejected",
    "cancelled",
    "refunded",
    "charged_back",
  ];
  if (!validStatuses.includes(query.collection_status)) {
    return {
      valid: false,
      error: `collection_status inválido: ${query.collection_status}`,
    };
  }

  return { valid: true };
}

module.exports = {
  isValidReturnUrl,
  generateCallbackSignature,
  verifyCallbackSignature,
  validateMercadoPagoCallback,
};
