import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DATA_DIR, TURSO } from './config.js';
import { places } from './seed-places.js';

// Two databases behind one small interface: a file on this computer, or Turso online.
//   get(sql, ...args) -> first row    all(sql, ...args) -> rows
//   run(sql, ...args) -> { changes, lastInsertRowid }
//   batch([[sql, ...args], ...]) -> runs them in order, all or nothing
async function openLocal() {
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync(DATA_DIR, { recursive: true });
  const file = new DatabaseSync(path.join(DATA_DIR, 'sherakoi.db'));
  file.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return {
    get: async (sql, ...args) => file.prepare(sql).get(...args),
    all: async (sql, ...args) => file.prepare(sql).all(...args),
    run: async (sql, ...args) => file.prepare(sql).run(...args),
    batch: async (steps) => {
      file.exec('BEGIN IMMEDIATE');
      try {
        for (const [sql, ...args] of steps) file.prepare(sql).run(...args);
        file.exec('COMMIT');
      } catch (err) {
        file.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => file.close(),
  };
}

async function openTurso() {
  const { createClient } = await import('@libsql/client');
  const client = createClient({ url: TURSO.url, authToken: TURSO.token });
  const query = async (sql, args) => {
    const { columns, rows } = await client.execute({ sql, args });
    return rows.map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i]])));
  };
  return {
    get: async (sql, ...args) => (await query(sql, args))[0],
    all: (sql, ...args) => query(sql, args),
    run: async (sql, ...args) => {
      const r = await client.execute({ sql, args });
      return { changes: r.rowsAffected, lastInsertRowid: Number(r.lastInsertRowid ?? 0) };
    },
    batch: (steps) => client.batch(steps.map(([sql, ...args]) => ({ sql, args })), 'write'),
    close: () => client.close(),
  };
}

export const db = TURSO.url ? await openTurso() : await openLocal();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE COLLATE NOCASE,
  password_hash TEXT,
  facebook_id TEXT UNIQUE,
  is_admin INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_signups (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  name TEXT NOT NULL,
  next TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS places (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  division TEXT NOT NULL,
  area TEXT NOT NULL,
  known_for TEXT NOT NULL,
  price_level INTEGER NOT NULL CHECK (price_level BETWEEN 1 AND 3),
  added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS places_category ON places(category, division);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  place_id INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  value_rating INTEGER NOT NULL CHECK (value_rating BETWEEN 1 AND 5),
  spent INTEGER,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (place_id, user_id)
);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY,
  review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  file TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS photos_review ON photos(review_id);
`;
await db.batch(SCHEMA.split(';').map((s) => s.trim()).filter(Boolean).map((sql) => [sql]));

if ((await db.get('SELECT COUNT(*) n FROM places')).n === 0) {
  await db.batch(places.map((p) => ['INSERT INTO places (category, name, division, area, known_for, price_level) VALUES (?,?,?,?,?,?)', ...p]));
}

/** Steps that delete matching users and all they own. Spelled out, not left to foreign keys: Turso may have those off. */
export const deleteUsersSteps = (where, ...args) => {
  const users = `(SELECT id FROM users WHERE ${where})`;
  return [
    [`DELETE FROM photos WHERE review_id IN (SELECT id FROM reviews WHERE user_id IN ${users})`, ...args],
    [`DELETE FROM reviews WHERE user_id IN ${users}`, ...args],
    [`DELETE FROM sessions WHERE user_id IN ${users}`, ...args],
    [`DELETE FROM password_resets WHERE user_id IN ${users}`, ...args],
    [`UPDATE places SET added_by = NULL WHERE added_by IN ${users}`, ...args],
    [`DELETE FROM users WHERE ${where}`, ...args],
  ];
};
