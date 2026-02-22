# 🚀 Task 7: Configuración de Producción - Plan de Implementación

## Resumen

Preparar la aplicación para producción con:

1. Multi-environment setup (dev/staging/prod)
2. HTTPS enforcement
3. Gzip compression
4. Cache headers
5. Error monitoring (Sentry)
6. Security headers (Helmet)
7. Request logging estructurado
8. Performance optimization

---

## 1. Multi-Environment Setup

### Estructura de .env

Crear archivos separados:

- `.env.local` - Desarrollo (git ignored)
- `.env.test` - Testing
- `.env.production` - Producción
- `.env.example` - Template

### Variables de entorno por ambiente

```bash
# .env.local (desarrollo)
NODE_ENV=development
MP_ACCESS_TOKEN=TEST_TOKEN
PORT=3000
USE_SANDBOX=true
AUTO_OPEN=false
LOG_LEVEL=debug
SENTRY_DSN=

# .env.production (producción)
NODE_ENV=production
MP_ACCESS_TOKEN=PROD_TOKEN_HERE
PORT=3000
USE_SANDBOX=false
AUTO_OPEN=false
LOG_LEVEL=info
SENTRY_DSN=https://your-sentry-key@sentry.io/project-id
HTTPS_REDIRECT=true
HSTS_MAX_AGE=31536000
```

### Carga de configuración

```javascript
// utils/config.js
module.exports = {
  env: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT || 3000),
  isProduction: process.env.NODE_ENV === "production",
  isDevelopment: process.env.NODE_ENV === "development",
  isTest: process.env.NODE_ENV === "test",
  accessToken: process.env.MP_ACCESS_TOKEN,
  useSandbox: process.env.USE_SANDBOX === "true",
  logLevel: process.env.LOG_LEVEL || "info",
  sentryDsn: process.env.SENTRY_DSN,
  httpsRedirect: process.env.HTTPS_REDIRECT === "true",
  hstsMaxAge: parseInt(process.env.HSTS_MAX_AGE || "31536000"),
};
```

---

## 2. HTTPS Enforcement

### Middleware para redirigir HTTP → HTTPS

```javascript
// utils/httpsRedirect.js
function enforceHttps(req, res, next) {
  if (
    process.env.NODE_ENV === "production" &&
    req.header("x-forwarded-proto") !== "https"
  ) {
    return res.redirect(301, `https://${req.header("host")}${req.url}`);
  }
  next();
}

module.exports = enforceHttps;
```

### Configuración en server.js

```javascript
if (config.isProduction && config.httpsRedirect) {
  app.use(enforceHttps);
}
```

### HSTS Headers (HTTP Strict Transport Security)

```javascript
app.use((req, res, next) => {
  res.setHeader(
    "Strict-Transport-Security",
    `max-age=${config.hstsMaxAge}; includeSubDomains`,
  );
  next();
});
```

---

## 3. Gzip Compression

### Instalación

```bash
npm install compression
```

### Integración

```javascript
const compression = require("compression");

// Usar muy temprano en middleware
app.use(compression());

// Opciones avanzadas
app.use(
  compression({
    level: 6, // 0-9, default 6
    threshold: 1024, // Solo comprimir si > 1KB
    filter: (req, res) => {
      if (req.headers["x-no-compression"]) {
        return false;
      }
      return compression.filter(req, res);
    },
  }),
);
```

---

## 4. Cache Headers

### Estrategia de cache

```javascript
// utils/cacheHeaders.js
function setCacheHeaders(req, res, next) {
  // Assets estáticos (1 año)
  if (
    /\.(jpg|jpeg|png|gif|ico|css|js|svg|woff|woff2|ttf|eot)$/.test(req.path)
  ) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  }
  // HTML (sin cache - siempre fresco)
  else if (req.path.endsWith(".html") || !req.path.includes(".")) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }
  // API endpoints (sin cache)
  else if (req.path.startsWith("/api")) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  }
  next();
}

module.exports = setCacheHeaders;
```

### Integración

```javascript
app.use(setCacheHeaders);
```

---

## 5. Security Headers (Helmet)

### Instalación

```bash
npm install helmet
```

### Configuración

```javascript
const helmet = require("helmet");

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https://api.mercadopago.com"],
      },
    },
    hsts: {
      maxAge: config.hstsMaxAge,
      includeSubDomains: true,
      preload: true,
    },
    noSniff: true,
    xssFilter: true,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }),
);
```

---

## 6. Request Logging Estructurado

### Instalación

```bash
npm install morgan
```

### Configuración avanzada

```javascript
// utils/requestLogger.js
const morgan = require("morgan");
const fs = require("fs");
const path = require("path");

// Crear directorio de logs si no existe
const logsDir = path.join(__dirname, "../logs");
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Stream para escribir logs a archivo
const accessLogStream = fs.createWriteStream(path.join(logsDir, "access.log"), {
  flags: "a",
});

// Formato personalizado
const morganFormat =
  ':remote-addr - :remote-user [:date[clf]] ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent" - :response-time ms';

// Middleware
const requestLogger = morgan(morganFormat, {
  stream: accessLogStream,
  skip: (req, res) => {
    // No loguear health checks
    return req.path === "/health";
  },
});

module.exports = requestLogger;
```

### Integración

```javascript
const requestLogger = require("./utils/requestLogger");

app.use(requestLogger);
```

---

## 7. Error Monitoring (Sentry)

### Instalación

```bash
npm install @sentry/node
```

### Configuración

```javascript
// utils/sentry.js
const Sentry = require("@sentry/node");
const config = require("./config");

function initSentry(app) {
  if (config.sentryDsn) {
    Sentry.init({
      dsn: config.sentryDsn,
      environment: config.env,
      tracesSampleRate: config.isProduction ? 0.1 : 1.0,
      attachStacktrace: true,
      maxBreadcrumbs: 50,
    });

    // Debe ser muy temprano
    app.use(Sentry.Handlers.requestHandler());
  }
}

function captureException(error, context = {}) {
  if (config.sentryDsn) {
    Sentry.captureException(error, { contexts: { app: context } });
  }
}

function captureMessage(message, level = "info") {
  if (config.sentryDsn) {
    Sentry.captureMessage(message, level);
  }
}

module.exports = {
  initSentry,
  captureException,
  captureMessage,
};
```

### Integración en middleware de error

```javascript
// En server.js
const { initSentry, captureException } = require("./utils/sentry");

initSentry(app);

// En errorHandlerMiddleware
if (err.statusCode >= 500) {
  captureException(err, { path: req.path, method: req.method });
}

// Al final del middleware
app.use(Sentry.Handlers.errorHandler());
```

---

## 8. Performance Optimization

### Middleware de performance

```javascript
// utils/performanceHeaders.js
function setPerformanceHeaders(req, res, next) {
  // Deshabilitar X-Powered-By
  res.removeHeader("X-Powered-By");

  // Agregar timing
  const startTime = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - startTime;
    res.setHeader("X-Response-Time", `${duration}ms`);
  });

  next();
}

module.exports = setPerformanceHeaders;
```

---

## 9. Health Check Endpoint

### Implementación

```javascript
// En server.js
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV,
    version: require("../package.json").version,
  });
});
```

---

## 10. Rate Limiting Mejorado

### Configuración por ambiente

```javascript
// utils/rateLimiter.js
const rateLimit = require("express-rate-limit");

const createPreferenceLimiter = rateLimit({
  windowMs: process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000,
  max: process.env.RATE_LIMIT_MAX_REQUESTS || 30,
  message: "Too many requests, please try again later",
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // No aplicar rate limit a requests de health check
    return req.path === "/health";
  },
  keyGenerator: (req) => {
    // Usar header x-forwarded-for si es proxy
    return req.ip || req.connection.remoteAddress;
  },
});

module.exports = { createPreferenceLimiter };
```

---

## 11. Database Backup & Cleanup

### Script de backup

```javascript
// utils/backup.js
const fs = require("fs");
const path = require("path");

function backupDatabase() {
  const source = path.join(__dirname, "../data/preferences.db");
  const dest = path.join(__dirname, `../backups/preferences_${Date.now()}.db`);

  const backupsDir = path.dirname(dest);
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  fs.copyFileSync(source, dest);
  console.log(`Database backed up to ${dest}`);
}

// Ejecutar backup diariamente
setInterval(
  () => {
    backupDatabase();
  },
  24 * 60 * 60 * 1000,
);
```

---

## 12. Environment File Updates

### `.env.example` completo

```bash
# Environment
NODE_ENV=development

# Mercado Pago
MP_ACCESS_TOKEN=YOUR_TOKEN_HERE

# Server
PORT=3000
USE_SANDBOX=true
AUTO_OPEN=false

# Logging
LOG_LEVEL=debug

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=30

# HTTPS & Security
HTTPS_REDIRECT=false
HSTS_MAX_AGE=31536000

# Monitoring
SENTRY_DSN=
```

---

## Instalación de Dependencias

```bash
npm install --save \
  compression \
  helmet \
  morgan \
  @sentry/node
```

---

## Orden de Integración en server.js

```javascript
// 1. Cargar configuración
const config = require("./utils/config");

// 2. Inicializar Sentry (primero)
const { initSentry } = require("./utils/sentry");
initSentry(app);

// 3. Security headers
const helmet = require("helmet");
app.use(helmet());

// 4. HTTPS redirect
const enforceHttps = require("./utils/httpsRedirect");
if (config.isProduction) {
  app.use(enforceHttps);
}

// 5. Compression
const compression = require("compression");
app.use(compression());

// 6. Request logging
const requestLogger = require("./utils/requestLogger");
app.use(requestLogger);

// 7. Cache headers
const setCacheHeaders = require("./utils/cacheHeaders");
app.use(setCacheHeaders);

// 8. Performance headers
const setPerformanceHeaders = require("./utils/performanceHeaders");
app.use(setPerformanceHeaders);

// 9. CORS, JSON, etc
app.use(cors());
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

// 10. Rate limiting
app.use("/create_preference", createPreferenceLimiter);

// 11. Static files
app.use(express.static(path.join(__dirname, "public")));

// 12. Health check
app.get("/health", (req, res) => {
  /* ... */
});

// 13. API routes
app.post("/create_preference" /* ... */);
// ... más rutas

// 14. Error handler (al final)
app.use(errorHandlerMiddleware);
```

---

## Testing en Producción

```bash
# Verificar HTTPS redirect
curl -I http://localhost:3000/

# Verificar gzip
curl -I -H "Accept-Encoding: gzip" http://localhost:3000/

# Verificar headers
curl -I https://your-app.com/

# Verificar health check
curl https://your-app.com/health

# Verificar cache headers
curl -I https://your-app.com/styles.css
```

---

## Deployment Checklist

- [ ] Crear variables de entorno en servidor
- [ ] Instalar y probar compresión
- [ ] Configurar SSL/TLS certificate
- [ ] Configurar Sentry DSN
- [ ] Probar HTTPS redirect
- [ ] Verificar security headers
- [ ] Configurar backups de BD
- [ ] Monitoreo de uptime
- [ ] Logs centralizados
- [ ] Database replication
- [ ] CDN para assets estáticos
- [ ] Load balancing (opcional)

---

## Monitoreo en Producción

### Métricas clave

- Response time (p50, p95, p99)
- Error rate
- Success rate de pagos
- Database query times
- Memory usage
- CPU usage

### Alertas recomendadas

- Error rate > 1%
- Response time p95 > 500ms
- Database down
- Disk space < 10%
- Memory usage > 80%

---

## 🚀 Próximo Paso

**Task 8: Documentación** - Generar API docs, Swagger, setup scripts, Docker
