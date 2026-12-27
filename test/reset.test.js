import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'sherakoi-reset-'));
// "npm run test:online" runs these same tests through the Turso connector.
Object.assign(process.env, {
  TURSO_DATABASE_URL: process.env.TEST_TURSO ? `file:${path.join(dir, 'turso.db').replaceAll('\\', '/')}` : '',
  CLOUDINARY_CLOUD_NAME: '', BREVO_API_KEY: '',
});
Object.assign(process.env, { DATA_DIR: dir, BASE_URL: 'http://localhost:3000', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '' });
const { app } = await import('../src/app.js');
const { db } = await import('../src/db.js');
const { mailer } = await import('../src/mail.js');
const sent = [];
mailer.send = async (mail) => { sent.push(mail); };

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); db.close(); try { rmSync(dir, { recursive: true, force: true }); } catch (err) { if (err.code !== 'EPERM' && err.code !== 'EBUSY') throw err; /* Windows: the Turso connector holds its file until exit */ } });

const post = (url, data) => fetch(base + url, { method: 'POST', body: new URLSearchParams(data), redirect: 'manual', headers: { origin: base } });
const ask = async (email) => { const r = await post('/forgot', { email }); return (await r.text()).replaceAll(email, 'X'); };
const lastToken = () => new URL(sent.at(-1).text.match(/http\S+/)[0]).searchParams.get('token');
const cookieOf = (r) => r.headers.get('set-cookie').split(';')[0];

test('reset link changes the password once and logs out other devices', async () => {
  await post('/signup', { name: 'A', email: 'a@example.com' });
  const old = cookieOf(await post('/confirm', { token: lastToken(), password: 'old-pass-1' }));
  await ask('A@example.com');
  assert.equal(sent.at(-1).to, 'a@example.com');
  assert.match(sent.at(-1).text, /http:\/\/localhost:3000\/reset\?token=/);
  const token = lastToken();
  assert.ok(!await db.get('SELECT 1 FROM password_resets WHERE token_hash = ?', token), 'token is stored hashed');
  assert.equal((await fetch(`${base}/reset?token=${token}`)).status, 200);
  assert.equal((await post('/reset', { token, password: 'short' })).status, 400);

  const tries = await Promise.all([1, 2].map(() => post('/reset', { token, password: 'new-pass-1' })));
  assert.deepEqual(tries.map((r) => r.status).sort(), [303, 400]);
  assert.equal((await fetch(`${base}/account`, { redirect: 'manual', headers: { cookie: old } })).status, 303);
  const fresh = cookieOf(tries.find((r) => r.status === 303));
  assert.equal((await fetch(`${base}/account`, { headers: { cookie: fresh } })).status, 200);
  assert.equal((await post('/login', { email: 'a@example.com', password: 'old-pass-1' })).status, 400);
  assert.equal((await post('/login', { email: 'a@example.com', password: 'new-pass-1' })).status, 303);
});

test('expired and made-up links are refused', async () => {
  await ask('a@example.com');
  const token = lastToken();
  await db.run('UPDATE password_resets SET expires_at = 1');
  for (const t of [token, 'made-up', '']) assert.equal((await post('/reset', { token: t, password: 'new-pass-2' })).status, 400);
});

test('does not reveal who is a member, and limits emails', async () => {
  sent.length = 0;
  assert.equal(await ask('nobody@example.com'), await ask('a@example.com'));
  assert.deepEqual(sent.map((m) => m.to), ['a@example.com']);
  for (let i = 0; i < 4; i++) await ask('a@example.com');
  assert.equal(sent.length, 3);
});

test('Facebook members are told to use Facebook', async () => {
  await db.run("INSERT INTO users (name, email, facebook_id) VALUES ('F', 'f@example.com', '9')");
  await ask('f@example.com');
  assert.match(sent.at(-1).text, /Continue with Facebook/);
  assert.doesNotMatch(sent.at(-1).text, /token=/);
});
