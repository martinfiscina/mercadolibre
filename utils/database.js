const { db, close: closeDb } = require("./dbClient");

// ============= FUNCTIONS FOR PREFERENCES =============

function createPreference(data) {
  const {
    id,
    preference_id,
    amount,
    idempotency_key,
    init_point,
    sandbox_init_point,
    user_id,
    metadata,
  } = data;

  const now = new Date().toISOString();

  try {
    const stmt = db.prepare(`
      INSERT INTO preferences 
      (id, preference_id, amount, idempotency_key, init_point, sandbox_init_point, created_at, updated_at, user_id, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      preference_id,
      amount,
      idempotency_key,
      init_point,
      sandbox_init_point,
      now,
      now,
      user_id || null,
      metadata ? JSON.stringify(metadata) : null,
    );

    // Devolver el registro completo recién insertado
    const inserted = getPreferenceById(id);
    return inserted;
  } catch (err) {
    // Si es duplicate key, devolver el existente
    if (err.message.includes("UNIQUE constraint failed")) {
      const existing = getPreferenceByIdempotencyKey(idempotency_key);
      if (existing) {
        // Marcar que proviene de un intento duplicado
        return { ...existing, isDuplicate: true };
      }
    }
    throw err;
  }
}

function getPreferenceById(id) {
  const stmt = db.prepare("SELECT * FROM preferences WHERE id = ?");
  const row = stmt.get(id);
  if (row && row.metadata) {
    row.metadata = JSON.parse(row.metadata);
  }
  return row || null;
}

function getPreferenceByPreferenceId(preference_id) {
  const stmt = db.prepare("SELECT * FROM preferences WHERE preference_id = ?");
  const row = stmt.get(preference_id);
  if (row && row.metadata) {
    row.metadata = JSON.parse(row.metadata);
  }
  return row || null;
}

function getPreferenceByIdempotencyKey(idempotency_key) {
  const stmt = db.prepare(
    "SELECT * FROM preferences WHERE idempotency_key = ?",
  );
  const row = stmt.get(idempotency_key);
  if (row && row.metadata) {
    row.metadata = JSON.parse(row.metadata);
  }
  return row || null;
}

function updatePreferenceStatus(preference_id, status) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE preferences 
    SET status = ?, updated_at = ?
    WHERE preference_id = ?
  `);

  const result = stmt.run(status, now, preference_id);
  return result.changes > 0;
}

function listPreferences(filter = {}) {
  let query = "SELECT * FROM preferences WHERE 1=1";
  const params = [];

  if (filter.status) {
    query += " AND status = ?";
    params.push(filter.status);
  }

  if (filter.user_id) {
    query += " AND user_id = ?";
    params.push(filter.user_id);
  }

  if (filter.limit) {
    query += " LIMIT ? OFFSET ?";
    params.push(filter.limit);
    params.push(filter.offset || 0);
  } else {
    query += " ORDER BY created_at DESC";
  }

  const stmt = db.prepare(query);
  const rows = stmt.all(...params);

  return rows.map((row) => {
    if (row.metadata) {
      row.metadata = JSON.parse(row.metadata);
    }
    return row;
  });
}

// ============= FUNCTIONS FOR PAYMENTS =============

function createPayment(data) {
  const {
    id,
    preference_id,
    payment_id,
    status,
    amount,
    payer_email,
    payment_type,
    webhook_data,
  } = data;

  const now = new Date().toISOString();

  try {
    const stmt = db.prepare(`
      INSERT INTO payments 
      (id, preference_id, payment_id, status, amount, payer_email, payment_type, created_at, updated_at, webhook_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      preference_id,
      payment_id || null,
      status || "pending",
      amount || null,
      payer_email || null,
      payment_type || null,
      now,
      now,
      webhook_data ? JSON.stringify(webhook_data) : null,
    );

    // Devolver el registro completo recién insertado
    const inserted = getPaymentById(id);
    return inserted;
  } catch (err) {
    throw err;
  }
}

function getPaymentById(id) {
  const stmt = db.prepare("SELECT * FROM payments WHERE id = ?");
  const row = stmt.get(id);
  if (row && row.webhook_data) {
    row.webhook_data = JSON.parse(row.webhook_data);
  }
  return row || null;
}

function getPaymentsByPreferenceId(preference_id) {
  const stmt = db.prepare(
    "SELECT * FROM payments WHERE preference_id = ? ORDER BY created_at DESC",
  );
  const rows = stmt.all(preference_id);

  return rows.map((row) => {
    if (row.webhook_data) {
      row.webhook_data = JSON.parse(row.webhook_data);
    }
    return row;
  });
}

function updatePaymentStatus(id, status) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE payments 
    SET status = ?, updated_at = ?
    WHERE id = ?
  `);

  const result = stmt.run(status, now, id);
  return result.changes > 0;
}

function updatePaymentByPaymentId(payment_id, data) {
  const now = new Date().toISOString();
  const updates = [];
  const params = [];

  // Permitir usar una forma simplificada: updatePaymentByPaymentId(id, "status")
  if (typeof data === "string") {
    data = { status: data };
  }

  if (data.status) {
    updates.push("status = ?");
    params.push(data.status);
  }
  if (data.amount) {
    updates.push("amount = ?");
    params.push(data.amount);
  }
  if (data.payer_email) {
    updates.push("payer_email = ?");
    params.push(data.payer_email);
  }
  if (data.payment_type) {
    updates.push("payment_type = ?");
    params.push(data.payment_type);
  }
  if (data.webhook_data) {
    updates.push("webhook_data = ?");
    params.push(JSON.stringify(data.webhook_data));
  }

  if (updates.length === 0) return false;

  updates.push("updated_at = ?");
  params.push(now);
  params.push(payment_id);

  const query = `UPDATE payments SET ${updates.join(", ")} WHERE payment_id = ?`;
  const stmt = db.prepare(query);
  const result = stmt.run(...params);

  return result.changes > 0;
}

// ============= UTILITY FUNCTIONS =============

function close() {
  // Mantener API actual envolviendo el close del cliente
  closeDb();
}

module.exports = {
  db,
  // Preferences
  createPreference,
  getPreferenceById,
  getPreferenceByPreferenceId,
  getPreferenceByIdempotencyKey,
  updatePreferenceStatus,
  listPreferences,
  // Payments
  createPayment,
  getPaymentById,
  getPaymentsByPreferenceId,
  updatePaymentStatus,
  updatePaymentByPaymentId,
  // Utility
  close,
};
