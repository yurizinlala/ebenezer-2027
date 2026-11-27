const fs = require('node:fs');
const path = require('node:path');
const { createTursoDatabase } = require('./db-turso');

/**
 * Opens local SQLite via Node's built-in node:sqlite, or connects to Turso
 * automatically when TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set.
 */
function createLocalSqliteDatabase(dbPath) {
  const { DatabaseSync } = require('node:sqlite');

  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      full_name TEXT NOT NULL,
      age TEXT DEFAULT '',
      church_tenure TEXT DEFAULT '',
      current_role TEXT DEFAULT '',
      role_tenure TEXT DEFAULT '',
      answers_json TEXT NOT NULL,
      pastoral_status TEXT NOT NULL DEFAULT 'novo',
      pastoral_notes TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_submissions_created_at
      ON submissions (created_at DESC);
  `);

  const insertStmt = db.prepare(`
    INSERT INTO submissions (
      full_name,
      age,
      church_tenure,
      current_role,
      role_tenure,
      answers_json
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const listStmt = db.prepare(`
    SELECT
      id,
      created_at,
      full_name,
      age,
      church_tenure,
      current_role,
      role_tenure,
      answers_json,
      pastoral_status,
      pastoral_notes
    FROM submissions
    ORDER BY id DESC
  `);

  const getByIdStmt = db.prepare(`
    SELECT
      id,
      created_at,
      full_name,
      age,
      church_tenure,
      current_role,
      role_tenure,
      answers_json,
      pastoral_status,
      pastoral_notes
    FROM submissions
    WHERE id = ?
  `);

  const updatePastoralStmt = db.prepare(`
    UPDATE submissions
    SET pastoral_status = ?, pastoral_notes = ?
    WHERE id = ?
  `);

  const deleteStmt = db.prepare(`
    DELETE FROM submissions WHERE id = ?
  `);

  function hydrateRow(row) {
    if (!row) return null;
    let answers = {};
    try {
      answers = JSON.parse(row.answers_json);
    } catch {
      answers = {};
    }
    return {
      id: row.id,
      createdAt: row.created_at,
      fullName: row.full_name,
      age: row.age,
      churchTenure: row.church_tenure,
      currentRole: row.current_role,
      roleTenure: row.role_tenure,
      answers,
      pastoralStatus: row.pastoral_status,
      pastoralNotes: row.pastoral_notes
    };
  }

  return {
    async createSubmission(payload) {
      const fullName = String(payload.fullName || '').trim();
      const age = String(payload.age || '').trim();
      const churchTenure = String(payload.churchTenure || '').trim();
      const currentRole = String(payload.currentRole || '').trim();
      const roleTenure = String(payload.roleTenure || '').trim();
      const answersJson = JSON.stringify(payload.answers || {});

      const result = insertStmt.run(
        fullName,
        age,
        churchTenure,
        currentRole,
        roleTenure,
        answersJson
      );
      return getByIdStmt.get(result.lastInsertRowid);
    },

    async listSubmissions() {
      return listStmt.all().map(hydrateRow);
    },

    async getSubmission(id) {
      return hydrateRow(getByIdStmt.get(id));
    },

    async updatePastoralReview(id, { pastoralStatus, pastoralNotes }) {
      const existing = getByIdStmt.get(id);
      if (!existing) return null;
      const allowedStatuses = new Set([
        'novo',
        'conversa_pendente',
        'conversa_realizada',
        'definido_2027'
      ]);
      const nextStatus = allowedStatuses.has(pastoralStatus)
        ? pastoralStatus
        : existing.pastoral_status;
      const nextNotes =
        typeof pastoralNotes === 'string'
          ? pastoralNotes.slice(0, 4000)
          : existing.pastoral_notes;
      updatePastoralStmt.run(nextStatus, nextNotes, id);
      return hydrateRow(getByIdStmt.get(id));
    },

    async deleteSubmission(id) {
      const result = deleteStmt.run(id);
      return result.changes > 0;
    },

    close() {
      db.close();
    }
  };
}

function createDatabase(dbPath) {
  if (
    dbPath !== ':memory:' &&
    process.env.TURSO_DATABASE_URL &&
    process.env.TURSO_AUTH_TOKEN
  ) {
    return createTursoDatabase({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN
    });
  }
  return createLocalSqliteDatabase(dbPath);
}

module.exports = { createDatabase, createLocalSqliteDatabase };
