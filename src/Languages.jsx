import { lang, setLang } from './i18n';
import './Languages.css';

// The two flags (3:2), drawn in light as the letters are: one blue, by how bright each colour is.
const Portugal = () => (
  <svg viewBox="0 0 60 40" aria-hidden="true">
    <path fill="#0d3d57" d="M0 0h24v40H0z" />
    <path fill="#3a94c4" d="M24 0h36v40H24z" />
    <g fill="none" stroke="#d8f5ff" strokeWidth="1.6">
      <circle cx="24" cy="20" r="9.6" />
      <ellipse cx="24" cy="20" rx="9.6" ry="3.2" />
      <path d="M17.2 13.200c4 2.7 9.600 2.7 13.600 0M17.2 26.800c4-2.7 9.600-2.7 13.600 0" />
    </g>
    <path fill="#0d3d57" stroke="#d8f5ff" strokeWidth="1.2" d="M18.6 14.200h10.800v7.200a5.4 5.4 0 0 1-10.8 0z" />
    <path fill="#d8f5ff" d="M21.2 16.400h5.600v4.900a2.8 2.8 0 0 1-5.600 0z" />
  </svg>
);
const Britain = () => (
  <svg viewBox="0 0 60 40" aria-hidden="true">
    <clipPath id="flag-half">
      <path d="M30 20h30v20zM30 20v20H0zM30 20H0V0zM30 20V0h30z" />
    </clipPath>
    <path fill="#0d3d57" d="M0 0h60v40H0z" />
    <path stroke="#d8f5ff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
    <path stroke="#3a94c4" strokeWidth="5.4" clipPath="url(#flag-half)" d="m0 0 60 40M60 0 0 40" />
    <path stroke="#d8f5ff" strokeWidth="13.3" d="M30 0v40M0 20h60" />
    <path stroke="#3a94c4" strokeWidth="8" d="M30 0v40M0 20h60" />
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
