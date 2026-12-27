import { memo, useEffect, useRef, useState } from 'react';
import { subscribe } from './lib/loop';
import { layout } from './layout';
import { profile } from './content';
import './Stage3D.css';

const DEFAULT_VIEW = { x: 0, y: 0, f: 1.25, z: 0 };
const clamp01 = v => Math.min(1, Math.max(0, v));

/**
 * Section titles as real HTML placed in the tunnel with CSS 3D. The CSS perspective reproduces
 * GridScan's camera: eye distance f (in viewport heights) and an off-axis origin for the parallax.
 */
function Stage3D({ viewRef, visible, gone = false }) {
  const stageRef = useRef(null);
  const worldRef = useRef(null);
  const nodes = useRef(new Map());
  const [dims, setDims] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const dimsRef = useRef(dims);
  dimsRef.current = dims;

  useEffect(() => {
    const onResize = () => setDims({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(
    () =>
      subscribe(() => {
        const stage = stageRef.current;
        const world = worldRef.current;
        if (!stage || !world) return;
        const view = viewRef.current ?? DEFAULT_VIEW;
        const { w, h } = dimsRef.current;
        const camZ = view.z ?? 0;
        stage.style.perspective = `${(view.f * h).toFixed(1)}px`;
        stage.style.perspectiveOrigin = `${(w / 2 + view.x * h).toFixed(1)}px ${(h / 2 - view.y * h).toFixed(1)}px`;
        world.style.transform = `translate3d(0, 0, ${(camZ * h).toFixed(1)}px)`;
        nodes.current.forEach(node => {
          const dz = node.near - camZ;
          // Titles only show when their section is close, and fade during the portal warp.
          const opacity = Math.min(clamp01((dz - 0.05) / 0.3), clamp01((2.2 - dz) / 0.8)) * (1 - (view.warp ?? 0) * 0.8);
          node.el.style.opacity = opacity.toFixed(3);
          node.el.style.visibility = opacity < 0.002 ? 'hidden' : 'visible';
        });
      }),
    [viewRef]
  );

  const register = (id, near) => el => {
    if (el) nodes.current.set(id, { el, near });
    else nodes.current.delete(id);
  };

  const { h } = dims;

  return (
    <div ref={stageRef} className={`stage3d${visible ? ' is-on' : ''}${gone ? ' is-gone' : ''}`} style={{ '--u': `${h}px` }}>
      <div ref={worldRef} className="stage3d-world">
        {layout.filter(section => !section.hideTitle).map(section => (
          <div
            key={section.id}
            ref={register(section.id, section.titleZ)}
            className={`stage-node stage-title${section.index === 0 ? ' is-intro' : ''}`}
            style={{
              transform: `translate3d(0px, ${(-0.355 * h).toFixed(1)}px, ${(-section.titleZ * h).toFixed(1)}px) translate(-50%, -50%)`
            }}
          >
            <span className="stage-kicker">{section.index === 0 ? profile.role : section.kicker}</span>
            <span className="stage-heading">
              {section.index === 0 ? profile.fullName.replace(/\s*\[.*\]$/, '') : section.title}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default memo(Stage3D);
