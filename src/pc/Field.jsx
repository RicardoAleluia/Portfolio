import { useRef } from 'react';

// A place to write. The desktop is shown in upright strips, each a copy of it, and only one copy has the keyboard:
// what is written, where the caret stands and what is selected are kept as state and drawn by every copy alike.
// value: { text, a, b, on } — on: being written in.
export const blank = (text = '') => ({ text, a: text.length, b: text.length, on: false });

export default function Field({ value, onChange, onEnter, onKey, label, placeholder, area = false, className = '', autoFocus = false }) {
  const ref = useRef(null);
  const { text, a, b, on } = value;
  const read = el => onChange({ text: el.value, a: el.selectionStart, b: el.selectionEnd, on: true });
  const Tag = area ? 'textarea' : 'input';
  return (
    <span className={`field${area ? ' is-area' : ''}${on ? ' is-on' : ''} ${className}`}>
      <span className="field-view" aria-hidden="true" translate="no">
        {!text && <span className="field-hint">{placeholder}</span>}
        {text.slice(0, a)}
        {a === b ? on && <i className="field-caret" key={a} /> : <mark translate="no">{text.slice(a, b)}</mark>}
        {text.slice(b)}
        {area && '\n'}
      </span>
      <Tag
        ref={ref}
        value={text}
        aria-label={label}
        autoFocus={autoFocus}
        spellCheck={false}
        autoComplete="off"
        onChange={event => read(event.target)}
        onSelect={event => read(event.target)}
        onFocus={event => read(event.target)}
        onBlur={() => onChange({ ...value, on: false })}
        onKeyDown={event => {
          if (event.key === 'Enter' && !area && onEnter) {
            event.preventDefault();
            onEnter(event.currentTarget.value);
          }
          onKey?.(event);
          if (event.key !== 'Escape') event.stopPropagation();
        }}
      />
    </span>
  );
}
