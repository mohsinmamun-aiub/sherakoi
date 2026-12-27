import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { db } from './db.js';
import { ROOT, UPLOAD_DIR, PRODUCTION, CATEGORIES, DIVISIONS, PRICES, SORTS, CONTACT_EMAIL, facebookReady, cloudinaryReady } from './config.js';
import { auth, loadUser, requireLogin } from './auth.js';
import { listPlaces, getPlace, getReviews, hasDemo, placeUrl } from './places.js';
import { MAX_PHOTOS, parsePhotos, savePhotos, removePhotos, photoUrl } from './photos.js';

export const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(ROOT, 'views'));
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

app.use(helmet({
  contentSecurityPolicy: { directives: {
    upgradeInsecureRequests: PRODUCTION ? [] : null,
    imgSrc: ["'self'", 'data:', ...(cloudinaryReady ? ['https://res.cloudinary.com'] : [])],
  } },
  strictTransportSecurity: PRODUCTION,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));
// The host calls this often to check the site is alive. It leaves the database out, so a short
// database problem does not make the host restart a working site.
app.get('/healthz', (req, res) => {
  res.set('Cache-Control', 'no-store').send('ok');
});
app.use(express.static(path.join(ROOT, 'public')));
app.use('/fonts/baloo', express.static(path.join(ROOT, 'node_modules/@fontsource/baloo-da-2'), { maxAge: '30d' }));
app.use('/fonts/hind', express.static(path.join(ROOT, 'node_modules/@fontsource/hind-siliguri'), { maxAge: '30d' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '365d', immutable: true }));

// Forms may only be posted from our own pages (with SameSite cookies, this stops CSRF).
app.use((req, res, next) => {
  if (['GET', 'HEAD'].includes(req.method)) return next();
  let host;
  try { host = new URL(req.headers.origin).host; } catch { /* missing or "null" */ }
  if (host === req.headers.host) return next();
  res.status(403).send('This form was sent from another site.');
});
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(loadUser);

const notices = {
  review: 'Your review is published.', deleted: 'Review deleted.',
  added: 'Place added. Write the first review to put it in the ranking.', hidden: 'Place hidden.', joined: 'Your email is confirmed. Welcome to SheraKoi.', password: 'Your new password is saved. Other devices are logged out.',
  account_deleted: 'Your profile, reviews and photos are deleted.',
};
Object.assign(app.locals, {
  CATEGORIES, DIVISIONS, PRICES, SORTS, MAX_PHOTOS, CONTACT_EMAIL, placeUrl, photoUrl,
  showFacebook: facebookReady || !PRODUCTION,
  taka: (n) => `৳${Math.round(n).toLocaleString('en-IN')}`,
  plural: (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`,
});
app.use(async (req, res, next) => {
  res.locals.notice = notices[req.query.done] || '';
  res.locals.demo = await hasDemo();
  res.locals.path = req.originalUrl.replace(/[?&]done=\w*/, '');
  res.locals.search = '';
  next();
});

const own = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const filters = (query) => ({
  division: DIVISIONS.includes(query.division) ? query.division : '',
  price: own(PRICES, query.price) ? Number(query.price) : 0,
  sort: own(SORTS, query.sort) ? query.sort : 'rated',
});

app.get('/', async (req, res) => {
  const [places, ...best] = await Promise.all([
    listPlaces({ category: 'food', limit: 5 }),
    ...Object.keys(CATEGORIES).map(async (category) => ({ category, place: (await listPlaces({ category, limit: 1 }))[0] })),
  ]);
  res.render('list', {
    title: 'The best places in Bangladesh, ranked by reviews', home: true, category: 'food',
    ...filters({}), places, winners: best.filter((w) => w.place?.reviews),
  });
});

app.get('/find', (req, res) => {
  const { category, ...rest } = req.query;
  const f = filters(rest);
  const params = new URLSearchParams();
  if (f.division) params.set('division', f.division);
  if (f.price) params.set('price', f.price);
  if (f.sort !== 'rated') params.set('sort', f.sort);
  res.redirect(`/best/${own(CATEGORIES, category) ? category : 'food'}${params.size ? `?${params}` : ''}`);
});

app.get('/best/:category', async (req, res, next) => {
  const { category } = req.params;
  if (!own(CATEGORIES, category)) return next();
  const f = filters(req.query);
  res.render('list', {
    title: `Best ${CATEGORIES[category].label.toLowerCase()} in ${f.division || 'Bangladesh'}`,
    home: false, category, ...f, places: await listPlaces({ category, ...f }), winners: [],
  });
});

app.get('/search', async (req, res) => {
  const q = text(req.query.q).slice(0, 80);
  res.render('search', { title: q ? `Search: ${q}` : 'Search', search: q, places: q ? await listPlaces({ q, limit: 50 }) : [] });
});

async function renderPlace(res, place, { error = '', values, status = 200 } = {}) {
  const reviews = await getReviews(place.id);
  const mine = reviews.find((r) => r.user_id === res.locals.user?.id);
  res.status(status).render('place', { title: `${place.name}, ${place.area}`, place, reviews, mine, error, values: values || mine || {} });
}
const findPlace = async (req, res, next) => {
  req.place = await getPlace(parseInt(req.params.id, 10) || 0);
  next(req.place ? undefined : 'route');
};
const writeLimit = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: 'You have posted a lot in the last hour. Try again later.',
});

app.get('/place/:id', findPlace, (req, res) => renderPlace(res, req.place));

app.post('/place/:id/review', findPlace, requireLogin((req) => `${placeUrl(req.place)}`), writeLimit, parsePhotos, async (req, res) => {
  const { place } = req;
  const body = req.body || {};
  const values = {
    rating: Number(body.rating), value_rating: Number(body.value_rating),
    spent: text(body.spent) === '' ? null : Number(body.spent), body: text(body.body),
  };
  const fail = (error) => renderPlace(res, place, { error, values, status: 400 });
  const isStar = (n) => Number.isInteger(n) && n >= 1 && n <= 5;
  if (req.uploadError) return fail(req.uploadError);
  if (!isStar(values.rating)) return fail('Choose an overall rating.');
  if (!isStar(values.value_rating)) return fail('Choose a value for money rating.');
  if (values.spent !== null && !(Number.isInteger(values.spent) && values.spent >= 0 && values.spent <= 1_000_000)) {
    return fail('Enter what you spent as a whole number in taka.');
  }
  if (values.body.length < 10 || values.body.length > 2000) return fail('Write a review of 10 to 2,000 characters.');

  let files;
  try { files = await savePhotos(req.files); } catch (err) {
    if (err.badPhoto) return fail('One of the photos could not be opened. Use JPG, PNG or WebP.');
    console.error('Saving photos failed:', err.message);
    return fail('The photos could not be saved just now. Try again, or publish without them.');
  }
  let old = [];
  try {
    const mine = '(SELECT id FROM reviews WHERE place_id = ? AND user_id = ?)';
    const who = [place.id, res.locals.user.id];
    if (files.length) old = (await db.all(`SELECT file FROM photos WHERE review_id = ${mine}`, ...who)).map((p) => p.file);
    await db.batch([
      [`INSERT INTO reviews (place_id, user_id, rating, value_rating, spent, body) VALUES (?,?,?,?,?,?)
        ON CONFLICT(place_id, user_id) DO UPDATE SET rating = excluded.rating, value_rating = excluded.value_rating,
          spent = excluded.spent, body = excluded.body`, ...who, values.rating, values.value_rating, values.spent, values.body],
      ...(files.length ? [[`DELETE FROM photos WHERE review_id = ${mine}`, ...who]] : []),
      ...files.map((f) => [`INSERT INTO photos (review_id, file) VALUES (${mine}, ?)`, ...who, f]),
    ]);
  } catch (err) {
    await removePhotos(files);
    throw err;
  }
  await removePhotos(old);
  res.redirect(303, `${placeUrl(place)}?done=review#reviews`);
});

app.post('/review/:id/delete', requireLogin(() => '/'), async (req, res, next) => {
  const { user } = res.locals;
  const review = await db.get('SELECT * FROM reviews WHERE id = ?', parseInt(req.params.id, 10) || 0);
  if (!review || (review.user_id !== user.id && !user.is_admin)) return next();
  const files = (await db.all('SELECT file FROM photos WHERE review_id = ?', review.id)).map((p) => p.file);
  await db.batch([['DELETE FROM photos WHERE review_id = ?', review.id], ['DELETE FROM reviews WHERE id = ?', review.id]]);
  await removePhotos(files);
  res.redirect(303, `/place/${review.place_id}?done=deleted`);
});

app.post('/place/:id/hide', findPlace, async (req, res, next) => {
  if (!res.locals.user?.is_admin) return next();
  await db.run('UPDATE places SET hidden = 1 WHERE id = ?', req.place.id);
  res.redirect(303, `/best/${req.place.category}?done=hidden`);
});

const renderAdd = (res, values = {}, error = '') => res.render('add', { title: 'Add a place', values, error });
app.get('/add', requireLogin(), (req, res) => renderAdd(res));
app.post('/add', requireLogin(() => '/add'), writeLimit, async (req, res) => {
  const b = req.body || {};
  const v = { name: text(b.name), category: b.category, division: b.division, area: text(b.area), known_for: text(b.known_for), price_level: b.price_level };
  const fail = (error) => renderAdd(res.status(400), v, error);
  if (v.name.length < 2 || v.name.length > 80) return fail('Enter the name, 2 to 80 characters.');
  if (!own(CATEGORIES, v.category)) return fail('Choose what kind of place it is.');
  if (!DIVISIONS.includes(v.division)) return fail('Choose a division.');
  if (!v.area || v.area.length > 80) return fail('Enter the area, up to 80 characters.');
  if (!v.known_for || v.known_for.length > 100) return fail('Say what it is known for, up to 100 characters.');
  if (!own(PRICES, v.price_level)) return fail('Choose a price level.');
  const twin = await db.get('SELECT id, name FROM places WHERE hidden = 0 AND category = ? AND lower(name) = lower(?) AND lower(area) = lower(?)', v.category, v.name, v.area);
  if (twin) return res.redirect(303, placeUrl(twin));
  const { lastInsertRowid } = await db.run(
    'INSERT INTO places (name, category, division, area, known_for, price_level, added_by) VALUES (?,?,?,?,?,?,?)',
    v.name, v.category, v.division, v.area, v.known_for, Number(v.price_level), res.locals.user.id);
  res.redirect(303, `${placeUrl({ id: lastInsertRowid, name: v.name })}?done=added`);
});

app.get('/privacy', (req, res) => res.render('privacy', { title: 'Privacy policy' }));
app.get('/data-deletion', (req, res) => res.render('data-deletion', { title: 'Delete your data' }));

app.use(auth);
app.use((req, res) => res.status(404).render('message', { title: 'Page not found', message: 'This page does not exist, or the place was removed.' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).render('message', {
    title: 'That did not work', message: 'The page could not be loaded. Go back and try again.',
    user: undefined, notice: '', demo: false, path: '/', search: '', ...res.locals,
  });
});
