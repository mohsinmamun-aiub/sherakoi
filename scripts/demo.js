// Adds or removes clearly labelled sample reviews so the ranking can be tried out.
import { db, deleteUsersSteps } from '../src/db.js';
import { PRODUCTION, TURSO } from '../src/config.js';

const clear = () => db.batch(deleteUsersSteps('is_demo = 1'));

if (process.argv[2] === 'clear') {
  await clear();
  console.log('Sample reviews removed.');
} else if (process.argv[2] === 'add' && (PRODUCTION || TURSO.url)) {
  console.log('Sample reviews are only for testing on your own computer, not for the live site.');
} else if (process.argv[2] === 'add') {
  await clear();
  const users = [];
  for (let i = 1; i <= 8; i++) users.push((await db.run('INSERT INTO users (name, is_demo) VALUES (?, 1)', `Sample reviewer ${i}`)).lastInsertRowid);
  const steps = [];
  const spend = {
    food: [220, 450, 900], hangout: [150, 500, 900], clothing: [900, 2200, 4500],
    gadget: [1500, 9000, 20000], tour: [2500, 7000, 14000], resort: [3000, 5500, 12000],
  };
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const star = (base) => Math.max(1, Math.min(5, Math.round(base + rand() * 2 - 1)));
  for (const p of await db.all('SELECT * FROM places')) {
      const base = 3.2 + rand() * 1.6;
      const count = Math.floor(rand() * 9); // some places stay unreviewed
      for (const u of users.slice(0, count)) {
        const spent = Math.round((spend[p.category][p.price_level - 1] * (0.8 + rand() * 0.4)) / 10) * 10;
        steps.push(['INSERT INTO reviews (place_id, user_id, rating, value_rating, spent, body) VALUES (?,?,?,?,?,?)', p.id, u, star(base), star(base + (2 - p.price_level) * 0.4), spent,
          'Sample review, written to test the ranking. It is not a real opinion of this place.']);
      }
    }
  await db.batch(steps);
  console.log('Sample reviews added. Remove them with: npm run demo:clear');
} else {
  console.log('Use: npm run demo:add  or  npm run demo:clear');
}
db.close();
