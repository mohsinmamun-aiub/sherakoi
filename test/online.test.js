// The free online services, against stand-ins: photos in Cloudinary, email through Brevo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const dir = mkdtempSync(path.join(tmpdir(), 'sherakoi-online-'));
Object.assign(process.env, {
  DATA_DIR: dir, BASE_URL: 'http://localhost:3000',
  TURSO_DATABASE_URL: `file:${path.join(dir, 'turso.db').replaceAll('\\', '/')}`, TURSO_AUTH_TOKEN: '',
  CLOUDINARY_CLOUD_NAME: 'demo-cloud', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's',
  BREVO_API_KEY: 'brevo-key', MAIL_SENDER: 'site@example.com', SMTP_HOST: 'smtp.invalid', SMTP_USER: 'x', SMTP_PASS: 'x',
});
const realFetch = globalThis.fetch;
const photos = [], mails = [];
let cloudDown = false;
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://api.cloudinary.com/')) {
    if (cloudDown) return new Response('down', { status: 500 });
    photos.push({ url: String(url), auth: options.headers.authorization, id: options.body.get('public_id'), type: options.body.get('file')?.type });
    return Response.json({});
  }
  if (String(url).startsWith('https://api.brevo.com/')) {
    mails.push({ key: options.headers['api-key'], ...JSON.parse(options.body) });
    return Response.json({}, { status: 201 });
  }
  return realFetch(url, options);
};
const { app } = await import('../src/app.js');
const { db } = await import('../src/db.js');

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { globalThis.fetch = realFetch; server.closeAllConnections(); server.close(); db.close(); try { rmSync(dir, { recursive: true, force: true }); } catch (err) { if (err.code !== 'EPERM' && err.code !== 'EBUSY') throw err; /* Windows: the Turso connector holds its file until exit */ } });
const post = (url, body, cookie = '') => fetch(base + url, { method: 'POST', body, redirect: 'manual', headers: { origin: base, cookie } });

test('sign-up email goes through Brevo, photos go to Cloudinary and are removed with the review', async () => {
  await post('/signup', new URLSearchParams({ name: 'A', email: 'a@example.com' }));
  assert.equal(mails[0].key, 'brevo-key');
  assert.deepEqual([mails[0].sender.email, mails[0].to[0].email], ['site@example.com', 'a@example.com']);
  const token = new URL(mails[0].textContent.match(/http\S+/)[0]).searchParams.get('token');
  const joined = await post('/confirm', new URLSearchParams({ token, password: 'test-pass-1' }));
  const cookie = joined.headers.get('set-cookie').split(';')[0];

  const png = await sharp({ create: { width: 30, height: 30, channels: 3, background: 'red' } }).png().toBuffer();
  const form = () => {
    const f = new FormData();
    Object.entries({ rating: 5, value_rating: 4, body: 'Good food and quick service.' }).forEach(([k, v]) => f.set(k, v));
    f.append('photos', new Blob([png]), 'a.png');
    return f;
  };
  cloudDown = true;
  const down = await post('/place/1/review', form(), cookie);
  assert.equal(down.status, 400);
  assert.match(await down.text(), /could not be saved just now/);
  assert.equal((await db.get('SELECT COUNT(*) n FROM reviews')).n, 0);
  cloudDown = false;

  assert.equal((await post('/place/1/review', form(), cookie)).status, 303);
  assert.equal(photos[0].url, 'https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
  assert.equal(photos[0].auth, `Basic ${Buffer.from('k:s').toString('base64')}`);
  assert.equal(photos[0].type, 'image/webp');
  assert.ok(!existsSync(path.join(dir, 'uploads')), 'nothing is kept on the server');
  const page = await fetch(`${base}/place/1`);
  assert.ok((await page.text()).includes(`https://res.cloudinary.com/demo-cloud/image/upload/${photos[0].id}.webp`));
  assert.match(page.headers.get('content-security-policy'), /img-src[^;]*https:\/\/res\.cloudinary\.com/);

  await post('/account/delete', '', cookie);
  assert.match(photos.at(-1).url, /image\/destroy$/);
  assert.equal(photos.at(-1).id, photos[0].id);
  for (const table of ['users', 'reviews', 'photos', 'sessions']) assert.equal((await db.get(`SELECT COUNT(*) n FROM ${table}`)).n, 0, table);
});
