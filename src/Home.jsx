import { useEffect, useRef, useState } from 'react';
import { profile, sections } from './content';
import { useLang } from './i18n';
import Info from './Info';
import { Tongues } from './Languages';
import './Home.css';

// The way in: the screen in two. My info is a plain page and is there at once; Aleluia Labs is the room in 3D, and
// nothing of it (its code, its textures, the card) is asked for until it is chosen.
//   /        the two halves
//   /#info   My info
//   /#labs   the room (and /#projetos, /#lusora…: that part of it, as links to them have always worked)
const viewAt = () => {
  const { hash, search } = window.location;
  const id = decodeURIComponent(hash.slice(1));
  if (id === 'info') return 'info';
  // (?qualidade=…: a level chosen for the room.)
  return id === 'labs' || sections.some(s => s.id === id) || new URLSearchParams(search).has('qualidade') ? 'labs' : 'choice';
};
const TITLE = document.title; // (index.html: the one search engines show)
const GROW = 600; // (ms, as in Home.css: what is chosen takes the whole screen)

export default function Home() {
  useLang();
  const [view, setView] = useState(viewAt);
  const [Labs, setLabs] = useState(null);
  const [failed, setFailed] = useState(false);
  const chosenAt = useRef(-Infinity);

  const go = to => event => {
    // (A new tab or window is the browser's own business.)
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.pushState(null, '', to === 'choice' ? window.location.pathname : `#${to}`);
    // (What failed to come once may not be asked for again by the same page.)
    if (failed && to === 'labs') return window.location.reload();
    chosenAt.current = performance.now();
    window.scrollTo(0, 0);
    setView(to);
  };

  useEffect(() => {
    const onMove = () => {
      const to = viewAt();
      if (to !== view && view === 'labs') window.location.reload();
      else setView(to);
    };
    window.addEventListener('popstate', onMove);
    return () => window.removeEventListener('popstate', onMove);
  }, [view]);

  useEffect(() => {
    document.documentElement.dataset.view = view;
    document.title = { choice: TITLE, info: `My info — ${profile.knownAs}`, labs: `Aleluia Labs — ${profile.knownAs}` }[view];
    if (view !== 'labs') return undefined;
    // (Should the page have to be opened again, it is here that it comes back to.)
    if (!window.location.hash) window.history.replaceState(window.history.state, '', '#labs');
    let gone = false;
    let id = 0;
    import('./App').then(
      ({ default: App }) => (id = window.setTimeout(() => gone || setLabs(() => App), Math.max(0, chosenAt.current + GROW - performance.now()))),
      () => {
        if (gone) return;
        window.history.replaceState(null, '', window.location.pathname);
        setFailed(true);
        setView('choice');
      }
    );
    return () => {
      gone = true;
      window.clearTimeout(id);
    };
  }, [view]);

  if (Labs) return <Labs />;

  const half = (id, title, about) => (
    <a className={`home-half home-${id}`} href={`#${id}`} onClick={go(id)} inert={view !== 'choice'}>
      <picture>
        <source media="(max-width: 800px) and (orientation: portrait)" srcSet={`/inicio/${id}-ao-alto.webp`} />
        <img src={`/inicio/${id}.webp`} alt="" draggable="false" />
      </picture>
      <span className="home-words">
        <strong translate="no">{title}</strong>
        <span>{about}</span>
      </span>
    </a>
  );

  return (
    <>
      <div className={`home is-${view}`}>
        {half('info', 'My info', 'A versão simples: quem sou, o que faço e como falar comigo.')}
        {half('labs', 'Aleluia Labs', failed ? 'Não deu para carregar. Clica para tentar outra vez.' : view === 'labs' ? 'A abrir…' : 'A versão em 3D: um escritório por onde podes andar. Demora um pouco a carregar.')}
        <header className="home-head" inert={view !== 'choice'}>
          <h1>
            <span>{profile.knownAs}</span>
            <small>{profile.role}</small>
          </h1>
          <Tongues />
        </header>
      </div>
      {/* (Always in the page, seen or not: it opens at once, and the search engines have the real content.) */}
      <Info hidden={view !== 'info'} go={go} />
    </>
  );
}
