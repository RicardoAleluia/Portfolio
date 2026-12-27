import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { profile } from './content';
import './Boot.css';

const PLANES = ['floor', 'ceiling', 'left', 'right'];

/**
 * Loading screen, up while everything the visit needs is made ready. `target` is how much of it is done (0..1).
 * `doing` says what is being loaded, in words.
 * All that moves here moves by transforms and opacity alone, which the browser animates apart from the page's
 * own work: it stays even however busy the page is. When the two beams meet, the screen opens up.
 */
export default function Boot({ target, doing, onFinished, reduce = false }) {
  const [leaving, setLeaving] = useState(false);
  const ready = target >= 1;

  useEffect(() => {
    if (!ready) return undefined;
    // (The beams get to the middle before it goes.)
    const id = window.setTimeout(() => setLeaving(true), reduce ? 0 : 900);
    return () => window.clearTimeout(id);
  }, [ready, reduce]);

  useEffect(() => {
    if (!leaving) return undefined;
    const id = window.setTimeout(onFinished, reduce ? 0 : 700);
    return () => window.clearTimeout(id);
  }, [leaving, reduce, onFinished]);

  // Each message stays long enough to be read; of those that come meanwhile, the last is next.
  const [said, setSaid] = useState(doing);
  const saidAt = useRef(0);
  useEffect(() => {
    if (doing === said) return undefined;
    const id = window.setTimeout(() => {
      saidAt.current = performance.now();
      setSaid(doing);
    }, ready ? 0 : Math.max(0, saidAt.current + 650 - performance.now()));
    return () => window.clearTimeout(id);
  }, [doing, said, ready]);

  // (Boot.css: meanwhile the room behind isn't shown, and the pointer is the system's.)
  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.toggle('is-booting', !leaving);
    return () => classList.remove('is-booting');
  }, [leaving]);

  const name = profile.fullName.replace(/\s*\[.*\]$/, '');
  const run = { transform: `translateX(${(target - 1) * 100}%)` };

  return (
    <div className={`boot${leaving ? ' is-leaving' : ''}${ready ? ' is-ready' : ''}`} role="status" aria-live="polite">
      <div className="boot-room" aria-hidden="true">
        {PLANES.map(plane => (
          <div key={plane} className={`boot-plane boot-${plane}`}>
            <i />
          </div>
        ))}
      </div>
      <div className="boot-sweep" aria-hidden="true" />

      <div className="boot-center">
        <div className="boot-kicker">
          <span className="boot-kicker-line" />
          PORTFOLIO
          <span className="boot-kicker-line" />
        </div>
        <h1 className="boot-name" aria-label={name}>
          {[...name.toUpperCase()].map((char, i) => (
            <span key={i} style={{ animationDelay: `${0.25 + i * 0.035}s` }} aria-hidden="true">
              {char}
            </span>
          ))}
        </h1>
        <div className="boot-role">{profile.role}</div>

        <div className="boot-beam" aria-hidden="true">
          <div className="boot-beam-track" />
          <div className="boot-beam-half">
            <div className="boot-beam-run" style={run} />
          </div>
          <div className="boot-beam-half is-right">
            <div className="boot-beam-run" style={run} />
          </div>
          <div className="boot-beam-flash" />
        </div>
        <div className="boot-pct">
          {Math.floor(target * 100)}
          <small>%</small>
        </div>
        <p key={said} className="boot-doing">
          {said}
        </p>
      </div>
    </div>
  );
}
