import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'sherakoi-'));
Object.assign(process.env, {
  TURSO_DATABASE_URL: process.env.TEST_TURSO ? `file:${path.join(dir, 'turso.db').replaceAll('\\', '/')}` : '',
  CLOUDINARY_CLOUD_NAME: '', BREVO_API_KEY: '', DATA_DIR: dir, BASE_URL: 'http://localhost:3000',
  FACEBOOK_APP_ID: '', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '',
});
const { app } = await import('../src/app.js');
const { db } = await import('../src/db.js');
const { mailer } = await import('../src/mail.js');
const { CATEGORIES, DIVISIONS, PRICES, SORTS } = await import('../src/config.js');
const { text, places } = await import('../src/bn.js');
const { places: starters } = await import('../src/seed-places.js');
const { art, artKind, drawingNames } = await import('../src/art.js');
const sent = [];
mailer.send = async (mail) => { sent.push(mail); };

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); db.close(); try { rmSync(dir, { recursive: true, force: true }); } catch (err) { if (err.code !== 'EPERM' && err.code !== 'EBUSY') throw err; /* Windows: the Turso connector holds its file until exit */ } });
const page = async (url, cookie = 'lang=bn') => (await fetch(base + url, { headers: { cookie } })).text();

test('every text on the site has Bangla, with the same blanks and links', () => {
  const used = new Set();
  const files = [...readdirSync('views', { recursive: true }).filter((f) => f.endsWith('.ejs')).map((f) => path.join('views', f)), 'src/app.js', 'src/auth.js', 'src/photos.js'];
  for (const file of files) {
    for (const [, single, double] of readFileSync(file, 'utf8').matchAll(/\bth?\((?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g)) {
      used.add((single ?? double).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'));
    }
  }
  assert.ok(used.size > 100);
  for (const list of [CATEGORIES, PRICES]) for (const o of Object.values(list)) for (const k of ['label', 'short', 'phrase', 'spend']) if (o[k]) used.add(o[k]);
  for (const s of [...Object.values(SORTS), ...DIVISIONS, ...DIVISIONS.map((d) => `in ${d}`), 'in Bangladesh', 'Sign up', 'Overall', 'Value for money']) used.add(s);
  // Texts looked up from a list, not written inside t('...')
  const app = readFileSync('src/app.js', 'utf8');
  for (const [, s] of app.slice(app.indexOf('const notices'), app.indexOf('Object.assign(app.locals')).matchAll(/: '([^']+)'/g)) used.add(s);
  assert.deepEqual([...used].filter((s) => !text[s]), []);
  for (const [en, bn] of Object.entries(text)) {
    const marks = (s) => (s.match(/\{\w+\}|<[^>]+>/g) || []).sort();
    assert.deepEqual(marks(bn), marks(en), en);
  }
  assert.deepEqual(starters.flatMap((p) => [p[1], p[3], p[4]]).filter((s) => !places[s]), []);
});

test('the language link switches, remembers and stays on this site', async () => {
  const r = await fetch(`${base}/lang/bn?next=/best/food`, { redirect: 'manual' });
  assert.equal(r.headers.get('location'), '/best/food');
  assert.match(r.headers.get('set-cookie'), /^lang=bn;.*HttpOnly/);
  assert.equal((await fetch(`${base}/lang/bn?next=//evil.example`, { redirect: 'manual' })).headers.get('location'), '/');
  assert.equal((await fetch(`${base}/lang/xx`)).status, 404);
  assert.match(await page('/', ''), /<html lang="en">/);
  assert.match(await page('/', 'lang=__proto__'), /<html lang="en">/);
});

test('pages, places and Bangla searches work in Bangla', async () => {
  for (const url of ['/', '/best/food?division=Sylhet&price=1', '/place/1', '/search', '/login', '/signup', '/forgot', '/confirm', '/reset', '/privacy', '/data-deletion', '/nowhere']) {
    const html = await page(url);
    assert.match(html, /<html lang="bn">/, url);
    assert.doesNotMatch(html, /undefined|\[object/, url);
  }
  assert.match(await page('/place/1'), /কাচ্চি ভাই/);
  const found = await page(`/search?q=${encodeURIComponent('বিরিয়ানি')}`);
  assert.match(found, /হাজী বিরিয়ানি/);
  assert.match(found, /কাচ্চি ভাই/);
  assert.doesNotMatch(found, /সাজেক/);
});

test('typed text is escaped in Bangla and English', async () => {
  for (const lang of ['en', 'bn']) {
    const body = new URLSearchParams({ email: '"><script>x</script>@a.b' });
    const html = await (await fetch(`${base}/forgot`, { method: 'POST', body, headers: { origin: base, cookie: `lang=${lang}` } })).text();
    assert.doesNotMatch(html, /<script>x/);
  }
});

test('the sign-up email uses the chosen language and keeps its link', async () => {
  const body = new URLSearchParams({ name: 'রহিম', email: 'rahim@example.com' });
  assert.equal((await fetch(`${base}/signup`, { method: 'POST', body, headers: { origin: base, cookie: 'lang=bn' } })).status, 200);
  assert.match(sent.at(-1).subject, /নিশ্চিত/);
  const link = new URL(sent.at(-1).text.match(/http\S+/)[0]);
  assert.match(await page(link.pathname + link.search), /rahim@example\.com/);
});

test('no two starter places in a category share a drawing', () => {
  for (const category of Object.keys(CATEGORIES)) {
    const kinds = starters.filter((p) => p[0] === category).map((p) => artKind({ category, name: p[1], known_for: p[4] }));
    assert.equal(new Set(kinds).size, kinds.length, `${category}: ${kinds}`);
    for (const k of kinds) assert.ok(drawingNames.includes(k), k);
  }
  assert.match(art({ category: 'food', name: 'X', known_for: '<b>' }), /^<svg/);
});
