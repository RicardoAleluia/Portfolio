import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

// Scrolling, for a desktop shown in upright strips that are each a copy of it. The browser would move one strip and
// the others a moment later, and a page would look cut in slices: so all of it is done here, every copy in the same
// frame, with the desktop's own slim bars. What scrolls has the class `pc-scroll` and <Bars /> as its first child;
// with data-line (the height of a line) it always comes to rest on whole lines.
export const Bars = () => (
  <>
    <u className="pc-thumb is-y" aria-hidden="true" />
    <u className="pc-thumb is-x" aria-hidden="true" />
  </>
);

const PAD = 4;
const SHORT = 32;
const clamp = (v, max) => Math.max(0, Math.min(max, v));
const rooms = el => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight];

// Where a bar's thumb goes, for a page of `all` seen through `view`, scrolled by `at`.
const thumb = (all, view, at) => {
  const long = Math.max(SHORT, ((view - PAD * 2) * view) / all);
  return { long, way: view - PAD * 2 - long, from: at + PAD + (view - PAD * 2 - long) * (at / Math.max(1, all - view)) };
};

/** rootRef: the monitor. `sliced`: it is made of `.desk-strip`s. Returns the handler for its scroll events. */
export function useScroll(rootRef, sliced) {
  const moving = useRef(null); // { els, raw: [x, y] wanted, goal: [x, y] whole lines of it, at: [x, y], frame, last }

  // The same page in every strip.
  const copies = useCallback(
    el => {
      const strip = sliced && el.closest('.desk-strip');
      if (!strip) return [el];
      const i = [...strip.querySelectorAll('.pc-scroll')].indexOf(el);
      return [...rootRef.current.querySelectorAll('.desk-strip')].map(s => s.querySelectorAll('.pc-scroll')[i]).filter(Boolean);
    },
    [rootRef, sliced]
  );

  const place = useCallback((els, [x, y], size) => {
    const [el] = els;
    const [w, h, W, H] = size ?? [el.scrollWidth, el.scrollHeight, el.clientWidth, el.clientHeight];
    const [sx, sy] = [clamp(x, w - W), clamp(y, h - H)];
    const [tx, ty] = [thumb(w, W, sx), thumb(h, H, sy)];
    els.forEach(e => {
      if (Math.abs(e.scrollLeft - sx) > 0.4) e.scrollLeft = sx;
      if (Math.abs(e.scrollTop - sy) > 0.4) e.scrollTop = sy;
      const [bar, low] = [e.children[0], e.children[1]];
      bar.style.cssText = h > H + 1 ? `display:block;height:${ty.long}px;transform:translate(${sx}px,${ty.from}px)` : '';
      low.style.cssText = w > W + 1 ? `display:block;width:${W}px;transform:translate(${sx}px,${sy}px);--long:${tx.long}px;--from:${tx.from - sx}px` : '';
      e.toggleAttribute('data-above', sy > 1);
      e.toggleAttribute('data-below', sy < h - H - 1);
    });
  }, []);

  const step = useCallback(
    time => {
      const m = moving.current;
      if (!m) return;
      const k = 1 - Math.exp(-Math.min(50, time - (m.last ?? time - 16)) / 55);
      m.last = time;
      m.at = m.at.map((v, i) => (Math.abs(m.goal[i] - v) < 0.6 ? m.goal[i] : v + (m.goal[i] - v) * k));
      place(m.els, m.at);
      m.frame = m.at.every((v, i) => v === m.goal[i]) ? 0 : requestAnimationFrame(step);
    },
    [place]
  );

  useEffect(() => {
    const root = rootRef.current;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const go = (el, by, atOnce) => {
      const room = rooms(el);
      let m = moving.current;
      // (Small turns of the wheel add up, though it only ever rests on whole lines.)
      if (!m || !m.els.includes(el) || (!m.frame && performance.now() - m.when > 400)) {
        if (m?.frame) cancelAnimationFrame(m.frame);
        m = moving.current = { els: copies(el), raw: [el.scrollLeft, el.scrollTop], at: [el.scrollLeft, el.scrollTop], frame: 0 };
      }
      m.when = performance.now();
      const line = Number(el.dataset.line) || 0;
      m.raw = m.raw.map((v, i) => clamp(v + by[i], room[i]));
      m.goal = [m.raw[0], line ? clamp(Math.round(m.raw[1] / line) * line, room[1]) : m.raw[1]];
      if (atOnce || calm.matches) m.at = m.goal;
      if (!m.frame) {
        m.last = undefined;
        m.frame = requestAnimationFrame(step);
      }
    };
    const onWheel = event => {
      if (event.ctrlKey) return;
      event.preventDefault();
      const unit = [1, 19, 300][event.deltaMode];
      const by = (event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY]).map(v => v * unit);
      const way = Math.abs(by[0]) > Math.abs(by[1]) ? 0 : 1;
      const el = event.target.closest?.('.pc-scroll');
      if (el && rooms(el)[way] > 1) go(el, way ? [0, by[1]] : [by[0], 0]);
    };
    // A bar's thumb, held and pulled.
    const onDown = event => {
      const held = event.target.closest?.('.pc-thumb');
      if (!held || event.button !== 0) return;
      event.preventDefault();
      const el = held.parentElement;
      const down = held.classList.contains('is-y');
      const { way } = down ? thumb(el.scrollHeight, el.clientHeight, 0) : thumb(el.scrollWidth, el.clientWidth, 0);
      const ratio = rooms(el)[down ? 1 : 0] / Math.max(1, way);
      let was = down ? event.clientY : event.clientX;
      const marks = copies(el).map(e => e.children[down ? 0 : 1]);
      marks.forEach(t => t.setAttribute('data-held', ''));
      const move = e => {
        const now = down ? e.clientY : e.clientX;
        go(el, down ? [0, (now - was) * ratio] : [(now - was) * ratio, 0], true);
        was = now;
      };
      const end = () => {
        marks.forEach(t => t.removeAttribute('data-held'));
        window.removeEventListener('pointermove', move);
        ['pointerup', 'pointercancel'].forEach(name => window.removeEventListener(name, end));
      };
      window.addEventListener('pointermove', move);
      ['pointerup', 'pointercancel'].forEach(name => window.addEventListener(name, end));
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('pointerdown', onDown);
    return () => {
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('pointerdown', onDown);
      cancelAnimationFrame(moving.current?.frame);
      moving.current = null;
    };
  }, [rootRef, copies, step]);

  // Something new on the desktop, or another size of window: the bars follow. (Measured without them.)
  useLayoutEffect(() => {
    const root = rootRef.current;
    const first = (sliced && root.querySelector('.desk-strip')) || root;
    const pages = [...first.querySelectorAll('.pc-scroll')].filter(el => el.clientHeight);
    if (!pages.length) return;
    pages.forEach(el => [el.children[0], el.children[1]].forEach(t => (t.style.display = 'none')));
    const sizes = pages.map(el => [el.scrollWidth, el.scrollHeight, el.clientWidth, el.clientHeight, el.scrollLeft, el.scrollTop]);
    pages.forEach((el, i) => place(copies(el), sizes[i].slice(4), sizes[i]));
  });

  // Moved in some other way (the keyboard, the caret at the end of a text, a program): the other strips too.
  return useCallback(
    event => {
      const el = event.target;
      if (!el.classList?.contains('pc-scroll') || (moving.current?.frame && moving.current.els.includes(el))) return;
      place(copies(el), [el.scrollLeft, el.scrollTop]);
    },
    [copies, place]
  );
}
