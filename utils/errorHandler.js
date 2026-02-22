/**
 * Error Handler Module
 * Centralized error handling with retry logic and specific error messages
 */

const fs = require("fs");
const path = require("path");

const logsDir = path.join(__dirname, "../logs");

// Ensure logs directory exists
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

/**
 * Log levels
 */
const LogLevel = {
  ERROR: "ERROR",
  WARN: "WARN",
  INFO: "INFO",
  DEBUG: "DEBUG",
};

/**
 * Error types with specific messages
 */
const ErrorType = {
  NETWORK_TIMEOUT: "NETWORK_TIMEOUT",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  SERVER_ERROR: "SERVER_ERROR",
  MERCADO_PAGO_ERROR: "MERCADO_PAGO_ERROR",
  DATABASE_ERROR: "DATABASE_ERROR",
  RATE_LIMIT_ERROR: "RATE_LIMIT_ERROR",
  CALLBACK_ERROR: "CALLBACK_ERROR",
};

/**
 * Error messages mapping
 */
const errorMessages = {
  [ErrorType.NETWORK_TIMEOUT]: "Tiempo de espera agotado. Intenta de nuevo.",
  [ErrorType.VALIDATION_ERROR]: "Datos inválidos. Verifica los campos.",
  [ErrorType.SERVER_ERROR]: "Error del servidor. Intenta más tarde.",
  [ErrorType.MERCADO_PAGO_ERROR]: "Error con Mercado Pago. Intenta de nuevo.",
  [ErrorType.DATABASE_ERROR]: "Error de base de datos. Intenta de nuevo.",
  [ErrorType.RATE_LIMIT_ERROR]: "Demasiadas solicitudes. Espera unos momentos.",
  [ErrorType.CALLBACK_ERROR]: "Error procesando el pago. Contacta soporte.",
};

/**
 * Centralized logger
 */
class Logger {
  static log(level, message, context = {}) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      context,
      pid: process.pid,
    };

    // Log to console in development
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `[${timestamp}] [${level}] ${message}`,
        Object.keys(context).length > 0 ? context : "",
      );
    }

    // Log to file
    const logFile = path.join(logsDir, `${level.toLowerCase()}.log`);
    fs.appendFileSync(logFile, JSON.stringify(logEntry) + "\n");
  }

  static error(message, context = {}) {
    this.log(LogLevel.ERROR, message, context);
  }

  static warn(message, context = {}) {
    this.log(LogLevel.WARN, message, context);
  }

  static info(message, context = {}) {
    this.log(LogLevel.INFO, message, context);
  }

  static debug(message, context = {}) {
    if (process.env.NODE_ENV !== "production") {
      this.log(LogLevel.DEBUG, message, context);
    }
  }
}

/**
 * Retry logic with exponential backoff
 */
class RetryManager {
  /**
   * Execute function with retry logic
   * @param {Function} fn - Function to retry
   * @param {Object} options - Retry options
   * @param {number} options.maxAttempts - Max retry attempts (default: 3)
   * @param {number} options.initialDelay - Initial delay in ms (default: 100)
   * @param {number} options.maxDelay - Max delay in ms (default: 5000)
   * @param {Array<string>} options.retryableErrors - Error types to retry (default: all)
   */
  static async execute(fn, options = {}) {
    const {
      maxAttempts = 3,
      initialDelay = 100,
      maxDelay = 5000,
      retryableErrors = Object.values(ErrorType),
      context = {},
    } = options;

    let lastError;
    let attempt = 0;

    while (attempt < maxAttempts) {
      try {
        attempt++;
        Logger.debug(`Attempt ${attempt}/${maxAttempts}`, context);
        const result = await fn();

        if (attempt > 1) {
          Logger.info(`Success on attempt ${attempt}`, context);
        }

        return result;
      } catch (error) {
        lastError = error;
        const errorType = error.type || ErrorType.SERVER_ERROR;

        if (attempt >= maxAttempts || !retryableErrors.includes(errorType)) {
          Logger.error(`Failed after ${attempt} attempts: ${error.message}`, {
            ...context,
            errorType,
            errorStack: error.stack,
          });
          throw error;
        }

        const delay = Math.min(
          initialDelay * Math.pow(2, attempt - 1),
          maxDelay,
        );

        Logger.warn(
          `Attempt ${attempt} failed: ${error.message}. Retrying in ${delay}ms`,
          {
            ...context,
            errorType,
            nextDelay: delay,
          },
        );

        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw lastError;
  }
}

/**
 * Custom error class
 */
class AppError extends Error {
  constructor(
    message,
    type = ErrorType.SERVER_ERROR,
    statusCode = 500,
    details = {},
  ) {
    super(message);
    this.type = type;
    this.statusCode = statusCode;
    this.userMessage = errorMessages[type] || message;
    this.details = details;
    this.timestamp = new Date().toISOString();

    Logger.error(message, {
      errorType: type,
      statusCode,
      details,
    });
  }

  toJSON() {
    return {
      error: this.userMessage,
      type: this.type,
      timestamp: this.timestamp,
      ...(process.env.NODE_ENV !== "production" && {
        message: this.message,
        details: this.details,
      }),
    };
  }
}

/**
 * Error handler middleware for Express
 */
function errorHandlerMiddleware(err, req, res, next) {
  if (err instanceof AppError) {
    Logger.error(`Request error: ${err.message}`, {
      method: req.method,
      path: req.path,
      statusCode: err.statusCode,
      errorType: err.type,
      userAgent: req.get("user-agent"),
    });

    return res.status(err.statusCode).json(err.toJSON());
  }

  // Handle rate limiting errors
  if (err.status === 429) {
    const appError = new AppError(
      "Too many requests",
      ErrorType.RATE_LIMIT_ERROR,
      429,
    );

    Logger.warn(`Rate limit exceeded`, {
      method: req.method,
      path: req.path,
      ip: req.ip,
    });

    return res.status(429).json(appError.toJSON());
  }

  // Handle unknown errors
  const appError = new AppError(
    err.message || "Internal server error",
    ErrorType.SERVER_ERROR,
    500,
    {
      originalError: err.message,
      stack: err.stack,
    },
  );

  Logger.error(`Unexpected error: ${err.message}`, {
    method: req.method,
    path: req.path,
    stack: err.stack,
    userAgent: req.get("user-agent"),
  });

  res.status(500).json(appError.toJSON());
}

/**
 * Specific error handlers for different scenarios
 */
function createNetworkError(message = "Network error", details = {}) {
  return new AppError(message, ErrorType.NETWORK_TIMEOUT, 503, details);
}

function createValidationError(message = "Validation error", details = {}) {
  return new AppError(message, ErrorType.VALIDATION_ERROR, 400, details);
}

function createMercadoPagoError(message = "Mercado Pago error", details = {}) {
  return new AppError(message, ErrorType.MERCADO_PAGO_ERROR, 400, details);
}

function createDatabaseError(message = "Database error", details = {}) {
  return new AppError(message, ErrorType.DATABASE_ERROR, 500, details);
}

function createCallbackError(message = "Callback error", details = {}) {
  return new AppError(message, ErrorType.CALLBACK_ERROR, 400, details);
}

// Export all
module.exports = {
  Logger,
  LogLevel,
  ErrorType,
  RetryManager,
  AppError,
  errorHandlerMiddleware,
  createNetworkError,
  createValidationError,
  createMercadoPagoError,
  createDatabaseError,
  createCallbackError,
};
