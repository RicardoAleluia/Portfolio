import { lang, setLang } from './i18n';
import './Languages.css';

// The two flags, drawn (3:2).
const Portugal = () => (
  <svg viewBox="0 0 60 40" aria-hidden="true">
    <path fill="#046a38" d="M0 0h24v40H0z" />
    <path fill="#da291c" d="M24 0h36v40H24z" />
    <g fill="none" stroke="#ffe900" strokeWidth="1.3">
      <circle cx="24" cy="20" r="9.3" />
      <ellipse cx="24" cy="20" rx="9.3" ry="3.2" />
      <ellipse cx="24" cy="20" rx="3.6" ry="9.3" />
      <path d="M17.4 13.400c4 2.7 9.2 2.7 13.2 0M17.4 26.600c4-2.7 9.2-2.7 13.2 0" />
    </g>
    <path fill="#da291c" stroke="#fff" strokeWidth=".6" d="M18.6 14.200h10.800v7.200a5.4 5.4 0 0 1-10.8 0z" />
    <path fill="#fff" d="M20.5 16h7v5.300a3.5 3.5 0 0 1-7 0z" />
    <g fill="#003da5">
      <path d="M23.2 16.700h1.600v1.500a.8.8 0 0 1-1.6 0zM23.2 19.200h1.600v1.500a.8.8 0 0 1-1.6 0zM23.2 21.700h1.600v1.500a.8.8 0 0 1-1.6 0zM21 19.200h1.600v1.500a.8.8 0 0 1-1.6 0zM25.4 19.200h1.600v1.500a.8.8 0 0 1-1.6 0z" />
    </g>
  </svg>
);
const Britain = () => (
  <svg viewBox="0 0 60 40" aria-hidden="true">
    <clipPath id="flag-half">
      <path d="M30 20h30v20zM30 20v20H0zM30 20H0V0zM30 20V0h30z" />
    </clipPath>
    <path fill="#012169" d="M0 0h60v40H0z" />
    <path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
    <path stroke="#c8102e" strokeWidth="5.4" clipPath="url(#flag-half)" d="m0 0 60 40M60 0 0 40" />
    <path stroke="#fff" strokeWidth="13.3" d="M30 0v40M0 20h60" />
    <path stroke="#c8102e" strokeWidth="8" d="M30 0v40M0 20h60" />
  </svg>
);

/** Under ENTRAR: the language of all of it, before going in. */
export default function Languages({ gone }) {
  return (
    <div className={`languages${gone ? ' is-gone' : ''}`} role="group" aria-label="Língua do portfolio" data-ui>
      {[['pt', 'Português', Portugal], ['en', 'English', Britain]].map(([id, name, Flag]) => (
        <button key={id} type="button" lang={id} aria-pressed={lang() === id} tabIndex={gone ? -1 : undefined} onClick={() => setLang(id)}>
          <Flag />
          <span translate="no">{name}</span>
        </button>
      ))}
    </div>
  );
}
