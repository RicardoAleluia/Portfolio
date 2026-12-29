import { useSyncExternalStore } from 'react';
import { EN } from './en.js';

// The portfolio is written in Portuguese; en.js has the English of each text, by the text itself. Nothing needs a name of
// its own: what the pages show goes through `t` in jsx-runtime.js, and what is painted on the room's screens and signs
// goes through it in the canvas (below). To change a text, change it where it is and in en.js.
const KEY = 'idioma';
const first = () => {
  try {
    const said = window.localStorage.getItem(KEY);
    if (said === 'pt' || said === 'en') return said;
  } catch {
    // (No storage: in English, as for anyone who hasn't chosen.)
  }
  return 'en';
};
let now = first();
const listeners = new Set();

const plain = new Map();
const upper = new Map();
const patterns = [];
Object.entries(EN).forEach(([pt, en]) => {
  if (pt.includes('{}')) {
    const parts = pt.split('{}').map(p => p.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&'));
    patterns.push([new RegExp(`^${parts.join('(.+?)')}$`), en]);
    patterns.push([new RegExp(`^${parts.map(p => p.toUpperCase()).join('(.+?)')}$`), en.toUpperCase()]);
  } else {
    plain.set(pt, en);
    upper.set(pt.toUpperCase(), en.toUpperCase());
  }
});

// The English of a text, or null if it has none (a name, a number).
const seek = text => {
  const known = plain.get(text) ?? upper.get(text);
  if (known !== undefined) return known;
  for (const [form, en] of patterns) {
    const found = form.exec(text);
    if (!found) continue;
    let i = 0;
    return en.replace(/\{\}/g, () => translated(found[++i]) ?? found[i]);
  }
  // Something made of parts: lines; columns (which keep their places); a list with dots; "name: value"; "- item".
  const by = (cut, join) => {
    const parts = text.split(cut);
    if (parts.length < 2) return null;
    const english = parts.map(p => (p ? translated(p) : null));
    return english.some(Boolean) ? parts.map((p, i) => english[i] ?? p).join(join) : null;
  };
  if (text.includes('\n')) return by('\n', '\n');
  const column = /^(\S.*?)(\s{2,})(\S.*)$/.exec(text);
  if (column) {
    const [, a, gap, b] = column;
    const [x, y] = [translated(a), translated(b)];
    return x || y ? (x ?? a).padEnd(a.length + gap.length - 1) + ' ' + (y ?? b) : null;
  }
  return by(' · ', ' · ') ?? by(': ', ': ') ?? (text.startsWith('- ') ? by('- ', '- ') : null);
};
const found = new Map();
const translated = text => {
  let en = found.get(text);
  if (en === undefined) {
    const core = text.trim();
    const it = core && /\p{L}/u.test(core) ? seek(core) : null;
    en = it === null ? null : text.replace(core, () => it);
    // (Clocks and counters say something new all the time.)
    if (found.size > 4000) found.clear();
    found.set(text, en);
  }
  return en;
};

let said = false; // (whether anything asked for since has an English of its own)
let asWritten = 0;
/** A text, in the language chosen. */
export const t = text => {
  if (typeof text !== 'string' || asWritten || (now === 'pt' && said)) return text;
  const en = translated(text);
  if (en !== null) said = true;
  else if (import.meta.env.DEV && now === 'en') (window.__missing ??= new Set()).add(text);
  return now === 'en' && en !== null ? en : text;
};
globalThis.portfolioWords = t; // (for jsx-runtime.js)
/** Does something with its words left as they are (code). */
export const verbatim = act => {
  asWritten += 1;
  try {
    return act();
  } finally {
    asWritten -= 1;
  }
};
/** Paints something; says whether it has words that change with the language. */
export const speaks = paint => {
  said = false;
  paint();
  const it = said;
  said = true;
  return it;
};
said = true;

export const lang = () => now;
/** For dates and numbers. */
export const locale = () => (now === 'pt' ? 'pt-PT' : 'en-GB');
export const onLang = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
// (No page around it when the build writes the text: prerender.jsx.)
const sign = () => globalThis.document && (document.documentElement.lang = now);
sign();
export const setLang = to => {
  if (to === now) return;
  now = to;
  try {
    window.localStorage.setItem(KEY, to);
  } catch {
    // (It lasts for this visit.)
  }
  sign();
  listeners.forEach(tell => tell());
};
export const useLang = () => useSyncExternalStore(onLang, lang);

// What is written on a canvas.
const canvas = globalThis.CanvasRenderingContext2D?.prototype;
if (canvas && !canvas.speaks) {
  canvas.speaks = true;
  ['fillText', 'strokeText', 'measureText'].forEach(name => {
    const write = canvas[name];
    canvas[name] = function (text, ...rest) {
      return write.call(this, t(text), ...rest);
    };
  });
}
