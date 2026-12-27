import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'sherakoi-signup-'));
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
const fakeSend = async (mail) => { sent.push(mail); };
mailer.send = fakeSend;

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); db.close(); try { rmSync(dir, { recursive: true, force: true }); } catch (err) { if (err.code !== 'EPERM' && err.code !== 'EBUSY') throw err; /* Windows: the Turso connector holds its file until exit */ } });

const post = (url, data) => fetch(base + url, { method: 'POST', body: new URLSearchParams(data), redirect: 'manual', headers: { origin: base } });
const lastToken = () => new URL(sent.at(-1).text.match(/http\S+/)[0]).searchParams.get('token');
const members = async () => (await db.get('SELECT COUNT(*) n FROM users')).n;

test('no profile exists until the emailed link is used', async () => {
  const r = await post('/signup', { name: 'Buy at evil.example', email: 'New@example.com', password: 'typed-early-1', next: '/place/1' });
  assert.equal(r.headers.get('set-cookie'), null);
  assert.equal(await members(), 0);
  assert.equal((await post('/login', { email: 'new@example.com', password: 'typed-early-1' })).status, 400);
  assert.doesNotMatch(sent.at(-1).text, /evil/);

  const token = lastToken();
  assert.equal((await fetch(`${base}/confirm?token=${token}`)).status, 200);
  assert.equal(await members(), 0, 'opening the link alone creates nothing');
  assert.equal((await post('/confirm', { token, password: 'short' })).status, 400);
  const tries = await Promise.all([1, 2].map(() => post('/confirm', { token, password: 'good-pass-1' })));
  assert.deepEqual(tries.map((t) => t.status).sort(), [303, 400]);
  assert.equal(tries.find((t) => t.status === 303).headers.get('location'), '/place/1?done=joined');
  assert.equal(await members(), 1);
  assert.equal((await post('/login', { email: 'new@example.com', password: 'good-pass-1' })).status, 303);
});

test('signing up with a member\'s email looks the same and changes nothing', async () => {
  const page = async (email) => (await (await post('/signup', { name: 'X', email })).text()).replaceAll(email, 'X');
  assert.equal(await page('new@example.com'), await page('other@example.com'));
  assert.match(sent.at(-2).text, /already has a profile/);
  assert.equal(await members(), 1);
});

test('expired and made-up links are refused', async () => {
  await post('/signup', { name: 'Late', email: 'late@example.com' });
  const token = lastToken();
  await db.run('UPDATE pending_signups SET expires_at = 1');
  for (const t of [token, 'made-up', '']) assert.equal((await post('/confirm', { token: t, password: 'good-pass-1' })).status, 400);
  assert.equal(await members(), 1);
});

test('limits emails to one address and reports sending problems', async () => {
  sent.length = 0;
  for (let i = 0; i < 5; i++) await post('/signup', { name: 'Y', email: 'many@example.com' });
  assert.equal(sent.length, 3);
  mailer.send = async () => { throw new Error('test: mail server down'); };
  assert.equal((await post('/signup', { name: 'Z', email: 'z@example.com' })).status, 502);
  mailer.send = fakeSend;
});
