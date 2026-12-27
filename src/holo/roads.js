// One width and one line for each street. The map draws the streets block by block (the pieces the tar is
// laid on), while the traffic runs down each street as one long line: here the two are made to agree, so
// that whatever drives or parks on a street is on its tar and never on the pavement.
//
// pieces: { x0, z0, x1, z1, half, lanes, one, big, a, b } — a, b: how far the streets that cross reach in at
// either end (0, nothing crosses there); runs: { x0, z0, dx, dz, l, half, lanes, one, big }. Both are changed in place.
export const halfOf = lanes => Math.round((lanes * 1.65 + 2.3) * 10) / 10;

/**
 * Carries a street that stops short straight on: along x = `x`, from z = `from` down to z = `to`, where it goes on by
 * itself, over every street it meets on the way. As one line for the traffic, piece by piece for the tar.
 */
export function openStreet(pieces, runs, x, from, to) {
  const lone = r => Math.abs(r.dx) < 0.1 && Math.abs(r.x0 - x) < 4;
  const [near, far] = [runs.find(r => lone(r) && Math.abs(Math.min(r.z0, r.z0 + r.dz * r.l) - from) < 4), runs.find(r => lone(r) && Math.abs(Math.max(r.z0, r.z0 + r.dz * r.l) - to) < 4)];
  if (!near || !far) return;
  // (From where the far one starts to where the near one ends: it goes that way.)
  const [x1, z1] = [near.x0 + near.dx * near.l, near.z0 + near.dz * near.l];
  const l = Math.hypot(x1 - far.x0, z1 - far.z0);
  Object.assign(far, { dx: (x1 - far.x0) / l, dz: (z1 - far.z0) / l, l });
  runs.splice(runs.indexOf(near), 1);
  // (A street that used to turn into it comes to it straight, without its elbow.)
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i];
    const by = (px, pz) => Math.abs(px - x) < 9 && pz < from && pz > from - 14;
    if (by(p.x0, p.z0) && by(p.x1, p.z1) && Math.hypot(p.x1 - p.x0, p.z1 - p.z0) < 8) pieces.splice(i, 1);
    else if (Math.abs(p.z1 - p.z0) < 4) {
      if (by(p.x0, p.z0)) p.x0 = x;
      else if (by(p.x1, p.z1)) p.x1 = x;
    }
  }
  const side = runs.filter(r => Math.abs(r.dz) < 0.3).flatMap(r => [0, r.l].map(s => ({ r, s, px: r.x0 + r.dx * s, pz: r.z0 + r.dz * s }))).filter(e => Math.abs(e.px - x) < 9 && e.pz < from && e.pz > from - 14);
  side.forEach(({ r, s, px }) => {
    const more = Math.abs(x - px);
    if (!s) Object.assign(r, { x0: x, z0: r.z0 - (r.dz / r.dx) * (r.x0 - x) });
    r.l += more;
  });
  const at = z => far.x0 + (far.dx / far.dz) * (z - far.z0);
  const meets = runs.filter(r => r !== far && Math.abs(r.dz) < 0.3).map(r => ({ r, s: (x - r.x0) / r.dx })).filter(({ r, s }) => s > 6 && s < r.l - 6).map(({ r, s }) => r.z0 + r.dz * s).filter(z => z < from - 4 && z > to - 4).sort((a, b) => a - b);
  [...meets].forEach(z => {
    // The tar of the street that is crossed is parted there.
    const i = pieces.findIndex(p => Math.abs(p.x1 - p.x0) > 12 && Math.min(p.x0, p.x1) < x - 5 && Math.max(p.x0, p.x1) > x + 5 && Math.abs(p.z0 + ((p.z1 - p.z0) * (x - p.x0)) / (p.x1 - p.x0) - z) < 3);
    if (i < 0) return;
    const p = pieces[i];
    const rest = { ...p, x0: at(z), z0: z, a: 4 };
    Object.assign(p, { x1: at(z), z1: z, b: 4 });
    pieces.push(rest);
  });
  side.forEach(e => meets.push(e.pz));
  meets.sort((a, b) => a - b);
  const stops = [...(Math.abs(meets[0] - to) < 4 ? [] : [to]), ...meets, from];
  for (let i = 0; i + 1 < stops.length; i++) pieces.push({ x0: at(stops[i]), z0: stops[i], x1: at(stops[i + 1]), z1: stops[i + 1], half: far.half, lanes: far.lanes, one: far.one, big: 0, a: 9, b: stops[i + 1] === from ? 0 : 9 });
}

const CELL = 60;
export function agree(pieces, runs) {
  const cells = new Map();
  const near = (x, z) => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
  runs.forEach(r => {
    r.pieces = [];
    const seen = new Set();
    for (let s = -20; s <= r.l + 20; s += 15) for (const o of [-24, 0, 24]) seen.add(`${Math.floor((r.x0 + r.dx * s - r.dz * o) / CELL)},${Math.floor((r.z0 + r.dz * s + r.dx * o) / CELL)}`);
    seen.forEach(k => (cells.has(k) ? cells.get(k).push(r) : cells.set(k, [r])));
  });
  const across = (r, x, z) => (z - r.z0) * r.dx - (x - r.x0) * r.dz;
  const along = (r, x, z) => (x - r.x0) * r.dx + (z - r.z0) * r.dz;
  // Which street each piece is of.
  pieces.forEach(p => {
    const l = Math.hypot(p.x1 - p.x0, p.z1 - p.z0) || 1;
    const [dx, dz] = [(p.x1 - p.x0) / l, (p.z1 - p.z0) / l];
    const [cx, cz] = [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2];
    let best = null;
    near(cx, cz).forEach(r => {
      if (Math.abs(r.dx * dx + r.dz * dz) < 0.985) return;
      const [s, t] = [along(r, cx, cz), Math.abs(across(r, cx, cz))];
      if (s < -2 || s > r.l + 2 || t > 3.5) return;
      if (!best || t < best.t) best = { r, t };
    });
    p.run = best?.r ?? null;
    if (p.run) p.run.pieces.push({ l, lanes: p.lanes });
  });
  // A street has as many lanes as most of its length has.
  runs.forEach(r => {
    if (!r.pieces.length) return;
    const by = {};
    r.pieces.forEach(p => (by[p.lanes] = (by[p.lanes] ?? 0) + p.l));
    r.lanes = Number(Object.entries(by).sort((a, b) => b[1] - a[1])[0][0]);
    r.half = halfOf(r.lanes);
  });
  // The pieces are laid along the line of their street, as wide as it is.
  pieces.forEach(p => {
    const r = p.run;
    if (!r) return;
    for (const e of ['0', '1']) {
      const t = across(r, p[`x${e}`], p[`z${e}`]);
      p[`x${e}`] += r.dz * t;
      p[`z${e}`] -= r.dx * t;
    }
    Object.assign(p, { half: r.half, lanes: r.lanes });
  });
  // And the crossings are as wide as the streets that cross.
  pieces.forEach(p => {
    const l = Math.hypot(p.x1 - p.x0, p.z1 - p.z0) || 1;
    const [dx, dz] = [(p.x1 - p.x0) / l, (p.z1 - p.z0) / l];
    for (const [e, name] of [['0', 'a'], ['1', 'b']]) {
      if (!p[name]) continue;
      const [x, z] = [p[`x${e}`], p[`z${e}`]];
      let reach = 0;
      near(x, z).forEach(r => {
        const sin = Math.abs(r.dx * dz - r.dz * dx);
        const s = along(r, x, z);
        if (sin < 0.4 || s < -r.half - 2 || s > r.l + r.half + 2 || Math.abs(across(r, x, z)) > 4) return;
        reach = Math.max(reach, r.half / sin);
      });
      if (reach) p[name] = Math.min(25, reach);
    }
  });
}

/** Whether (x, z) is on the tar of one of the pieces. */
export function tarOf(pieces) {
  const cells = new Map();
  pieces.forEach(p => {
    const l = Math.hypot(p.x1 - p.x0, p.z1 - p.z0) || 1;
    const q = { p, l, dx: (p.x1 - p.x0) / l, dz: (p.z1 - p.z0) / l };
    const seen = new Set();
    for (let s = 0; s <= l + 15; s += 15) for (const o of [-14, 0, 14]) seen.add(`${Math.floor((p.x0 + q.dx * Math.min(s, l) - q.dz * o) / CELL)},${Math.floor((p.z0 + q.dz * Math.min(s, l) + q.dx * o) / CELL)}`);
    seen.forEach(k => (cells.has(k) ? cells.get(k).push(q) : cells.set(k, [q])));
  });
  return (x, z) =>
    (cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []).some(({ p, l, dx, dz }) => {
      const s = (x - p.x0) * dx + (z - p.z0) * dz;
      return s > -0.3 && s < l + 0.3 && Math.abs((z - p.z0) * dx - (x - p.x0) * dz) <= p.half + 0.05;
    });
}
