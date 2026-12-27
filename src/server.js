import { app } from './app.js';
import { db } from './db.js';
import { hasDemo } from './places.js';
import { PORT, BASE_URL, CONTACT_EMAIL, PRODUCTION, TURSO, cloudinaryReady, mailReady, facebookReady } from './config.js';

// Refuse to go live half set up: these problems would otherwise only show once visitors hit them.
if (PRODUCTION) {
  const problems = [
    !BASE_URL.startsWith('https://') && 'BASE_URL must be the public address and start with https://',
    !mailReady && 'BREVO_API_KEY and MAIL_SENDER (or the SMTP settings) are needed: manual sign-up depends on email',
    !(TURSO.url && cloudinaryReady) && !process.env.DATA_DIR && 'TURSO_ and CLOUDINARY_ settings are needed, or reviews and photos would be lost at every restart. With a permanent disk, set DATA_DIR instead',
    !CONTACT_EMAIL && 'CONTACT_EMAIL is needed for the privacy pages',
    !process.env.TRUST_PROXY && 'TRUST_PROXY is needed, or all visitors share one login limit',
    await hasDemo() && 'Sample reviews are still in the database. Run: npm run demo:clear',
  ].filter(Boolean);
  if (problems.length) {
    console.error(`SheraKoi cannot start in live mode:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  if (!facebookReady) console.warn('Facebook keys are missing, so the Facebook button is hidden.');
}

const server = app.listen(PORT, (err) => {
  if (err) throw err;
  console.log(`SheraKoi is running at ${BASE_URL}`);
});

// Hosts send SIGTERM before each update: finish open requests, then close the database cleanly.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(() => { db.close(); process.exit(0); });
    server.closeIdleConnections();
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
