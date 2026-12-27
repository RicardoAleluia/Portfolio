import { useEffect, useRef } from 'react';

const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ01RICARDO<>/{}=+*';

/** Digital rain easter egg (terminal command `matrix`). */
export default function Matrix({ onDone, duration = 6500, reduce = false }) {
  const canvasRef = useRef(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const size = 16;
    canvas.width = window.innerWidth * ratio;
    canvas.height = window.innerHeight * ratio;
    ctx.scale(ratio, ratio);
    const columns = Math.ceil(window.innerWidth / size);
    const drops = Array.from({ length: columns }, () => Math.random() * -40);
    let raf = 0;
    let last = 0;

    const draw = now => {
      raf = requestAnimationFrame(draw);
      if (now - last < 45) return;
      last = now;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
      ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.font = `${size}px "JetBrains Mono", monospace`;
      drops.forEach((y, i) => {
        const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        ctx.fillStyle = Math.random() > 0.96 ? '#e6fff0' : '#35ff8a';
        ctx.fillText(glyph, i * size, y * size);
        drops[i] = y * size > window.innerHeight && Math.random() > 0.975 ? 0 : y + 1;
      });
    };
    if (!reduce) raf = requestAnimationFrame(draw);
    const timer = window.setTimeout(() => doneRef.current(), reduce ? 2000 : duration);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [duration, reduce]);

  return (
    <div className="matrix" aria-hidden="true">
      <canvas ref={canvasRef} />
      <div className="matrix-text">Acorda, visitante...</div>
    </div>
  );
}
