import { useEffect, useRef, useState } from 'react';
import './BugScore.css';

const KEY = 'portfolio.bug-scores';
const fmtTime = seconds => {
  const s = Math.floor(seconds ?? 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const MAX = 10;

const loadScores = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const saveScore = entry => {
  const list = [...loadScores(), entry].sort((a, b) => b.score - a.score).slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage full or blocked: the board just won't persist
  }
  return list;
};

const loadName = () => {
  try {
    return localStorage.getItem(`${KEY}.name`) ?? '';
  } catch {
    return '';
  }
};

const saveName = name => {
  try {
    localStorage.setItem(`${KEY}.name`, name);
  } catch {
    // storage full or blocked: signed again next time
  }
};

/**
 * Bug asteroids HUD: live score while playing, then a high-score board (kept in this browser)
 * where the player can sign their score.
 */
export default function BugScore({ game, onReplay, onClose }) {
  const [scores, setScores] = useState(loadScores);
  const [name, setName] = useState(loadName);
  const [savedAt, setSavedAt] = useState(null);
  const inputRef = useRef(null);
  const over = game.type === 'end';
  const qualifies = over && game.score > 0 && (scores.length < MAX || game.score > scores.at(-1).score);

  useEffect(() => {
    if (game.type === 'start') setSavedAt(null);
  }, [game.type]);

  useEffect(() => {
    if (over && qualifies && !savedAt) inputRef.current?.focus();
  }, [over, qualifies, savedAt]);

  const submit = event => {
    event.preventDefault();
    const clean = name.trim().slice(0, 14) || 'Anónimo';
    const at = Date.now();
    saveName(clean);
    setScores(saveScore({ name: clean, score: game.score, killed: game.killed, time: game.time, at }));
    setSavedAt(at);
  };

  if (!over) {
    return (
      <div className="bug-hud" role="status" aria-live="polite">
        <span className="bug-hud-label">PONTOS</span>
        <strong className="bug-hud-score">{game.score.toLocaleString('pt-PT')}</strong>
        <span className="bug-hud-sep" />
        <span>{game.killed} bugs</span>
        <span>{fmtTime(game.time)}</span>
        <span className="bug-hud-lives" aria-label={`${game.lives} vidas`}>
          {'♥'.repeat(Math.max(0, game.lives))}
          {'♡'.repeat(Math.max(0, 3 - game.lives))}
        </span>
        {game.combo > 1 && <span className="bug-hud-combo">COMBO ×{game.combo}</span>}
        {game.type === 'kill' && (
          <span key={game.killed} className="bug-hud-pop">
            +{game.points}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="bug-board" data-ui role="dialog" aria-label="Placar de pontuações">
      <header>
        <span>BUGS EM PRODUÇÃO · FIM</span>
        <button type="button" onClick={onClose} aria-label="Fechar placar">
          ✕
        </button>
      </header>
      <p className="bug-board-score">
        {game.score.toLocaleString('pt-PT')} <small>pontos</small>
      </p>
      <p className="bug-board-detail">
        {game.killed} bugs eliminados · aguentaste {fmtTime(game.time)}
      </p>

      {qualifies && !savedAt && (
        <form className="bug-board-form" onSubmit={submit}>
          <label htmlFor="bug-name">Novo recorde! O teu nome:</label>
          <div>
            <input
              ref={inputRef}
              id="bug-name"
              value={name}
              maxLength={14}
              autoComplete="off"
              spellCheck="false"
              onChange={event => setName(event.target.value)}
            />
            <button type="submit">guardar</button>
          </div>
        </form>
      )}

      <ol className="bug-board-list">
        {scores.length === 0 && <li className="is-empty">Ainda sem pontuações.</li>}
        {scores.map((entry, i) => (
          <li key={`${entry.at}-${i}`} className={entry.at === savedAt ? 'is-you' : ''}>
            <span className="rank">{String(i + 1).padStart(2, '0')}</span>
            <span className="who">{entry.name}</span>
            <span className="pts">{entry.score.toLocaleString('pt-PT')}</span>
          </li>
        ))}
      </ol>

      <footer>
        <button type="button" onClick={onReplay}>
          [ jogar outra vez ]
        </button>
      </footer>
    </div>
  );
}
