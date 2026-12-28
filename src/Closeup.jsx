import { useEffect, useRef, useState } from 'react';
import { LENSES } from './holo/lenses';
import { TOUCH } from './lib/tier';
import { PINCH } from './Touch';
import './Closeup.css';

// What lies over the room while the visitor leans in to something: the arrows that lead from one of the
// desk's screens to the next, and the eyepiece of the telescope.

export const SCREENS = [
  { id: 'formacao', name: 'Formação' },
  { id: 'projetos', name: 'Computador' },
  { id: 'competencias', name: 'Competências' }
];

/**
 * at: the screen in view; onGo(id): to another; onBack(): away from the desk; touch(what, x, y): the pointer or a key on
 * the side screen in view (holo/sidescreens.js), which says whether there is something there. slide(dx, dy, by): the
 * fingers go along the screen, or nearer to it.
 */
export function ScreenNav({ at, onGo, onBack, touch, slide }) {
  const fingers = useRef(new Map());
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => {
    if (!TOUCH || zoomed || at === 'projetos') return undefined;
    const id = window.setTimeout(() => setZoomed(true), 6000);
    return () => window.clearTimeout(id);
  }, [at, zoomed]);
  const apart = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  // (A tap is pressed when it is lifted, if it went nowhere; there is no pointing at things beforehand.)
  const byFinger = {
    onPointerDown(event) {
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const { clientX: x, clientY: y } = event;
      fingers.current.set(event.pointerId, { x, y, x0: x, y0: y, far: 0, alone: !fingers.current.size });
      if (fingers.current.size > 1) fingers.current.forEach(f => (f.alone = false));
    },
    onPointerMove(event) {
      const f = fingers.current.get(event.pointerId);
      if (!f) return;
      const { clientX: x, clientY: y } = event;
      const [dx, dy] = [x - f.x, y - f.y];
      const before = fingers.current.size === 2 ? apart() : 0;
      Object.assign(f, { x, y, far: Math.max(f.far, Math.hypot(x - f.x0, y - f.y0)) });
      if (before) (slide(dx / 2, dy / 2, apart() / before), setZoomed(true));
      else if (f.far > 8) slide(dx, dy);
    },
    onPointerUp(event) {
      const f = fingers.current.get(event.pointerId);
      fingers.current.delete(event.pointerId);
      if (f?.alone && f.far <= 8) touch('press', event.clientX, event.clientY);
    },
    onPointerCancel: event => fingers.current.delete(event.pointerId),
    onTouchEnd: event => event.cancelable && event.preventDefault()
  };
  const i = SCREENS.findIndex(s => s.id === at);
  const [before, after] = [SCREENS[i - 1], SCREENS[i + 1]];
  useEffect(() => {
    const onKey = event => {
      if (event.target.closest?.('input, textarea, [contenteditable]') || event.ctrlKey || event.altKey || event.metaKey) return;
      const to = event.key === 'ArrowLeft' ? before : event.key === 'ArrowRight' ? after : null;
      if (at !== 'projetos' && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        touch(event.key === 'ArrowUp' ? 'up' : 'down');
        return;
      }
      // (On the computer Esc and Space belong to what is open in it.)
      const back = at !== 'projetos' && ['Escape', ' ', 'Backspace'].includes(event.key);
      if (!to && !back) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (to) onGo(to.id);
      else onBack();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [at, before, after, onGo, onBack, touch]);
  return (
    <>
      {at !== 'projetos' && (
        <div
          className="screen-nav-off"
          data-ui
          {...(TOUCH
            ? byFinger
            : {
                onPointerMove: event => event.currentTarget.classList.toggle('is-hot', touch('move', event.clientX, event.clientY) === 'hot'),
                onClick: event => touch('press', event.clientX, event.clientY) || onBack()
              })}
        />
      )}
      <nav className="screen-nav" aria-label="Ecrãs da secretária">
        {TOUCH && at !== 'projetos' && !zoomed && <p className="touch-hint">{PINCH}</p>}
        {before && (
          <button type="button" className="screen-nav-arrow is-left" data-ui onClick={() => onGo(before.id)} aria-label={`Ecrã da esquerda: ${before.name}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" /></svg>
            <span>{before.name}</span>
          </button>
        )}
        {after && (
          <button type="button" className="screen-nav-arrow is-right" data-ui onClick={() => onGo(after.id)} aria-label={`Ecrã da direita: ${after.name}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8" /></svg>
            <span>{after.name}</span>
          </button>
        )}
        <button type="button" className="screen-nav-back" data-ui onClick={onBack}>
          Voltar à sala
        </button>
      </nav>
    </>
  );
}

/** view: { lens, power, name, away } as HoloScene reports it; planRef: the canvas it draws the map on. */
export function Eyepiece({ view, planRef }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setOpen(true));
    return () => window.cancelAnimationFrame(id);
  }, []);
  return (
    <div className={`eyepiece${open ? ' is-open' : ''}`} aria-hidden="true">
      <div className="eyepiece-field" />
      <div key={view.lens} className="eyepiece-blink" />
      <figure className="eyepiece-plan">
        <canvas ref={planRef} width="440" height="440" />
        <figcaption>{LENSES[view.lens]?.moon ? 'Lua: NASA’s Scientific Visualization Studio' : '© OpenStreetMap contributors'}</figcaption>
      </figure>
      <ol className="eyepiece-lenses">
        {LENSES.map((lens, i) => (
          <li key={lens.name} className={i === view.lens ? 'is-on' : undefined}>
            <kbd>{i + 1}</kbd>
            {lens.name}
            <span>{lens.power}×</span>
          </li>
        ))}
      </ol>
      {view.name && (
        <p className="eyepiece-name">
          {view.name}
          <span>{view.away > 1e7 ? '384 400 km' : view.away < 1000 ? `${Math.round(view.away / 10) * 10} m` : `${(view.away / 1000).toFixed(1).replace('.', ',')} km`}</span>
        </p>
      )}
      <p className="eyepiece-help">
        {view.power}× · <kbd>Rato</kbd> apontar · <kbd>Roda</kbd> ampliar · <kbd>1</kbd>–<kbd>5</kbd> trocar de lente · Clica ou <kbd>Espaço</kbd> sair
      </p>
    </div>
  );
}
