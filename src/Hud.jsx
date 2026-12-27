import { useEffect, useState } from 'react';
import { profile } from './content';
import { layout } from './layout';
import { lisbonClock } from './lib/time';
import './Hud.css';

export default function Hud({ section, visible, muted, alert, onNavigate, onToggleMute }) {
  const [clock, setClock] = useState(lisbonClock);

  useEffect(() => {
    const id = window.setInterval(() => setClock(lisbonClock()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const current = layout[section] ?? layout[0];
  const progress = layout.length > 1 ? section / (layout.length - 1) : 0;

  return (
    <div className={`hud${visible ? ' is-on' : ''}`} data-ui>
      <header className="hud-id hud-frame">
        <span className="hud-name">{profile.fullName}</span>
        <span className="hud-role">{profile.role}</span>
        <span className="hud-live">
          <span className="hud-led" /> {profile.status} · {clock} em Portugal
        </span>
        <button type="button" className="hud-sound" aria-pressed={!muted} onClick={onToggleMute}>
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
            <path d="M4 9.5v5h3.6L13 19V5L7.6 9.5z" fill="currentColor" />
            <path d={muted ? 'M16.5 9.5l5 5m0-5l-5 5' : 'M16.3 9a4.2 4.2 0 0 1 0 6M18.7 6.6a7.6 7.6 0 0 1 0 10.8'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          {muted ? 'Sem som' : 'Som ligado'} <kbd>M</kbd>
        </button>
      </header>

      {alert && <div className="hud-alert">⚠ ALERTA · MODO FESTA</div>}

      {layout.length > 1 && (
      <nav className="hud-nav hud-frame" aria-label="Secções">
        <span className="hud-nav-label">
          SECÇÃO {String(section + 1).padStart(2, '0')}/{String(layout.length).padStart(2, '0')} · {current.label.toUpperCase()}
        </span>
        <span className="hud-progress">
          <span style={{ transform: `scaleX(${progress})` }} />
        </span>
        <ul>
          {layout.map(s => (
            <li key={s.id}>
              <button
                type="button"
                className={s.index === section ? 'is-active' : undefined}
                aria-current={s.index === section ? 'step' : undefined}
                onClick={() => onNavigate(s.index)}
              >
                <span>{String(s.index + 1).padStart(2, '0')}</span> {s.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      )}

      {section === 0 && visible && layout.length > 1 && (
        <div className="hud-hint" aria-hidden="true">
          SCROLL PARA AVANÇAR <span>↓</span>
        </div>
      )}
    </div>
  );
}
