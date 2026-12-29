import { lang, setLang } from './i18n';

/** The language of all of it, before going in: the buttons over the two flags written in light (holo/title.js draws
 *  them; HoloScene lays each button where its flag is). */
export default function Languages({ ref, gone }) {
  return (
    <div ref={ref} role="group" aria-label="Língua do portfolio">
      {[['en', 'English'], ['pt', 'Português']].map(([id, name]) => (
        <button key={id} type="button" className="enter-btn" data-ui translate="no" lang={id} aria-label={name} aria-pressed={lang() === id} disabled={gone} onClick={() => setLang(id)} />
      ))}
    </div>
  );
}

/** The same for the plain pages. */
export function Tongues() {
  return (
    <div className="tongues" role="group" aria-label="Língua do portfolio">
      {[['en', 'EN', 'English'], ['pt', 'PT', 'Português']].map(([id, short, name]) => (
        <button key={id} type="button" translate="no" lang={id} aria-label={name} aria-pressed={lang() === id} onClick={() => setLang(id)}>
          {short}
        </button>
      ))}
    </div>
  );
}
