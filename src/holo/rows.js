import * as THREE from 'three';
import { glowParams } from './kit';

// The rows of a panel that is leant in to, to be clicked: a bar of light runs behind the one the crosshair is on.
// `list`: { top, high (canvas pixels), wide (of the panel's width), left (canvas pixels; without it, in the middle) }; the panel is WIDE × HIGH metres, W × H pixels,
// its middle at `parent`'s origin and its face at z = `face`.
export function buildRows(kit, parent, list, { WIDE, HIGH, W, H, face, light = '#0d3a4c' }) {
  const { mats, basic } = kit;
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), basic({ ...glowParams, color: '#000000' }));
  bar.position.z = face - 0.0004;
  parent.add(bar);
  const hidden = (w, h, y, z, x = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.black);
    mesh.position.set(x, y, z);
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  };
  const rows = list.map(row => {
    const size = [(row.wide ?? 0.93) * WIDE, (row.high / H) * HIGH];
    return { ...row, size, mesh: hidden(...size, HIGH / 2 - ((row.top + row.high / 2) / H) * HIGH, face + 0.002, row.left == null ? 0 : (row.left / W - 0.5) * WIDE + size[0] / 2) };
  });
  // (The whole of it, frame included: a click on it that is on no row does nothing.)
  const whole = hidden(WIDE * 1.03, HIGH * 1.03, 0, face + 0.001);
  const lit = new THREE.Color(light);
  let glow = 0;
  let hovered = -1;
  return {
    rows,
    whole,
    hover(i) {
      if (i !== hovered && i >= 0) {
        if (glow < 0.05) bar.position.y = rows[i].mesh.position.y;
        bar.position.x = rows[i].mesh.position.x;
        bar.scale.set(...rows[i].size, 1);
      }
      hovered = i;
    },
    // much: how far the panel itself has come up (0…1).
    update(dt, much) {
      bar.visible = much > 0;
      if (!bar.visible) return;
      const k = 1 - Math.exp(-dt * 18);
      glow += ((hovered >= 0 ? 1 : 0) - glow) * k;
      if (hovered >= 0) bar.position.y += (rows[hovered].mesh.position.y - bar.position.y) * k;
      bar.material.color.copy(lit).multiplyScalar(glow * much);
    }
  };
}
