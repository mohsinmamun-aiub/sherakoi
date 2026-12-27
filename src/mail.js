import nodemailer from 'nodemailer';
import { MAIL, PRODUCTION, smtpReady, brevoReady } from './config.js';

const transport = smtpReady && !brevoReady && nodemailer.createTransport({
  host: MAIL.host, port: MAIL.port, secure: MAIL.port === 465, requireTLS: MAIL.port !== 465,
  auth: { user: MAIL.user, pass: MAIL.pass },
  connectionTimeout: 15_000, socketTimeout: 20_000,
});

// Free hosts block normal email (SMTP), so online the site uses Brevo's web address instead.
async function sendWithBrevo({ to, subject, text }) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: { 'api-key': MAIL.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'SheraKoi', email: MAIL.sender }, to: [{ email: to }], subject, textContent: text }),
  });
  if (!r.ok) throw new Error(`Brevo answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

export const mailer = {
  async send({ to, subject, text }) {
    if (brevoReady) return sendWithBrevo({ to, subject, text });
    if (transport) return transport.sendMail({ from: MAIL.from, to, subject, text });
    // Reset links are as good as passwords, so only ever print them on a developer's computer.
    if (PRODUCTION) throw new Error('Email is not set up: fill in the Brevo or SMTP settings');
    console.log(`\n--- Email not set up, so it is shown here ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
  },
};
