import crypto from 'node:crypto';
import path from 'node:path';
import { writeFile, rm } from 'node:fs/promises';
import multer from 'multer';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { UPLOAD_DIR, CLOUDINARY, cloudinaryReady } from './config.js';

// Small servers have little memory: work on one photo at a time and keep nothing cached.
sharp.concurrency(1);
sharp.cache(false);
if (!cloudinaryReady) mkdirSync(UPLOAD_DIR, { recursive: true });

export const MAX_PHOTOS = 4;
const MAX_MB = 8;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1024 * 1024, files: MAX_PHOTOS, fields: 10 } })
  .array('photos', MAX_PHOTOS);

/** Parses the form; a bad upload becomes req.uploadError so the page can explain it. */
export const parsePhotos = (req, res, next) => upload(req, res, (err) => {
  if (err) {
    req.uploadError = err.code === 'LIMIT_FILE_SIZE' ? res.locals.t('Each photo must be under {n} MB.', { n: res.locals.num(MAX_MB) })
      : ['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(err.code) ? res.locals.t('Add up to {n} photos.', { n: res.locals.num(MAX_PHOTOS) })
        : res.locals.t('The photos could not be read. Try again.');
  }
  next();
});

const publicId = (name) => `sherakoi/${name.replace(/\.webp$/, '')}`;

async function cloudinary(action, fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloud}/image/${action}`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Basic ${Buffer.from(`${CLOUDINARY.key}:${CLOUDINARY.secret}`).toString('base64')}` },
  });
  if (!r.ok) throw new Error(`Cloudinary answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

const store = cloudinaryReady
  ? {
    save: (name, data) => cloudinary('upload', { public_id: publicId(name), file: new Blob([data], { type: 'image/webp' }) }),
    remove: (name) => cloudinary('destroy', { public_id: publicId(name), invalidate: 'true' }),
    url: (name) => `https://res.cloudinary.com/${CLOUDINARY.cloud}/image/upload/${publicId(name)}.webp`,
  }
  : {
    save: (name, data) => writeFile(path.join(UPLOAD_DIR, name), data),
    remove: (name) => rm(path.join(UPLOAD_DIR, path.basename(name)), { force: true }),
    url: (name) => `/uploads/${name}`,
  };
export const photoUrl = store.url;

/** Re-encodes to WebP: proves each file is an image and strips GPS and camera data. */
export async function savePhotos(files = []) {
  const images = [];
  for (const f of files) {
    try {
      images.push(await sharp(f.buffer, { limitInputPixels: 60_000_000 }).rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer());
    } catch (err) {
      throw Object.assign(err, { badPhoto: true });
    }
  }
  const names = images.map(() => `${crypto.randomUUID()}.webp`);
  const results = await Promise.allSettled(images.map((data, i) => store.save(names[i], data)));
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) {
    await removePhotos(names);
    throw failed.reason;
  }
  return names;
}

/** Never fails the page: a photo left behind is no longer linked from anywhere. */
export async function removePhotos(names) {
  for (const r of await Promise.allSettled(names.map((n) => store.remove(n)))) {
    if (r.status === 'rejected') console.error('A photo could not be removed:', r.reason.message);
  }
}
