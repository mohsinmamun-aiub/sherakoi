import { db } from './db.js';
import { englishFor } from './i18n.js';

// A place starts from PRIOR_WEIGHT imaginary reviews at PRIOR_SCORE, so a single
// 5-star review cannot outrank a place that many people rated highly.
export const PRIOR_WEIGHT = 5;
export const PRIOR_SCORE = 3.5;
const weighted = (col) =>
  `(COALESCE(SUM(r.${col}), 0) + ${PRIOR_WEIGHT * PRIOR_SCORE}) / (COUNT(r.id) + ${PRIOR_WEIGHT})`;

const SELECT = `
  SELECT p.*, COUNT(r.id) AS reviews, AVG(r.rating) AS avg_rating, AVG(r.value_rating) AS avg_value,
    AVG(r.spent) AS avg_spent, ${weighted('rating')} AS score, ${weighted('value_rating')} AS value_score,
    (SELECT ph.file FROM photos ph JOIN reviews r2 ON r2.id = ph.review_id
      WHERE r2.place_id = p.id ORDER BY ph.id DESC LIMIT 1) AS photo
  FROM places p LEFT JOIN reviews r ON r.place_id = p.id`;

const ORDER = {
  rated: 'score DESC, reviews DESC',
  value: 'value_score DESC, reviews DESC',
  cheap: 'p.price_level ASC, avg_spent IS NULL, avg_spent ASC, score DESC',
};

/** Places with reviews come first, in rank order; places without any follow. */
export function listPlaces({ category, division, price, q, sort = 'rated', limit = 100 } = {}) {
  const where = ['p.hidden = 0'];
  const args = [];
  if (category) { where.push('p.category = ?'); args.push(category); }
  if (division) { where.push('p.division = ?'); args.push(division); }
  if (price) { where.push('p.price_level = ?'); args.push(price); }
  if (q) {
    // Starter places are stored in English, so a Bangla search also looks for their English texts.
    const same = englishFor(q);
    const list = same.map(() => '?').join(',');
    where.push(`((p.name || ' ' || p.area || ' ' || p.known_for || ' ' || p.division) LIKE ? ESCAPE '\\'
      ${same.length ? `OR p.name IN (${list}) OR p.area IN (${list}) OR p.known_for IN (${list})` : ''})`);
    args.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`, ...same, ...same, ...same);
  }
  return db.all(`${SELECT} WHERE ${where.join(' AND ')} GROUP BY p.id
    ORDER BY COUNT(r.id) = 0, ${ORDER[sort]}, p.name LIMIT ?`, ...args, limit);
}

export const countPlaces = async () => Object.fromEntries(
  (await db.all('SELECT category, COUNT(*) AS n FROM places WHERE hidden = 0 GROUP BY category')).map((r) => [r.category, r.n]));

export const getPlace = (id) => db.get(`${SELECT} WHERE p.id = ? AND p.hidden = 0 GROUP BY p.id`, id);

export async function getReviews(placeId) {
  const [reviews, photos] = await Promise.all([
    db.all(`SELECT r.*, u.name AS author, u.is_demo FROM reviews r
      JOIN users u ON u.id = r.user_id WHERE r.place_id = ? ORDER BY r.created_at DESC, r.id DESC`, placeId),
    db.all('SELECT ph.review_id, ph.file FROM photos ph JOIN reviews r ON r.id = ph.review_id WHERE r.place_id = ? ORDER BY ph.id', placeId),
  ]);
  return reviews.map((r) => ({ ...r, photos: photos.filter((p) => p.review_id === r.id).map((p) => p.file) }));
}

// Asked on every page, so the answer is kept for a minute.
let demo = { until: 0, value: false };
export async function hasDemo() {
  if (Date.now() > demo.until) {
    demo = { until: Date.now() + 60_000, value: Boolean(await db.get('SELECT 1 AS yes FROM users WHERE is_demo = 1 LIMIT 1')) };
  }
  return demo.value;
}

export const placeUrl = (p) =>
  `/place/${p.id}-${p.name.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}`;
