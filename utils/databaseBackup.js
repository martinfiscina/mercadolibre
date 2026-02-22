/**
 * Utilidad para backup automático de base de datos
 */

const fs = require("fs");
const path = require("path");
const config = require("./config");
const { Logger } = require("./errorHandler");

const logger = new Logger("DatabaseBackup");
const BACKUP_DIR = path.join(process.cwd(), "backups");
const MAX_BACKUPS = 7; // Mantener últimos 7 backups

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    logger.info("Directorio de backups creado");
  }
}

function getBackupFilename() {
  const timestamp = new Date()
    .toISOString()
    .replace(/:/g, "-")
    .replace(/\..+/, "");
  return `preferences-${timestamp}.db`;
}

function backupDatabase() {
  try {
    ensureBackupDir();

    const dbPath = config.databasePath;
    if (!fs.existsSync(dbPath)) {
      logger.warn("Base de datos no existe, skip backup");
      return false;
    }

    const backupPath = path.join(BACKUP_DIR, getBackupFilename());
    fs.copyFileSync(dbPath, backupPath);
    logger.info(`Backup creado: ${backupPath}`);

    // Limpiar backups antiguos
    cleanOldBackups();

    return true;
  } catch (error) {
    logger.error("Error durante backup de BD", error);
    return false;
  }
}

function cleanOldBackups() {
  try {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith("preferences-") && f.endsWith(".db"))
      .sort()
      .reverse();

    if (files.length > MAX_BACKUPS) {
      const filesToDelete = files.slice(MAX_BACKUPS);
      filesToDelete.forEach((file) => {
        const filePath = path.join(BACKUP_DIR, file);
        fs.unlinkSync(filePath);
        logger.info(`Backup antiguo eliminado: ${file}`);
      });
    }
  } catch (error) {
    logger.error("Error limpiando backups antiguos", error);
  }
}

function scheduleBackups(intervalHours = 24) {
  if (!config.isProduction) {
    logger.debug("Backups automáticos deshabilitados en desarrollo");
    return;
  }

  const intervalMs = intervalHours * 60 * 60 * 1000;

  // Hacer backup inmediatamente
  backupDatabase();

  // Luego programar cada X horas
  setInterval(() => {
    backupDatabase();
  }, intervalMs);

  logger.info(`Backups programados cada ${intervalHours} horas`);
}

function restoreFromBackup(backupFilename) {
  try {
    const backupPath = path.join(BACKUP_DIR, backupFilename);

    if (!fs.existsSync(backupPath)) {
      logger.error(`Backup no encontrado: ${backupFilename}`);
      return false;
    }

    const dbPath = config.databasePath;
    const backupBeforeRestore = `${dbPath}.backup-${Date.now()}`;

    // Guardar copia de seguridad de la actual
    if (fs.existsSync(dbPath)) {
      fs.copyFileSync(dbPath, backupBeforeRestore);
    }

    // Restaurar desde backup
    fs.copyFileSync(backupPath, dbPath);
    logger.info(`Base de datos restaurada desde: ${backupFilename}`);

    return true;
  } catch (error) {
    logger.error("Error restaurando backup", error);
    return false;
  }
}

function listBackups() {
  try {
    ensureBackupDir();

    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith("preferences-") && f.endsWith(".db"))
      .sort()
      .reverse()
      .map((f) => {
        const filePath = path.join(BACKUP_DIR, f);
        const stats = fs.statSync(filePath);
        return {
          filename: f,
          size: stats.size,
          created: stats.birthtime,
        };
      });

    return files;
  } catch (error) {
    logger.error("Error listando backups", error);
    return [];
  }
}

module.exports = {
  backupDatabase,
  scheduleBackups,
  restoreFromBackup,
  listBackups,
  BACKUP_DIR,
};
