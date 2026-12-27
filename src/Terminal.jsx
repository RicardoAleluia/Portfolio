import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { COMMAND_NAMES } from './commands';
import { keyClick, typeBeep } from './lib/audio';
import './Terminal.css';

// A line is a list of parts: plain strings or links ({ label, href }).
const toParts = text => (Array.isArray(text) ? text : [text]);
const partText = part => (typeof part === 'string' ? part : part.label);
const lineLength = line => line.parts.reduce((n, part) => n + partText(part).length, 0);

function renderParts(parts, budget) {
  const out = [];
  let left = budget;
  parts.forEach((part, i) => {
    if (left <= 0) return;
    const slice = partText(part).slice(0, left);
    left -= slice.length;
    if (typeof part === 'string') {
      out.push(<span key={i}>{slice}</span>);
    } else {
      const external = /^https?:/.test(part.href);
      out.push(
        <a key={i} href={part.href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
          {slice}
        </a>
      );
    }
  });
  return out;
}

const Terminal = forwardRef(function Terminal({ onCommand, reduce = false, title = 'LUX://terminal' }, ref) {
  const [lines, setLines] = useState([]);
  const [value, setValue] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const nextId = useRef(0);
  const history = useRef([]);
  const historyIndex = useRef(0);
  const outRef = useRef(null);
  const inputRef = useRef(null);

  useImperativeHandle(
    ref,
    () => ({
      // say('texto') or say(['linha 1', ['parte ', { label, href }]], kind)
      say(texts, kind = 'robot') {
        const list = Array.isArray(texts) ? texts : [texts];
        const created = list.map(text => ({
          id: ++nextId.current,
          kind,
          parts: toParts(text),
          shown: kind === 'robot' && !reduce ? 0 : Infinity
        }));
        setLines(prev => [...prev, ...created].slice(-120));
        setCollapsed(false);
        return created.map(line => line.id);
      },
      update(id, text) {
        setLines(prev => prev.map(line => (line.id === id ? { ...line, parts: toParts(text), shown: Infinity } : line)));
      },
      clear() {
        setLines([]);
      }
    }),
    [reduce]
  );

  // Typewriter: reveals the first unfinished line, a few characters at a time.
  useEffect(() => {
    const line = lines.find(l => l.shown < lineLength(l));
    if (!line) return undefined;
    const step = lineLength(line) > 70 ? 3 : 1;
    const id = window.setTimeout(() => {
      setLines(prev => prev.map(l => (l.id === line.id ? { ...l, shown: l.shown + step } : l)));
      if (line.shown % 3 === 0) typeBeep();
    }, 18);
    return () => window.clearTimeout(id);
  }, [lines]);

  useEffect(() => {
    const el = outRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, collapsed]);

  const run = command => {
    const text = command.trim();
    if (!text) return;
    history.current.push(text);
    historyIndex.current = history.current.length;
    setLines(prev => [...prev, { id: ++nextId.current, kind: 'user', parts: [text], shown: Infinity }]);
    onCommand(text);
  };

  const onSubmit = event => {
    event.preventDefault();
    run(value);
    setValue('');
  };

  const onKeyDown = event => {
    const list = history.current;
    if (event.key === 'ArrowUp' && list.length) {
      event.preventDefault();
      historyIndex.current = Math.max(0, historyIndex.current - 1);
      setValue(list[historyIndex.current]);
    } else if (event.key === 'ArrowDown' && list.length) {
      event.preventDefault();
      historyIndex.current = Math.min(list.length, historyIndex.current + 1);
      setValue(list[historyIndex.current] ?? '');
    } else if (event.key === 'Tab') {
      const match = COMMAND_NAMES.find(name => value && name.startsWith(value.toLowerCase()));
      if (match) {
        event.preventDefault();
        setValue(match);
      }
    } else if (event.key.length === 1) {
      keyClick();
    }
    event.stopPropagation();
  };

  const typing = lines.some(l => l.shown < lineLength(l));

  return (
    <div className={`term${collapsed ? ' is-collapsed' : ''}`} data-ui onClick={() => inputRef.current?.focus()}>
      <div className="term-head">
        <span className="term-led" />
        <span className="term-title">{title}</span>
        <button
          type="button"
          className="term-toggle"
          aria-label={collapsed ? 'Expandir terminal' : 'Minimizar terminal'}
          onClick={event => {
            event.stopPropagation();
            setCollapsed(c => !c);
          }}
        >
          {collapsed ? '▢' : '_'}
        </button>
      </div>
      {!collapsed && (
        <>
          <div className="term-out" ref={outRef} role="log" aria-live="off">
            {lines.map(line => (
              <div key={line.id} className={`term-line is-${line.kind}`}>
                {line.kind === 'user' && <span className="term-mark">›</span>}
                {renderParts(line.parts, line.shown)}
                {line.shown < lineLength(line) && <span className="term-caret" />}
              </div>
            ))}
          </div>
          <form className="term-in" onSubmit={onSubmit}>
            <label className="term-prompt" htmlFor="term-input">
              ~$
            </label>
            <input
              id="term-input"
              ref={inputRef}
              value={value}
              onChange={event => setValue(event.target.value)}
              onKeyDown={onKeyDown}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={typing ? '' : 'fala comigo...'}
              aria-label="Comando"
            />
          </form>
        </>
      )}
    </div>
  );
});

export default Terminal;
