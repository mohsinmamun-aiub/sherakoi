// English is written directly in the pages, as t('...'). Bangla comes from src/bn.js, looked up by that
// English text. Anything without a translation is shown in English. A test checks that none is missing.
import { text, places } from './bn.js';

export const LANGS = ['en', 'bn'];
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, vars, clean = (v) => v) => s.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? clean(String(vars[key])) : all));

function translator(lang) {
  const bn = lang === 'bn';
  const look = (s) => (bn && text[s]) || s;
  const num = (n) => (bn ? String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : String(n));
  return {
    lang, bn, num,
    /** Plain text: print it with <%= %>. */
    t: (s, vars = {}) => fill(look(s), vars),
    /** Text with links or bold in it: print it with <%- %>. The values put into it are escaped. */
    th: (s, vars = {}) => fill(look(s), vars, escapeHtml),
    /** The name, area or description of a starter place. What members write stays as they wrote it. */
    tp: (s) => (bn && places[s]) || s,
    taka: (n) => `৳${num(Math.round(n).toLocaleString('en-IN'))}`,
    reviewCount: (n) => (bn ? `${num(n)}টি রিভিউ` : `${n} review${n === 1 ? '' : 's'}`),
    placeCount: (n) => (bn ? `${num(n)}টি জায়গা` : `${n} place${n === 1 ? '' : 's'}`),
  };
}
export const translators = { en: translator('en'), bn: translator('bn') };

/** English texts of starter places whose Bangla contains the search words, so Bangla searches find them. */
export function englishFor(query) {
  const q = query.normalize('NFC');
  return /[\u0980-\u09ff]/.test(q) ? Object.keys(places).filter((en) => places[en].normalize('NFC').includes(q)) : [];
}
