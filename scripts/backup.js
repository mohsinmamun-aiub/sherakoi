// Saves every table and photo into data/backups/<time> on this computer, from the local or the live site.
// The file holds members' emails and scrambled passwords: keep it private.
import path from 'node:path';
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { db } from '../src/db.js';
import { photoUrl } from '../src/photos.js';
import { DATA_DIR, UPLOAD_DIR, TURSO, cloudinaryReady } from '../src/config.js';

const target = path.join(DATA_DIR, 'backups', `${TURSO.url ? 'live' : 'local'}-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}`);
mkdirSync(path.join(target, 'photos'), { recursive: true });

const tables = {};
for (const table of ['users', 'places', 'reviews', 'photos']) tables[table] = await db.all(`SELECT * FROM ${table} ORDER BY id`);
writeFileSync(path.join(target, 'data.json'), JSON.stringify(tables, null, 2));

let missing = 0;
for (const { file } of tables.photos) {
  const copy = path.join(target, 'photos', path.basename(file));
  try {
    if (cloudinaryReady) {
      const r = await fetch(photoUrl(file), { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`answered ${r.status}`);
      writeFileSync(copy, Buffer.from(await r.arrayBuffer()));
    } else copyFileSync(path.join(UPLOAD_DIR, file), copy);
  } catch (err) {
    missing++;
    console.error(`Photo ${file} was not saved: ${err.message}`);
  }
}
console.log(`Backup saved in ${target}: ${tables.users.length} members, ${tables.reviews.length} reviews, ${tables.photos.length - missing} of ${tables.photos.length} photos.`);
db.close();
if (missing) process.exitCode = 1;
