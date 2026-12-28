/**
 * How much this machine can draw, settled once, before anything is built:
 *   'high'    a real graphics card: the room as it was made, nothing taken away
 *   'medium'  graphics that share the processor's memory (Intel Iris and UHD, most laptops)
 *   'low'     phones, tablets and the weakest computers
 *   'least'   phones with little memory or an entry-level chip: the same room, with half of what 'low' keeps
 *   'none'    no WebGL 2, or not even 'least' got through: the same content as a plain page (TextMode)
 *
 * A computer that isn't recognised is taken for a good one: only what is known to be weak is spared.
 * ?qualidade=alta|media|baixa|minima|auto in the address settles it by hand (and is remembered).
 */
const NAMES = { alta: 'high', media: 'medium', baixa: 'low', minima: 'least', high: 'high', medium: 'medium', low: 'low', least: 'least' };
const ORDER = ['high', 'medium', 'low', 'least', 'none'];
const CHOSEN = 'portfolio-qualidade';
const TRYING = 'portfolio-a-abrir'; // (the tier in front of the visitor: still there when the page opens again, it was killed at it)
const CUTS = 'portfolio-cortes'; // (at which tier the last visits were cut short, and how many in a row)
const FELL = 'portfolio-caiu-3'; // (the best tier this machine is known to get through, and when that was found)
const FORGET = 14 * 24 * 3600 * 1000;
const LATELY = 10 * 60 * 1000;

// (Storage may be shut to the page: private windows, cookies refused. local: remembered; session: by this tab alone.)
const read = (key, where = 'localStorage') => {
  try {
    return window[where].getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value, where = 'localStorage') => {
  try {
    if (value === null) window[where].removeItem(key);
    else window[where].setItem(key, value);
  } catch {
    // (Not remembered, then.)
  }
};

/** The card's own name, or null where there is no WebGL 2. */
const cardName = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return null;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    // (A page may only have so many of these at a time: this one goes back at once.)
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return null;
  }
};

// Entry-level phone chips: Adreno up to the 610s, the small Malis (400s, T, G3x, G5x) and PowerVR's GE.
const WEAK = /adreno[^\d]*([345]\d\d|6[01]\d)\b|mali-(\d|t\d|g[35]\d\b)|powervr.*\bge\d/i;

/** Exported to be tried on its own: name of the card → tier, for a computer (touch: false) or a phone. */
export const tierOf = (name, { touch = false, memory = 8 } = {}) => {
  if (name === null) return 'none';
  // (Drawn by the processor alone.)
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'least';
  const least = memory <= 4 ? 'low' : 'medium';
  // (Snapdragon laptops have a phone's name for a card, but it does what a laptop's does.)
  if (!touch && /adreno.*direct3d/i.test(name)) return least;
  // (Of memory the browser only tells the nearest of 2, 4 and 8 GB, and an iPhone nothing at all.)
  if (touch && (memory <= 4 || WEAK.test(name))) return 'least';
  if (touch || /adreno|mali|powervr|immortalis|xclipse|videocore|tegra/i.test(name)) return 'low';
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(name)) return /\bmx ?\d{3}|\bgt ?\d{3,4}m?\b|geforce ?\d{3}(m|mx|a)?\b/i.test(name) ? least : 'high';
  // (Arc is a card of its own with a letter and its figures, A770M or B580; the rest of it comes inside the processor.)
  if (/intel/i.test(name)) return /arc.{0,12}\b[ab]\d{2,3}m?\b/i.test(name) ? 'high' : least;
  // (Radeon the same: a card has a number of its own; inside a processor it is just "Radeon Graphics", "Vega 8" or "780M". Windows calls the Vega 56 and 64 "RX Vega".)
  if (/radeon|\bamd\b/i.test(name)) return /\brx ?\d|\bpro\b|\bwx?\d{4}|\br9\b|\bvii\b|firepro|vega ?(56|64|frontier)|\brx vega\b(?! ?\d)|\bhd ?79\d{2}/i.test(name) ? 'high' : least;
  return 'high';
};

const settle = () => {
  const asked = new URLSearchParams(window.location.search).get('qualidade')?.toLowerCase();
  const card = cardName();
  if (asked === 'auto') {
    // (With no card to try again with, the fall isn't forgotten: the browser refuses one for a while after losing two.)
    (card === null ? [CHOSEN] : [CHOSEN, FELL]).forEach(key => write(key, null));
    // (Asked for once: left in the address, a machine that can't manage it would be made to try at every visit.)
    const url = new URL(window.location.href);
    url.searchParams.delete('qualidade');
    window.history.replaceState(null, '', url);
  }
  if (NAMES[asked]) write(CHOSEN, NAMES[asked]);

  // (An iPad with a trackpad says it has a mouse, but there is no holding it there; a Mac has no fingers on it.)
  const touch = window.matchMedia('(pointer: coarse)').matches || (/apple/i.test(card ?? '') && navigator.maxTouchPoints > 1);
  const chosen = NAMES[asked] ?? NAMES[read(CHOSEN)];
  const natural = tierOf(card, { touch, memory: navigator.deviceMemory ?? 8 });
  let tier = card !== null && chosen ? chosen : natural;

  // The last visit was cut short while the room was being opened (a phone out of memory closes the page without a
  // word): this one asks for less than that one did. A good computer is never sent down this way, nor is what was
  // chosen by hand.
  // It is only sure when the page is opened again where it died, in this same tab. Closed by an impatient visitor while
  // it was busy opening, it has no time to take the mark off, and leaves it to the next visit just the same: from other
  // visits it takes three in a row, with the room never once opened. (And one that is still being renewed is of a page
  // open in another window.)
  const [cut, seen] = (read(TRYING) ?? '').split('|');
  const here = Date.now() - Number(read(TRYING, 'sessionStorage') ?? 0) < LATELY && performance.getEntriesByType('navigation')[0]?.type === 'reload';
  const gone = !here && Date.now() - Number(seen) > 15000;
  [undefined, 'sessionStorage'].forEach(where => write(TRYING, null, where));
  if (!chosen && natural !== 'high') {
    const [fell, when] = (read(FELL) ?? '').split('|');
    if (fell && Date.now() - Number(when) > FORGET) write(FELL, null);
    else if (ORDER.indexOf(fell) > ORDER.indexOf(tier)) tier = fell;
    const [at, times] = (read(CUTS) ?? '').split('|');
    const cuts = gone && cut === tier ? (at === tier ? Number(times) : 0) + 1 : 0;
    if (cuts) write(CUTS, `${tier}|${cuts}`);
    if (cut === tier && (here || cuts >= 3) && tier !== 'none') {
      write(CUTS, null);
      write(FELL, `${(tier = ORDER[ORDER.indexOf(tier) + 1])}|${Date.now()}`);
    }
  }
  return { tier, card, touch, chosen: chosen ?? null };
};

const settled = settle();
export const TIER = settled.tier;
export const CARD = settled.card;
export const TOUCH = settled.touch;
/** (Whether it is as it is because the room gave up here, and not for want of a card.) */
export const FALLEN = read(FELL) !== null || Boolean(window.history.state?.again);
// (For the style sheets.)
document.documentElement.dataset.tier = TIER === 'least' ? 'low' : TIER;
if (TOUCH) document.documentElement.dataset.touch = '';
export const isHigh = TIER === 'high';
export const isLeast = TIER === 'least';
/** (Whatever 'low' goes without, 'least' does too.) */
export const isLow = TIER === 'low' || isLeast;
/** One of them, by the tier: byTier(as it was made, medium, low, least: as low unless told). */
export const byTier = (high, medium, low, least = low) => (TIER === 'high' ? high : TIER === 'medium' ? medium : isLeast ? least : low);

// While the room is being opened in front of the visitor a mark is kept of it, renewed all along, so that being closed by
// the machine (no goodbye, no error: the page is simply gone) can be told from being left.
let beat = 0;
const mark = () => {
  const on = !document.hidden;
  write(TRYING, on ? `${TIER}|${Date.now()}` : null);
  write(TRYING, on ? String(Date.now()) : null, 'sessionStorage');
};
const unmark = () => [undefined, 'sessionStorage'].forEach(where => write(TRYING, null, where));
export const opening = {
  /** The room is there: if visits were cut short before, it wasn't by the machine. */
  done: () => write(CUTS, null),
  begin() {
    if (isHigh) return;
    mark();
    beat = window.setInterval(mark, 3000);
    document.addEventListener('visibilitychange', mark);
    window.addEventListener('pagehide', unmark);
  },
  end() {
    if (isHigh) return;
    unmark();
    window.clearInterval(beat);
    document.removeEventListener('visibilitychange', mark);
    window.removeEventListener('pagehide', unmark);
  }
};

// When the page last came back to the front. (A phone takes the card away from a page that is put aside, and the page
// is only told once it is back.)
let back = -Infinity;
const came = () => document.hidden || (back = performance.now());
document.addEventListener('visibilitychange', came);
window.addEventListener('pageshow', event => event.persisted && came());

const reload = () => {
  if (document.hidden) document.addEventListener('visibilitychange', () => window.location.reload(), { once: true });
  else window.location.reload();
  return true;
};
// How often the page has been opened again just as it was, lately. (Kept with its place in the browser's history, which
// a reload leaves as it is and works with storage shut.)
const triedAgain = () => {
  const { times = 0, at = 0 } = window.history.state?.again ?? {};
  if (Date.now() - at < LATELY && times >= 2) return true;
  window.history.replaceState({ ...window.history.state, again: { times: Date.now() - at < LATELY ? times + 1 : 1, at: Date.now() } }, '');
  return false;
};

/**
 * The room can't go on: the page is opened again, with less in it from now on if it was too much for the machine
 * (heavy), just as it was if it wasn't (a file that didn't come). Says whether it is; if not, there is no more to try.
 */
export const openAgain = heavy => {
  opening.end();
  if (heavy && isHigh) return false;
  if (heavy && (document.hidden || performance.now() - back < 10000)) return reload();
  if (heavy && !settled.chosen) {
    const less = `${ORDER[ORDER.indexOf(TIER) + 1]}|${Date.now()}`;
    write(FELL, less);
    if (read(FELL) === less) return reload();
  }
  return !triedAgain() && reload();
};
