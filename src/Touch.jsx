import { useEffect, useRef, useState } from 'react';
import { LENSES } from './holo/lenses';
import { useMedia } from './lib/media';
import './Touch.css';

// The room with one's fingers, where there is neither mouse nor keyboard: the left thumb pushes a stick to walk, the
// right one another to look around, a finger dragged anywhere else turns the view too (what is under it stays under
// it), and a tap uses what it lands on. (Too narrow a screen only has the first stick.)
// What the keys do, the buttons below do: each one presses its key, so that the room has only one way of working.

const REACH = 52; // (px from the middle of the stick to all the way)
const TAP = { time: 350, far: 12 };
const TURN = 2.3; // (how much faster than the finger the view goes: half a turn in one good sweep)

export const PINCH = 'Afasta dois dedos para ver de mais perto';
const press = key => ['keydown', 'keyup'].forEach(type => document.body.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true })));
const thrust = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { button: 2, bubbles: true }));

// (Pressed when the finger is lifted from it: with another one held on the stick no click would come of it.)
const onLift = act => event => {
  if (!event.cancelable) return;
  event.preventDefault();
  const { clientX: x, clientY: y } = event.changedTouches[0];
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  if (x > left - 8 && x < right + 8 && y > top - 8 && y < bottom + 8) act();
};
const Key = ({ press: key, does = () => press(key), children, label, className = '' }) => (
  <button type="button" className={`touch-key ${className}`} data-ui aria-label={label} onClick={does} onTouchEnd={onLift(does)}>
    {children}
  </button>
);
const Arrow = ({ to, label }) => (
  <Key press={{ up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[to]} label={label}>
    <svg viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: { left: '0deg', up: '90deg', right: '180deg', down: '270deg' }[to] }}><path d="M15 4 7 12l8 8" /></svg>
  </Key>
);

/**
 * on: the room has the fingers (nothing is open over it). controlRef: the walking camera (GridScan). setupRef: the
 * room (HoloScene). aimed: what is straight ahead, by its name. The rest is what the visitor is doing, as App keeps it.
 */
export default function Touch({ on, controlRef, setupRef, aimed, closeUp, scope, sword, harmed, remote, seated }) {
  const fingers = useRef(new Map());
  const field = useRef(null);
  const [sticks, setSticks] = useState({}); // walk, look: { x, y: where the thumb came down, dx, dy }
  const two = useMedia('(min-width: 560px)');
  const [learnt, setLearnt] = useState(false);
  const [zoomed, setZoomed] = useState(false); // (two fingers have been tried)
  const free = !closeUp && !scope;

  const pushed = { walk: (x, y) => controlRef.current?.push?.(x, y), look: (x, y) => controlRef.current?.gaze?.(x, y) };
  // (Something has opened, or the page was left: no thumb is on a stick any more.)
  const letGo = () => {
    fingers.current.clear();
    setSticks({});
    pushed.walk(0, 0);
    pushed.look(0, 0);
  };
  useEffect(() => {
    if (!on || !free) letGo();
  }, [on, free]);
  // (Said for a while: it lies over what is being read.)
  useEffect(() => {
    if (!closeUp || zoomed) return undefined;
    const id = window.setTimeout(() => setZoomed(true), 6000);
    return () => window.clearTimeout(id);
  }, [closeUp, zoomed]);
  useEffect(() => {
    window.addEventListener('blur', letGo);
    return () => window.removeEventListener('blur', letGo);
  }, []);
  useEffect(() => {
    if (!on || learnt) return undefined;
    const id = window.setTimeout(() => setLearnt(true), 14000);
    return () => window.clearTimeout(id);
  }, [on, learnt]);
  // No click follows the finger: it would land on what the tap has just opened. (Listened for on the layer itself: by the
  // time the finger's end is told, it may have been taken off the page; and so it is left listening, for each layer is new.)
  useEffect(() => {
    field.current?.addEventListener('touchend', event => event.cancelable && event.preventDefault(), { passive: false });
  }, [on]);
  if (!on) return null;

  const apart = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const onDown = event => {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const { clientX: x, clientY: y } = event;
    const side = x < window.innerWidth * 0.42 ? 'walk' : two && x > window.innerWidth * 0.58 ? 'look' : null;
    const stick = free && y > window.innerHeight * 0.45 && !sticks[side] ? side : null;
    fingers.current.set(event.pointerId, { x, y, x0: x, y0: y, at: performance.now(), stick, far: 0 });
    if (stick) setSticks(all => ({ ...all, [stick]: { x, y, dx: 0, dy: 0 } }));
  };
  const onMove = event => {
    const f = fingers.current.get(event.pointerId);
    if (!f) return;
    const { clientX: x, clientY: y } = event;
    const [dx, dy] = [x - f.x, y - f.y];
    const before = fingers.current.size === 2 && !free ? apart() : 0;
    Object.assign(f, { x, y });
    f.far = Math.max(f.far, Math.hypot(x - f.x0, y - f.y0));
    if (f.stick) {
      let [px, py] = [x - f.x0, y - f.y0];
      const long = Math.hypot(px, py);
      if (long > REACH) [px, py] = [(px / long) * REACH, (py / long) * REACH];
      setSticks(all => ({ ...all, [f.stick]: { x: f.x0, y: f.y0, dx: px, dy: py } }));
      // (Nothing for the first few pixels: a thumb at rest is never quite still.)
      // (And the view turns slowly at first, to be aimed.)
      const push = long < 8 ? 0 : f.stick === 'look' ? (Math.min(long, REACH) / REACH) ** 0.7 / REACH : 1 / REACH;
      pushed[f.stick](px * push, -py * push);
    } else if (before) {
      setZoomed(true);
      fingers.current.forEach(finger => (finger.far = TAP.far)); // (neither is a tap)
      if (scope) setupRef.current?.pinch?.(apart() / before);
      else controlRef.current?.slide?.(dx / 2, dy / 2, apart() / before);
    } else if (f.far < 6) return;
    else if (scope) setupRef.current?.drag?.(-dx, -dy);
    else if (closeUp) controlRef.current?.slide?.(dx, dy);
    else if (free) controlRef.current?.turn?.(-dx * TURN, -dy * TURN);
  };
  const onUp = event => {
    const f = fingers.current.get(event.pointerId);
    if (!f) return;
    fingers.current.delete(event.pointerId);
    if (f.stick) {
      setSticks(all => ({ ...all, [f.stick]: null }));
      pushed[f.stick](0, 0);
      if (f.stick === 'walk' && f.far > REACH / 2) setLearnt(true);
    }
    if (event.type === 'pointerup' && f.far < TAP.far && performance.now() - f.at < TAP.time) setupRef.current?.tap?.(event.clientX, event.clientY);
  };

  return (
    <>
      <div ref={field} className="touch-field" data-ui onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={event => event.preventDefault()} />
      {free && (two ? ['walk', 'look'] : ['walk']).map(side => {
        const held = sticks[side];
        return (
          <div key={side} className={`touch-stick is-${side}${held ? ' is-held' : ''}`} style={held ? { left: held.x, top: held.y } : undefined} aria-hidden="true">
            <span style={held ? { translate: `${held.dx}px ${held.dy}px` } : undefined} />
          </div>
        );
      })}
      <div className={`touch-keys${free ? (two ? ' is-between' : '') : ' is-whole'}`}>
        {/* (With no mouse, what is straight ahead can be used by its name too.) */}
        {free && aimed && (
          <div className="touch-aim">
            <Key does={() => setupRef.current?.tap?.(window.innerWidth / 2, window.innerHeight / 2)}>
              <span>{aimed.split('\n').map((line, i) => (i ? <small key={i}>{line}</small> : line))}</span>
            </Key>
          </div>
        )}
        {scope && (
          <>
            <Key press=" ">Sair do telescópio</Key>
            {LENSES.map((lens, i) => (
              <Key key={lens.name} does={() => setupRef.current?.lens?.(i)} label={lens.name}>{lens.power}×</Key>
            ))}
          </>
        )}
        {closeUp === 'foto' && <Arrow to="left" label="Folha anterior" />}
        {closeUp && <Key press=" ">{closeUp === 'foto' ? 'Voltar ao quadro' : 'Voltar'}</Key>}
        {closeUp === 'foto' && <Arrow to="right" label="Folha seguinte" />}
        {closeUp && !zoomed && <p className="touch-hint">{PINCH}</p>}
        {free && sword && (
          <>
            <Key does={thrust}>Espetar</Key>
            <Key press="g">Guardar a espada</Key>
          </>
        )}
        {free && remote && !sword && (
          <>
            <Arrow to="left" label="Esquerda" />
            <Arrow to="up" label="Cima" />
            <Arrow to="down" label="Baixo" />
            <Arrow to="right" label="Direita" />
            <Key press="Enter">OK</Key>
            <Key press="Backspace">Início</Key>
            <Key press="r">Pousar o comando</Key>
          </>
        )}
        {free && harmed && <Key press="c">Arranjar tudo</Key>}
        {free && seated && <Key press=" ">Levantar</Key>}
        {free && !learnt && !sword && !remote && !seated && !harmed && (
          <p className="touch-hint">
            {two ? 'Anda com o polegar esquerdo, olha à volta com o direito e toca nas coisas para as usar' : 'Arrasta para olhar à volta, anda com o polegar esquerdo e toca nas coisas para as usar'}
          </p>
        )}
      </div>
    </>
  );
}
