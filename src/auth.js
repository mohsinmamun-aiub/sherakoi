import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db, deleteUsersSteps } from './db.js';
import { mailer } from './mail.js';
import { removePhotos } from './photos.js';
import { LANGS, translators } from './i18n.js';
import { BASE_URL, FACEBOOK, PRODUCTION, facebookReady } from './config.js';

const scrypt = promisify(crypto.scrypt);
const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: PRODUCTION, path: '/' };
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}
async function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(await scrypt(password, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex'));
}
// Compared against when the email is unknown, so both cases take equally long.
const dummyHash = await hashPassword(crypto.randomBytes(16).toString('hex'));

function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const at = part.indexOf('=');
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
}

async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
  await db.run('INSERT INTO sessions VALUES (?,?,?)', sha256(token), userId, Date.now() + SESSION_DAYS * DAY);
  res.cookie('session', token, { ...cookieOptions, maxAge: SESSION_DAYS * DAY });
}

/** English unless the visitor chose Bangla with the link at the top. */
export function loadLanguage(req, res, next) {
  const chosen = readCookie(req, 'lang');
  Object.assign(res.locals, translators[LANGS.includes(chosen) ? chosen : 'en']);
  next();
}

export async function loadUser(req, res, next) {
  const token = readCookie(req, 'session');
  res.locals.user = token
    ? await db.get(`SELECT u.id, u.name, u.email, u.is_admin, u.facebook_id IS NOT NULL AS facebook FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`, sha256(token), Date.now())
    : undefined;
  next();
}

export const requireLogin = (back) => (req, res, next) => {
  if (res.locals.user) return next();
  res.redirect(303, `/login?next=${encodeURIComponent(back ? back(req) : req.originalUrl)}`);
};

/** Only allow paths on this site, never another address. */
export function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  try {
    const url = new URL(value, BASE_URL);
    return url.origin === new URL(BASE_URL).origin ? url.pathname + url.search : '/';
  } catch {
    return '/';
  }
}

export const auth = Router();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: (req, res) => res.locals.t('Too many attempts. Wait 15 minutes, then try again.'),
});

auth.get('/lang/:lang', (req, res, next) => {
  if (!LANGS.includes(req.params.lang)) return next();
  res.cookie('lang', req.params.lang, { ...cookieOptions, maxAge: 365 * DAY });
  res.redirect(safeNext(req.query.next));
});

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const show = (res, mode, data = {}) =>
  res.render('auth', { title: res.locals.t(mode === 'login' ? 'Log in' : 'Sign up'), mode, error: '', email: '', name: '', next: '/', ...data });

const messages = {
  facebook_setup: 'Facebook login is not set up yet. Add FACEBOOK_APP_ID and FACEBOOK_APP_SECRET to the .env file.',
  facebook_failed: 'Facebook login did not finish. Try again, or use your email.',
};
auth.get(['/login', '/signup'], (req, res) => {
  const next = safeNext(req.query.next);
  if (res.locals.user) return res.redirect(next);
  show(res, req.path === '/signup' ? 'signup' : 'login', { next, error: Object.hasOwn(messages, String(req.query.error)) ? res.locals.t(messages[req.query.error]) : '' });
});

// Manual sign-up: nothing is created until the link in the email is opened. The password is
// chosen after that, so nobody can prepare a profile with someone else's email and a password they know.
const LINK_MS = 60 * 60 * 1000;
const LINKS_PER_HOUR = 3;
const clearExpired = () => db.batch(['pending_signups', 'password_resets'].map((table) => [`DELETE FROM ${table} WHERE expires_at < ?`, Date.now()]));
setInterval(() => clearExpired().catch((err) => console.error('Clean-up failed:', err.message)), LINK_MS).unref();

async function sendSignupEmail(name, email, next, t) {
  await clearExpired();
  // Every link lives an hour, so counting them also limits emails per hour.
  if ((await db.get('SELECT COUNT(*) n FROM pending_signups WHERE email = ?', email)).n >= LINKS_PER_HOUR) return;
  const token = crypto.randomBytes(32).toString('base64url');
  await db.run('INSERT INTO pending_signups VALUES (?,?,?,?,?)', sha256(token), email, name, next, Date.now() + LINK_MS);
  const member = await db.get('SELECT 1 FROM users WHERE email = ?', email);
  // The typed name is left out: it could be used to send strangers a message through us.
  await mailer.send(member
    ? { to: email, subject: t('You already have a SheraKoi profile'), text: t('Hello,\n\nSomeone tried to sign up to SheraKoi with this email, but it already has a profile. Log in here:\n\n{url}\n\nIf this was not you, ignore this email.\n', { url: `${BASE_URL}/login` }) }
    : { to: email, subject: t('Confirm your email for SheraKoi'), text: t('Hello,\n\nTo finish signing up to SheraKoi, open this link within one hour and choose a password:\n\n{url}\n\nIf this was not you, ignore this email. No profile will be created.\n', { url: `${BASE_URL}/confirm?token=${token}` }) });
}

auth.post('/signup', limiter, async (req, res) => {
  const name = text(req.body?.name);
  const email = text(req.body?.email).toLowerCase();
  const next = safeNext(req.body?.next);
  const { t } = res.locals;
  const fail = (error, status = 400) => show(res.status(status), 'signup', { error, name, email, next });
  if (!name || name.length > 60) return fail(t('Enter your name, up to 60 characters.'));
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 200) return fail(t('Enter a valid email address.'));
  try {
    await sendSignupEmail(name, email, next, t);
  } catch (err) {
    console.error('Sign-up email failed:', err.message);
    return fail(t('The email could not be sent. Check the address and try again, or continue with Facebook.'), 502);
  }
  // Same answer for members and new people, so this page never reveals who has a profile.
  res.render('check-email', { title: t('Check your email'), email });
});

const showConfirm = (res, data = {}) => {
  res.locals.path = '/'; // keep the token out of the page's other links
  res.set('Cache-Control', 'no-store').render('confirm', { title: res.locals.t('Choose a password'), token: '', email: '', error: '', ...data });
};
const findSignup = (token) => typeof token === 'string'
  ? db.get('SELECT email, name, next FROM pending_signups WHERE token_hash = ? AND expires_at > ?', sha256(token), Date.now()) : undefined;

// Opening the link only shows a form: mail scanners open links too, and must not create profiles.
auth.get('/confirm', async (req, res) => {
  const pending = await findSignup(req.query.token);
  if (!pending) return showConfirm(res.status(400));
  showConfirm(res, { token: req.query.token, email: pending.email });
});
auth.post('/confirm', limiter, async (req, res) => {
  const { token, password } = req.body || {};
  const waiting = await findSignup(token);
  if (!waiting) return showConfirm(res.status(400));
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
    return showConfirm(res.status(400), { token, email: waiting.email, error: res.locals.t('Use a password of 8 to 200 characters.') });
  }
  const hash = await hashPassword(password);
  // Taking the link out of the table first means it cannot be used twice at once.
  const pending = await db.get('DELETE FROM pending_signups WHERE token_hash = ? AND expires_at > ? RETURNING email, name, next', sha256(token), Date.now());
  const created = pending && await db.get(
    'INSERT INTO users (name, email, password_hash) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id', pending.name, pending.email, hash);
  if (!created) return showConfirm(res.status(400));
  await startSession(res, created.id);
  await db.run('DELETE FROM pending_signups WHERE email = ?', pending.email);
  res.redirect(303, `${pending.next}${pending.next.includes('?') ? '&' : '?'}done=joined`);
});

auth.post('/login', limiter, async (req, res) => {
  const email = text(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 200) : '';
  const next = safeNext(req.body?.next);
  const user = await db.get('SELECT id, password_hash FROM users WHERE email = ?', email);
  const ok = await passwordMatches(password, user?.password_hash || dummyHash);
  if (!ok || !user?.password_hash) {
    return show(res.status(400), 'login', { error: res.locals.t('Email or password is wrong.'), email, next });
  }
  await startSession(res, user.id);
  res.redirect(303, next);
});

// Forgotten passwords: a one-time link by email, good for one hour

async function sendResetEmail(email, t) {
  const user = await db.get('SELECT id, name, email, password_hash FROM users WHERE email = ?', email);
  if (!user) return;
  await clearExpired();
  if ((await db.get('SELECT COUNT(*) n FROM password_resets WHERE user_id = ?', user.id)).n >= LINKS_PER_HOUR) return;
  const token = crypto.randomBytes(32).toString('base64url');
  await db.run('INSERT INTO password_resets VALUES (?,?,?)', sha256(token), user.id, Date.now() + LINK_MS);
  const { name } = user;
  return mailer.send(user.password_hash
    ? { to: user.email, subject: t('Reset your SheraKoi password'), text: t('Hello {name},\n\nSomeone asked to reset the password for your SheraKoi profile. To choose a new one, open this link within one hour:\n\n{url}\n\nIf this was not you, ignore this email. Your password has not changed.\n', { name, url: `${BASE_URL}/reset?token=${token}` }) }
    : { to: user.email, subject: t('How to log in to SheraKoi'), text: t('Hello {name},\n\nSomeone asked to reset the password for your SheraKoi profile. You joined with Facebook, so there is no password. Log in here and choose "Continue with Facebook":\n\n{url}\n\nIf this was not you, ignore this email.\n', { name, url: `${BASE_URL}/login` }) });
}

const showForgot = (res, data = {}) => res.render('forgot', { title: res.locals.t('Forgot your password?'), email: '', error: '', sent: false, ...data });
const showReset = (res, data = {}) => {
  res.locals.path = '/'; // keep the token out of the page's other links
  res.set('Cache-Control', 'no-store').render('reset', { title: res.locals.t('Choose a new password'), token: '', error: '', ...data });
};
const findReset = (token) => typeof token === 'string'
  ? db.get('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?', sha256(token), Date.now()) : undefined;

auth.get('/forgot', (req, res) => showForgot(res));
auth.post('/forgot', limiter, (req, res) => {
  const email = text(req.body?.email);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return showForgot(res.status(400), { email, error: res.locals.t('Enter the email address you signed up with.') });
  // Not awaited, and the answer never changes: neither may reveal who is a member.
  Promise.resolve().then(() => sendResetEmail(email, res.locals.t)).catch((err) => console.error('Reset email failed:', err.message));
  showForgot(res, { email, sent: true });
});

auth.get('/reset', async (req, res) => {
  if (!await findReset(req.query.token)) return showReset(res.status(400));
  showReset(res, { token: req.query.token });
});
auth.post('/reset', limiter, async (req, res) => {
  const { token, password } = req.body || {};
  if (!await findReset(token)) return showReset(res.status(400));
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
    return showReset(res.status(400), { token, error: res.locals.t('Use a password of 8 to 200 characters.') });
  }
  const hash = await hashPassword(password);
  // Taking the link out of the table first means it cannot be used twice at once.
  const reset = await db.get('DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ? RETURNING user_id', sha256(token), Date.now());
  if (!reset) return showReset(res.status(400));
  await db.batch([
    ['UPDATE users SET password_hash = ? WHERE id = ?', hash, reset.user_id],
    ['DELETE FROM password_resets WHERE user_id = ?', reset.user_id],
    ['DELETE FROM sessions WHERE user_id = ?', reset.user_id], // log out every device
  ]);
  await startSession(res, reset.user_id);
  res.redirect(303, '/account?done=password');
});

auth.post('/logout', async (req, res) => {
  const token = readCookie(req, 'session');
  if (token) await db.run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
  res.clearCookie('session', cookieOptions);
  res.redirect(303, '/');
});

auth.get('/account', requireLogin(), async (req, res) => {
  const reviews = await db.all(`SELECT r.rating, p.id, p.name, p.area FROM reviews r JOIN places p ON p.id = r.place_id
    WHERE r.user_id = ? AND p.hidden = 0 ORDER BY r.id DESC`, res.locals.user.id);
  res.render('account', { title: res.locals.t('Your profile'), reviews });
});

auth.post('/account/delete', requireLogin(() => '/account'), async (req, res) => {
  const { id } = res.locals.user;
  const files = await db.all('SELECT ph.file FROM photos ph JOIN reviews r ON r.id = ph.review_id WHERE r.user_id = ?', id);
  await db.batch(deleteUsersSteps('id = ?', id));
  await removePhotos(files.map((f) => f.file));
  res.clearCookie('session', cookieOptions);
  res.redirect(303, '/?done=account_deleted');
});

// Facebook Login (OAuth code flow)
const callback = `${BASE_URL}/auth/facebook/callback`;
const fbCookie = { ...cookieOptions, path: '/auth/facebook' };

auth.get('/auth/facebook', limiter, (req, res) => {
  if (!facebookReady) return res.redirect('/login?error=facebook_setup');
  const state = crypto.randomBytes(24).toString('base64url');
  res.cookie('fb_state', `${state}.${encodeURIComponent(safeNext(req.query.next))}`, { ...fbCookie, encode: String, maxAge: 10 * 60 * 1000 });
  const params = new URLSearchParams({ client_id: FACEBOOK.id, redirect_uri: callback, state, scope: 'public_profile,email', response_type: 'code' });
  res.redirect(`https://www.facebook.com/${FACEBOOK.version}/dialog/oauth?${params}`);
});

auth.get('/auth/facebook/callback', limiter, async (req, res) => {
  const saved = readCookie(req, 'fb_state') || '';
  res.clearCookie('fb_state', fbCookie);
  const dot = saved.indexOf('.');
  const state = saved.slice(0, dot);
  if (!facebookReady || dot < 1 || req.query.state !== state || typeof req.query.code !== 'string') {
    return res.redirect('/login?error=facebook_failed');
  }
  try {
    const graph = `https://graph.facebook.com/${FACEBOOK.version}`;
    const getJson = async (url) => {
      const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`Facebook answered ${r.status}`);
      return r.json();
    };
    const { access_token } = await getJson(`${graph}/oauth/access_token?${new URLSearchParams({
      client_id: FACEBOOK.id, client_secret: FACEBOOK.secret, redirect_uri: callback, code: req.query.code })}`);
    const proof = crypto.createHmac('sha256', FACEBOOK.secret).update(access_token).digest('hex');
    const me = await getJson(`${graph}/me?${new URLSearchParams({ fields: 'id,name,email', access_token, appsecret_proof: proof })}`);
    if (!me.id) throw new Error('Facebook sent no user id');

    let user = await db.get('SELECT id FROM users WHERE facebook_id = ?', me.id);
    if (!user) {
      // Kept apart from a manual profile with the same email: we cannot tell how Facebook checked it.
      const taken = me.email && await db.get('SELECT 1 AS yes FROM users WHERE email = ?', me.email);
      const { lastInsertRowid } = await db.run('INSERT INTO users (name, email, facebook_id) VALUES (?,?,?)',
        String(me.name || 'Facebook user').slice(0, 60), taken ? null : me.email || null, me.id);
      user = { id: lastInsertRowid };
    }
    await startSession(res, user.id);
    res.redirect(safeNext(decodeURIComponent(saved.slice(dot + 1))));
  } catch (err) {
    console.error('Facebook login failed:', err.message);
    res.redirect('/login?error=facebook_failed');
  }
});
