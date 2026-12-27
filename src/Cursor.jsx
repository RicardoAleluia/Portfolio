import { useEffect, useRef } from 'react';
import { subscribe } from './lib/loop';
import './Cursor.css';

const TRAIL = 7;
const HOT = 'a, button, input, .holo-panel, .is-hot, [role="button"]';

/** Targeting reticle with a short trail. Desktop only (fine pointer). */
export default function Cursor() {
  const dotRef = useRef(null);
  const ringRef = useRef(null);
  const trailRefs = useRef([]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('has-cursor');
    const target = { x: -100, y: -100 };
    const ring = { x: -100, y: -100 };
    const trail = Array.from({ length: TRAIL }, () => ({ x: -100, y: -100 }));

    const onMove = event => {
      target.x = event.clientX;
      target.y = event.clientY;
      const hot = event.target.closest?.(HOT) || root.classList.contains('is-robot-hover');
      ringRef.current?.classList.toggle('is-hot', Boolean(hot));
      ringRef.current?.classList.toggle('is-text', Boolean(event.target.closest?.('input')));
    };
    const onDown = () => {
      const el = ringRef.current;
      if (!el) return;
      el.classList.remove('is-pulse');
      void el.offsetWidth;
      el.classList.add('is-pulse');
    };
    const onLeave = () => {
      target.x = target.y = -100;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    const unsubscribe = subscribe(() => {
      ring.x += (target.x - ring.x) * 0.22;
      ring.y += (target.y - ring.y) * 0.22;
      let prev = target;
      trail.forEach((point, i) => {
        point.x += (prev.x - point.x) * 0.45;
        point.y += (prev.y - point.y) * 0.45;
        prev = point;
        const el = trailRefs.current[i];
        if (el) el.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
      });
      if (dotRef.current) dotRef.current.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      if (ringRef.current) ringRef.current.style.transform = `translate3d(${ring.x}px, ${ring.y}px, 0)`;
    });

    return () => {
      unsubscribe();
      root.classList.remove('has-cursor');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div className="cursor" aria-hidden="true">
      {Array.from({ length: TRAIL }, (_, i) => (
        <span
          key={i}
          ref={el => (trailRefs.current[i] = el)}
          className="cursor-trail"
          style={{ opacity: 0.5 * (1 - i / TRAIL), '--s': 1 - i / (TRAIL + 2) }}
        />
      ))}
      <span ref={ringRef} className="cursor-ring">
        <i />
      </span>
      <span ref={dotRef} className="cursor-dot" />
    </div>
  );
}
