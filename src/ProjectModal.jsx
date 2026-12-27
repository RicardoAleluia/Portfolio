import { useEffect, useRef, useState } from 'react';
import { profile } from './content';
import './ProjectModal.css';

const clock = new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: profile.timeZone });

/** A way to reach Ricardo: the whole row opens it; the email can be copied as well. */
function Contact({ label, value, href, copy }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const id = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);
  const outside = !href.startsWith('mailto:');
  return (
    <li className="sheet-contact">
      <a href={href} {...(outside ? { target: '_blank', rel: 'noreferrer' } : {})}>
        <span className="sheet-contact-label">{label}</span>
        <span className="sheet-contact-value">{value}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 17 17 7M8.5 7H17v8.5" />
        </svg>
      </a>
      {copy && (
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              ?.writeText(copy)
              .then(() => setCopied(true))
              .catch(() => {})
          }
        >
          <span aria-live="polite">{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      )}
    </li>
  );
}

const Contacts = () => (
  <>
    <ul className="sheet-contacts">
      <Contact label="Email" value={profile.email} href={`mailto:${profile.email}`} copy={profile.email} />
      {profile.links.map(link => (
        <Contact key={link.id} label={link.label} value={link.href.replace(/^https?:\/\/(www\.)?|\/$/g, '')} href={link.href} />
      ))}
    </ul>
    <p className="sheet-note">
      Em {profile.location} são agora {clock.format(new Date())}.
    </p>
  </>
);

/**
 * What one of the room's things stands for, on a sheet of the same paper as the drawings on the wall.
 * The room stays in view around it. Esc, the cross or a click outside puts it away.
 */
export default function ProjectModal({ item, onClose }) {
  const sheetRef = useRef(null);
  const contact = item.id === 'cartao';

  useEffect(() => {
    sheetRef.current?.focus();
    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'Tab') {
        // The keyboard stays on the sheet while it is up.
        const all = [...sheetRef.current.querySelectorAll('a[href], button')];
        const at = all.indexOf(document.activeElement);
        event.preventDefault();
        all[(at + (event.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-over" data-ui onClick={onClose}>
      <article ref={sheetRef} className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} onClick={event => event.stopPropagation()}>
        <i className="sheet-pin is-left" aria-hidden="true" />
        <i className="sheet-pin is-right" aria-hidden="true" />
        <button type="button" className="sheet-close" onClick={onClose} aria-label="Fechar">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>

        <div className="sheet-body">
          <header className="sheet-head">
            {item.mark && <img src={item.mark} alt="" />}
            <h2 id="sheet-title">{contact ? 'Vamos falar?' : item.title}</h2>
          </header>
          <p className="sheet-summary">{contact ? 'Escreve-me ou vê o que ando a fazer.' : item.summary}</p>

          {contact && <Contacts />}
          {!contact && item.facts && (
            <dl className="sheet-facts">
              {item.facts.map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {!contact && !item.facts && item.details?.length > 0 && (
            <ul className="sheet-details">
              {item.details.map((text, i) => (
                <li key={i}>{text}</li>
              ))}
            </ul>
          )}
          {!contact && item.tags?.length > 0 && (
            <ul className="sheet-tags" aria-label="Tecnologias e temas">
              {item.tags.map((tag, i) => (
                <li key={`${tag}-${i}`}>{tag}</li>
              ))}
            </ul>
          )}
          {item.link && (
            <a className="sheet-link" href={item.link} target="_blank" rel="noreferrer">
              Ver o projeto
            </a>
          )}
        </div>

        <footer className="sheet-foot">
          <span>{profile.fullName}</span>
          <span>{item.meta}</span>
          <span>
            <kbd>Esc</kbd> fechar
          </span>
        </footer>
      </article>
    </div>
  );
}
