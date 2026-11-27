'use strict';

// ── Vercel Serverless Handler para Projeto Ebenezer 2027 (IPTDEM) ─────────────
// Todos os requires ficam DENTRO do handler (lazy) para que erros de import
// apareçam como respostas JSON e não como FUNCTION_INVOCATION_FAILED cego.

let _db = null;
let _crypto = null;
let _sessionSecretBuf = null;
const failedAttempts = new Map();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getCrypto() {
  if (!_crypto) _crypto = require('node:crypto');
  return _crypto;
}

function getSessionSecret() {
  if (!_sessionSecretBuf) {
    const crypto = getCrypto();
    const pin = process.env.PASTOR_PIN || '2027';
    const secret = process.env.SESSION_SECRET ||
      crypto.createHash('sha256').update('ebenezer-2027-session:' + pin).digest('hex');
    _sessionSecretBuf = Buffer.from(secret);
  }
  return _sessionSecretBuf;
}

function getDb() {
  if (!_db) {
    const { createTursoDatabase } = require('../src/db-turso.js');
    _db = createTursoDatabase({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN
    });
  }
  return _db;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen || 3000);
}

function sanitizeList(value, maxItems, maxLen) {
  if (!Array.isArray(value)) return [];
  return value.map(function(item) { return sanitizeText(item, maxLen || 200); })
    .filter(Boolean).slice(0, maxItems || 30);
}

function sanitizePayload(body) {
  if (!body || typeof body !== 'object') return { error: 'Dados inválidos.' };
  var fullName = sanitizeText(body.fullName, 150);
  if (fullName.length < 2) return { error: 'Por favor, informe seu nome completo.' };
  var r = body.answers && typeof body.answers === 'object' ? body.answers : {};
  return {
    data: {
      fullName: fullName,
      age: sanitizeText(body.age, 30),
      churchTenure: sanitizeText(body.churchTenure, 100),
      currentRole: sanitizeText(body.currentRole, 150),
      roleTenure: sanitizeText(body.roleTenure, 100),
      answers: {
        q1_chamado_area: sanitizeText(r.q1_chamado_area, 200),
        q1_chamado_outra: sanitizeText(r.q1_chamado_outra, 200),
        q2_chamado_motivo: sanitizeText(r.q2_chamado_motivo, 3000),
        q3_chamado_quando: sanitizeText(r.q3_chamado_quando, 200),
        q4_confirmacao_pastoral: sanitizeText(r.q4_confirmacao_pastoral, 200),
        q4_confirmacao_detalhes: sanitizeText(r.q4_confirmacao_detalhes, 2000),
        q5_dons: sanitizeList(r.q5_dons),
        q5_dons_outra: sanitizeText(r.q5_dons_outra, 200),
        q6_habilidade_mais_desenvolvida: sanitizeText(r.q6_habilidade_mais_desenvolvida, 3000),
        q7_atividade_melhor_contribui: sanitizeText(r.q7_atividade_melhor_contribui, 3000),
        q8_departamentos_anteriores: sanitizeList(r.q8_departamentos_anteriores),
        q8_departamentos_outros: sanitizeText(r.q8_departamentos_outros, 200),
        q9_avaliacao_funcao_atual: sanitizeText(r.q9_avaliacao_funcao_atual, 200),
        q10_dificuldades_ministerio: sanitizeText(r.q10_dificuldades_ministerio, 3000),
        q11_permanecer_ou_mudar: sanitizeText(r.q11_permanecer_ou_mudar, 200),
        q12_disposto_outra_area: sanitizeText(r.q12_disposto_outra_area, 200),
        q13_interesse_treinamento: sanitizeText(r.q13_interesse_treinamento, 200),
        q14_disponibilidade: sanitizeText(r.q14_disponibilidade, 200),
        q15_significado_servir: sanitizeText(r.q15_significado_servir, 3000),
        q16_caracteristicas_obreiro: sanitizeList(r.q16_caracteristicas_obreiro),
        q17_melhorar_organizacao: sanitizeText(r.q17_melhorar_organizacao, 3000),
        q18_area_sem_oportunidade: sanitizeText(r.q18_area_sem_oportunidade, 3000),
        q19_questao_pessoal_2027: sanitizeText(r.q19_questao_pessoal_2027, 3000),
        q20_mensagem_lideranca: sanitizeText(r.q20_mensagem_lideranca, 3000)
      }
    }
  };
}

function sendJson(res, status, body, extra) {
  var headers = Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extra || {});
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise(function(resolve, reject) {
    var size = 0;
    var chunks = [];
    req.on('data', function(chunk) {
      size += chunk.length;
      if (size > 256 * 1024) { reject(new Error('PAYLOAD_TOO_LARGE')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', function() {
      try {
        var raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch(e) { reject(new Error('INVALID_JSON')); }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  var cookies = {};
  (req.headers.cookie || '').split(';').forEach(function(part) {
    var idx = part.indexOf('=');
    if (idx === -1) return;
    cookies[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return cookies;
}

function signToken(issuedAt) {
  var crypto = getCrypto();
  return issuedAt + '.' + crypto.createHmac('sha256', getSessionSecret()).update(String(issuedAt)).digest('hex');
}

function verifySession(req) {
  var crypto = getCrypto();
  var token = parseCookies(req).ebenezer_pastor;
  if (!token || token.indexOf('.') === -1) return false;
  var issuedAt = Number(token.split('.')[0]);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > SESSION_TTL_MS) return false;
  var expected = signToken(issuedAt);
  var a = Buffer.from(token), b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyPin(input) {
  var crypto = getCrypto();
  var pin = process.env.PASTOR_PIN || '2027';
  var a = Buffer.from(String(input || '')), b = Buffer.from(String(pin));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function csvEscape(value) {
  var str = String(value == null ? '' : value).replace(/\r?\n/g, ' | ');
  return /[",;\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
}

function buildCsv(submissions) {
  var headers = ['ID','Data/Hora','Nome Completo','Idade','Tempo na IPTDEM','Função Atual','Tempo na Função',
    '1. Área de Chamado','1b. Outra Área','2. Motivo do Chamado','3. Quando Percebeu',
    '4. Confirmação Pastoral','4b. Detalhes Confirmação','5. Dons e Habilidades','5b. Outro Dom',
    '6. Habilidade Mais Desenvolvida','7. Onde Contribui Melhor','8. Departamentos Anteriores',
    '8b. Outros Departamentos','9. Avaliação na Função Atual','10. Dificuldades no Ministério',
    '11. Permanecer ou Mudar','12. Disposto a Outra Área','13. Interesse em Treinamentos',
    '14. Disponibilidade','15. Significado de Servir a Deus','16. Características Indispensáveis',
    '17. O Que Melhorar na Organização','18. Área Sem Oportunidade','19. Questão Pessoal (Discrição)',
    '20. Mensagem à Liderança','Status Pastoral','Anotações Pastorais'];
  var rows = submissions.map(function(s) {
    var a = s.answers || {};
    return [
      s.id, s.createdAt, s.fullName, s.age, s.churchTenure, s.currentRole, s.roleTenure,
      a.q1_chamado_area, a.q1_chamado_outra, a.q2_chamado_motivo, a.q3_chamado_quando,
      a.q4_confirmacao_pastoral, a.q4_confirmacao_detalhes,
      (a.q5_dons || []).join('; '), a.q5_dons_outra,
      a.q6_habilidade_mais_desenvolvida, a.q7_atividade_melhor_contribui,
      (a.q8_departamentos_anteriores || []).join('; '), a.q8_departamentos_outros,
      a.q9_avaliacao_funcao_atual, a.q10_dificuldades_ministerio,
      a.q11_permanecer_ou_mudar, a.q12_disposto_outra_area,
      a.q13_interesse_treinamento, a.q14_disponibilidade, a.q15_significado_servir,
      (a.q16_caracteristicas_obreiro || []).join('; '),
      a.q17_melhorar_organizacao, a.q18_area_sem_oportunidade,
      a.q19_questao_pessoal_2027, a.q20_mensagem_lideranca,
      s.pastoralStatus, s.pastoralNotes
    ].map(csvEscape).join(';');
  });
  return '\uFEFF' + [headers.map(csvEscape).join(';')].concat(rows).join('\r\n');
}

// ── Main handler ──────────────────────────────────────────────────────────────
module.exports = async function handler(req, res) {
  var pathname;
  try {
    var parsedUrl = new URL(req.url, 'https://x');
    var qPath = parsedUrl.searchParams.get('path');
    pathname = qPath ? '/api/' + qPath.replace(/^\/+/, '') : parsedUrl.pathname;
  } catch(e) {
    pathname = req.url || '/';
  }

  try {
    // Diagnóstico — sem dependências
    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        project: 'Projeto Ebenezer 2027',
        node: process.version,
        turso_url_set: Boolean(process.env.TURSO_DATABASE_URL),
        turso_token_set: Boolean(process.env.TURSO_AUTH_TOKEN),
        pastor_pin_set: Boolean(process.env.PASTOR_PIN)
      });
      return;
    }

    // Verifica configuração antes de qualquer rota que usa banco
    if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
      sendJson(res, 503, {
        error: 'Configuração incompleta. TURSO_DATABASE_URL e TURSO_AUTH_TOKEN precisam estar definidos nas variáveis de ambiente da Vercel.',
        hint: 'Vá em Vercel → Settings → Environment Variables e adicione as credenciais do Turso.'
      });
      return;
    }

    // ── Rotas públicas ────────────────────────────────────────────────────────
    if (req.method === 'POST' && pathname === '/api/submissions') {
      var body = await readJsonBody(req);
      var sanitized = sanitizePayload(body);
      if (sanitized.error) { sendJson(res, 400, { error: sanitized.error }); return; }
      var created = await getDb().createSubmission(sanitized.data);
      sendJson(res, 201, { ok: true, id: created.id, createdAt: created.created_at });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/pastor/session') {
      sendJson(res, 200, { authenticated: verifySession(req) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/pastor/login') {
      var ip = req.headers['x-forwarded-for'] || 'unknown';
      var attempts = failedAttempts.get(ip) || { count: 0, lockedUntil: 0 };
      if (attempts.lockedUntil > Date.now()) {
        sendJson(res, 429, { error: 'Muitas tentativas. Aguarde e tente novamente.' });
        return;
      }
      var loginBody = await readJsonBody(req);
      if (!verifyPin(loginBody && loginBody.pin)) {
        var nextCount = attempts.count + 1;
        failedAttempts.set(ip, { count: nextCount, lockedUntil: nextCount >= 5 ? Date.now() + 30000 : 0 });
        sendJson(res, 401, { error: 'Senha pastoral incorreta.' });
        return;
      }
      failedAttempts.delete(ip);
      var token = signToken(Date.now());
      sendJson(res, 200, { ok: true }, {
        'Set-Cookie': 'ebenezer_pastor=' + encodeURIComponent(token) + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + Math.floor(SESSION_TTL_MS / 1000) + '; Secure'
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/pastor/logout') {
      sendJson(res, 200, { ok: true }, {
        'Set-Cookie': 'ebenezer_pastor=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'
      });
      return;
    }

    // ── Rotas protegidas ──────────────────────────────────────────────────────
    if (pathname.startsWith('/api/pastor/')) {
      if (!verifySession(req)) {
        sendJson(res, 401, { error: 'Acesso restrito à liderança pastoral.' });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/pastor/submissions') {
        var submissions = await getDb().listSubmissions();
        sendJson(res, 200, { submissions: submissions });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/pastor/export.csv') {
        var csvSubmissions = await getDb().listSubmissions();
        var csv = buildCsv(csvSubmissions);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="ebenezer-2027-obreiros.csv"',
          'Cache-Control': 'no-store'
        });
        res.end(csv);
        return;
      }

      var reviewMatch = pathname.match(/^\/api\/pastor\/submissions\/(\d+)$/);
      if (reviewMatch) {
        var id = Number(reviewMatch[1]);
        if (req.method === 'PATCH') {
          var patchBody = await readJsonBody(req);
          var updated = await getDb().updatePastoralReview(id, { pastoralStatus: patchBody.pastoralStatus, pastoralNotes: patchBody.pastoralNotes });
          if (!updated) { sendJson(res, 404, { error: 'Registro não encontrado.' }); return; }
          sendJson(res, 200, { submission: updated });
          return;
        }
        if (req.method === 'DELETE') {
          var removed = await getDb().deleteSubmission(id);
          if (!removed) { sendJson(res, 404, { error: 'Registro não encontrado.' }); return; }
          sendJson(res, 200, { ok: true });
          return;
        }
      }
    }

    sendJson(res, 404, { error: 'Rota não encontrada.', path: pathname });
  } catch (err) {
    console.error('[Ebenezer] Erro:', err && err.message, err && err.stack);
    if (err && err.message === 'PAYLOAD_TOO_LARGE') { sendJson(res, 413, { error: 'Texto muito longo.' }); return; }
    if (err && err.message === 'INVALID_JSON') { sendJson(res, 400, { error: 'Formato inválido.' }); return; }
    sendJson(res, 500, { error: 'Erro interno.', detail: err && err.message });
  }
};
