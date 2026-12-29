import { AREAS } from './areas';
import { profile, projects, sections, stack } from './content';
import './TextMode.css';

const items = id => sections.find(section => section.id === id)?.items ?? [];

function Item({ item, link }) {
  return (
    <article className="text-item">
      <h3>{item.title}</h3>
      {item.meta && <p className="text-meta">{item.meta}</p>}
      <p>{item.summary}</p>
      {item.details?.map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
      {(item.does ?? item.tags)?.length > 0 && <p className="text-meta">{(item.does ?? item.tags).join(' · ')}</p>}
      {item.link && (
        <a href={item.link} target="_blank" rel="noreferrer">
          {link ?? 'Ver projeto'}
        </a>
      )}
    </article>
  );
}

/**
 * The content as a plain page, for machines without WebGL2. Also rendered (visually hidden) inside the 3D
 * experience, and written into index.html by the build (prerender.jsx), so search engines and screen readers
 * always get the real content as HTML.
 * again: there is a card for it, only the room didn't open: it can be tried once more.
 */
export default function TextMode({ srOnly = false, again = false }) {
  return (
    <main className={srOnly ? 'sr-only' : 'text-mode'}>
      <header className="text-head">
        <div>
          <h1>{profile.knownAs}</h1>
          <p className="text-role">
            {profile.fullName} · {profile.role} · {profile.location}
          </p>
          <p>{profile.tagline}</p>
          {again && (
            <p>
              <a href="?qualidade=auto">Tentar abrir a sala em 3D</a>
            </p>
          )}
        </div>
        {!srOnly && <img className="text-photo" src="/ricardo-aleluia.webp" alt={profile.knownAs} width="1084" height="1451" />}
      </header>

      <section>
        <h2>Contacto</h2>
        <ul className="text-links">
          <li>
            <a href={`mailto:${profile.email}`}>{profile.email}</a>
          </li>
          {profile.links.map(link => (
            <li key={link.id}>
              <a href={link.href} target="_blank" rel="me noreferrer">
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

      <section>
        <h2>Áreas de competência</h2>
        {AREAS.map(area => (
          <Item key={area.id} item={{ ...area, meta: null }} />
        ))}
      </section>

      <section>
        <h2>Lusora</h2>
        {items('lusora').map(item => (
          <Item key={item.id} item={item} link="lusora.pt" />
        ))}
      </section>

      <section>
        <h2>Projetos</h2>
        {projects.map(project => (
          <Item key={project.id} item={project} />
        ))}
      </section>

      <section>
        <h2>Universidade do Algarve</h2>
        {items('ualg').map(item => (
          <Item key={item.id} item={item} />
        ))}
      </section>

      <section>
        <h2>Stack</h2>
        <p>{stack.join(' · ')}</p>
      </section>
    </main>
  );
}
