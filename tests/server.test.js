const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createApp } = require('../src/local-server');
const { createTursoDatabase, normalizeTursoUrl } = require('../src/db-turso');

async function startTestServer() {
  const { server, db } = createApp({
    dbPath: ':memory:',
    publicDir: path.join(__dirname, '..', 'public'),
    pastorPin: '1234'
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      db.close();
    }
  };
}

test('rejects submission without full name', async () => {
  const app = await startTestServer();
  try {
    const res = await fetch(`${app.baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: ' ' })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /nome completo/i);
  } finally {
    await app.close();
  }
});

test('blocks unauthenticated access to pastoral endpoints', async () => {
  const app = await startTestServer();
  try {
    const listRes = await fetch(`${app.baseUrl}/api/pastor/submissions`);
    assert.equal(listRes.status, 401);

    const csvRes = await fetch(`${app.baseUrl}/api/pastor/export.csv`);
    assert.equal(csvRes.status, 401);
  } finally {
    await app.close();
  }
});

test('full workflow: submit form, authenticate pastor, review, export CSV, delete', async () => {
  const app = await startTestServer();
  try {
    // 1. Submit worker response
    const submitRes = await fetch(`${app.baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Irmã Maria das Graças',
        age: '54',
        churchTenure: 'Mais de 10 anos',
        currentRole: 'Diaconisa',
        roleTenure: '3 a 5 anos',
        answers: {
          q1_chamado_area: 'Intercessão e oração',
          q3_chamado_quando: 'Durante meu crescimento espiritual.',
          q5_dons: ['Oração e intercessão.', 'Acolhimento de pessoas.'],
          q9_avaliacao_funcao_atual: 'Boa.',
          q11_permanecer_ou_mudar: 'Desejo permanecer.',
          q13_interesse_treinamento: 'Sim.',
          q14_disponibilidade: 'Aos finais de semana.',
          q16_caracteristicas_obreiro: ['Compromisso.', 'Fidelidade.', 'Humildade.'],
          q19_questao_pessoal_2027: 'Horário de ônibus após as 22h.'
        }
      })
    });
    assert.equal(submitRes.status, 201);
    const created = await submitRes.json();
    assert.equal(created.ok, true);
    assert.ok(created.id > 0);

    // 2. Wrong PIN fails
    const badLogin = await fetch(`${app.baseUrl}/api/pastor/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '0000' })
    });
    assert.equal(badLogin.status, 401);

    // 3. Correct PIN sets session cookie
    const goodLogin = await fetch(`${app.baseUrl}/api/pastor/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '1234' })
    });
    assert.equal(goodLogin.status, 200);
    const setCookie = goodLogin.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('ebenezer_pastor='));
    const cookieHeader = setCookie.split(';')[0];

    // 4. Pastor lists submissions
    const listRes = await fetch(`${app.baseUrl}/api/pastor/submissions`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.submissions.length, 1);
    assert.equal(listBody.submissions[0].fullName, 'Irmã Maria das Graças');
    assert.equal(listBody.submissions[0].answers.q1_chamado_area, 'Intercessão e oração');

    // 5. Pastor updates private review notes
    const patchRes = await fetch(`${app.baseUrl}/api/pastor/submissions/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader
      },
      body: JSON.stringify({
        pastoralStatus: 'conversa_realizada',
        pastoralNotes: 'Confirmada na equipe de intercessão dominical.'
      })
    });
    assert.equal(patchRes.status, 200);
    const patchBody = await patchRes.json();
    assert.equal(patchBody.submission.pastoralStatus, 'conversa_realizada');
    assert.match(patchBody.submission.pastoralNotes, /intercessão dominical/);

    // 6. Export CSV works with UTF-8 BOM
    const csvRes = await fetch(`${app.baseUrl}/api/pastor/export.csv`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(csvRes.status, 200);
    const csvBytes = new Uint8Array(await csvRes.arrayBuffer());
    assert.equal(csvBytes[0], 0xef);
    assert.equal(csvBytes[1], 0xbb);
    assert.equal(csvBytes[2], 0xbf);
    const csvText = new TextDecoder('utf-8').decode(csvBytes);
    assert.match(csvText, /Irmã Maria das Graças/);
    assert.match(csvText, /Intercessão e oração/);

    // 7. Static pages and assets load cleanly
    for (const staticPath of ['/', '/pastor', '/styles.css', '/form-client.js', '/pastor.js', '/questions.js']) {
      const staticRes = await fetch(`${app.baseUrl}${staticPath}`);
      assert.equal(staticRes.status, 200, `Expected 200 for ${staticPath}`);
    }

    // 8. Delete test record
    const delRes = await fetch(`${app.baseUrl}/api/pastor/submissions/${created.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieHeader }
    });
    assert.equal(delRes.status, 200);
  } finally {
    await app.close();
  }
});

test('Turso HTTP adapter normalizes URL and translates pipeline requests/responses', async () => {
  assert.equal(
    normalizeTursoUrl('libsql://ebenezer-igreja.turso.io/'),
    'https://ebenezer-igreja.turso.io'
  );

  const recordedCalls = [];
  const mockFetch = async (url, options) => {
    const body = JSON.parse(options.body);
    recordedCalls.push({ url, body });

    // First call is ensureSchema (2 CREATE statements)
    if (recordedCalls.length === 1) {
      return {
        ok: true,
        async json() {
          return {
            results: [
              { type: 'ok', response: { type: 'execute', result: { cols: [], rows: [] } } },
              { type: 'ok', response: { type: 'execute', result: { cols: [], rows: [] } } },
              { type: 'ok', response: { type: 'close' } }
            ]
          };
        }
      };
    }

    // Second call is INSERT RETURNING
    if (recordedCalls.length === 2) {
      return {
        ok: true,
        async json() {
          return {
            results: [
              {
                type: 'ok',
                response: {
                  type: 'execute',
                  result: {
                    cols: [{ name: 'id' }, { name: 'created_at' }],
                    rows: [[{ type: 'integer', value: '7' }, { type: 'text', value: '2026-11-27 14:00:00' }]],
                    affected_row_count: 1,
                    last_insert_rowid: '7'
                  }
                }
              },
              { type: 'ok', response: { type: 'close' } }
            ]
          };
        }
      };
    }

    // Third call is SELECT listSubmissions
    return {
      ok: true,
      async json() {
        return {
          results: [
            {
              type: 'ok',
              response: {
                type: 'execute',
                result: {
                  cols: [
                    { name: 'id' },
                    { name: 'created_at' },
                    { name: 'full_name' },
                    { name: 'age' },
                    { name: 'church_tenure' },
                    { name: 'current_role' },
                    { name: 'role_tenure' },
                    { name: 'answers_json' },
                    { name: 'pastoral_status' },
                    { name: 'pastoral_notes' }
                  ],
                  rows: [
                    [
                      { type: 'integer', value: '7' },
                      { type: 'text', value: '2026-11-27 14:00:00' },
                      { type: 'text', value: 'Diácono João' },
                      { type: 'text', value: '39' },
                      { type: 'text', value: '5 a 10 anos' },
                      { type: 'text', value: 'Recepção' },
                      { type: 'text', value: '3 a 5 anos' },
                      { type: 'text', value: '{"q1_chamado_area":"Recepção"}' },
                      { type: 'text', value: 'novo' },
                      { type: 'text', value: '' }
                    ]
                  ]
                }
              }
            },
            { type: 'ok', response: { type: 'close' } }
          ]
        };
      }
    };
  };

  const tursoDb = createTursoDatabase({
    url: 'libsql://ebenezer-igreja.turso.io',
    authToken: 'test-token',
    fetchImpl: mockFetch
  });

  const created = await tursoDb.createSubmission({
    fullName: 'Diácono João',
    age: '39',
    churchTenure: '5 a 10 anos',
    currentRole: 'Recepção',
    roleTenure: '3 a 5 anos',
    answers: { q1_chamado_area: 'Recepção' }
  });
  assert.equal(created.id, 7);

  const list = await tursoDb.listSubmissions();
  assert.equal(list.length, 1);
  assert.equal(list[0].fullName, 'Diácono João');
  assert.equal(list[0].answers.q1_chamado_area, 'Recepção');
});
