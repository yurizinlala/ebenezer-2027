const { createTursoDatabase } = require('../src/db-turso');

// Validate required env vars early so errors are clear in Vercel logs
const TURSO_URL = process.env.TURSO_DATABASE_URL;
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN;
const PASTOR_PIN = process.env.PASTOR_PIN || '2027';
const SESSION_SECRET = process.env.SESSION_SECRET || '';

if (!TURSO_URL || !TURSO_TOKEN) {
  console.error(
    '[Ebenezer] ERRO: TURSO_DATABASE_URL e TURSO_AUTH_TOKEN são obrigatórios nas variáveis de ambiente da Vercel.'
  );
}

// ── Shared state (cached across warm invocations in the same container) ──────
let db = null;
const failedAttempts = new Map();

const crypto = require('node:crypto');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const sessionSecretBuf = Buffer.from(
  SESSION_SECRET ||
    crypto
      .createHash('sha256')
      .update(`ebenezer-2027-session:${PASTOR_PIN}`)
      .digest('hex')
);

function getDb() {
  if (!db) {
    db = createTursoDatabase({ url: TURSO_URL, authToken: TURSO_TOKEN });
  }
  return db;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function sanitizeText(value, maxLen = 3000) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeList(value, maxItems = 30, maxLen = 200) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => sanitizeText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeSubmissionPayload(body) {
  if (!body || typeof body !== 'object') return { error: 'Dados inválidos.' };
  const fullName = sanitizeText(body.fullName, 150);
  if (fullName.length < 2) return { error: 'Por favor, informe seu nome completo.' };
  const rawAnswers = body.answers && typeof body.answers === 'object' ? body.answers : {};
  const answers = {
    q1_chamado_area: sanitizeText(rawAnswers.q1_chamado_area, 200),
    q1_chamado_outra: sanitizeText(rawAnswers.q1_chamado_outra, 200),
    q2_chamado_motivo: sanitizeText(rawAnswers.q2_chamado_motivo, 3000),
    q3_chamado_quando: sanitizeText(rawAnswers.q3_chamado_quando, 200),
    q4_confirmacao_pastoral: sanitizeText(rawAnswers.q4_confirmacao_pastoral, 200),
    q4_confirmacao_detalhes: sanitizeText(rawAnswers.q4_confirmacao_detalhes, 2000),
    q5_dons: sanitizeList(rawAnswers.q5_dons),
    q5_dons_outra: sanitizeText(rawAnswers.q5_dons_outra, 200),
    q6_habilidade_mais_desenvolvida: sanitizeText(rawAnswers.q6_habilidade_mais_desenvolvida, 3000),
    q7_atividade_melhor_contribui: sanitizeText(rawAnswers.q7_atividade_melhor_contribui, 3000),
    q8_departamentos_anteriores: sanitizeList(rawAnswers.q8_departamentos_anteriores),
    q8_departamentos_outros: sanitizeText(rawAnswers.q8_departamentos_outros, 200),
    q9_avaliacao_funcao_atual: sanitizeText(rawAnswers.q9_avaliacao_funcao_atual, 200),
    q10_dificuldades_ministerio: sanitizeText(rawAnswers.q10_dificuldades_ministerio, 3000),
    q11_permanecer_ou_mudar: sanitizeText(rawAnswers.q11_permanecer_ou_mudar, 200),
    q12_disposto_outra_area: sanitizeText(rawAnswers.q12_disposto_outra_area, 200),
    q13_interesse_treinamento: sanitizeText(rawAnswers.q13_interesse_treinamento, 200),
    q14_disponibilidade: sanitizeText(rawAnswers.q14_disponibilidade, 200),
    q15_significado_servir: sanitizeText(rawAnswers.q15_significado_servir, 3000),
    q16_caracteristicas_obreiro: sanitizeList(rawAnswers.q16_caracteristicas_obreiro),
    q17_melhorar_organizacao: sanitizeText(rawAnswers.q17_melhorar_organizacao, 3000),
    q18_area_sem_oportunidade: sanitizeText(rawAnswers.q18_area_sem_oportunidade, 3000),
    q19_questao_pessoal_2027: sanitizeText(rawAnswers.q19_questao_pessoal_2027, 3000),
    q20_mensagem_lideranca: sanitizeText(rawAnswers.q20_mensagem_lideranca, 3000)
  };
  return {
    data: {
      fullName,
      age: sanitizeText(body.age, 30),
      churchTenure: sanitizeText(body.churchTenure, 100),
      currentRole: sanitizeText(body.currentRole, 150),
      roleTenure: sanitizeText(body.roleTenure, 100),
      answers
    }
  };
}

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 256 * 1024) { reject(new Error('PAYLOAD_TOO_LARGE')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch { reject(new Error('INVALID_JSON')); }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const cookies = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    cookies[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return cookies;
}

function signToken(issuedAt) {
  return `${issuedAt}.${crypto.createHmac('sha256', sessionSecretBuf).update(String(issuedAt)).digest('hex')}`;
}

function verifySession(req) {
  const token = parseCookies(req).ebenezer_pastor;
  if (!token || !token.includes('.')) return false;
  const issuedAt = Number(token.split('.')[0]);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > SESSION_TTL_MS) return false;
  const expected = signToken(issuedAt);
  const a = Buffer.from(token), b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyPin(input) {
  const a = Buffer.from(String(input || '')), b = Buffer.from(String(PASTOR_PIN));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function csvEscape(value) {
  const str = String(value ?? '').replace(/\r?\n/g, ' | ');
  return /[",;\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function buildCsv(submissions) {
  const headers = [
    'ID','Data/Hora','Nome Completo','Idade','Tempo na IPTDEM','Função Atual','Tempo na Função',
    '1. Área de Chamado','1b. Outra Área','2. Motivo do Chamado','3. Quando Percebeu',
    '4. Confirmação Pastoral','4b. Detalhes Confirmação','5. Dons e Habilidades','5b. Outro Dom',
    '6. Habilidade Mais Desenvolvida','7. Onde Contribui Melhor','8. Departamentos Anteriores',
    '8b. Outros Departamentos','9. Avaliação na Função Atual','10. Dificuldades no Ministério',
    '11. Permanecer ou Mudar','12. Disposto a Outra Área','13. Interesse em Treinamentos',
    '14. Disponibilidade','15. Significado de Servir a Deus','16. Características Indispensáveis',
    '17. O Que Melhorar na Organização','18. Área Sem Oportunidade','19. Questão Pessoal (Discrição)',
    '20. Mensagem à Liderança','Status Pastoral','Anotações Pastorais'
  ];
  const rows = submissions.map((s) => {
    const a = s.answers || {};
    return [
      s.id, s.createdAt, s.fullName, s.age, s.churchTenure, s.currentRole, s.roleTenure,
      a.q1_chamado_area, a.q1_chamado_outra, a.q2_chamado_motivo, a.q3_chamado_quando,
      a.q4_confirmacao_pastoral, a.q4_confirmacao_detalhes,
      (a.q5_dons || []).join('; '), a.q5_dons_outra,
      a.q6_habilidade_mais_desenvolvida, a.q7_atividade_melhor_contribui,
      (a.q8_departamentos_anteriores || []).join('; '), a.q8_departamentos_outros,
      a.q9_avaliacao_funcao_atual, a.q10_dificuldades_ministerio,
      a.q11_permanecer_ou_mudar, a.q12_disposto_outra_area,
      a.q13_interesse_treinamento, a.q14_disponibilidade,
      a.q15_significado_servir, (a.q16_caracteristicas_obreiro || []).join('; '),
      a.q17_melhorar_organizacao, a.q18_area_sem_oportunidade,
      a.q19_questao_pessoal_2027, a.q20_mensagem_lideranca,
      s.pastoralStatus, s.pastoralNotes
    ].map(csvEscape).join(';');
  });
  return '\uFEFF' + [headers.map(csvEscape).join(';'), ...rows].join('\r\n');
}

// ── Main handler (Vercel serverless) ─────────────────────────────────────────
module.exports = async function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  // Check env vars on every cold start
  if (!TURSO_URL || !TURSO_TOKEN) {
    sendJson(res, 500, {
      error: 'Configuração incompleta: TURSO_DATABASE_URL e TURSO_AUTH_TOKEN não estão definidos nas variáveis de ambiente da Vercel.'
    });
    return;
  }

  try {
    // Health check
    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, project: 'Projeto Ebenezer 2027' });
      return;
    }

    // Submit worker form
    if (req.method === 'POST' && pathname === '/api/submissions') {
      const body = await readJsonBody(req);
      const sanitized = sanitizeSubmissionPayload(body);
      if (sanitized.error) { sendJson(res, 400, { error: sanitized.error }); return; }
      const created = await getDb().createSubmission(sanitized.data);
      sendJson(res, 201, { ok: true, id: created.id, createdAt: created.created_at });
      return;
    }

    // Pastor login
    if (req.method === 'POST' && pathname === '/api/pastor/login') {
      const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
      const attempts = failedAttempts.get(ip) || { count: 0, lockedUntil: 0 };
      if (attempts.lockedUntil > Date.now()) {
        sendJson(res, 429, { error: 'Muitas tentativas incorretas. Aguarde e tente novamente.' });
        return;
      }
      const body = await readJsonBody(req);
      if (!verifyPin(body && body.pin)) {
        const nextCount = attempts.count + 1;
        failedAttempts.set(ip, { count: nextCount, lockedUntil: nextCount >= 5 ? Date.now() + 30000 : 0 });
        sendJson(res, 401, { error: 'Senha pastoral incorreta.' }); return;
      }
      failedAttempts.delete(ip);
      const token = signToken(Date.now());
      sendJson(res, 200, { ok: true }, {
        'Set-Cookie': `ebenezer_pastor=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; Secure`
      });
      return;
    }

    // Pastor logout
    if (req.method === 'POST' && pathname === '/api/pastor/logout') {
      sendJson(res, 200, { ok: true }, {
        'Set-Cookie': 'ebenezer_pastor=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'
      });
      return;
    }

    // Session check
    if (req.method === 'GET' && pathname === '/api/pastor/session') {
      sendJson(res, 200, { authenticated: verifySession(req) });
      return;
    }

    // Protected pastoral routes
    if (pathname.startsWith('/api/pastor/')) {
      if (!verifySession(req)) { sendJson(res, 401, { error: 'Acesso restrito à liderança pastoral.' }); return; }

      if (req.method === 'GET' && pathname === '/api/pastor/submissions') {
        const submissions = await getDb().listSubmissions();
        sendJson(res, 200, { submissions });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/pastor/export.csv') {
        const submissions = await getDb().listSubmissions();
        const csv = buildCsv(submissions);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="ebenezer-2027-obreiros.csv"',
          'Cache-Control': 'no-store'
        });
        res.end(csv);
        return;
      }

      const reviewMatch = pathname.match(/^\/api\/pastor\/submissions\/(\d+)$/);
      if (reviewMatch && req.method === 'PATCH') {
        const id = Number(reviewMatch[1]);
        const body = await readJsonBody(req);
        const updated = await getDb().updatePastoralReview(id, { pastoralStatus: body.pastoralStatus, pastoralNotes: body.pastoralNotes });
        if (!updated) { sendJson(res, 404, { error: 'Registro não encontrado.' }); return; }
        sendJson(res, 200, { submission: updated });
        return;
      }
      if (reviewMatch && req.method === 'DELETE') {
        const id = Number(reviewMatch[1]);
        const removed = await getDb().deleteSubmission(id);
        if (!removed) { sendJson(res, 404, { error: 'Registro não encontrado.' }); return; }
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    sendJson(res, 404, { error: 'Rota não encontrada.' });
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') { sendJson(res, 413, { error: 'Texto muito longo.' }); return; }
    if (err.message === 'INVALID_JSON') { sendJson(res, 400, { error: 'Formato inválido.' }); return; }
    console.error('[Ebenezer] Erro interno:', err);
    sendJson(res, 500, { error: 'Erro interno. Tente novamente.' });
  }
};
