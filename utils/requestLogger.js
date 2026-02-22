/**
 * Request logging con Morgan
 */

const morgan = require("morgan");
const fs = require("fs");
const path = require("path");
const config = require("./config");

// Crear directorio de logs si no existe
const logsDir = path.join(__dirname, "../logs");
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Stream para escribir logs a archivo
const accessLogStream = fs.createWriteStream(path.join(logsDir, "access.log"), {
  flags: "a",
});

// Formato personalizado para producción
const productionFormat =
  ':remote-addr - :remote-user [:date[clf]] ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent" - :response-time ms';

// Formato más compacto para desarrollo
const developmentFormat = ":method :url :status :response-time ms";

// Middleware Morgan
const requestLogger = morgan(
  config.isProduction ? productionFormat : developmentFormat,
  {
    stream: config.isProduction ? accessLogStream : process.stdout,
    skip: (req, res) => {
      // No loguear health checks
      return req.path === "/health";
    },
  },
);

module.exports = requestLogger;
