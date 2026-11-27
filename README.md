# Projeto Ebenezer 2027 — IPTDEM (Dons, Chamado e Serviço)

Site oficial de levantamento ministerial dos obreiros da **Igreja Pentecostal Deus é Mistério (IPTDEM)** para a reunião pastoral de reorganização em 2027.

## Recursos principais
- **Pensado para celular e público leigo**: etapas curtas (1 seção por tela), botões grandes fáceis de tocar, texto claro e botão **"Aumentar letra"** no topo.
- **Rascunho automático**: se o obreiro fechar o navegador sem querer no meio do preenchimento, as respostas ficam salvas no aparelho até o envio.
- **Privacidade**: os obreiros não conseguem ver respostas uns dos outros.
- **Painel Pastoral (`/pastor`)**:
  - Protegido por senha (`PASTOR_PIN`, padrão inicial `2027`).
  - Destaque automático para obreiros que indicaram mudança de área, dificuldades ou questões pessoais (sugerindo conversa individual).
  - Tabela organizada com os **5 critérios pastorais** (Chamado, Dons, Experiência, Disponibilidade, Maturidade).
  - Anotações privadas do pastor salvas no banco de dados.
  - Exportação direta para planilha **CSV (Excel)** e impressão em **PDF**.

---

## Como publicar na internet DE GRAÇA (sem perder os dados!)

Hospedagens gratuitas comuns (como Render Free ou Vercel) apagam arquivos locais quando reiniciam. Por isso, este projeto já vem pronto para usar o **Turso** (banco SQLite gratuito na nuvem, sem cartão de crédito) junto com a **Vercel** (hospedagem gratuita que abre na hora no celular!).

### Passo 1: Criar o banco de dados gratuito no Turso
1. Acesse **[turso.tech](https://turso.tech)** e crie uma conta gratuita (pode entrar com GitHub).
2. Crie um banco de dados (ex.: `ebenezer-2027`).
3. No painel do banco, copie dois dados:
   - **Database URL** (começa com `libsql://...`)
   - **Auth Token** (gere um token com permissão de leitura e escrita)

### Passo 2: Subir os arquivos para o GitHub
Crie um repositório no GitHub e envie esta pasta (o `.gitignore` já evita enviar bancos locais de teste).

### Passo 3: Publicar na Vercel (grátis e abre instantaneamente no WhatsApp)
1. Acesse **[vercel.com](https://vercel.com)** e entre com seu GitHub.
2. Clique em **Add New → Project** e selecione o repositório do formulário.
3. Em **Environment Variables**, adicione:
   - `TURSO_DATABASE_URL` = *(cole a URL do Turso)*
   - `TURSO_AUTH_TOKEN` = *(cole o Token do Turso)*
   - `PASTOR_PIN` = *(escolha uma senha segura para o pastor, ex.: `ebenezer2027`)*
   - `SESSION_SECRET` = *(qualquer texto longo aleatório para proteger o login)*
4. Clique em **Deploy**.

Pronto! Em menos de 1 minuto você terá um link `https://seu-projeto.vercel.app` para mandar no grupo da igreja e `https://seu-projeto.vercel.app/pastor` para a liderança.

> **Alternativa:** Se preferir hospedar no **Render.com** (Free Web Service), o arquivo `render.yaml` também já está pronto — basta preencher `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` e `PASTOR_PIN` no painel do Render. (Observação: o plano gratuito do Render pode demorar ~40s para acordar no primeiro acesso; na Vercel abre na hora.)

---

## Como rodar localmente no seu computador
Requer **Node.js 22 ou superior** (usa SQLite local automático em `data/ebenezer.db`, sem precisar instalar pacotes):

```bash
node src/local-server.js
```

Acesse:
- **Formulário dos Obreiros:** `http://localhost:3000`
- **Painel Pastoral:** `http://localhost:3000/pastor` (senha padrão: `2027`)

## Testes automatizados

```bash
node --test tests/server.test.js
```
