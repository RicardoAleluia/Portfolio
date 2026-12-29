import { AREAS } from './areas';
import { profile, projects, sections } from './content';
import { SKILLS } from './skills';
import { Tongues } from './Languages';
import './Info.css';

const item = id => sections.flatMap(section => section.items ?? []).find(it => it.id === id);
const degree = item('ualg-curso');
const lusora = item('lusora-produto');
const Out = props => <a target="_blank" rel="noreferrer" {...props} />;

const Contacts = () => (
  <ul className="info-contacts">
    <li>
      <a href={`mailto:${profile.email}`}>{profile.email}</a>
    </li>
    {profile.links.map(link => (
      <li key={link.id}>
        <Out href={link.href} rel="me noreferrer">{link.label}</Out>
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
);

/**
 * Who Ricardo is and what he does. It is what My info shows; the 3D room has it too, unseen, and so does the index.html
 * that the build writes (prerender.jsx): search engines and screen readers always get the real content as HTML.
 * photo: with his picture. go: what a click on a link to another part of the site does (Home.jsx).
 */
export function About({ photo = false, go }) {
  return (
    <>
      <header className="info-top">
        <div>
          <h1>{profile.knownAs}</h1>
          <p className="info-role">
            {profile.fullName} · {profile.role} · {profile.location}
          </p>
          <p className="info-lead">{profile.tagline}</p>
          <Contacts />
        </div>
        {photo && <img src="/ricardo-aleluia.webp" alt={profile.knownAs} width="1084" height="1451" />}
      </header>

      <section>
        <h2>Lusora</h2>
        <p>{lusora.summary}</p>
        <p>{lusora.details[0]}</p>
        <p className="info-list">{lusora.tags.join(' · ')}</p>
        <p>
          <Out href={lusora.link}>lusora.pt</Out>
        </p>
      </section>

      <section>
        <h2>Áreas de competência</h2>
        {AREAS.map(area => (
          <article key={area.id}>
            <h3>{area.title}</h3>
            <p>{area.details[0]}</p>
            <p className="info-list">{area.does.join(' · ')}</p>
          </article>
        ))}
      </section>

      <section>
        <h2>Projetos</h2>
        {projects.map(project => (
          <article key={project.id}>
            <h3>{project.title}</h3>
            <p>{project.summary}</p>
            {project.details.map(text => (
              <p key={text}>{text}</p>
            ))}
            <p className="info-list">{project.tags.join(' · ')}</p>
            {project.link && (
              <p>
                <Out href={project.link}>Ver projeto</Out>
              </p>
            )}
            {project.id === 'portfolio' && go && (
              <p>
                <a href="#labs" onClick={go('labs')}>Abrir o escritório em 3D</a>
              </p>
            )}
          </article>
        ))}
      </section>

      <section>
        <h2>Universidade do Algarve</h2>
        <h3>{degree.title}</h3>
        <p className="info-list">2022 – 2026</p>
        <p>{degree.summary}</p>
        <ul>
          {degree.details.map(text => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Competências</h2>
        <dl>
          {SKILLS.map(({ group, items }) => (
            <div key={group}>
              <dt>{group}</dt>
              <dd>{items.map(s => s.name).join(' · ')}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

/**
 * My info: the plain version of the portfolio, words over a picture (Home.jsx has it behind).
 * trouble: the visitor chose the 3D room and it didn't open: 'card' (this browser can't), 'again' (it can be tried once more).
 */
export default function Info({ hidden = false, go = () => undefined, trouble }) {
  return (
    <div className="info" hidden={hidden}>
      {trouble && <img className="info-behind" src="/inicio/info.webp" alt="" />}
      <nav className="info-bar" aria-label="Portfolio">
        <a href="/" onClick={go('choice')}>Início</a>
        {!trouble && (
          <a href="#labs" onClick={go('labs')} translate="no">
            Aleluia Labs
          </a>
        )}
        <Tongues />
      </nav>
      <main>
        {trouble && (
          <p className="info-trouble" role="alert">
            {trouble === 'card' ? 'A sala em 3D precisa de WebGL 2, que este browser não tem.' : 'A sala em 3D não abriu neste aparelho.'}
            {trouble === 'again' && <a href="?qualidade=auto">Tentar abrir a sala em 3D</a>}
          </p>
        )}
        <About photo go={trouble ? undefined : go} />
        <section>
          <h2>Vamos falar?</h2>
          <Contacts />
        </section>
      </main>
    </div>
  );
}
