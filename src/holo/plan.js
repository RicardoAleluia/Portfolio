// The little map in the corner of the telescope's view: the real streets and buildings from above, where
// the visitor stands, which way the telescope points and, in a circle, the part it is looking at.
// Up on it is straight out from the balcony (+x), right is right (+z). Metres.
const LEVELS = [{ reach: 820, px: 2048 }, { reach: 2700, px: 1536 }, { reach: 7600, px: 1536 }];
const NORTH = (151 * Math.PI) / 180; // clockwise from up: Fifth Avenue runs down to the south-west

/**
 * solids: [{ ring, base, top }]; streets: [{ x0, z0, x1, z1, half, big }]; parks: rings;
 * land: { data, size, x, z, reach } (under 90, water); ground: its height.
 */
export function buildPlan({ solids, streets, parks, land, ground }) {
  solids.forEach(s => {
    const n = s.ring.length;
    s.x = s.ring.reduce((a, p) => a + p[0], 0) / n;
    s.z = s.ring.reduce((a, p) => a + p[1], 0) / n;
    s.r = Math.max(...s.ring.map(p => Math.hypot(p[0] - s.x, p[1] - s.z)));
  });
  const low = [...solids].sort((a, b) => a.top - b.top);
  const trace = (pen, ring) => ring.forEach(([x, z], i) => (i ? pen.lineTo(z, -x) : pen.moveTo(z, -x)));

  let shore = null;
  const drawShore = () => {
    shore = document.createElement('canvas');
    shore.width = shore.height = land.size;
    const pen = shore.getContext('2d');
    const image = pen.createImageData(land.size, land.size);
    // (The map's rows run along z; here x runs up.)
    for (let j = 0; j < land.size; j++) for (let i = 0; i < land.size; i++) {
      const o = ((land.size - 1 - i) * land.size + j) * 4;
      image.data.set(land.data[j * land.size + i] < 90 ? [16, 44, 66, 255] : [24, 30, 38, 255], o);
    }
    pen.putImageData(image, 0, 0);
  };

  const drawLevel = level => {
    if (!shore) drawShore();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = level.px;
    const pen = canvas.getContext('2d');
    const k = level.px / (2 * level.reach);
    level.x = level.reach * 0.7; // (nearly all of what can be seen lies ahead)
    pen.fillStyle = '#181e26';
    pen.fillRect(0, 0, level.px, level.px);
    pen.setTransform(k, 0, 0, k, level.px / 2, level.px / 2 + level.x * k);
    pen.drawImage(shore, land.z, -(land.x + land.reach), land.reach, land.reach);
    const seen = (x, z, r) => Math.abs(x - level.x) < level.reach + r && Math.abs(z) < level.reach + r;
    pen.fillStyle = '#23472f';
    parks.forEach(ring => {
      pen.beginPath();
      trace(pen, ring);
      pen.fill();
    });
    pen.lineCap = 'butt';
    streets.forEach(s => {
      if (!seen((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, 200)) return;
      pen.strokeStyle = s.big ? '#8492a3' : '#566373';
      pen.lineWidth = Math.max(s.half * 2, (s.big ? 1.9 : 1) / k);
      pen.beginPath();
      pen.moveTo(s.z0, -s.x0);
      pen.lineTo(s.z1, -s.x1);
      pen.stroke();
    });
    pen.lineWidth = 0.9 / k;
    low.forEach(s => {
      if (s.r * k < 0.9 || !seen(s.x, s.z, s.r)) return;
      const tone = Math.min(1, s.top / 260);
      pen.fillStyle = `rgb(${46 + 74 * tone}, ${56 + 78 * tone}, ${70 + 84 * tone})`;
      pen.strokeStyle = 'rgba(8, 12, 18, 0.55)';
      pen.beginPath();
      trace(pen, s.ring);
      pen.closePath();
      pen.fill();
      if (k > 0.5) pen.stroke();
    });
    level.canvas = canvas;
  };

  const levels = LEVELS.map(l => ({ ...l }));
  /** What the line of sight meets first: { x, z, away, solid } (solid: null on the ground), or null for the sky. */
  const spot = (from, yaw, pitch) => {
    const [dx, dz, climb] = [Math.cos(yaw), Math.sin(yaw), Math.tan(pitch)];
    let best = climb < -1e-4 ? (ground - from.y) / climb : Infinity;
    let solid = null;
    for (const s of solids) {
      const [px, pz] = [s.x - from.x, s.z - from.z];
      const t = px * dx + pz * dz;
      if (t < -s.r || t - s.r > best || Math.abs(px * dz - pz * dx) > s.r) continue;
      let [enter, leave] = [Infinity, -Infinity];
      s.ring.forEach((a, i) => {
        const b = s.ring[(i + 1) % s.ring.length];
        const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) return;
        const [wx, wz] = [a[0] - from.x, a[1] - from.z];
        const u = (wx * dz - wz * dx) / den;
        if (u < 0 || u > 1) return;
        const q = (wx * ez - wz * ex) / den;
        enter = Math.min(enter, q);
        leave = Math.max(leave, q);
      });
      if (leave < 1 || enter > best) continue;
      const at = Math.max(1, enter);
      const high = from.y + at * climb - ground;
      let hit = Infinity;
      if (high <= s.top && high >= s.base) hit = at;
      else if (high > s.top && climb < 0) {
        const q = (s.top + ground - from.y) / climb;
        if (q <= leave) hit = q;
      }
      if (hit < best) [best, solid] = [hit, s];
    }
    return best < 20000 ? { x: from.x + dx * best, z: from.z + dz * best, away: best, solid } : null;
  };

  const view = { x: 0, z: 0, half: 0 };
  /** canvas: square; from: the lens { x, y, z }; field: the angle seen across. dt: 0 to go there at once. */
  const draw = (canvas, from, yaw, pitch, field, dt) => {
    const found = spot(from, yaw, pitch);
    const away = Math.min(found?.away ?? 5200, 6200);
    const [dx, dz] = [Math.cos(yaw), Math.sin(yaw)];
    const want = { x: from.x + dx * away * 0.5, z: from.z + dz * away * 0.5, half: Math.max(230, away * 0.74) };
    const ease = view.half && dt ? 1 - Math.exp(-dt / 0.35) : 1;
    ['x', 'z', 'half'].forEach(n => (view[n] += (want[n] - view[n]) * ease));

    const size = canvas.width;
    const k = size / (2 * view.half);
    let level = levels.find(l => view.half < l.reach * 0.62) ?? levels.at(-1);
    if (!level.canvas) drawLevel(level);
    const pen = canvas.getContext('2d');
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#181e26';
    pen.fillRect(0, 0, size, size);
    pen.setTransform(k, 0, 0, k, size / 2 - view.z * k, size / 2 + view.x * k);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(level.canvas, -level.reach, -level.x - level.reach, level.reach * 2, level.reach * 2);

    const unit = size / 200 / k; // (one pixel of the map at its nominal 200)
    if (found?.solid) {
      pen.fillStyle = '#ffc65c';
      pen.beginPath();
      trace(pen, found.solid.ring);
      pen.fill();
    }
    // What the lens takes in, from the balcony on.
    const long = found ? away : 9000;
    const wide = Math.max(field / 2, 0.012);
    const cone = pen.createRadialGradient(from.z, -from.x, 0, from.z, -from.x, long);
    cone.addColorStop(0, 'rgba(255, 213, 138, 0.55)');
    cone.addColorStop(1, 'rgba(255, 213, 138, 0.22)');
    pen.fillStyle = cone;
    pen.beginPath();
    pen.moveTo(from.z, -from.x);
    [-1, 1].forEach(s => pen.lineTo(from.z + Math.sin(yaw + s * wide) * long, -from.x - Math.cos(yaw + s * wide) * long));
    pen.fill();
    pen.strokeStyle = 'rgba(255, 213, 138, 0.9)';
    pen.lineWidth = 1.1 * unit;
    pen.beginPath();
    pen.moveTo(from.z, -from.x);
    pen.lineTo(from.z + dz * long, -from.x - dx * long);
    pen.stroke();
    if (found) {
      const r = Math.max(10 * unit, Math.tan(field / 2) * found.away);
      [['rgba(0, 0, 0, 0.6)', 4.4], ['#ffd58a', 2.2]].forEach(([colour, w]) => {
        pen.strokeStyle = colour;
        pen.lineWidth = w * unit;
        pen.beginPath();
        pen.arc(found.z, -found.x, r, 0, 7);
        pen.stroke();
      });
    }
    // The visitor.
    pen.fillStyle = '#49b6ff';
    pen.strokeStyle = '#ffffff';
    pen.lineWidth = 1.6 * unit;
    pen.beginPath();
    pen.arc(from.z, -from.x, 4.6 * unit, 0, 7);
    pen.fill();
    pen.stroke();
    // North.
    const q = size / 200;
    pen.setTransform(q, 0, 0, q, 181 * q, 19 * q);
    pen.fillStyle = 'rgba(8, 12, 18, 0.78)';
    pen.beginPath();
    pen.arc(0, 0, 13, 0, 7);
    pen.fill();
    pen.rotate(NORTH);
    pen.fillStyle = '#ff7a5c';
    pen.beginPath();
    [[0, -11], [3.6, 0], [-3.6, 0]].forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](x, y));
    pen.fill();
    pen.fillStyle = '#dfe8f2';
    pen.beginPath();
    [[0, 11], [3.6, 0], [-3.6, 0]].forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](x, y));
    pen.fill();
    return found;
  };
  return { spot, draw };
}
