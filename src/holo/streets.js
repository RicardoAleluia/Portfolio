// The streets below as a network, and everyone driving on it: no drawing here (that is traffic.js).
//
// Streets come as straight runs; those that carry on into each other are joined into paths, a path has
// its lanes, and wherever two paths cross there is a junction. A junction gives green to one direction at
// a time, and nobody goes in, green or not, until those of the other directions are out of it, nor
// unless there is room for them beyond: so no car ever goes through another. Some turn into the
// crossing street; those on a street that ends there all do. Metres and seconds.
export const CYCLE = 64;
export const AMBER = 0.045;
const LANE = 3.3;
const GREENS = {
  1: [[0, 0.95]],
  2: [[0, 0.5], [0.56, 0.93]],
  3: [[0, 0.38], [0.44, 0.64], [0.7, 0.93]]
};
const greensFor = n => GREENS[n] ?? Array.from({ length: n }, (_, i) => [i / n, (i + 1) / n - 0.07]);

const joinRuns = runs => {
  const paths = [];
  const starts = new Map();
  const key = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  runs.forEach(r => {
    const k = key(r.x0, r.z0);
    starts.set(k, [...(starts.get(k) ?? []), r]);
  });
  const used = new Set();
  const follows = r => {
    const [x, z] = [r.x0 + r.dx * r.l, r.z0 + r.dz * r.l];
    let best = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of starts.get(`${Math.round(x) + i},${Math.round(z) + j}`) ?? []) {
      const straight = o.dx * r.dx + o.dz * r.dz;
      if (o !== r && !used.has(o) && Boolean(o.one) === Boolean(r.one) && straight > 0.55 && Math.hypot(o.x0 - x, o.z0 - z) < 1 && (!best || straight > best.straight)) best = { o, straight };
    }
    return best?.o ?? null;
  };
  const led = new Set(runs.map(follows).filter(Boolean));
  [...runs.filter(r => !led.has(r)), ...runs].forEach(r => {
    if (used.has(r)) return;
    used.add(r);
    const list = [r];
    for (let next = follows(r); next; next = follows(next)) (used.add(next), list.push(next));
    const main = list.reduce((a, b) => (b.l > a.l ? b : a));
    paths.push({ points: [...list.map(q => [q.x0, q.z0]), [list.at(-1).x0 + list.at(-1).dx * list.at(-1).l, list.at(-1).z0 + list.at(-1).dz * list.at(-1).l]], half: main.half, lanes: main.lanes, one: Boolean(main.one), big: main.big });
  });
  return paths;
};

// A line of points with the length along it.
const measure = points => {
  const cum = [0];
  const dirs = [];
  for (let i = 1; i < points.length; i++) {
    const [dx, dz] = [points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]];
    const l = Math.hypot(dx, dz) || 1e-6;
    dirs.push([dx / l, dz / l]);
    cum.push(cum[i - 1] + l);
  }
  return { points, cum, dirs, l: cum.at(-1) };
};
const shifted = (points, off) => {
  const { dirs } = measure(points);
  return points.map((p, i) => {
    const [a, b] = [dirs[Math.max(0, i - 1)], dirs[Math.min(dirs.length - 1, i)]];
    const [nx, nz] = [-(a[1] + b[1]), a[0] + b[0]];
    const k = off / Math.max(0.5, (nx * nx + nz * nz) / 2);
    return [p[0] + nx * k, p[1] + nz * k];
  });
};
const at = (line, s, out) => {
  const { points, cum, dirs } = line;
  let i = 0;
  while (i < dirs.length - 1 && s > cum[i + 1]) i++;
  const d = s - cum[i];
  out[0] = points[i][0] + dirs[i][0] * d;
  out[1] = points[i][1] + dirs[i][1] * d;
  out[2] = dirs[i][0];
  out[3] = dirs[i][1];
  return out;
};
const nearest = (line, x, z) => {
  let best = [0, Infinity];
  line.dirs.forEach(([dx, dz], i) => {
    const [px, pz] = [x - line.points[i][0], z - line.points[i][1]];
    const l = line.cum[i + 1] - line.cum[i];
    // (Past either end of the whole line it carries on straight.)
    const s = Math.min(i === line.dirs.length - 1 ? Infinity : l, Math.max(i ? 0 : -Infinity, px * dx + pz * dz));
    const d = Math.hypot(px - dx * s, pz - dz * s);
    if (d < best[1] - 1e-6) best = [line.cum[i] + s, d];
  });
  return best;
};

export function buildStreets({ runs, rand, kinds, pick, sparse = 1 }) {
  const paths = joinRuns(runs);
  paths.forEach(p => Object.assign(p, { line: measure(p.points), hits: [] }));

  // --- Where they cross ---
  const hits = [];
  const segments = paths.flatMap(path => path.line.dirs.map((d, i) => ({ path, d, p: path.points[i], l: path.line.cum[i + 1] - path.line.cum[i], s: path.line.cum[i] })));
  const CELL = 150;
  const cells = new Map();
  segments.forEach((g, id) => {
    g.id = id;
    const seen = new Set();
    for (let s = 0; s <= g.l + CELL / 3; s += CELL / 3) {
      const m = Math.min(s, g.l);
      for (const o of [-6, 6]) seen.add(`${Math.floor((g.p[0] + g.d[0] * m + o) / CELL)},${Math.floor((g.p[1] + g.d[1] * m + o) / CELL)}`);
    }
    seen.forEach(k => cells.set(k, [...(cells.get(k) ?? []), g]));
  });
  const tried = new Set();
  cells.forEach(list => list.forEach((a, i) => list.slice(i + 1).forEach(b => {
    if (a.path === b.path) return;
    const pair = a.id < b.id ? a.id * 1e5 + b.id : b.id * 1e5 + a.id;
    if (tried.has(pair)) return;
    tried.add(pair);
    const sin = a.d[0] * b.d[1] - a.d[1] * b.d[0];
    if (Math.abs(sin) < 0.26) return;
    const [ex, ez] = [b.p[0] - a.p[0], b.p[1] - a.p[1]];
    const s = (ex * b.d[1] - ez * b.d[0]) / sin;
    const t = (ex * a.d[1] - ez * a.d[0]) / sin;
    if (s < -4 || t < -4 || s > a.l + 4 || t > b.l + 4) return;
    const [x, z] = [a.p[0] + a.d[0] * s, a.p[1] + a.d[1] * s];
    if (hits.some(h => ((h.a === a.path && h.b === b.path) || (h.a === b.path && h.b === a.path)) && Math.hypot(h.x - x, h.z - z) < 25)) return;
    const cos = Math.abs(a.d[0] * b.d[0] + a.d[1] * b.d[1]);
    const wide = (own, other) => Math.min(32, (other.half + own.half * cos) / Math.abs(sin));
    const h = { a: a.path, b: b.path, x, z, da: a.d, db: b.d, onA: a.s + s, onB: b.s + t, reachA: wide(a.path, b.path), reachB: wide(b.path, a.path), root: null };
    h.root = h;
    hits.push(h);
    a.path.hits.push(h);
    b.path.hits.push(h);
  })));
  const root = h => (h.root === h ? h : (h.root = root(h.root)));
  // Crossings with no room for a car to wait between them are one junction.
  paths.forEach(p => {
    const list = p.hits.map(h => ({ h, s: h.a === p ? h.onA : h.onB, r: h.a === p ? h.reachA : h.reachB })).sort((a, b) => a.s - b.s);
    let end = null;
    list.forEach(e => {
      if (end && e.s - e.r - end.to < 14) root(e.h).root = root(end.h);
      if (!end || e.s + e.r > end.to) end = { h: e.h, to: e.s + e.r };
    });
  });
  const junctions = new Map();
  hits.forEach(h => {
    const r = root(h);
    if (!junctions.has(r)) junctions.set(r, { hits: [], groups: [], busy: [], arms: [] });
    junctions.get(r).hits.push(h);
  });
  const groupOf = (j, d) => {
    let g = j.groups.findIndex(q => Math.abs(q.d[0] * d[1] - q.d[1] * d[0]) < 0.2);
    if (g < 0) g = j.groups.push({ d, weight: 0 }) - 1;
    return g;
  };
  junctions.forEach(j => {
    j.x = j.hits.reduce((s, h) => s + h.x, 0) / j.hits.length;
    j.z = j.hits.reduce((s, h) => s + h.z, 0) / j.hits.length;
    // The wider street first (it gets the longer green), and green running down the avenues at the traffic's pace.
    j.hits.flatMap(h => [[h.a, h.da], [h.b, h.db]]).sort((p, q) => q[0].half * (1 + q[0].big) - p[0].half * (1 + p[0].big)).forEach(([, d]) => groupOf(j, d));
    j.busy = j.groups.map(() => 0);
    j.greens = greensFor(j.groups.length);
    j.phase = (((j.x / (CYCLE * 10.5)) % 1) + 1) % 1;
  });

  // --- Lanes ---
  const lanes = [];
  const T = [0, 0, 0, 0];
  paths.forEach(path => {
    path.ways = path.one ? [1] : [1, -1];
    path.rows = {};
    path.ways.forEach(way => {
      const points = way > 0 ? path.points : path.points.slice().reverse();
      const n = path.one ? path.lanes : Math.max(1, Math.round(path.lanes / 2));
      // (From the right-hand lane to the left.)
      const row = Array.from({ length: n }, (_, k) => {
        const off = path.one ? ((n - 1) / 2 - k) * LANE : Math.max(path.lanes < 2 ? 1.5 : 1.65, 0) + (n - 1 - k) * LANE;
        const line = measure(shifted(points, off));
        const lane = { line, l: line.l, path, way, rank: k, row: n, stops: [], cars: [], wait: 0, off, ghosts: [], fed: false };
        const mine = new Map();
        path.hits.forEach(h => {
          const j = junctions.get(root(h));
          const [s] = nearest(line, h.x, h.z);
          const [r, d] = h.a === path ? [h.reachA, h.da] : [h.reachB, h.db];
          const e = mine.get(j) ?? { j, lo: Infinity, hi: -Infinity, group: groupOf(j, d) };
          mine.set(j, { ...e, lo: Math.min(e.lo, s - r), hi: Math.max(e.hi, s + r) });
        });
        lane.stops = [...mine.values()].map(e => ({ j: e.j, group: e.group, line: e.lo - 5, clear: e.hi + 0.8, turns: [] })).sort((a, b) => a.line - b.line);
        lane.startsIn = lane.stops[0]?.line < 6;
        lane.endsIn = lane.stops.length > 0 && lane.stops.at(-1).clear > lane.l - 9;
        return lane;
      });
      path.rows[way] = row;
      lanes.push(...row);
    });
  });
  // Who may turn where: right-hand lane to right-hand lane, left to left, never across others with green.
  junctions.forEach(j => {
    const through = lanes.flatMap(lane => lane.stops.filter(s => s.j === j).map(stop => ({ lane, stop })));
    through.forEach(({ lane, stop }) => {
      if (stop.line < 6) return;
      const ends = lane.endsIn && stop === lane.stops.at(-1);
      through.forEach(({ lane: to, stop: over }) => {
        if (over.group === stop.group || to.path === lane.path) return;
        if (to.endsIn && over === to.stops.at(-1)) return;
        const h = j.hits.find(q => (q.a === lane.path && q.b === to.path) || (q.b === lane.path && q.a === to.path));
        if (!h) return;
        const from = at(lane.line, nearest(lane.line, h.x, h.z)[0], [0, 0, 0, 0]);
        const into = at(to.line, nearest(to.line, h.x, h.z)[0], [0, 0, 0, 0]);
        const cross = from[2] * into[3] - from[3] * into[2];
        if (Math.abs(cross) < 0.5) return;
        const right = cross > 0;
        const [rank, rankTo] = right ? [lane.rank, to.rank] : [lane.row - 1 - lane.rank, to.row - 1 - to.rank];
        if (rank !== rankTo || (rank > 0 && !ends)) return;
        if (!right && !lane.path.one && !ends) return;
        // Where the two lanes meet; the curve starts and ends a little either side of it.
        const [ex, ez] = [into[0] - from[0], into[1] - from[1]];
        const s = (ex * into[3] - ez * into[2]) / cross;
        const Q = [from[0] + from[2] * s, from[1] + from[3] * s];
        const [onFrom, onTo] = [nearest(lane.line, ...Q)[0], nearest(to.line, ...Q)[0]];
        const r = right ? 6.2 : 7.5;
        // (Beyond, on the way out, no one else may have green.)
        if (j.hits.some(q => (q.a === to.path || q.b === to.path) && q !== h && groupOf(j, q.a === to.path ? q.db : q.da) === stop.group && nearest(to.line, q.x, q.z)[0] > onTo + 3)) return;
        if (!right && through.some(t => t.stop.group === stop.group && t.lane.path !== lane.path && t.stop.line > 6 && t.lane.line.dirs[0][0] * lane.line.dirs[0][0] + t.lane.line.dirs[0][1] * lane.line.dirs[0][1] < 0)) return;
        const A = [Q[0] - from[2] * r, Q[1] - from[3] * r];
        const B = [Q[0] + into[2] * r, Q[1] + into[3] * r];
        let arc = 0;
        let last = A;
        for (let k = 1; k <= 12; k++) {
          const t = k / 12;
          const p = [0, 1].map(i => (1 - t) ** 2 * A[i] + 2 * t * (1 - t) * Q[i] + t * t * B[i]);
          arc += Math.hypot(p[0] - last[0], p[1] - last[1]);
          last = p;
        }
        if (stop.line > onFrom - r + 1) return;
        stop.turns.push({ to, over, A, Q, B, arc, d: [from[2], from[3]], sB: onTo + r, sA: onFrom - r, fresh: Boolean(to.startsIn && over === to.stops[0]) });
        to.fed = true;
      });
    });
  });
  // A lane nobody can leave, or nobody can come into, has no traffic.
  for (let again = true; again; ) {
    again = false;
    lanes.forEach(lane => {
      if (lane.dead) return;
      const last = lane.stops.at(-1);
      if (last) lane.stops.forEach(s => (s.turns = s.turns.filter(t => !t.to.dead)));
      const fed = !lane.startsIn || lanes.some(o => !o.dead && o.stops.some(s => s.turns.some(t => t.to === lane)));
      if ((lane.endsIn && !last.turns.length) || !fed || lane.l < 14) lane.dead = again = true;
    });
  }
  const live = lanes.filter(l => !l.dead);

  // --- Cars ---
  const pool = [];
  const choose = (car, lane) => {
    const i = lane.stops.findIndex((p, k) => k > car.passed && p.line > car.s + car.long / 2 - 0.5);
    car.next = i;
    car.turn = null;
    if (i < 0) return;
    const { turns } = lane.stops[i];
    const must = lane.endsIn && i === lane.stops.length - 1;
    if (!turns.length) return;
    const t = turns[Math.floor(rand() * turns.length)];
    if (must || (car.long < 8 && rand() < (t.fresh ? 0.35 : 0.1))) car.turn = t;
  };
  live.forEach(lane => {
    const { big } = lane.path;
    const pace = big === 2 ? 17 : big ? 11.5 : 8;
    const spacing = (big ? 32 : 48) * sparse;
    lane.pace = pace;
    let s = lane.l - rand() * spacing;
    while (s > 5) {
      const kind = pick(big);
      const { long } = kinds[kind];
      let clash;
      do {
        clash = lane.stops.find(p => s + long / 2 > p.line - 0.2 && s - long / 2 < p.clear + 0.5);
        if (clash) s = clash.line - long / 2 - 0.6;
      } while (clash);
      if (s - long / 2 < 1) break;
      const car = { s, v: pace * 0.6, own: 0.85 + 0.3 * rand(), kind, long, seed: rand(), brake: 0, taxi: kind < 2 && rand() < 0.3 ? 1 : 0, next: -1, passed: -1, turn: null, inside: null };
      lane.cars.push(car);
      choose(car, lane);
      s -= long + 3 + -Math.log(1 - rand() * 0.97) * (spacing - 7);
      // (The next one's own length is not known yet: leave for the longest.)
      s -= 6;
    }
    lane.target = lane.cars.length;
    lane.spacing = spacing;
  });
  const turners = [];
  const V = [0, 0, 0, 0];
  const place = (car, lane, out) => {
    const t = car.curve;
    if (!t) return at(lane.line, car.s, out);
    const d = t.sB - car.s;
    if (d >= t.arc) {
      out[0] = t.A[0] - t.d[0] * (d - t.arc);
      out[1] = t.A[1] - t.d[1] * (d - t.arc);
      out[2] = t.d[0];
      out[3] = t.d[1];
      return out;
    }
    const k = Math.min(1, Math.max(0, 1 - d / t.arc));
    for (let i = 0; i < 2; i++) {
      out[i] = (1 - k) ** 2 * t.A[i] + 2 * k * (1 - k) * t.Q[i] + k * k * t.B[i];
      out[2 + i] = 2 * (1 - k) * (t.Q[i] - t.A[i]) + 2 * k * (t.B[i] - t.Q[i]);
    }
    const l = Math.hypot(out[2], out[3]) || 1;
    out[2] /= l;
    out[3] /= l;
    return out;
  };
  // The rule of the road: up to one's own pace, never nearer the next than is safe.
  const move = (car, pace, gap, closing, dt) => {
    const want = 2 + Math.max(0, car.v * 1.2 + (car.v * closing) / 5.3);
    const near = want / Math.max(0.3, gap);
    const a = Math.max(-8, 1.9 * (1 - (car.v / pace) ** 4 - near * near));
    car.v = Math.max(0, car.v + a * dt);
    if (gap < 0.4) car.v = 0;
    car.s += car.v * dt;
    const braking = a < -0.7 || car.v < 0.25 ? 1 : 0;
    car.brake += (braking - car.brake) * Math.min(1, dt * 7);
  };
  const lit = (j, group, time) => {
    let u = time / CYCLE - j.phase;
    u -= Math.floor(u);
    const [a, b] = j.greens[group];
    return u >= a && u < b ? 1 : u >= b && u < b + AMBER ? 0.5 : 0;
  };
  const leave = car => {
    car.inside.j.busy[car.inside.group]--;
    car.inside = null;
  };
  const driveLane = (lane, dt, time) => {
    const { cars, stops } = lane;
    let ahead = null;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      let gap = ahead ? ahead.s - ahead.long / 2 - c.s - c.long / 2 : 1e3;
      let closing = ahead ? c.v - ahead.v : 0;
      let pace = lane.pace * c.own;
      // One who has just turned off may still have its tail in the lane.
      for (const g of lane.ghosts) if (g.tail > c.s && g.tail - c.s - c.long / 2 < gap) [gap, closing] = [g.tail - c.s - c.long / 2, c.v - g.v * 0.5];
      if (c.next >= 0) {
        const stop = stops[c.next];
        const left = stop.line - c.s - c.long / 2;
        if (left < 90) {
          const light = lit(stop.j, stop.group, time);
          let go = light === 1 || (light === 0.5 && left < (c.v * c.v) / 7);
          // Not before those of the other directions are out, nor without room beyond.
          if (go) for (let g = 0; g < stop.j.busy.length; g++) if (g !== stop.group && stop.j.busy[g] > 0) go = false;
          if (go && c.turn) {
            const { to, over } = c.turn;
            for (const o of to.cars) if (o.s > c.turn.sB - 12 && o.s - o.long / 2 < over.clear + c.long + 1.5) go = false;
            for (const o of turners) if (o.lane === to) go = false;
          } else if (go) {
            if (ahead && ahead.s - ahead.long / 2 + ahead.v * 1.6 < stop.clear + c.long + 1.5) go = false;
            for (const o of turners) if (o.lane === lane) go = false;
            const then = stops[c.next + 1];
            if (then && then.line - stop.clear < c.long + 1 && lit(then.j, then.group, time) !== 1) go = false;
          }
          if (c.turn) pace = Math.min(pace, 5 + Math.max(0, left) * 0.25);
          if (!go) {
            if (left + 1.6 < gap) [gap, closing] = [left + 1.6, c.v];
          } else if (left <= 0.7) {
            c.inside = { j: stop.j, group: stop.group, clear: c.turn ? c.turn.over.clear : stop.clear };
            stop.j.busy[stop.group]++;
            c.passed = c.next;
            if (c.turn) {
              // Off this lane and round the corner.
              const t = c.turn;
              cars.splice(i, 1);
              i--;
              c.curve = t;
              c.lane = t.to;
              c.from = lane;
              c.tail = c.s - c.long / 2;
              c.s = t.sB - t.arc - (t.sA - c.s);
              turners.push(c);
              lane.ghosts.push(c);
              continue;
            }
            choose(c, lane);
          }
        }
      }
      move(c, pace, gap, closing, dt);
      if (c.inside && c.s - c.long / 2 > c.inside.clear) leave(c);
      ahead = c;
    }
    // Out at the far end; new ones in at the near end, when there is room.
    const first = cars[0];
    if (first && first.s > lane.l + first.long / 2) {
      if (first.inside) leave(first);
      pool.push(cars.shift());
    }
    if (!lane.startsIn && cars.length < lane.target && pool.length) {
      lane.wait -= dt;
      const last = cars.at(-1);
      const next = pool[0];
      if (lane.wait < 0 && (!last || last.s - last.long / 2 > next.long / 2 + 8)) {
        pool.shift();
        Object.assign(next, { s: 0, v: Math.min(lane.pace * 0.7, last ? last.v + 1 : 99), passed: -1, turn: null, curve: null, inside: null, brake: 0 });
        choose(next, lane);
        cars.push(next);
        lane.wait = 0.5 - Math.log(1 - rand() * 0.95) * 1.2;
      }
    }
  };
  const turning = dt => {
    for (let i = turners.length - 1; i >= 0; i--) {
      const c = turners[i];
      const to = c.lane;
      let gap = 1e3;
      let closing = 0;
      for (const o of to.cars) if (o.s > c.curve.sB - 12 && o.s > c.s) {
        const g = o.s - o.long / 2 - c.s - c.long / 2;
        if (g < gap) [gap, closing] = [g, c.v - o.v];
      }
      move(c, 5.2, gap, closing, dt);
      // Where its tail is on the lane it left.
      place(c, to, V);
      const [tx, tz] = [V[0] - (V[2] * c.long) / 2, V[1] - (V[3] * c.long) / 2];
      const { A, d, sA } = c.curve;
      const side = Math.abs((tx - A[0]) * d[1] - (tz - A[1]) * d[0]);
      c.tail = sA + (tx - A[0]) * d[0] + (tz - A[1]) * d[1] - 0.3;
      const done = c.s >= c.curve.sB;
      if (side > 2.4 || done) {
        const k = c.from.ghosts.indexOf(c);
        if (k >= 0) c.from.ghosts.splice(k, 1);
      }
      if (done) {
        turners.splice(i, 1);
        c.curve = null;
        const k = to.cars.findIndex(o => o.s < c.s);
        k < 0 ? to.cars.push(c) : to.cars.splice(k, 0, c);
        c.passed = to.stops.indexOf(to.stops.find(s => s.j === c.inside.j));
        choose(c, to);
      }
    }
  };
  let turn = 0;
  const drive = (dt, time) => {
    turn++;
    for (const lane of live) driveLane(lane, dt, time);
    turning(dt);
  };

  // For whoever draws them: each approach to a junction, with its light.
  const lights = [];
  paths.forEach(path => path.ways.forEach(way => {
    const row = path.rows[way].filter(l => !l.dead);
    if (!row.length) return;
    const lane = row[0];
    lane.stops.forEach(stop => {
      if (stop.line < 8) return;
      const over = Math.min(stop.clear - 0.8, lane.l + 6);
      const far = at(lane.line, over, [0, 0, 0, 0]);
      const near = at(lane.line, stop.line, [0, 0, 0, 0]);
      const [start, end] = stop.j.greens[stop.group];
      lights.push({ far, near, side: path.half - lane.off + 0.7, across: path.one ? path.half * 2 : path.half, row: path.rows[way].length, width: path.rows[way].length * LANE, start, end, phase: stop.j.phase });
    });
  }));
  void T;
  return {
    paths,
    lanes: live,
    junctions: [...junctions.values()],
    lights,
    turners,
    pool,
    place,
    lit,
    drive,
    // Is this spot in a junction (no parking there)?
    clear: (x, z) => ![...junctions.values()].some(j => Math.abs(j.x - x) < 90 && Math.abs(j.z - z) < 90 && j.hits.some(h => Math.hypot(h.x - x, h.z - z) < Math.max(h.reachA, h.reachB) + 8)),
    each(fn) {
      for (const lane of live) for (const c of lane.cars) fn(c, lane);
      for (const c of turners) fn(c, c.lane);
    }
  };
}
