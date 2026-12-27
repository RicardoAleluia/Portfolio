import { useEffect, useState } from 'react';
import { LENSES } from './holo/lenses';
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
 * the side screen in view (holo/sidescreens.js), which says whether there is something there.
 */
export function ScreenNav({ at, onGo, onBack, touch }) {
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
          onPointerMove={event => event.currentTarget.classList.toggle('is-hot', touch('move', event.clientX, event.clientY) === 'hot')}
          onClick={event => touch('press', event.clientX, event.clientY) || onBack()}
        />
      )}
      <nav className="screen-nav" aria-label="Ecrãs da secretária">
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
