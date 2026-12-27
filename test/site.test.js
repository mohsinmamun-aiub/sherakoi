import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const dir = mkdtempSync(path.join(tmpdir(), 'sherakoi-'));
// "npm run test:online" runs these same tests through the Turso connector.
Object.assign(process.env, {
  TURSO_DATABASE_URL: process.env.TEST_TURSO ? `file:${path.join(dir, 'turso.db').replaceAll('\\', '/')}` : '',
  CLOUDINARY_CLOUD_NAME: '', BREVO_API_KEY: '',
});
process.env.DATA_DIR = dir;
Object.assign(process.env, { BASE_URL: 'http://localhost:3000', FACEBOOK_APP_ID: '', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '' });
const { app } = await import('../src/app.js');
const { db } = await import('../src/db.js');
const { mailer } = await import('../src/mail.js');
const sent = [];
mailer.send = async (mail) => { sent.push(mail); };
const { listPlaces } = await import('../src/places.js');
const { safeNext } = await import('../src/auth.js');

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); db.close(); try { rmSync(dir, { recursive: true, force: true }); } catch (err) { if (err.code !== 'EPERM' && err.code !== 'EBUSY') throw err; /* Windows: the Turso connector holds its file until exit */ } });

const post = (url, body, cookie = '', origin = base) =>
  fetch(base + url, { method: 'POST', body, redirect: 'manual', headers: { origin, cookie } });
const signup = async (email) => {
  assert.equal((await post('/signup', new URLSearchParams({ name: 'Test', email }))).status, 200);
  const token = new URL(sent.at(-1).text.match(/http\S+/)[0]).searchParams.get('token');
  const r = await post('/confirm', new URLSearchParams({ token, password: 'test-pass-1' }));
  assert.equal(r.status, 303);
  return r.headers.get('set-cookie').split(';')[0];
};
const reviewForm = (over = {}, photo) => {
  const f = new FormData();
  Object.entries({ rating: 5, value_rating: 4, spent: 300, body: 'Good food and quick service.', ...over }).forEach(([k, v]) => f.set(k, v));
  if (photo) f.append('photos', new Blob([photo]), 'a.png');
  return f;
};

test('every public page opens', async () => {
  for (const p of ['/', '/best/food', '/best/resort?division=Sylhet&price=3&sort=cheap', '/best/tour?sort=value', '/search?q=tea', '/place/1', '/login', '/signup', '/privacy', '/data-deletion', '/healthz']) {
    assert.equal((await fetch(base + p)).status, 200, p);
  }
  for (const p of ['/best/nope', '/place/99999', '/best/constructor']) assert.equal((await fetch(base + p)).status, 404, p);
});

test('reviewing needs a login and a same-site form', async () => {
  const r = await post('/place/1/review', reviewForm());
  assert.match(r.headers.get('location'), /^\/login\?next=/);
  assert.equal((await post('/logout', '', '', 'https://evil.example')).status, 403);
});

test('review with photo: publish, edit, delete', async () => {
  const cookie = await signup('a@example.com');
  const png = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'red' } }).png().toBuffer();
  assert.equal((await post('/place/1/review', reviewForm({}, png), cookie)).status, 303);
  const files = () => readdirSync(path.join(dir, 'uploads'));
  assert.equal(files().length, 1);
  assert.equal((await fetch(`${base}/uploads/${files()[0]}`)).headers.get('content-type'), 'image/webp');

  await post('/place/1/review', reviewForm({ rating: 2, body: '<script>alert(1)</script> changed' }), cookie);
  const rows = (await db.all('SELECT * FROM reviews WHERE place_id = 1'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].rating, 2);
  assert.ok(!(await (await fetch(`${base}/place/1`)).text()).includes('<script>alert'));

  const other = await signup('b@example.com');
  assert.equal((await post(`/review/${rows[0].id}/delete`, '', other)).status, 404);
  assert.equal((await post(`/review/${rows[0].id}/delete`, '', cookie)).status, 303);
  assert.equal(files().length, 0);
});

test('bad reviews are refused', async () => {
  const cookie = await signup('c@example.com');
  for (const f of [reviewForm({ rating: 9 }), reviewForm({ spent: -4 }), reviewForm({ body: 'short' }), reviewForm({}, 'not an image')]) {
    assert.equal((await post('/place/2/review', f, cookie)).status, 400);
  }
  assert.equal((await db.get('SELECT COUNT(*) n FROM reviews WHERE place_id = 2')).n, 0);
});

test('many good reviews outrank a single perfect one', async () => {
  const add = (...args) => db.run('INSERT INTO reviews (place_id, user_id, rating, value_rating, body) VALUES (?,?,?,?,?)', ...args);
  for (let i = 0; i < 12; i++) {
    const { lastInsertRowid: id } = await db.run('INSERT INTO users (name) VALUES (?)', `u${i}`);
    await add(3, id, i % 4 ? 5 : 4, 4, 'x');
    if (i === 0) await add(4, id, 5, 5, 'x');
  }
  assert.deepEqual((await listPlaces({ category: 'food' })).slice(0, 2).map((p) => p.id), [3, 4]);
});

test('login: wrong password refused, outside redirects refused', async () => {
  assert.equal((await post('/login', new URLSearchParams({ email: 'a@example.com', password: 'wrong' }))).status, 400);
  const r = await post('/login', new URLSearchParams({ email: 'A@example.com', password: 'test-pass-1', next: '//evil.example' }));
  assert.equal(r.headers.get('location'), '/');
  for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', '/\t/evil.example']) assert.equal(safeNext(bad), '/');
});

test('members can add a place; only admins can hide one', async () => {
  const cookie = await signup('d@example.com');
  const r = await post('/add', new URLSearchParams({ name: 'মামা চা', category: 'hangout', division: 'Dhaka', area: 'Mirpur', known_for: 'Tea', price_level: 1 }), cookie);
  const url = r.headers.get('location').split('?')[0];
  assert.equal((await fetch(base + url)).status, 200);
  assert.equal((await post('/place/5/hide', '', cookie)).status, 404);
  await db.run("UPDATE users SET is_admin = 1 WHERE email = 'd@example.com'");
  assert.equal((await post('/place/5/hide', '', cookie)).status, 303);
  assert.equal((await fetch(`${base}/place/5`)).status, 404);
});

test('deleting an account removes its reviews, photos and sessions only', async () => {
  assert.match((await fetch(base + '/account', { redirect: 'manual' })).headers.get('location'), /^\/login/);
  const keep = await signup('keep@example.com');
  const gone = await signup('gone@example.com');
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).png().toBuffer();
  await post('/place/7/review', reviewForm({}, png), keep);
  await post('/place/7/review', reviewForm({}, png), gone);
  const files = () => readdirSync(path.join(dir, 'uploads')).length;
  assert.equal(files(), 2);
  assert.equal((await post('/account/delete', '', gone)).headers.get('location'), '/?done=account_deleted');
  assert.equal(files(), 1);
  assert.equal((await db.get('SELECT COUNT(*) n FROM reviews WHERE place_id = 7')).n, 1);
  assert.equal((await db.get("SELECT COUNT(*) n FROM users WHERE email = 'gone@example.com'")).n, 0);
  assert.equal((await fetch(base + '/account', { redirect: 'manual', headers: { cookie: gone } })).status, 303);
  assert.equal((await fetch(base + '/account', { headers: { cookie: keep } })).status, 200);
});
