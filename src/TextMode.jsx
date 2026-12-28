import { profile, sections, stack } from './content';
import './TextMode.css';

/**
 * The content as a plain page, for machines without WebGL2. Also rendered (visually hidden) inside the 3D
 * experience so search engines and screen readers always get the real content as HTML.
 * again: there is a card for it, only the room didn't open: it can be tried once more.
 */
export default function TextMode({ srOnly = false, again = false }) {
  const name = profile.fullName.replace(/\s*\[.*\]$/, '');

  return (
    <main className={srOnly ? 'sr-only' : 'text-mode'}>
      <header className="text-head">
        <div>
          <h1>{name}</h1>
          <p className="text-role">
            {profile.role} · {profile.location}
          </p>
          <p>{profile.tagline}</p>
          {again && (
            <p>
              <a href="?qualidade=auto">Tentar abrir a sala em 3D</a>
            </p>
          )}
        </div>
      </header>

      <section>
        <h2>Contacto</h2>
        <ul className="text-links">
          <li>
            <a href={`mailto:${profile.email}`}>{profile.email}</a>
          </li>
          {profile.links.map(link => (
            <li key={link.id}>
              <a href={link.href} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            </li>
          ))}
          {__HAS_CV__ && (
            <li>
              <a href={profile.cv} download>
                Descarregar CV (PDF)
              </a>
            </li>
          )}
        </ul>
      </section>

      {sections
        .filter(section => section.items?.length)
        .map(section => (
          <section key={section.id}>
            <h2>{section.title}</h2>
            {section.items.map(item => (
              <article key={item.id} className="text-item">
                <h3>{item.title}</h3>
                <p className="text-meta">{item.meta}</p>
                <p>{item.summary}</p>
                {item.details?.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
                {item.tags?.length > 0 && <p className="text-meta">{item.tags.join(' · ')}</p>}
                {item.link && (
                  <a href={item.link} target="_blank" rel="noreferrer">
                    Ver projeto
                  </a>
                )}
              </article>
            ))}
          </section>
        ))}

      <section>
        <h2>Stack</h2>
        <p>{stack.join(' · ')}</p>
      </section>
    </main>
  );
}
