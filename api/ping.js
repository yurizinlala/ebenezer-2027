// Endpoint de diagnóstico sem nenhuma dependência — só para confirmar que
// funções Vercel estão funcionando corretamente.
module.exports = function (req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({
    ok: true,
    message: 'Função Vercel OK',
    node: process.version,
    turso_url_set: Boolean(process.env.TURSO_DATABASE_URL),
    turso_token_set: Boolean(process.env.TURSO_AUTH_TOKEN),
    pastor_pin_set: Boolean(process.env.PASTOR_PIN),
    ts: new Date().toISOString()
  }));
};
