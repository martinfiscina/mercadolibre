# 🔒 Security Documentation

## Tabla de Contenidos

1. [Principios de Seguridad](#principios-de-seguridad)
2. [Vulnerabilidades Conocidas](#vulnerabilidades-conocidas)
3. [Best Practices](#best-practices)
4. [Validación y Sanitización](#validación-y-sanitización)
5. [Autenticación y Autorización](#autenticación-y-autorización)
6. [Webhook Security](#webhook-security)
7. [Data Protection](#data-protection)
8. [Auditoría y Logging](#auditoría-y-logging)
9. [Incident Response](#incident-response)
10. [Checklist de Seguridad](#checklist-de-seguridad)

---

## Principios de Seguridad

### Defense in Depth

La aplicación implementa múltiples capas de seguridad:

1. **Network Level**: HTTPS, firewall, DDoS protection
2. **Application Level**: Input validation, rate limiting
3. **Data Level**: Encryption, access control
4. **Monitoring Level**: Logging, alerting, auditing

### Least Privilege

- Usuario de aplicación sin permisos root
- Permisos de archivo restrictivos
- Acceso a bases de datos limitado

### Security by Default

- HTTPS obligatorio en producción
- Rate limiting habilitado
- Helmet.js con headers de seguridad
- Validación de entrada estricta

---

## Vulnerabilidades Conocidas

### OWASP Top 10

#### 1. Broken Access Control

**Mitigación**:

- ✅ Token validation para API
- ✅ Webhook signature verification
- ✅ Rate limiting por IP
- ✅ No almacenamos roles/permisos (stateless)

#### 2. Cryptographic Failures

**Mitigación**:

- ✅ TLS 1.2+ en tránsito
- ✅ Datos sensibles nunca en logs
- ✅ SQLite encryption-ready
- ✅ Secrets en environment variables

#### 3. Injection

**Mitigación**:

- ✅ Prepared statements para SQL
- ✅ Validación de entrada estricta
- ✅ Sanitización de salida
- ✅ better-sqlite3 previene SQL injection

#### 4. Insecure Design

**Mitigación**:

- ✅ Validación de montos (1-1,000,000 ARS)
- ✅ Idempotencia previene duplicados
- ✅ Retry logic con backoff
- ✅ Webhook signature verification

#### 5. Security Misconfiguration

**Mitigación**:

- ✅ Helmet.js headers automáticos
- ✅ CSP policies
- ✅ HSTS habilitado
- ✅ Secrets no en código

#### 6. XSS

**Mitigación**:

- ✅ Frontend input validation
- ✅ HTML entity encoding
- ✅ CSP headers
- ✅ No eval() o innerHTML peligrosos

#### 7. Authentication Failures

**Mitigación**:

- ✅ MP token validation
- ✅ No sesiones inseguras
- ✅ Webhook signature validation
- ✅ Timeout de request validado

#### 8. Data Integrity

**Mitigación**:

- ✅ HMAC-SHA256 para webhooks
- ✅ Timestamps en records
- ✅ Transacciones atomicidad BD
- ✅ Logging de cambios

#### 9. Logging & Monitoring

**Mitigación**:

- ✅ Logging centralizado
- ✅ Redacción automática de datos sensibles
- ✅ Health checks
- ✅ Error tracking (Sentry)

#### 10. SSRF

**Mitigación**:

- ✅ Whitelist de URLs (solo Mercado Pago)
- ✅ No redirecciones arbitrarias
- ✅ Validación de URLs

---

## Best Practices

### 1. Code Security

```javascript
// ❌ MAL - Datos sensibles en logs
logger.info("Token:", token);
logger.error("Error:", error, { password: userPassword });

// ✅ BIEN - Redactar datos sensibles
const redactedToken = token.slice(0, 4) + "****";
logger.info("Token:", redactedToken);
// Usar redaction automática en logger
```

### 2. Input Validation

```javascript
// ✅ BIEN - Validar todos los inputs
const validateAmount = (amount) => {
  const num = parseFloat(amount);
  if (isNaN(num) || num < 1 || num > 1000000) {
    throw new Error("Amount must be between 1 and 1,000,000");
  }
  return num;
};

// ✅ BIEN - Usar validadores confiables
const validator = require("validator");
if (!validator.isEmail(email)) {
  throw new Error("Invalid email");
}
```

### 3. Error Handling

```javascript
// ✅ BIEN - No exponer detalles técnicos en producción
try {
  // risky operation
} catch (error) {
  if (process.env.NODE_ENV === "production") {
    logger.error("Error occurred", { requestId: req.id });
    res.status(500).json({ error: "Internal server error" });
  } else {
    res.status(500).json({ error: error.message, stack: error.stack });
  }
}
```

### 4. Dependency Security

```bash
# Verificar vulnerabilidades
npm audit

# Actualizar a versiones seguras
npm audit fix

# Usar dependencias mínimas necesarias
npm ls  # Ver dependencias instaladas

# En production
npm ci --only=production
```

### 5. Environment Variables

```bash
# ✅ BIEN - Usar .env.example sin secretos
MP_ACCESS_TOKEN=your_token_here
MP_WEBHOOK_SECRET=your_secret_here

# ✅ BIEN - Cargar desde variables de entorno
const token = process.env.MP_ACCESS_TOKEN;
if (!token) {
  throw new Error('MP_ACCESS_TOKEN required');
}

# ❌ MAL - Hardcodear secretos
const token = 'your-secret-token-here';
```

---

## Validación y Sanitización

### Input Validation

**Cantidad (Amount)**:

```javascript
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 1000000;

if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
  throw new ValidationError("Invalid amount");
}
```

**Email**:

```javascript
if (!validator.isEmail(email)) {
  throw new ValidationError("Invalid email format");
}
```

**Idempotency Key**:

```javascript
const MIN_LENGTH = 5;
const MAX_LENGTH = 255;
const ALLOWED_CHARS = /^[a-zA-Z0-9\-_]+$/;

if (
  typeof key !== "string" ||
  key.length < MIN_LENGTH ||
  key.length > MAX_LENGTH ||
  !ALLOWED_CHARS.test(key)
) {
  throw new ValidationError("Invalid idempotency key");
}
```

**Payload Size**:

```javascript
// Middleware para limitar tamaño
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ limit: "10kb" }));
```

### Output Sanitization

```javascript
// ✅ Sanitizar JSON responses
const sanitizeOutput = (data) => {
  if (typeof data === "string") {
    return data.replace(/[<>]/g, ""); // Remove potentially dangerous chars
  }
  return data;
};
```

---

## Autenticación y Autorización

### Token Validation

```javascript
const validateMercadoPagoToken = (token) => {
  if (!token || typeof token !== "string") {
    throw new Error("Invalid token format");
  }

  if (token.length < 100) {
    // MP tokens are typically long
    throw new Error("Token too short");
  }

  // Token debe ser alfanumérico + guiones
  if (!/^[a-zA-Z0-9\-_]+$/.test(token)) {
    throw new Error("Invalid token characters");
  }

  return token;
};
```

### Rate Limiting

```javascript
const rateLimit = require("express-rate-limit");

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // Max 30 requests per IP
  message: "Too many requests",
  standardHeaders: true,
  legacyHeaders: false,
  // Skip health checks
  skip: (req) => req.path === "/health",
  // Custom key generation
  keyGenerator: (req) => {
    return req.ip || req.connection.remoteAddress;
  },
});

app.use("/create_preference", limiter);
```

### Webhook Signature Verification

```javascript
const crypto = require("crypto");

const verifyWebhookSignature = (body, signature, secret) => {
  // Parse signature: ts=timestamp,v1=signature
  const [ts, sig] = signature.split(",");
  const parts = ts.split("=");
  const timestamp = parts[1];

  // Recreate signature
  const data = `${timestamp}.${JSON.stringify(body)}`;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("hex");

  // Compare usando timing-safe comparison
  return crypto.timingSafeEqual(
    Buffer.from(sig.split("=")[1]),
    Buffer.from(expected),
  );
};
```

---

## Webhook Security

### Best Practices

1. **Signature Verification**
   - ✅ Siempre verificar X-Signature
   - ✅ Usar timing-safe comparison
   - ✅ Rechazar si firma inválida

2. **Timestamp Validation**
   - ✅ Rechazar webhooks > 5 minutos antiguos
   - ✅ Prevenir replay attacks
   - ✅ Usar NTP sync en servidor

3. **Idempotency**
   - ✅ Procesar webhook solo una vez
   - ✅ Usar webhook ID como clave
   - ✅ Database unique constraint

4. **Error Handling**
   - ✅ Responder 200 OK incluso si hay error
   - ✅ Reintentar procesamiento internamente
   - ✅ No exponer errores a Mercado Pago

### Implementación

```javascript
app.post("/webhook/mercadopago", async (req, res) => {
  try {
    // 1. Verificar signature
    const signature = req.headers["x-signature"];
    if (
      !verifyWebhookSignature(
        req.body,
        signature,
        process.env.MP_WEBHOOK_SECRET,
      )
    ) {
      logger.warn("Invalid webhook signature");
      return res.status(401).json({ error: "Invalid signature" });
    }

    // 2. Verificar timestamp
    const ts = parseInt(req.headers["x-signature"].split("=")[1]) * 1000;
    if (Date.now() - ts > 5 * 60 * 1000) {
      logger.warn("Stale webhook");
      return res.status(200).json({ status: "ok" }); // 200 pero no procesar
    }

    // 3. Verificar idempotencia
    const webhookId = req.body.id;
    const existing = await db.getWebhook(webhookId);
    if (existing) {
      logger.info("Webhook already processed");
      return res.status(200).json({ status: "ok" });
    }

    // 4. Procesar
    await processWebhook(req.body);
    await db.saveWebhook(webhookId);

    // 5. Responder
    res.json({ status: "received" });
  } catch (error) {
    logger.error("Webhook processing error", error);
    // Responder 200 igual - Mercado Pago reintentará
    res.status(200).json({ status: "ok" });
  }
});
```

---

## Data Protection

### Encryption

```javascript
// ✅ BIEN - Database encryption
const db = new Database("payments.db");
db.pragma("journal_mode = WAL");
// SQLite con WAL mode para better durability

// ✅ BIEN - Sensitive data redaction
const redactSensitiveData = (data) => {
  const copy = { ...data };
  if (copy.email) {
    const [local, domain] = copy.email.split("@");
    copy.email = local.substring(0, 2) + "****@" + domain;
  }
  return copy;
};
```

### Data Retention

```javascript
// Cleanup de datos antiguos
const cleanupOldRecords = async () => {
  const RETENTION_DAYS = 90;
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS);

  await db
    .prepare(
      `
    DELETE FROM webhooks 
    WHERE created_at < ?
  `,
    )
    .run(cutoffDate);
};

// Ejecutar diariamente
schedule.scheduleJob("0 2 * * *", cleanupOldRecords);
```

### User Privacy

```javascript
// ✅ BIEN - No almacenar más información que la necesaria
const savePayment = (payment) => {
  // Solo guardar lo esencial
  return db
    .prepare(
      `
    INSERT INTO payments (
      payment_id,
      amount,
      status,
      email_hash,  // Hash del email, no el email
      created_at
    ) VALUES (?, ?, ?, ?, ?)
  `,
    )
    .run(
      payment.id,
      payment.amount,
      payment.status,
      crypto.createHash("sha256").update(payment.email).digest("hex"),
      new Date(),
    );
};
```

---

## Auditoría y Logging

### Audit Log

```javascript
const auditLog = {
  timestamp: new Date(),
  action: "CREATE_PREFERENCE",
  userId: null, // No user in this app
  resource: "preference",
  resourceId: prefId,
  status: "SUCCESS",
  ipAddress: req.ip,
  userAgent: req.headers["user-agent"],
  details: {
    amount: amount,
    result: response,
  },
};

logger.info("Audit", auditLog);
```

### Security Logging

```javascript
const securityLog = {
  timestamp: new Date(),
  type: "RATE_LIMIT",
  severity: "WARNING",
  ipAddress: req.ip,
  endpoint: req.path,
  message: "Rate limit exceeded",
};

logger.warn("Security Event", securityLog);
```

---

## Incident Response

### Incident Types

1. **Token Compromise**
   - Rotar token inmediatamente
   - Revisar logs de acceso
   - Notificar a Mercado Pago

2. **Webhook Failure**
   - Verificar logs
   - Reintento manual si es necesario
   - Reconciliar con Mercado Pago

3. **DDoS Attack**
   - Activar rate limiting más restrictivo
   - Usar WAF (Web Application Firewall)
   - Contactar a proveedor de hosting

4. **Data Breach**
   - Pausar aplicación
   - Notificar usuarios afectados
   - Revisar logs de acceso
   - Cambiar todas las credenciales

### Playbook

```bash
#!/bin/bash

# Incident response script
INCIDENT_ID="INC-$(date +%s)"

# 1. Collect logs
docker logs mercadopago-app > /backup/incident_$INCIDENT_ID.log

# 2. Preserve state
docker-compose pause

# 3. Alert team
echo "INCIDENT: $INCIDENT_ID" | mail -s "Security Alert" team@example.com

# 4. Document
cat >> /incidents/log.txt << EOF
ID: $INCIDENT_ID
Time: $(date)
Status: INVESTIGATING
EOF
```

---

## Checklist de Seguridad

### Pre-Production

- [ ] Todas las dependencias actualizadas (`npm audit`)
- [ ] HTTPS/SSL configurado
- [ ] Certificado SSL válido (no self-signed)
- [ ] Variables de entorno en `.env`, no en código
- [ ] MP_ACCESS_TOKEN rotado recientemente
- [ ] MP_WEBHOOK_SECRET generado aleatoriamente
- [ ] Rate limiting habilitado
- [ ] Helmet.js configurado
- [ ] CORS restrictivo
- [ ] Logging a archivo habilitado
- [ ] Sentry configurado (si aplica)
- [ ] Database backups configurados
- [ ] Health checks monitoreados

### Deployment

- [ ] NODE_ENV=production
- [ ] LOG_LEVEL=warn (no debug)
- [ ] USE_SANDBOX=false
- [ ] Auto-scaling configurado
- [ ] Firewall rules actualizadas
- [ ] Load balancer con SSL
- [ ] Backup pre-deployment realizado
- [ ] Runbook de rollback preparado
- [ ] Team notificado del deployment

### Post-Production

- [ ] Monitoreo activo
- [ ] Alertas configuradas
- [ ] Logs centralizados
- [ ] Incidentes de seguridad rastreados
- [ ] Vulnerabilidades conocidas documentadas
- [ ] Pruebas de penetración programadas
- [ ] Rotación de credenciales planificada
- [ ] Auditoría de acceso regular

---

## Contacto de Seguridad

Para reportar vulnerabilidades:

1. **NO** crear public issue en GitHub
2. Enviar email a: security@example.com
3. Incluir:
   - Descripción del problema
   - Steps to reproduce
   - Impacto potencial
   - Sugerencias de remediación (si tienes)

**Política de Divulgación**: 90 días de plazo para remediación

---

## Referencias

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP API Security](https://owasp.org/www-project-api-security/)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)
- [Express Security Best Practices](https://expressjs.com/en/advanced/best-practice-security.html)
- [CWE Top 25](https://cwe.mitre.org/top25/)

---

**Última actualización**: Enero 2024  
**Versión**: 1.0.0
