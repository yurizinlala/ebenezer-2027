/**
 * Turso (libSQL) HTTP Pipeline client using built-in fetch (zero dependencies).
 * Works seamlessly on Vercel Serverless, Render, and any Node 22+ host.
 */

function toTursoArg(val) {
  if (val === null || val === undefined) {
    return { type: 'null' };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { type: 'integer', value: String(val) };
    }
    return { type: 'float', value: val };
  }
  return { type: 'text', value: String(val) };
}

function fromTursoCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer') return Number(cell.value);
  if (cell.type === 'float') return Number(cell.value);
  return cell.value ?? '';
}

function normalizeTursoUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (trimmed.startsWith('libsql://')) {
    return 'https://' + trimmed.slice('libsql://'.length);
  }
  return trimmed;
}

function hydrateRow(row) {
  if (!row) return null;
  let answers = {};
  try {
    answers = JSON.parse(row.answers_json);
  } catch {
    answers = {};
  }
  return {
    id: Number(row.id),
    createdAt: row.created_at,
    fullName: row.full_name,
    age: row.age || '',
    churchTenure: row.church_tenure || '',
    currentRole: row.current_role || '',
    roleTenure: row.role_tenure || '',
    answers,
    pastoralStatus: row.pastoral_status || 'novo',
    pastoralNotes: row.pastoral_notes || ''
  };
}

function createTursoDatabase({ url, authToken, fetchImpl = globalThis.fetch }) {
  const baseUrl = normalizeTursoUrl(url);
  if (!baseUrl || !authToken) {
    throw new Error('TURSO_DATABASE_URL e TURSO_AUTH_TOKEN são obrigatórios.');
  }

  let schemaReadyPromise = null;

  async function pipeline(statements) {
    const requests = statements.map((stmt) => ({
      type: 'execute',
      stmt: {
        sql: stmt.sql,
        args: (stmt.args || []).map(toTursoArg)
      }
    }));
    requests.push({ type: 'close' });

    const res = await fetchImpl(`${baseUrl}/v2/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ requests })
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Turso HTTP ${res.status}: ${text.slice(0, 200)}`);
    }

    const body = await res.json();
    const results = body.results || [];
    return statements.map((_, idx) => {
      const item = results[idx];
      if (!item || item.type === 'error') {
        const msg = item && item.error ? item.error.message : 'Erro desconhecido no Turso';
        throw new Error(msg);
      }
      const execResult = item.response && item.response.result ? item.response.result : {};
      const cols = (execResult.cols || []).map((c) => c.name);
      const rows = (execResult.rows || []).map((cells) => {
        const obj = {};
        cols.forEach((colName, cIdx) => {
          obj[colName] = fromTursoCell(cells[cIdx]);
        });
        return obj;
      });
      return {
        rows,
        affectedRowCount: Number(execResult.affected_row_count || 0),
        lastInsertRowid:
          execResult.last_insert_rowid !== null && execResult.last_insert_rowid !== undefined
            ? Number(execResult.last_insert_rowid)
            : null
      };
    });
  }

  async function ensureSchema() {
    if (!schemaReadyPromise) {
      schemaReadyPromise = pipeline([
        {
          sql: `CREATE TABLE IF NOT EXISTS submissions (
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
          )`
        },
        {
          sql: `CREATE INDEX IF NOT EXISTS idx_submissions_created_at
            ON submissions (created_at DESC)`
        }
      ]).catch((err) => {
        schemaReadyPromise = null;
        throw err;
      });
    }
    return schemaReadyPromise;
  }

  return {
    async createSubmission(payload) {
      await ensureSchema();
      const [res] = await pipeline([
        {
          sql: `INSERT INTO submissions (
            full_name, age, church_tenure, current_role, role_tenure, answers_json
          ) VALUES (?, ?, ?, ?, ?, ?)
          RETURNING id, created_at`,
          args: [
            String(payload.fullName || '').trim(),
            String(payload.age || '').trim(),
            String(payload.churchTenure || '').trim(),
            String(payload.currentRole || '').trim(),
            String(payload.roleTenure || '').trim(),
            JSON.stringify(payload.answers || {})
          ]
        }
      ]);
      const row = res.rows[0] || {};
      return {
        id: row.id ?? res.lastInsertRowid,
        created_at: row.created_at || new Date().toISOString()
      };
    },

    async listSubmissions() {
      await ensureSchema();
      const [res] = await pipeline([
        {
          sql: `SELECT
            id, created_at, full_name, age, church_tenure, current_role,
            role_tenure, answers_json, pastoral_status, pastoral_notes
          FROM submissions
          ORDER BY id DESC`
        }
      ]);
      return res.rows.map(hydrateRow);
    },

    async getSubmission(id) {
      await ensureSchema();
      const [res] = await pipeline([
        {
          sql: `SELECT
            id, created_at, full_name, age, church_tenure, current_role,
            role_tenure, answers_json, pastoral_status, pastoral_notes
          FROM submissions
          WHERE id = ?`,
          args: [Number(id)]
        }
      ]);
      return hydrateRow(res.rows[0]);
    },

    async updatePastoralReview(id, { pastoralStatus, pastoralNotes }) {
      await ensureSchema();
      const existing = await this.getSubmission(id);
      if (!existing) return null;

      const allowedStatuses = new Set([
        'novo',
        'conversa_pendente',
        'conversa_realizada',
        'definido_2027'
      ]);
      const nextStatus = allowedStatuses.has(pastoralStatus)
        ? pastoralStatus
        : existing.pastoralStatus;
      const nextNotes =
        typeof pastoralNotes === 'string'
          ? pastoralNotes.slice(0, 4000)
          : existing.pastoralNotes;

      await pipeline([
        {
          sql: `UPDATE submissions
            SET pastoral_status = ?, pastoral_notes = ?
            WHERE id = ?`,
          args: [nextStatus, nextNotes, Number(id)]
        }
      ]);
      return this.getSubmission(id);
    },

    async deleteSubmission(id) {
      await ensureSchema();
      const [res] = await pipeline([
        {
          sql: 'DELETE FROM submissions WHERE id = ?',
          args: [Number(id)]
        }
      ]);
      return res.affectedRowCount > 0;
    },

    close() {
      // Stateless HTTP client, nothing to close
    }
  };
}

module.exports = { createTursoDatabase, normalizeTursoUrl };
