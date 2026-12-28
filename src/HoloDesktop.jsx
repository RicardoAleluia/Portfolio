import { useCallback, useEffect, useRef, useState } from 'react';
import { profile } from './content';
import * as audio from './lib/audio';
import { APPS, G, Glyph, Icon, useSpeed } from './pc/apps';
import Field, { blank } from './pc/Field';
import { everything, find, fold, nodeOf } from './pc/files';
import { iconUrl, signUrl } from './pc/icons';
import { CELL, GAP, getLook, ICON, ON_DESKTOP, onLook, PINNED, SEARCH, setLook, TASKBAR, TRAY, WALLPAPERS, wallpaperOf } from './pc/look';
import { Bars, useScroll } from './pc/scroll';
import { lang, locale, t } from './i18n';
import { TOUCH } from './lib/tier';
import './HoloDesktop.css';

/* ---------------------------------------------------------------------------------------------
 * The computer: a desktop as on any other (icons, windows that move, snap and change size, taskbar,
 * start menu, calendar), its programs in pc/apps.jsx, its files in pc/files.js.
 * ------------------------------------------------------------------------------------------- */

// How many upright strips the desktop is cut into to follow the curve of the room's monitor.
export const STRIPS = 12;

const now = () => new Date();
const zone = { timeZone: profile.timeZone };
const fmtTime = d => d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', ...zone });
const fmtDate = d => d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric', ...zone });

// 'app', 'app:argument' or 'file:id' → what opens: { id, app, arg } or { href }.
const resolve = spec => {
  const cut = spec.indexOf(':');
  const [head, arg] = cut < 0 ? [spec, ''] : [spec.slice(0, cut), spec.slice(cut + 1)];
  if (head !== 'file') return { id: spec, app: head, arg };
  const node = nodeOf(arg);
  if (node?.kind === 'link') return { href: node.href };
  if (node?.kind === 'app') return { id: node.app, app: node.app, arg: '' };
  const app = { folder: 'explorer', text: 'notes', image: 'photos' }[node?.kind];
  return app && { id: app === 'photos' ? 'photos' : `${app}:${arg}`, app, arg };
};
const RECENT = ['curriculo', 'leia-me', 'competencias', 'lusora/sobre'];
const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const SMALL = [320, 200];

// (The windows left open are there when the visitor comes back to the computer.)
let left = [];

// screen: opened from the PC in the room, after the camera has leaned in to the monitor. It is then
// laid exactly on that monitor's curved glass, strip by strip (every strip is the whole desktop, seen
// through a slot; HoloScene sets --pc-width/height and each strip's transform, --pc-0…, every frame),
// and looks like the picture already on it, with no hologram frame or sheen. A click off the screen
// leans back.
export default function HoloDesktop({ onClose, screen = false }) {
  const [windows, setWindows] = useState(left);
  const [selected, setSelected] = useState(null);
  const [flyout, setFlyout] = useState(null); // 'start' | 'calendar' | 'quick' | { x, y } (the menu of the right button)
  const [words, setWords] = useState(blank);
  const [month, setMonth] = useState(0);
  const [warm, setWarm] = useState(false);
  const [snap, setSnap] = useState(null);
  const [clock, setClock] = useState(now);
  const [look, setLocal] = useState(getLook);
  const areaRef = useRef(null);
  const zTop = useRef(Math.max(10, ...left.map(w => w.z)));
  const monitorRef = useRef(null);
  const speed = useSpeed(windows.some(w => w.app === 'monitor' && !w.min));
  useEffect(() => onLook(setLocal), []);
  useEffect(() => {
    left = windows;
  }, [windows]);

  useEffect(() => {
    audio.whoosh(0.5);
    // (Nothing may change on screen as it opens: no focus ring on the first icon.)
    monitorRef.current?.focus();
    document.documentElement.classList.add('is-desktop');
    const id = window.setInterval(() => setClock(now()), 5000);
    return () => {
      window.clearInterval(id);
      document.documentElement.classList.remove('is-desktop');
    };
  }, [screen]);

  const sizeOfArea = () => ({ width: areaRef.current?.offsetWidth ?? 1100, height: areaRef.current?.offsetHeight ?? 600 });
  // Where a pointer is on the desktop, in its own pixels.
  const placeOf = event => {
    if (!screen) {
      const box = areaRef.current.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top];
    }
    const { width, height } = sizeOfArea();
    return [event.clientX - (window.innerWidth - width) / 2, event.clientY - (window.innerHeight - height - TASKBAR) / 2];
  };

  const focusWindow = useCallback(id => {
    zTop.current += 1;
    const z = zTop.current;
    setWindows(list => list.map(w => (w.id === id ? { ...w, z, min: false } : w)));
  }, []);
  const closeWindow = useCallback(id => setWindows(list => list.filter(w => w.id !== id)), []);
  const patchWindow = useCallback((id, patch) => setWindows(list => list.map(w => (w.id === id ? { ...w, ...patch } : w))), []);
  const patchState = useCallback((id, patch) => setWindows(list => list.map(w => (w.id === id ? { ...w, st: { ...w.st, ...patch } } : w))), []);

  const openWindow = useCallback(spec => {
    setFlyout(null);
    setWords(blank());
    const what = resolve(spec);
    if (!what) return;
    if (what.href) {
      window.open(what.href, '_blank', 'noopener');
      return;
    }
    const app = APPS[what.app];
    zTop.current += 1;
    const z = zTop.current;
    const area = sizeOfArea();
    setWindows(list => {
      const same = list.find(w => w.id === what.id);
      // (One already open comes to the front; with something new to show, if it was asked for.)
      if (same) return list.map(w => (w === same ? { ...w, z, min: false, st: what.app === 'photos' && what.arg ? app.open(what.arg) : w.st } : w));
      const n = list.length;
      const w = Math.min(app.w, area.width - 24);
      const h = Math.min(app.h, area.height - 24);
      const x = Math.max(8, Math.min(area.width - w - 8, (area.width - w) / 2 + ((n % 5) - 2) * 30 + 40));
      const y = Math.max(6, Math.min(area.height - h - 6, (area.height - h) / 2 + ((n % 5) - 2) * 18));
      return [...list, { id: what.id, app: what.app, st: app.open(what.arg), x: Math.round(x), y: Math.round(y), w, h, z, min: false, max: TOUCH }];
    });
  }, []);

  const front = windows.filter(w => !w.min).reduce((a, b) => (!a || b.z > a.z ? b : a), null);

  // Esc: what is unfolded, then the front window, then away from the screen.
  useEffect(() => {
    const onKey = event => {
      if (event.key !== 'Escape') return;
      if (flyout) return setFlyout(null);
      if (front) return closeWindow(front.id);
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flyout, front, closeWindow, onClose]);

  // Follows the pointer from here until it is let go.
  const follow = (event, onMove, onEnd) => {
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    const end = e => {
      el.removeEventListener('pointermove', onMove);
      ['pointerup', 'pointercancel'].forEach(name => el.removeEventListener(name, end));
      onEnd?.(e);
    };
    el.addEventListener('pointermove', onMove);
    ['pointerup', 'pointercancel'].forEach(name => el.addEventListener(name, end));
  };
  const HALF = area => ({
    left: { x: 0, y: 0, w: area.width / 2, h: area.height },
    right: { x: area.width / 2, y: 0, w: area.width / 2, h: area.height },
    top: { x: 0, y: 0, w: area.width, h: area.height }
  });
  // By its title bar: moved about; let go at a side, it takes that half; at the top, all of it.
  const startDrag = (event, win) => {
    if (event.button !== 0 || event.target.closest('button')) return;
    const area = sizeOfArea();
    const [px, py] = placeOf(event);
    const from = win.max || win.snapped ? { w: win.back?.w ?? win.w, h: win.back?.h ?? win.h } : win;
    const wide = win.max ? area.width : win.w;
    const grab = [win.max || win.snapped ? (px - (win.max ? 0 : win.x)) * (from.w / wide) : px - win.x, py - (win.max ? 0 : win.y)];
    let side = null;
    let moved = false;
    follow(
      event,
      e => {
        const [x, y] = placeOf(e);
        if (!moved && Math.hypot(x - px, y - py) < 4) return;
        moved = true;
        patchWindow(win.id, { max: false, snapped: false, w: from.w, h: from.h, x: Math.max(80 - from.w, Math.min(area.width - 80, x - grab[0])), y: Math.max(0, Math.min(area.height - 32, y - grab[1])) });
        side = x < 14 ? 'left' : x > area.width - 14 ? 'right' : y < 6 ? 'top' : null;
        setSnap(side && HALF(area)[side]);
      },
      () => {
        setSnap(null);
        if (side === 'top') patchWindow(win.id, { max: true, y: 20, back: { w: from.w, h: from.h } });
        else if (side) patchWindow(win.id, { ...HALF(area)[side], snapped: true, back: { w: from.w, h: from.h } });
      }
    );
  };
  const startResize = (event, win, edge) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    focusWindow(win.id);
    const area = sizeOfArea();
    const [px, py] = placeOf(event);
    follow(event, e => {
      const [x, y] = placeOf(e);
      const by = [x - px, y - py];
      const next = { x: win.x, y: win.y, w: win.w, h: win.h, snapped: false };
      if (edge.includes('e')) next.w = Math.max(SMALL[0], Math.min(area.width - win.x, win.w + by[0]));
      if (edge.includes('s')) next.h = Math.max(SMALL[1], Math.min(area.height - win.y, win.h + by[1]));
      if (edge.includes('w')) next.x = Math.max(0, Math.min(win.x + win.w - SMALL[0], win.x + by[0]));
      if (edge.includes('n')) next.y = Math.max(0, Math.min(win.y + win.h - SMALL[1], win.y + by[1]));
      if (edge.includes('w')) next.w = win.x + win.w - next.x;
      if (edge.includes('n')) next.h = win.y + win.h - next.y;
      patchWindow(win.id, next);
    });
  };

  const openMenu = event => {
    event.preventDefault();
    if (event.target.closest('.pc-window')) return;
    const [x, y] = placeOf(event);
    const area = sizeOfArea();
    const spec = event.target.closest('[data-spec]')?.dataset.spec ?? null;
    setSelected(spec);
    setFlyout({ x: Math.min(x, area.width - 236), y: Math.min(y, area.height - (spec ? 60 : 236)), spec });
  };

  // What happens in one strip happens in all: the pointer over a button, how far a page is scrolled.
  const BUTTONS = 'button, a, input, textarea';
  const markHot = event => {
    const root = monitorRef.current;
    const button = event.type === 'pointerleave' ? null : event.target.closest?.(BUTTONS);
    const strip = button?.closest('.desk-strip');
    if (button && button.hasAttribute('data-hot')) return;
    root.querySelectorAll('[data-hot]').forEach(el => el.removeAttribute('data-hot'));
    if (!strip) return;
    const i = [...strip.querySelectorAll(BUTTONS)].indexOf(button);
    root.querySelectorAll('.desk-strip').forEach(el => el.querySelectorAll(BUTTONS)[i]?.setAttribute('data-hot', ''));
  };
  const onScroll = useScroll(monitorRef, screen);
  // (To the keyboard and to screen readers there is one desktop, the first strip's.)
  useEffect(() => {
    monitorRef.current?.querySelectorAll('.desk-strip[aria-hidden]').forEach(el => el.querySelectorAll(BUTTONS).forEach(b => (b.tabIndex = -1)));
  });

  // The taskbar's programs: those that live there, then any other that is open.
  const tasks = [...PINNED, ...new Set(windows.map(w => w.app).filter(app => !PINNED.includes(app)))];
  const onTask = app => {
    setFlyout(null);
    const its = windows.filter(w => w.app === app).sort((a, b) => b.z - a.z);
    if (!its.length) return openWindow(app);
    if (its[0] === front) return its.forEach(w => patchWindow(w.id, { min: true }));
    [...its].reverse().forEach(w => focusWindow(w.id));
  };
  const toggle = what => setFlyout(f => (f === what ? null : what));

  // Start: what was typed, among the programs and the files.
  const typed = words.text.trim();
  const results = typed
    ? [...Object.entries(APPS).filter(([, a]) => fold(t(a.name)).includes(fold(typed))).map(([id, a]) => ({ spec: id, icon: a.icon, name: a.name, type: 'Programa' })), ...find(typed).map(n => ({ spec: `file:${n.id}`, icon: n.icon, name: n.name, type: n.type }))].slice(0, 7)
    : [];

  const day = new Date(clock.toLocaleString('en-US', zone));
  const shown = new Date(day.getFullYear(), day.getMonth() + month, 1);
  const lead = (shown.getDay() + 6) % 7;
  const days = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  const next = by => WALLPAPERS[(WALLPAPERS.findIndex(w => w.id === look.wallpaper) + by) % WALLPAPERS.length].id;
  const light = look.theme === 'claro';
  const still = event => event.stopPropagation();

  const desktop = (
    <div className="desk-screen" data-theme={look.theme} onContextMenu={openMenu}>
      <img className="pc-wallpaper" src={wallpaperOf(look.wallpaper).src} alt="" draggable={false} />
      <div
        ref={areaRef}
        className="desk-area"
        onClick={() => {
          setSelected(null);
          setFlyout(null);
        }}
      >
        <ul className="pc-icons" aria-label="Ambiente de trabalho" style={{ inset: `${ICON.top}px auto ${ICON.top}px ${ICON.left}px`, gridTemplateRows: `repeat(auto-fill, ${ICON.high}px)`, gridAutoColumns: ICON.wide, gap: ICON.gap }}>
          {ON_DESKTOP.map(([spec, icon, name]) => (
            <li key={spec}>
              <button
                type="button"
                data-spec={spec}
                className={`pc-desk-icon${selected === spec ? ' is-on' : ''}`}
                onClick={event => {
                  event.stopPropagation();
                  setSelected(spec);
                  setFlyout(null);
                  if (TOUCH || event.nativeEvent.pointerType === 'touch') openWindow(spec);
                }}
                onDoubleClick={() => openWindow(spec)}
                onKeyDown={event => event.key === 'Enter' && openWindow(spec)}
              >
                <img src={iconUrl(icon)} width={ICON.size} height={ICON.size} alt="" draggable={false} />
                <span>{name}</span>
              </button>
            </li>
          ))}
        </ul>

        {snap && <div className="pc-snap" style={{ left: snap.x, top: snap.y, width: snap.w, height: snap.h }} />}

        {windows.map(win => {
          const app = APPS[win.app];
          return (
            <section
              key={win.id}
              className={`pc-window${win === front ? ' is-front' : ''}${win.max ? ' is-max' : ''}${win.snapped ? ' is-snapped' : ''}`}
              hidden={win.min}
              style={win.max ? { zIndex: win.z } : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }}
              aria-label={app.name}
              onPointerDown={() => {
                setFlyout(null);
                if (win !== front) focusWindow(win.id);
              }}
              onClick={still}
            >
              <header className="pc-bar" onPointerDown={event => startDrag(event, win)} onDoubleClick={event => !event.target.closest('button') && patchWindow(win.id, { max: !win.max, snapped: false })}>
                <span className="pc-title">
                  <Icon name={app.iconOf?.(win.st) ?? app.icon} /> {app.title(win.st)}
                </span>
                <span className="pc-ctrl">
                  <button type="button" aria-label="Minimizar" onClick={() => patchWindow(win.id, { min: true })}>
                    <svg viewBox="0 0 10 10"><path d="M0 5h10" /></svg>
                  </button>
                  <button type="button" aria-label={win.max ? 'Restaurar' : 'Maximizar'} onClick={() => patchWindow(win.id, { max: !win.max, snapped: false })}>
                    <svg viewBox="0 0 10 10">{win.max ? <path d="M.5 2.500h7v7h-7zM2.500 2.500V.5h7v7h-2" /> : <path d="M.5.5h9v9h-9z" />}</svg>
                  </button>
                  <button type="button" className="is-close" aria-label="Fechar" onClick={() => closeWindow(win.id)}>
                    <svg viewBox="0 0 10 10"><path d="M0 0l10 10M10 0 0 10" /></svg>
                  </button>
                </span>
              </header>
              <div className="pc-body">
                <app.Body win={win} st={win.st} set={patch => patchState(win.id, patch)} open={openWindow} close={() => closeWindow(win.id)} closeAny={closeWindow} windows={windows} speed={speed} look={look} front={win === front} />
              </div>
              {!win.max && EDGES.map(edge => <i key={edge} className={`pc-edge is-${edge}`} onPointerDown={event => startResize(event, win, edge)} />)}
            </section>
          );
        })}

        {flyout === 'start' && (
          <nav className="pc-fly pc-start" aria-label="Menu Iniciar" onClick={still}>
            <Field className="pc-start-find" value={words} onChange={setWords} onEnter={() => results[0] && openWindow(results[0].spec)} label="Pesquisar" placeholder="Pesquisar programas e ficheiros" autoFocus={!TOUCH} />
            {typed ? (
              <div className="pc-found pc-scroll">
                <Bars />
                {results.map((r, i) => (
                  <button key={r.spec} type="button" className={i ? undefined : 'is-first'} onClick={() => openWindow(r.spec)}>
                    <Icon name={r.icon} size={26} />
                    <span>
                      {r.name}
                      <small>{r.type}</small>
                    </span>
                  </button>
                ))}
                {!results.length && <p className="pc-empty">Não encontrei nada com esse nome.</p>}
              </div>
            ) : (
              <>
                <h3>Programas</h3>
                <div className="pc-start-apps">
                  {Object.entries(APPS).map(([id, app]) => (
                    <button key={id} type="button" onClick={() => openWindow(id)}>
                      <Icon name={app.icon} size={32} />
                      {app.name.replace('Explorador de Ficheiros', 'Ficheiros').replace('Gestor de Tarefas', 'Tarefas').replace('Bloco de notas', 'Notas')}
                    </button>
                  ))}
                </div>
                <h3>Para começar</h3>
                <div className="pc-start-files">
                  {RECENT.map(id => everything.find(n => n.id === id)).map(n => (
                    <button key={n.id} type="button" onClick={() => openWindow(`file:${n.id}`)}>
                      <Icon name={n.icon} size={24} />
                      <span>
                        {n.name}
                        <small>{n.type}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <footer>
              <span>
                <i className="pc-face" /> {profile.fullName}
              </span>
              <button type="button" className="pc-tool" aria-label="Sair do computador" title="Sair do computador" onClick={onClose}>
                <Glyph d={G.power} />
              </button>
            </footer>
          </nav>
        )}

        {flyout === 'calendar' && (
          <div className="pc-fly pc-calendar" onClick={still}>
            <p>{day.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <header>
              <strong>{shown.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</strong>
              <button type="button" className="pc-tool" aria-label="Mês anterior" onClick={() => setMonth(m => m - 1)}>
                <Glyph d={G.before} size={13} />
              </button>
              <button type="button" className="pc-tool" aria-label="Mês seguinte" onClick={() => setMonth(m => m + 1)}>
                <Glyph d={G.next} size={13} />
              </button>
            </header>
            <div>
              {(lang() === 'pt' ? ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map((d, i) => <b key={i}>{d}</b>)}
              {Array.from({ length: lead }, (_, i) => <span key={`v${i}`} />)}
              {Array.from({ length: days }, (_, i) => <span key={i} className={!month && i + 1 === day.getDate() ? 'is-today' : undefined}>{i + 1}</span>)}
            </div>
          </div>
        )}

        {flyout === 'quick' && (
          <div className="pc-fly pc-quick" onClick={still}>
            {[
              [light ? 'Modo claro' : 'Modo escuro', G.moon, !light, () => setLook({ theme: light ? 'escuro' : 'claro' })],
              ['Luz quente', G.warm, warm, () => setWarm(v => !v)],
              ['Trocar fundo', G.picture, false, () => setLook({ wallpaper: next(1) })],
              ['Ecrã inteiro', G.full, !!document.fullscreenElement, () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}))]
            ].map(([name, d, on, act]) => (
              <button key={name} type="button" aria-pressed={on} onClick={act}>
                <i>
                  <Glyph d={d} size={18} />
                </i>
                {name}
              </button>
            ))}
          </div>
        )}

        {flyout?.x !== undefined && (
          <menu className="pc-fly pc-menu" style={{ left: flyout.x, top: flyout.y }} onClick={still}>
            {(flyout.spec
              ? [['Abrir', () => openWindow(flyout.spec)]]
              : [
                  ['Abrir o explorador', () => openWindow('explorer')],
                  ['Abrir o terminal', () => openWindow('terminal')],
                  ['Novo documento de texto', () => openWindow(`notes:novo-${Date.now()}`)],
                  null,
                  ['Próximo fundo', () => setLook({ wallpaper: next(1) })],
                  ['Personalizar', () => openWindow('settings')],
                  ['Acerca deste computador', () => openWindow('settings:sistema')]
                ]
            ).map((entry, i) =>
              entry ? (
                <button key={i} type="button" onClick={() => (setFlyout(null), entry[1]())}>
                  {entry[0]}
                </button>
              ) : (
                <hr key={i} />
              )
            )}
          </menu>
        )}
      </div>

      <footer className="pc-taskbar" style={{ height: TASKBAR }}>
        <div className="pc-tasks" style={{ gap: GAP }}>
          <button type="button" className={`pc-task${flyout === 'start' ? ' is-front' : ''}`} style={{ width: CELL }} aria-label="Iniciar" aria-expanded={flyout === 'start'} onClick={() => toggle('start')}>
            <img src={iconUrl('start')} width="26" height="26" alt="" draggable={false} />
          </button>
          <button type="button" className="pc-search" style={{ width: SEARCH }} onClick={() => toggle('start')}>
            <img src={signUrl('search', light ? '#4d5865' : '#b9c1ca')} width="16" height="16" alt="" draggable={false} /> Pesquisar
          </button>
          {tasks.map(app => {
            const its = windows.filter(w => w.app === app);
            return (
              <button key={app} type="button" className={`pc-task${its.length ? ' is-open' : ''}${front?.app === app ? ' is-front' : ''}`} style={{ width: CELL }} aria-label={APPS[app].name} onClick={() => onTask(app)}>
                <img src={iconUrl(APPS[app].icon)} width="28" height="28" alt="" draggable={false} />
                <span className="pc-tip">{APPS[app].name}</span>
              </button>
            );
          })}
        </div>
        <div className="pc-tray" style={{ right: TRAY.pad }}>
          <button type="button" className={`pc-signs${flyout === 'quick' ? ' is-front' : ''}`} style={{ width: TRAY.signs }} aria-label="Definições rápidas" onClick={() => toggle('quick')}>
            {['wifi', 'sound'].map(name => <img key={name} src={signUrl(name, light ? '#1b2027' : '#ffffff')} width={TRAY.sign} height={TRAY.sign} alt="" draggable={false} />)}
          </button>
          <button type="button" className={`pc-clock${flyout === 'calendar' ? ' is-front' : ''}`} style={{ width: TRAY.clock }} aria-label="Data e calendário" onClick={() => (setMonth(0), toggle('calendar'))}>
            <span>{fmtTime(clock)}</span>
            <span>{fmtDate(clock)}</span>
          </button>
        </div>
      </footer>
      {warm && <div className="pc-warm" aria-hidden="true" />}
    </div>
  );

  return (
    <div className={`desk-backdrop${screen ? ' is-screen' : ''}`} data-ui onClick={onClose}>
      <div ref={monitorRef} tabIndex={-1} className="desk-monitor" role="dialog" aria-modal="true" aria-label="Computador" onClick={still} onScrollCapture={onScroll} {...(screen && { onPointerOver: markHot, onPointerLeave: markHot })}>
        {screen
          ? Array.from({ length: STRIPS }, (_, i) => (
              <div key={i} className="desk-strip" aria-hidden={i > 0 || undefined} style={{ '--i': i, transform: `var(--pc-${i})` }}>
                <div className="desk-strip-in">{desktop}</div>
              </div>
            ))
          : desktop}
        <div className="desk-stand" aria-hidden="true" />
      </div>
    </div>
  );
}
