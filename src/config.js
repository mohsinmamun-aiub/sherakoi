import path from 'node:path';
import { existsSync } from 'node:fs';

export const ROOT = path.resolve(import.meta.dirname, '..');
const envFile = path.join(ROOT, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const PORT = Number(process.env.PORT || 3000);
export const BASE_URL = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
export const PRODUCTION = process.env.NODE_ENV === 'production';
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || 'data');
// Online services. When these are empty, the site uses the data folder on this computer.
export const TURSO = { url: process.env.TURSO_DATABASE_URL, token: process.env.TURSO_AUTH_TOKEN };
export const CLOUDINARY = {
  cloud: process.env.CLOUDINARY_CLOUD_NAME,
  key: process.env.CLOUDINARY_API_KEY,
  secret: process.env.CLOUDINARY_API_SECRET,
};
export const cloudinaryReady = Boolean(CLOUDINARY.cloud && CLOUDINARY.key && CLOUDINARY.secret);
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const FACEBOOK = {
  id: process.env.FACEBOOK_APP_ID,
  secret: process.env.FACEBOOK_APP_SECRET,
  version: process.env.FACEBOOK_GRAPH_VERSION || 'v26.0',
};
// Shown on the privacy pages so people can reach whoever runs the site.
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL || '';
export const MAIL = {
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  user: process.env.SMTP_USER,
  pass: process.env.SMTP_PASS,
  brevoKey: process.env.BREVO_API_KEY,
  sender: process.env.MAIL_SENDER || process.env.SMTP_USER,
  from: process.env.MAIL_FROM || `SheraKoi <${process.env.SMTP_USER}>`,
};
export const smtpReady = Boolean(MAIL.host && MAIL.user && MAIL.pass);
export const brevoReady = Boolean(MAIL.brevoKey && MAIL.sender);
export const mailReady = smtpReady || brevoReady;
export const facebookReady = Boolean(FACEBOOK.id && FACEBOOK.secret);

export const CATEGORIES = {
  food: { label: 'Food & restaurants', short: 'Food', phrase: 'food', spend: 'per person' },
  hangout: { label: 'Hangout places', short: 'Hangouts', phrase: 'hangout', spend: 'per person' },
  clothing: { label: 'Clothing stores', short: 'Clothes', phrase: 'clothing store', spend: 'per visit' },
  gadget: { label: 'Gadget stores', short: 'Gadgets', phrase: 'gadget store', spend: 'per visit' },
  tour: { label: 'Tour spots', short: 'Tours', phrase: 'tour spot', spend: 'per person' },
  resort: { label: 'Resorts', short: 'Resorts', phrase: 'resort', spend: 'per person, per night' },
};
export const DIVISIONS = ['Dhaka', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna', 'Barishal', 'Rangpur', 'Mymensingh'];
export const PRICES = {
  1: { symbol: '৳', label: 'Low cost', phrase: 'a low budget' },
  2: { symbol: '৳৳', label: 'Mid-range', phrase: 'a medium budget' },
  3: { symbol: '৳৳৳', label: 'High-end', phrase: 'a high budget' },
};
export const SORTS = { rated: 'Best rated', value: 'Best value for money', cheap: 'Lowest cost' };
