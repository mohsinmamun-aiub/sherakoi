// Runs the Facebook login flow against a stand-in for Facebook's servers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'sherakoi-fb-'));
// "npm run test:online" runs these same tests through the Turso connector.
Object.assign(process.env, {
  TURSO_DATABASE_URL: process.env.TEST_TURSO ? `file:${path.join(dir, 'turso.db').replaceAll('\\', '/')}` : '',
  CLOUDINARY_CLOUD_NAME: '', BREVO_API_KEY: '',
});
Object.assign(process.env, { DATA_DIR: dir, BASE_URL: 'http://localhost:3000', FACEBOOK_APP_ID: 'app1', FACEBOOK_APP_SECRET: 'secret1', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '' });
const { app } = await import('../src/app.js');
const { db } = await import('../src/db.js');

const realFetch = globalThis.fetch;
let profile, asked = [], server, base;
before(async () => {
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://graph.facebook.com/')) return realFetch(url, options);
    const u = new URL(url);
    asked.push(u);
    if (u.pathname.endsWith('/oauth/access_token')) {
      return u.searchParams.get('code') === 'good' ? Response.json({ access_token: 'tok' }) : new Response('{}', { status: 400 });
    }
    return Response.json(profile);
  };
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { globalThis.fetch = realFetch; server.closeAllConnections(); server.close(); db.close(); try { rmSync(dir, { recursive: true, force: true }); } catch (err) { if (err.code !== 'EPERM' && err.code !== 'EBUSY') throw err; /* Windows: the Turso connector holds its file until exit */ } });

const get = (url, cookie = '') => fetch(base + url, { redirect: 'manual', headers: { cookie } });
async function login({ code = 'good', state, next = '/place/1' } = {}) {
  const start = await get(`/auth/facebook?next=${encodeURIComponent(next)}`);
  const dialog = new URL(start.headers.get('location'));
  const cookie = start.headers.get('set-cookie').split(';')[0];
  const done = await get(`/auth/facebook/callback?code=${code}&state=${state || dialog.searchParams.get('state')}`, cookie);
  return { dialog, done, to: done.headers.get('location'), session: done.headers.getSetCookie().find((c) => c.startsWith('session=')) };
}
const count = async () => (await db.get('SELECT COUNT(*) n FROM users')).n;

test('first login makes an account, the next one reuses it', async () => {
  profile = { id: '111', name: 'Rahim', email: 'rahim@example.com' };
  const first = await login();
  assert.equal(first.dialog.host, 'www.facebook.com');
  assert.equal(first.dialog.searchParams.get('redirect_uri'), 'http://localhost:3000/auth/facebook/callback');
  assert.equal(first.to, '/place/1');
  assert.ok(first.session);
  assert.ok(asked.at(-1).searchParams.get('appsecret_proof'));
  await login();
  assert.equal(await count(), 1);
});

test('a forged or failed login is refused', async () => {
  for (const attempt of [{ state: 'forged' }, { code: 'bad' }]) {
    const r = await login(attempt);
    assert.equal(r.to, '/login?error=facebook_failed');
    assert.equal(r.session, undefined);
  }
  assert.equal(await count(), 1);
});

test('works without an email, and never takes over an account with the same email', async () => {
  profile = { id: '222', name: 'Karim' };
  assert.ok((await login()).session);
  profile = { id: '333', name: 'Someone', email: 'rahim@example.com' };
  assert.ok((await login({ next: '//evil.example' })).session);
  assert.equal(await count(), 3);
  assert.equal((await db.get("SELECT facebook_id FROM users WHERE email = 'rahim@example.com'")).facebook_id, '111');
});
