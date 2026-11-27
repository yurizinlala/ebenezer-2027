const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createDatabase } = require('./db');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const MAX_BODY_BYTES = 256 * 1024;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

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
  if (!body || typeof body !== 'object') {
    return { error: 'Dados inválidos.' };
  }

  const fullName = sanitizeText(body.fullName, 150);
  if (fullName.length < 2) {
    return { error: 'Por favor, informe seu nome completo.' };
  }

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

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function csvEscape(value) {
  const str = String(value ?? '').replace(/\r?\n/g, ' | ');
  if (/[",;\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(submissions) {
  const headers = [
    'ID',
    'Data/Hora',
    'Nome Completo',
    'Idade',
    'Tempo na IPTDEM',
    'Função Atual',
    'Tempo na Função',
    '1. Área de Chamado',
    '1b. Outra Área',
    '2. Motivo do Chamado',
    '3. Quando Percebeu',
    '4. Confirmação Pastoral',
    '4b. Detalhes Confirmação',
    '5. Dons e Habilidades',
    '5b. Outro Dom',
    '6. Habilidade Mais Desenvolvida',
    '7. Onde Contribui Melhor',
    '8. Departamentos Anteriores',
    '8b. Outros Departamentos',
    '9. Avaliação na Função Atual',
    '10. Dificuldades no Ministério',
    '11. Permanecer ou Mudar',
    '12. Disposto a Outra Área',
    '13. Interesse em Treinamentos',
    '14. Disponibilidade',
    '15. Significado de Servir a Deus',
    '16. Características Indispensáveis',
    '17. O Que Melhorar na Organização',
    '18. Área Sem Oportunidade',
    '19. Questão Pessoal (Discrição)',
    '20. Mensagem à Liderança',
    'Status Pastoral',
    'Anotações Pastorais'
  ];

  const rows = submissions.map((s) => {
    const a = s.answers || {};
    return [
      s.id,
      s.createdAt,
      s.fullName,
      s.age,
      s.churchTenure,
      s.currentRole,
      s.roleTenure,
      a.q1_chamado_area,
      a.q1_chamado_outra,
      a.q2_chamado_motivo,
      a.q3_chamado_quando,
      a.q4_confirmacao_pastoral,
      a.q4_confirmacao_detalhes,
      (a.q5_dons || []).join('; '),
      a.q5_dons_outra,
      a.q6_habilidade_mais_desenvolvida,
      a.q7_atividade_melhor_contribui,
      (a.q8_departamentos_anteriores || []).join('; '),
      a.q8_departamentos_outros,
      a.q9_avaliacao_funcao_atual,
      a.q10_dificuldades_ministerio,
      a.q11_permanecer_ou_mudar,
      a.q12_disposto_outra_area,
      a.q13_interesse_treinamento,
      a.q14_disponibilidade,
      a.q15_significado_servir,
      (a.q16_caracteristicas_obreiro || []).join('; '),
      a.q17_melhorar_organizacao,
      a.q18_area_sem_oportunidade,
      a.q19_questao_pessoal_2027,
      a.q20_mensagem_lideranca,
      s.pastoralStatus,
      s.pastoralNotes
    ].map(csvEscape).join(';');
  });

  // UTF-8 BOM + semicolon delimiter for seamless Excel opening in Portuguese Windows
  return '\uFEFF' + [headers.map(csvEscape).join(';'), ...rows].join('\r\n');
}

function createRequestHandler({
  dbPath = path.join(__dirname, '..', 'data', 'ebenezer.db'),
  publicDir = path.join(__dirname, '..', 'public'),
  pastorPin = process.env.PASTOR_PIN || '2027'
} = {}) {
  const db = createDatabase(dbPath);
  const sessionSecret = Buffer.from(
    process.env.SESSION_SECRET ||
      crypto
        .createHash('sha256')
        .update(`ebenezer-2027-session:${pastorPin}`)
        .digest('hex'),
    'utf8'
  );
  const failedAttempts = new Map();

  function signToken(issuedAt) {
    const payload = String(issuedAt);
    const sig = crypto
      .createHmac('sha256', sessionSecret)
      .update(payload)
      .digest('hex');
    return `${payload}.${sig}`;
  }

  function verifySession(req) {
    const cookies = parseCookies(req);
    const token = cookies.ebenezer_pastor;
    if (!token || !token.includes('.')) return false;
    const [issuedStr] = token.split('.');
    const issuedAt = Number(issuedStr);
    if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > SESSION_TTL_MS) {
      return false;
    }
    const expected = signToken(issuedAt);
    const bufA = Buffer.from(token);
    const bufB = Buffer.from(expected);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  function verifyPin(inputPin) {
    const a = Buffer.from(String(inputPin || ''));
    const b = Buffer.from(String(pastorPin));
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function serveStatic(reqPath, res) {
    let cleanPath = reqPath.split('?')[0];
    if (cleanPath === '/' || cleanPath === '') cleanPath = '/index.html';
    if (cleanPath === '/pastor') cleanPath = '/pastor.html';

    const resolved = path.resolve(publicDir, '.' + cleanPath);
    if (!resolved.startsWith(path.resolve(publicDir))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(resolved, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Página não encontrada.');
        return;
      }
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
      });
      res.end(content);
    });
  }

  async function handler(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true, project: 'Projeto Ebenezer 2027' });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/submissions') {
        const body = await readJsonBody(req);
        const sanitized = sanitizeSubmissionPayload(body);
        if (sanitized.error) {
          sendJson(res, 400, { error: sanitized.error });
          return;
        }
        const created = await db.createSubmission(sanitized.data);
        sendJson(res, 201, {
          ok: true,
          id: created.id,
          createdAt: created.created_at
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/pastor/login') {
        const ip = (req.socket && req.socket.remoteAddress) || 'unknown';
        const attempts = failedAttempts.get(ip) || { count: 0, lockedUntil: 0 };
        if (attempts.lockedUntil > Date.now()) {
          sendJson(res, 429, {
            error: 'Muitas tentativas incorretas. Aguarde alguns segundos e tente novamente.'
          });
          return;
        }

        const body = await readJsonBody(req);
        if (!verifyPin(body && body.pin)) {
          const nextCount = attempts.count + 1;
          failedAttempts.set(ip, {
            count: nextCount,
            lockedUntil: nextCount >= 5 ? Date.now() + 30000 : 0
          });
          sendJson(res, 401, { error: 'Senha pastoral incorreta.' });
          return;
        }

        failedAttempts.delete(ip);
        const token = signToken(Date.now());
        const secureFlag =
          req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
        sendJson(
          res,
          200,
          { ok: true },
          {
            'Set-Cookie': `ebenezer_pastor=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secureFlag}`
          }
        );
        return;
      }

      if (req.method === 'POST' && pathname === '/api/pastor/logout') {
        sendJson(
          res,
          200,
          { ok: true },
          {
            'Set-Cookie': 'ebenezer_pastor=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'
          }
        );
        return;
      }

      if (req.method === 'GET' && pathname === '/api/pastor/session') {
        sendJson(res, 200, { authenticated: verifySession(req) });
        return;
      }

      if (pathname.startsWith('/api/pastor/')) {
        if (!verifySession(req)) {
          sendJson(res, 401, { error: 'Acesso restrito à liderança pastoral.' });
          return;
        }

        if (req.method === 'GET' && pathname === '/api/pastor/submissions') {
          const submissions = await db.listSubmissions();
          sendJson(res, 200, { submissions });
          return;
        }

        if (req.method === 'GET' && pathname === '/api/pastor/export.csv') {
          const submissions = await db.listSubmissions();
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
          const updated = await db.updatePastoralReview(id, {
            pastoralStatus: body.pastoralStatus,
            pastoralNotes: body.pastoralNotes
          });
          if (!updated) {
            sendJson(res, 404, { error: 'Registro não encontrado.' });
            return;
          }
          sendJson(res, 200, { submission: updated });
          return;
        }

        if (reviewMatch && req.method === 'DELETE') {
          const id = Number(reviewMatch[1]);
          const removed = await db.deleteSubmission(id);
          if (!removed) {
            sendJson(res, 404, { error: 'Registro não encontrado.' });
            return;
          }
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      if (req.method === 'GET') {
        serveStatic(pathname, res);
        return;
      }

      sendJson(res, 404, { error: 'Rota não encontrada.' });
    } catch (err) {
      if (err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Texto muito longo. Reduza um pouco e tente novamente.' });
        return;
      }
      if (err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'Formato de envio inválido.' });
        return;
      }
      console.error('Erro interno:', err);
      sendJson(res, 500, { error: 'Erro interno ao processar a solicitação.' });
    }
  }

  return { handler, db };
}

function createApp(options = {}) {
  const { handler, db } = createRequestHandler(options);
  const server = http.createServer(handler);
  return { server, db, handler };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createApp();
  server.listen(port, host, () => {
    console.log(`Projeto Ebenezer 2027 rodando em http://localhost:${port}`);
    console.log(`Painel Pastoral disponível em http://localhost:${port}/pastor`);
  });
}

module.exports = { createApp, createRequestHandler, buildCsv };
