import { useEffect, useState } from 'react';
import { TOUCH } from './lib/tier';
import './Sideways.css';

// A phone has the room on its side: more of it is seen, and there is a place for each thumb. Upright, it is asked to be
// turned: on the way in (the room waits for it) and whenever it is put upright again. (A tablet is large enough either way.)

export const PHONE = TOUCH && Math.min(window.screen.width, window.screen.height) < 600;

// (Only with the whole screen, and never on an iPhone, can a page turn the screen by itself, or keep it from turning.)
const lock = async () => window.screen.orientation.lock('landscape');
export const keepSideways = () => lock().catch(() => {});

/** onStay: the screen won't turn (locked by its owner, or by the app that shows the page), and is let in as it is. */
export default function Sideways({ onStay }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    // (Time to see what is asked; then the screen is turned, if it can be, and the phone goes after it.)
    const ids = [window.setTimeout(keepSideways, 2800), window.setTimeout(() => setStuck(true), 5000)];
    return () => ids.forEach(window.clearTimeout);
  }, []);
  const insist = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await lock();
    } catch {
      onStay();
    }
  };

  return (
    <div className="sideways" data-ui>
      <div className="sideways-phone" aria-hidden="true">
        <i />
        <i />
      </div>
      <p role="alert">Roda o telemóvel para uma melhor experiência</p>
      <div className={`sideways-stuck${stuck ? ' is-on' : ''}`}>
        <small>Se o ecrã não rodar, desliga o bloqueio de rotação do telemóvel.</small>
        <button type="button" onClick={insist}>Continuar mesmo assim</button>
      </div>
    </div>
  );
}
