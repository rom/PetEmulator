// Internationalisation: the game's text lives in per-language catalogues
// (js/lang/*.js), never in game code. Code asks for a key:
//
//   t('hud.objective', { i: 1, n: 3 })   -> "Objective 1/3" / "Uppdrag 1/3"
//   list('npc.idle.kid')                 -> an array of lines
//
// A catalogue entry is a string with {name} placeholders, a function of the
// parameters (for grammar such as plurals), an array or a nested object.
// A key missing from the current language falls back to English, then to
// the key itself, so a half-finished translation never breaks the game.
//
// Static HTML is translated through attributes:
//   data-i18n="key"                 sets textContent
//   data-i18n-html="key"            sets innerHTML (catalogue text only, never user input)
//   data-i18n-attr="title:key;aria-label:key"

import en from './lang/en.js';
import sv from './lang/sv.js';

export const LANGUAGES = [
  { id: 'en', name: 'English', locale: 'en-GB', flag: '🇬🇧' },
  { id: 'sv', name: 'Svenska', locale: 'sv-SE', flag: '🇸🇪' },
];
const CATALOGUES = { en, sv };

let current = 'en';
const listeners = new Set();

function lookup(cat, key) {
  let v = cat;
  for (const part of key.split('.')) {
    if (v == null || typeof v !== 'object') return undefined;
    v = v[part];
  }
  return v;
}

function raw(key) {
  let v = lookup(CATALOGUES[current], key);
  if (v === undefined && current !== 'en') v = lookup(en, key);
  return v;
}

function fill(s, p) {
  return s.replace(/\{(\w+)\}/g, (m, k) => (p && p[k] !== undefined ? String(p[k]) : m));
}

/** The text for key in the current language, with {placeholders} filled. */
export function t(key, params) {
  const v = raw(key);
  if (typeof v === 'function') return String(v(params || {}));
  if (typeof v === 'string') return fill(v, params);
  if (typeof v === 'number') return String(v);
  return key;
}

/** An array entry (lines, names…); [] if there is none. */
export function list(key) {
  const v = raw(key);
  return Array.isArray(v) ? v : [];
}

/** Any entry as stored (object, array, string or function). */
export function entry(key) { return raw(key); }

/** Whether the current or the fallback language has the key. */
export function has(key) { return raw(key) !== undefined; }

export function lang() { return current; }
export function locale() { return (LANGUAGES.find((l) => l.id === current) || LANGUAGES[0]).locale; }

/** Format a number for the current language (1 234 in Swedish, 1,234 in English). */
export function num(n) { return Math.round(n).toLocaleString(locale()); }

/** Pick the language: an explicit choice, then ?lang=, then the server default, then the browser. */
export function resolveLanguage(choice, serverDefault) {
  const ok = (l) => l && CATALOGUES[l];
  if (choice && choice !== 'auto' && ok(choice)) return choice;
  const q = new URLSearchParams(location.search).get('lang');
  if (ok(q)) return q;
  if (serverDefault && serverDefault !== 'auto' && ok(serverDefault)) return serverDefault;
  for (const l of navigator.languages || [navigator.language || 'en']) {
    const base = String(l).toLowerCase().split('-')[0];
    if (ok(base)) return base;
  }
  return 'en';
}

export function setLanguage(id) {
  if (!CATALOGUES[id]) id = 'en';
  const changed = id !== current;
  current = id;
  document.documentElement.lang = id;
  translateDom(document);
  if (changed) for (const fn of listeners) fn(id);
}

export function onLanguage(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function translateDom(root) {
  for (const e of root.querySelectorAll('[data-i18n]')) e.textContent = t(e.dataset.i18n);
  for (const e of root.querySelectorAll('[data-i18n-html]')) e.innerHTML = t(e.dataset.i18nHtml);
  for (const e of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of e.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (attr && key) e.setAttribute(attr, t(key));
    }
  }
  const title = t('meta.title');
  if (root === document && title !== 'meta.title') document.title = title;
}

/**
 * Give data objects translated text fields: obj[field] becomes a getter for
 * `${prefix}.${field}`, so code keeps reading PETS.goat.name and always gets
 * the current language.
 */
export function localise(obj, prefix, fields) {
  for (const f of fields) {
    Object.defineProperty(obj, f, { get: () => t(`${prefix}.${f}`), enumerable: true, configurable: true });
  }
  return obj;
}

// ---------------------------------------------------------------------------
// Development check: every key of the English catalogue must exist in every
// other catalogue with the same shape (arrays the same length, functions as
// functions). Used by scripts/check-i18n.mjs and the ?debug hook.

export function missingKeys(base = en, other = sv, path = '') {
  const out = [];
  for (const [k, v] of Object.entries(base)) {
    const p = path ? `${path}.${k}` : k;
    const o = other ? other[k] : undefined;
    if (o === undefined) { out.push(`${p}: missing`); continue; }
    if (Array.isArray(v)) {
      if (!Array.isArray(o)) out.push(`${p}: should be a list`);
      else if (o.length !== v.length) out.push(`${p}: ${o.length} items, English has ${v.length}`);
      else v.forEach((x, i) => { if (x && typeof x === 'object' && !Array.isArray(x)) out.push(...missingKeys(x, o[i], `${p}.${i}`)); if (Array.isArray(x) && (!Array.isArray(o[i]) || o[i].length !== x.length)) out.push(`${p}.${i}: shape differs`); });
    } else if (v && typeof v === 'object') {
      out.push(...missingKeys(v, o, p));
    } else if (typeof v === 'function' && typeof o !== 'function' && typeof o !== 'string') {
      out.push(`${p}: should be text or a function`);
    }
  }
  for (const k of Object.keys(other || {})) if (!(k in base)) out.push(`${path ? path + '.' : ''}${k}: not in English`);
  return out;
}
export const CATALOGUE_LIST = CATALOGUES;
