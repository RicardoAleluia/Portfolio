import { useEffect, useState } from 'react';
import { fill, turnScreen } from './lib/fullscreen';
import './Sideways.css';

// A phone has the room on its side and all over the screen: more of it is seen, and there is a place for each thumb. What
// the page can't do by itself is asked of the visitor, on the way in (the room waits for it) and whenever it is undone.
// (A tablet is large enough either way.)

/** (What can't be done on this phone isn't insisted on: after a while there is a way past it.) */
function Ask({ kind, picture, say, help, onPast, children }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setStuck(true), 5000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className={`sideways is-${kind}`} data-ui>
      <div className={`sideways-${picture}`} aria-hidden="true">{children}</div>
      <p role="alert">{say}</p>
      <div className={`sideways-stuck${stuck ? ' is-on' : ''}`}>
        {help && <small>{help}</small>}
        <button type="button" onClick={onPast}>Continuar mesmo assim</button>
      </div>
    </div>
  );
}

/** To be turned. onStay: the screen won't turn (locked by its owner, or by the app that shows the page); let in as it is. */
export default function Sideways({ onStay }) {
  useEffect(() => {
    // (Time to see what is asked; then the screen is turned, if it can be, and the phone goes after it.)
    const id = window.setTimeout(() => turnScreen().catch(() => {}), 2800);
    return () => window.clearTimeout(id);
  }, []);
  const insist = async () => {
    await fill();
    turnScreen().catch(onStay);
  };
  return (
    <Ask kind="turn" picture="phone" say="Roda o telemóvel para uma melhor experiência" help="Se o ecrã não rodar, desliga o bloqueio de rotação do telemóvel." onPast={insist}>
      <i />
      <i />
    </Ask>
  );
}

/** To be scrolled, for the browser's bars to go. onScrolled: it was, whether they went or not. */
export function Swipe({ onScrolled }) {
  useEffect(() => {
    window.scrollTo(0, 0);
    let id = 0;
    const onScroll = () => {
      window.clearTimeout(id);
      // (A good way down and at rest again: if they go, they have gone by now.)
      id = window.setTimeout(() => window.scrollY > 90 && onScrolled(), 700);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  return (
    <Ask kind="swipe" picture="finger" say="Desliza para cima para ecrã inteiro" onPast={onScrolled}>
      <i />
    </Ask>
  );
}
