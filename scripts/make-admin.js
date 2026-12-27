// Lists members, or makes one an admin: npm run make-admin -- <member number>
import { db } from '../src/db.js';

const id = process.argv[2];
if (id) {
  const { changes } = await db.run('UPDATE users SET is_admin = 1 WHERE id = ? AND is_demo = 0', Number(id) || 0);
  console.log(changes ? `Member ${id} is now an admin.` : `There is no member ${id}.`);
} else {
  const members = await db.all('SELECT id, name, is_admin, created_at FROM users WHERE is_demo = 0 ORDER BY id');
  if (members.length) {
    console.table(members.map((m) => ({ number: m.id, name: m.name, admin: m.is_admin ? 'yes' : '', joined: m.created_at })));
    console.log('Make one an admin by adding its number to the end of the same command.');
  } else console.log('No members yet. Log in on the site first.');
}
db.close();
