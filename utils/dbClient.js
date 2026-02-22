const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
const config = require("./config");

// Resolver ruta de base de datos respetando configuración por entorno
let dbPath = config.databasePath || path.join("data", "preferences.db");
if (!path.isAbsolute(dbPath)) {
  dbPath = path.join(__dirname, "..", dbPath.replace(/^\.\/?/, ""));
}
const dbDir = path.dirname(dbPath);

// En entorno de test, asegurarnos de empezar con una DB limpia en cada corrida
if (config.isTest && fs.existsSync(dbPath)) {
  try {
    fs.unlinkSync(dbPath);
  } catch (e) {
    // Si no se puede borrar, continuamos igualmente y dejamos que SQLite maneje el archivo
  }
}

// Crear directorio data si no existe
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Crear conexión compartida
const db = new Database(dbPath);

// Habilitar FK constraints
db.pragma("foreign_keys = ON");

// Crear tablas e índices si no existen
db.exec(`
  CREATE TABLE IF NOT EXISTS preferences (
    id TEXT PRIMARY KEY,
    preference_id TEXT UNIQUE NOT NULL,
    amount REAL NOT NULL,
    status TEXT DEFAULT 'created',
    idempotency_key TEXT UNIQUE NOT NULL,
    init_point TEXT,
    sandbox_init_point TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    user_id TEXT,
    metadata TEXT
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    preference_id TEXT NOT NULL,
    payment_id TEXT UNIQUE,
    status TEXT DEFAULT 'pending',
    amount REAL,
    payer_email TEXT,
    payment_type TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    webhook_data TEXT,
    FOREIGN KEY (preference_id) REFERENCES preferences(preference_id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_preferences_status ON preferences(status);
  CREATE INDEX IF NOT EXISTS idx_preferences_created_at ON preferences(created_at);
  CREATE INDEX IF NOT EXISTS idx_payments_preference_id ON payments(preference_id);
  CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
`);

function close() {
  db.close();
}

module.exports = {
  db,
  close,
  dbPath,
};
