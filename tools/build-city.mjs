// Turns OpenStreetMap's Midtown and Downtown Manhattan (© OpenStreetMap contributors, ODbL) into
// public/city/manhattan.bin, which src/holo/city.js draws.
//
//   node tools/build-city.mjs <folder with buildings.json parts.json rels.json roads.json land.json near.json> <out.bin>
//
// The JSON files are Overpass API answers for the box 40.700,-74.020,40.768,-73.962 (near.json: every tree
// round Midtown, and Bryant Park's paths, beds, fountain and kiosks).
// Everything is measured from the office: x straight ahead (down the avenues), z to the right, metres.
import { readFileSync, writeFileSync } from 'node:fs';

const [dir, out] = process.argv.slice(2);
const load = name => JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf8')).elements;
const Q = 0.2; // metres to a unit of position
const HOME = 1240350113; // the tower the office is in: 5th Avenue and 43rd Street
const BOX = [40.7, -74.02, 40.768, -73.962];

let seed = 7;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + (b - a) * rand();
const hash = n => ((Math.imul(Number(n) % 2147483647, 2654435761) >>> 0) % 100003) / 100003;

// --- Axes: along 5th Avenue, southwards ---
// (Stations under the streets are on the map as buildings too: they must not stand on them.)
const below = t => t.location === 'underground' || (!t.height && /-\d/.test(t.level ?? ''));
const buildings = [...load('buildings').filter(e => e.type === 'way'), ...load('rels').filter(e => e.tags.building)].filter(e => !below(e.tags));
const parts = [...load('parts').filter(e => e.type === 'way'), ...load('rels').filter(e => e.tags['building:part'])];
const roads = load('roads');
const land = load('land');
const LAT = 111050;
const LON = 84400;
const home = buildings.find(b => b.id === HOME);
const flat = p => [p.lon * LON, p.lat * LAT];
const fifth = roads.filter(r => r.tags.name === '5th Avenue').flatMap(r => r.geometry);
const [north, south] = [fifth.reduce((a, b) => (a.lat > b.lat ? a : b)), fifth.filter(p => p.lat > 40.735).reduce((a, b) => (a.lat < b.lat ? a : b))].map(flat);
const len = Math.hypot(south[0] - north[0], south[1] - north[1]);
const ahead = [(south[0] - north[0]) / len, (south[1] - north[1]) / len];
const right = [ahead[1], -ahead[0]];
const turn = p => [p[0] * ahead[0] + p[1] * ahead[1], p[0] * right[0] + p[1] * right[1]];
const own = home.geometry.map(p => turn(flat(p)));
const origin = [Math.max(...own.map(p => p[0])), (Math.min(...own.map(p => p[1])) + Math.max(...own.map(p => p[1]))) / 2];
const place = p => {
  const [x, z] = turn(flat(p));
  return [x - origin[0], z - origin[1]];
};
console.log('home', own.map(p => [Math.round(p[0] - origin[0]), Math.round(p[1] - origin[1])]).join(' | '));

// --- Polygons ---
const area = r => r.reduce((s, [x, z], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * z, 0) / 2;
const centroid = r => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
const inside = ([x, z], r) => {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit;
  return hit;
};
const thin = (pts, tolerance) => {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [worst, at] = [0, 0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d = l < 1e-6 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l;
    if (d > worst) [worst, at] = [d, i];
  }
  return worst <= tolerance ? [a, b] : [...thin(pts.slice(0, at + 1), tolerance).slice(0, -1), ...thin(pts.slice(at), tolerance)];
};
const ring = (points, tolerance) => {
  let r = points.slice();
  if (Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.05) r.pop();
  if (r.length < 3) return null;
  // (Opened at its farthest corner, so that the thinning starts from a real one.)
  const c = centroid(r);
  const start = r.reduce((best, p, i) => (Math.hypot(p[0] - c[0], p[1] - c[1]) > Math.hypot(r[best][0] - c[0], r[best][1] - c[1]) ? i : best), 0);
  r = [...r.slice(start), ...r.slice(0, start + 1)];
  r = thin(r, tolerance);
  r.pop();
  if (r.length < 3) return null;
  return area(r) < 0 ? r.reverse() : r;
};
// A relation's outer ways, joined end to end.
const outer = e => {
  if (e.type === 'way') return [e.geometry];
  const ways = (e.members ?? []).filter(m => m.type === 'way' && m.role !== 'inner' && m.geometry).map(m => m.geometry.slice());
  const same = (a, b) => a.lat === b.lat && a.lon === b.lon;
  const rings = [];
  while (ways.length) {
    let r = ways.shift();
    for (let more = true; more && !same(r[0], r.at(-1)); ) {
      more = false;
      for (let i = 0; i < ways.length; i++) {
        const w = ways[i];
        if (same(w[0], r.at(-1))) r = [...r, ...w.slice(1)];
        else if (same(w.at(-1), r.at(-1))) r = [...r, ...w.reverse().slice(1)];
        else continue;
        ways.splice(i, 1);
        more = true;
        break;
      }
    }
    rings.push(r);
  }
  return rings;
};
const metres = v => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? (/'|ft/.test(v) ? n * 0.3048 : n) : null;
};
const heightOf = t => metres(t.height) ?? (t['building:levels'] ? parseFloat(t['building:levels']) * 3.7 : null);
const baseOf = t => metres(t.min_height) ?? (t['building:min_level'] ? parseFloat(t['building:min_level']) * 3.7 : 0);
const read = e => outer(e).map(g => ({ id: e.id, t: e.tags, r: g.map(place) })).filter(b => b.r.length > 3);
const outlines = buildings.flatMap(read);
const pieces = parts.flatMap(read);

// Which outline each part belongs to.
const grid = new Map();
const CELL = 120;
outlines.forEach(o => {
  const xs = o.r.map(p => p[0]);
  const zs = o.r.map(p => p[1]);
  o.parts = [];
  for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++)
    for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) {
      const k = `${i},${j}`;
      grid.has(k) ? grid.get(k).push(o) : grid.set(k, [o]);
    }
});
pieces.forEach(p => {
  const c = centroid(p.r);
  const near = grid.get(`${Math.floor(c[0] / CELL)},${Math.floor(c[1] / CELL)}`) ?? [];
  p.of = near.filter(o => o.id !== p.id && inside(c, o.r)).sort((a, b) => Math.abs(area(a.r)) - Math.abs(area(b.r)))[0] ?? null;
  p.of?.parts.push(p);
});

// --- What each is made of ---
const NAMES = { black: '#1c1d20', beige: '#cdbf9f', white: '#e4e2da', lightgray: '#b9babb', lightgrey: '#b9babb', brown: '#6d4a35', gray: '#85868a', grey: '#85868a', darkgray: '#54565a', darkgrey: '#54565a', red: '#8a4334', silver: '#b4b8bc', tan: '#c2a578', blue: '#4e6e92', green: '#5a7a68', lightblue: '#9ab8cc', yellow: '#c9b26a', maroon: '#5e2b26', gold: '#c9a24a', orange: '#b0683a', sandstone: '#c4ab84' };
const BRICK = ['#7a4a38', '#8a5a44', '#6b4334', '#94705a', '#a88468', '#5e4238', '#9c7c62', '#b39a7c'];
const STONE = ['#b8aa92', '#c6b99f', '#a89c88', '#cfc4ae', '#978b78', '#beb4a2'];
const GREY = ['#8b8c8e', '#a2a3a4', '#6f7174', '#55585c', '#b2b0aa', '#3c3f44'];
const GLASS = ['#3c5468', '#48606e', '#2c3e50', '#5a7482', '#31424c', '#4b5a66', '#253340'];
const hex = c => {
  const v = NAMES[c?.toLowerCase()] ?? (/^#[0-9a-f]{6}$/i.test(c ?? '') ? c : null);
  return v ? [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)) : null;
};
// Those whose tops are floodlit at night: from what height, and which light.
const WHITE = 1, WARM = 2, GOLD = 3, COOL = 4, CHRYSLER = 5;
const FLOOD = {
  'Empire State Building': [300, WHITE],
  'Chrysler Building': [236, CHRYSLER],
  'One Vanderbilt': [318, COOL],
  'Bank of America Tower': [286, COOL],
  'New York Life Building': [128, GOLD],
  'Metropolitan Life Insurance Company Tower': [150, WHITE],
  'Met Life Tower': [150, WHITE],
  '500 5th Avenue': [186, WARM],
  '500 Fifth Avenue': [186, WARM],
  'Consolidated Edison Building': [110, WHITE],
  'Chanin Building': [160, WARM],
  'American Radiator Building': [74, GOLD],
  'Woolworth Building': [185, WARM],
  'One World Trade Center': [405, COOL],
  'New Yorker Hotel': [100, WARM],
  'The New Yorker': [100, WARM]
};
const year = t => parseInt(/\d{4}/.exec(t.start_date ?? '')?.[0] ?? 0, 10);
// Styles: 0 curtain wall, 1 punched windows in brick, 2 ribs and strips (1960s), 3 flats, 4 stone piers (1920s), 5 plain (spires, plant)
const styleOf = (id, t, h) => {
  const k = hash(id);
  const m = t['building:material'];
  const y = year(t);
  if (/glass|mirror/.test(m ?? '')) return h < 40 && k < 0.2 ? 3 : 0;
  if (y && y < 1946) return h > 62 ? 4 : 1;
  if (y && y < 1985) return h > 60 ? 2 : k < 0.5 ? 1 : 2;
  if (y) return k < 0.65 ? 0 : 3;
  if (m === 'brick') return h > 75 && k < 0.6 ? 4 : 1;
  if (/stone|granite|marble/.test(m ?? '')) return h > 50 ? 4 : 1;
  if (/metal|steel|alumin/.test(m ?? '')) return k < 0.6 ? 2 : 0;
  if (h < 45) return k < 0.88 ? 1 : 3;
  if (h < 110) return k < 0.38 ? 4 : k < 0.62 ? 1 : k < 0.78 ? 2 : k < 0.9 ? 3 : 0;
  return k < 0.4 ? 0 : k < 0.68 ? 2 : k < 0.9 ? 4 : 3;
};
// (Those whose look is well known.)
const LIBRARY = 265302076; // the Public Library: marble, arched windows, its book stacks towards the park
const LOOK = { 'Empire State Building': 4, 'Chrysler Building': 4, '500 5th Avenue': 4, 'Bank of America Tower': 0, 'One Vanderbilt': 0, 'MetLife Building': 2, 'W.R. Grace Building': 2, 'W. R. Grace Building': 2, '1 Penn Plaza': 2, 'One World Trade Center': 0, '30 Hudson Yards': 0, 'American Radiator Building': 4 };
// Small buildings in a park (kiosks, a carousel) have no height on the map: they are one storey.
const greens = land.filter(e => e.tags.leisure === 'park' && e.geometry).map(e => e.geometry.map(place));
const solids = [];
const solid = (e, parent) => {
  const t = e.t;
  const whole = parent?.t ?? t;
  const id = parent?.id ?? e.id;
  const top = heightOf(t) ?? heightOf(whole) ?? (greens.some(g => inside(centroid(e.r), g)) ? 4.2 : 11 + 8 * hash(id));
  const base = Math.max(0, baseOf(t));
  if (top - base < 0.6) return;
  const c = centroid(e.r);
  const far = Math.hypot(c[0], c[1]);
  const xs = e.r.map(p => p[0]);
  const zs = e.r.map(p => p[1]);
  // Our own tower's plot, and what can't be seen from it.
  if (id === HOME || e.id === HOME) return;
  if (Math.min(...xs) < 7 && Math.max(...zs) > -19 && Math.min(...zs) < 19) return;
  if (Math.max(...xs) < -0.13 * Math.max(...zs.map(Math.abs)) - 5) return;
  if (far > 3000 && top < 16) return;
  if (far > 4500 && top < 30) return;
  const r = ring(e.r, far < 1300 ? 0.25 : far < 3000 ? 0.6 : 1.2);
  if (!r || Math.abs(area(r)) < (top > 150 ? 0.3 : 5)) return;
  const tall = Math.max(top, heightOf(whole) ?? 0);
  const width = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  let style = styleOf(id, { ...whole, ...(t['building:material'] ? { 'building:material': t['building:material'] } : {}) }, tall);
  style = LOOK[whole.name] ?? style;
  if (width < 5.5 && top > 60) style = 5;
  if (id === LIBRARY) style = 6;
  const k = hash(id * 3 + 1);
  const palette = style === 0 ? GLASS : style === 1 ? (k < 0.7 ? BRICK : STONE) : style === 4 ? STONE : GREY;
  const colour = hex(t['building:colour']) ?? hex(whole['building:colour']) ?? hex(palette[Math.floor(k * 977) % palette.length]);
  const flood = FLOOD[whole.name] ?? FLOOD[t.name] ?? [0, 0];
  const shape = t['roof:shape'];
  const steep = metres(t['roof:height']) ?? width * (shape === 'dome' ? 0.5 : 0.6);
  // (3: a low hipped roof over a broad building.)
  const kind = /hipped|gabled/.test(shape ?? '') && width > 12 && steep < width * 0.3 ? 3 : /pyramid|hipped|onion/.test(shape ?? '') ? 1 : shape === 'dome' ? 2 : 0;
  const roof = kind ? Math.min(top - base, steep) : 0;
  const busy = style === 1 || style === 3 ? 0.4 + 0.35 * hash(id * 5) : 0.25 + 0.6 * hash(id * 7);
  solids.push({ r, base, top, roof, bytes: [style, kind, Math.floor(hash(id * 11) * 256), Math.floor(busy * 255), top > flood[0] ? flood[1] : 0, ...colour, Math.round(flood[0] / 2)] });
};
outlines.forEach(o => {
  const covered = o.parts.reduce((s, p) => s + (baseOf(p.t) < 1 ? Math.abs(area(p.r)) : 0), 0);
  if (o.parts.length && covered > 0.4 * Math.abs(area(o.r))) return;
  solid(o, null);
});
pieces.forEach(p => solid(p, p.of));
const real = solids.length;

// --- Land and water, from the coastline ---
const [MX0, MZ0, SIZE, N] = [-3000, -7500, 15000, 1024];
const cellOf = (x, z) => [Math.floor(((x - MX0) / SIZE) * N), Math.floor(((z - MZ0) / SIZE) * N)];
const cells = new Int32Array(N * N).fill(-1);
const coast = land.filter(e => e.tags.natural === 'coastline').map(e => e.geometry.map(place));
const votes = [];
coast.forEach(line => {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s <= l; s += 5) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * s) / (l || 1), a[1] + ((b[1] - a[1]) * s) / (l || 1)];
      const [i0, j0] = cellOf(x, z);
      if (i0 >= 0 && j0 >= 0 && i0 < N && j0 < N) cells[j0 * N + i0] = -2;
      // (Land lies to the left of a coastline; here, seen from above with z to the right, that is +n.)
      if (l > 20 && s < 5) [1, -1].forEach(k => votes.push([(a[0] + b[0]) / 2 + ((b[1] - a[1]) / l) * 45 * k, (a[1] + b[1]) / 2 - ((b[0] - a[0]) / l) * 45 * k, k]));
    }
  }
});
let zones = 0;
for (let s = 0; s < N * N; s++) {
  if (cells[s] !== -1) continue;
  const stack = [s];
  cells[s] = zones;
  while (stack.length) {
    const c = stack.pop();
    const [i, j] = [c % N, Math.floor(c / N)];
    [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].forEach(([a, b]) => {
      if (a < 0 || b < 0 || a >= N || b >= N || cells[b * N + a] !== -1) return;
      cells[b * N + a] = zones;
      stack.push(b * N + a);
    });
  }
  zones++;
}
const tally = new Float64Array(zones);
votes.forEach(([x, z, k]) => {
  const [i, j] = cellOf(x, z);
  if (i < 0 || j < 0 || i >= N || j >= N) return;
  const c = cells[j * N + i];
  if (c >= 0) tally[c] += k;
});
// (Whichever sign is land: the cell under Bryant Park is.)
const sign = Math.sign(tally[cells[cellOf(150, 100)[1] * N + cellOf(150, 100)[0]]]) || 1;
const isLand = (x, z) => {
  const [i, j] = cellOf(x, z);
  if (i < 0 || j < 0 || i >= N || j >= N) return true;
  const c = cells[j * N + i];
  return c === -2 || tally[c] * sign >= 0;
};
const H = N / 2;
const mask = new Uint8Array(H * H);
for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) mask[j * H + i] = 255 * [0.25, 0.75].reduce((s, a) => s + [0.25, 0.75].reduce((q, b) => q + (isLand(MX0 + ((i + a) / H) * SIZE, MZ0 + ((j + b) / H) * SIZE) ? 0.25 : 0), 0), 0);

// --- Across the rivers: no survey, only the right kind of thing in the right place ---
const [lat0, lon0, lat1, lon1] = BOX;
const back = ([x, z]) => {
  const [a, b] = [x + origin[0], z + origin[1]];
  return [(a * ahead[1] + b * right[1]) / LAT, (a * ahead[0] + b * right[0]) / LON];
};
const surveyed = p => {
  const [lat, lon] = back(p);
  return lat > lat0 && lat < lat1 && lon > lon0 && lon < lon1;
};
const centres = [[40.7475, -73.9425, 420, 190], [40.6925, -73.985, 520, 230], [40.7165, -73.9665, 330, 110], [40.7168, -74.034, 480, 210], [40.7275, -74.034, 420, 150], [40.7300, -73.9600, 300, 110], [40.7450, -73.957, 260, 130]].map(([lat, lon, r, h]) => [...place({ lat, lon }), r, h]);
const lights = [];
for (let x = -900; x < 6300; x += 56) {
  for (let z = -6300; z < 6300; z += 56) {
    const p = [x + between(-9, 9), z + between(-9, 9)];
    if (surveyed(p) || !isLand(...p) || x < -0.13 * Math.abs(z)) continue;
    const up = centres.reduce((s, [a, b, r, h]) => s + h * Math.exp(-((p[0] - a) ** 2 + (p[1] - b) ** 2) / (r * r)), 0);
    const h = 8 + 9 * rand() + up * rand() ** 1.6;
    const [w, d] = [between(16, 24), between(16, 24)].map(v => (h > 60 ? v * 0.75 : v));
    if (h < 17 && Math.hypot(...p) > 3800) continue;
    const style = h > 60 ? (rand() < 0.6 ? 0 : 3) : 1;
    solids.push({ r: [[p[0] - w, p[1] - d], [p[0] + w, p[1] - d], [p[0] + w, p[1] + d], [p[0] - w, p[1] + d]].map(q => [q[0], q[1]]), base: 0, top: h, roof: 0, bytes: [style, 0, Math.floor(rand() * 256), Math.floor(between(90, 170)), 0, ...hex((style ? BRICK : GLASS)[Math.floor(rand() * 7)]), 0] });
  }
}
for (let i = 0; i < 60000 && lights.length < 26000; i++) {
  const p = [between(-1500, 12000), between(-7500, 7500)];
  if (surveyed(p) || !isLand(...p) || p[0] < -0.13 * Math.abs(p[1])) continue;
  // (Along streets, more or less.)
  if (rand() < 0.75) {
    const k = rand() < 0.5 ? 0 : 1;
    p[k] = Math.round(p[k] / 90) * 90 + between(-4, 4);
  }
  if (isLand(...p) && !surveyed(p)) lights.push(p);
}

// --- Streets ---
const lanesOf = t => parseInt(t.lanes, 10) || ({ motorway: 3, trunk: 3, primary: 3, secondary: 3, tertiary: 2 }[t.highway] ?? 1);
const halfOf = t => {
  const n = lanesOf(t);
  const parked = /motorway|trunk/.test(t.highway) ? 0.6 : 2.3;
  return Math.min(13, (n * 3.3) / 2 + parked);
};
const users = new Map();
roads.forEach(r => new Set(r.nodes).forEach(n => users.set(n, [...(users.get(n) ?? []), r])));
const ribbons = [];
const corners = [];
const seen = x => x[0] > -0.13 * Math.abs(x[1]) - 40;
roads.forEach(r => {
  if (r.tags.tunnel === 'yes' || r.tags.covered === 'yes') return;
  const pts = r.geometry.map(place);
  const half = halfOf(r.tags);
  const cross = i => Math.max(0, ...(users.get(r.nodes[i]) ?? []).filter(o => o !== r && o.tags.name !== r.tags.name).map(o => halfOf(o.tags)));
  let from = 0;
  for (let i = 1; i < pts.length; i++) {
    if (i < pts.length - 1 && !cross(i)) continue;
    const line = thin(pts.slice(from, i + 1), 0.8);
    const [a, b] = [cross(from), cross(i)];
    line.slice(1).forEach((p, k) => {
      const q = line[k];
      if (!seen(p) && !seen(q)) return;
      ribbons.push([...q, ...p, half, lanesOf(r.tags), r.tags.oneway === 'yes' ? 1 : r.tags.oneway === '-1' ? 2 : 0, /motorway|trunk/.test(r.tags.highway) ? 2 : /primary|secondary/.test(r.tags.highway) ? 1 : 0, k === 0 ? a : 0, k === line.length - 2 ? b : 0]);
    });
    if (b && seen(pts[i]) && Math.hypot(...pts[i]) < 2600 && isLand(...pts[i])) corners.push([...pts[i], half, b]);
    from = i;
  }
});
// Straight runs for the traffic: ways of one name joined, then cut where they bend.
const chains = [];
const named = new Map();
roads.filter(r => r.tags.tunnel !== 'yes').forEach(r => {
  const key = `${r.tags.name ?? r.id}|${r.tags.oneway ?? ''}`;
  named.set(key, [...(named.get(key) ?? []), { nodes: r.nodes.slice(), pts: r.geometry.map(place), t: r.tags }]);
});
named.forEach(list => {
  while (list.length) {
    const c = list.shift();
    for (let more = true; more; ) {
      more = false;
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        if (w.nodes[0] === c.nodes.at(-1)) (c.nodes.push(...w.nodes.slice(1)), c.pts.push(...w.pts.slice(1)));
        else if (w.nodes.at(-1) === c.nodes[0]) (c.nodes.unshift(...w.nodes.slice(0, -1)), c.pts.unshift(...w.pts.slice(0, -1)));
        else continue;
        if (lanesOf(w.t) > lanesOf(c.t)) c.t = w.t;
        list.splice(i, 1);
        more = true;
        break;
      }
    }
    chains.push(c);
  }
});
const runs = [];
chains.forEach(c => {
  const line = thin(c.pts, 2.2);
  line.slice(1).forEach((p, k) => {
    const q = line[k];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3 || (!seen(p) && !seen(q))) return;
    const flip = c.t.oneway === '-1';
    runs.push([...(flip ? p : q), ...(flip ? q : p), halfOf(c.t), lanesOf(c.t), c.t.oneway === 'yes' || flip ? 1 : 0, /motorway|trunk/.test(c.t.highway) ? 2 : /primary|secondary/.test(c.t.highway) ? 1 : 0]);
  });
});
const parks = land.filter(e => e.tags.leisure === 'park' && e.geometry).map(e => ring(e.geometry.map(place), 0.6)).filter(r => r && Math.abs(area(r)) > 900 && r.some(seen));

// Bryant Park, just below: what lies where on its ground, bottom layer first; and every tree about.
const near = load('near');
const [PAVED, BED, FLOWERS, WATER, LAWN] = [1, 2, 3, 4, 5];
const middleOf = e => centroid(e.geometry.map(place));
const bryant = greens.find(g => near.some(e => e.id === 702073775 && inside(middleOf(e), g)));
const kindOf = t => (t.amenity === 'fountain' ? WATER : t.landuse === 'flowerbed' ? FLOWERS : t.leisure === 'garden' ? BED : t.leisure === 'playground' || t.leisure === 'pitch' || t.area === 'yes' ? PAVED : 0);
const box = [0, 1].map(k => [Math.min(...bryant.map(p => p[k])) - 8, Math.max(...bryant.map(p => p[k])) + 8]);
const about = p => p[0] > box[0][0] && p[0] < box[0][1] && p[1] > box[1][0] && p[1] < box[1][1];
const plots = near
  .filter(e => e.type === 'way' && !e.tags.building && kindOf(e.tags) && about(middleOf(e)))
  .map(e => ({ kind: kindOf(e.tags), r: ring(e.geometry.map(place), 0.05) }))
  .filter(p => p.r);
// (The lawn itself is the gap that the paths round it leave.)
plots.push({ kind: LAWN, r: [[40.754164, -73.983855], [40.753806, -73.982902], [40.753308, -73.983287], [40.753738, -73.984172]].map(([lat, lon]) => place({ lat, lon })) });
plots.push({ kind: 0, r: ring(bryant, 0.3) });
plots.sort((a, b) => (a.kind === LAWN ? 0.5 : a.kind) - (b.kind === LAWN ? 0.5 : b.kind) || Math.abs(area(b.r)) - Math.abs(area(a.r)));
const trees = near.filter(e => e.type === 'node').map(e => place(e)).filter(p => seen(p) && !(p[0] < 7 && Math.abs(p[1]) < 19));
console.log('bryant', box.map(b => b.map(Math.round)), 'plots', plots.length, 'trees', trees.length, 'lawn', plots.find(p => p.kind === LAWN).r.map(p => p.map(Math.round)).join(' '));

// --- Written out ---
const clamp = v => Math.max(-32767, Math.min(32767, Math.round(v / Q)));
solids.sort((a, b) => Math.hypot(...centroid(a.r)) - Math.hypot(...centroid(b.r)));
const arrays = {
  solidPoints: new Uint16Array(solids.map(s => s.r.length)),
  solidHeights: new Uint16Array(solids.flatMap(s => [s.base, s.top, s.roof].map(v => Math.round(v * 10)))),
  solidBytes: new Uint8Array(solids.flatMap(s => s.bytes)),
  solidShape: new Int16Array(solids.flatMap(s => s.r.flatMap(p => p.map(clamp)))),
  ribbonLines: new Int16Array(ribbons.flatMap(r => r.slice(0, 4).map(clamp))),
  ribbonBytes: new Uint8Array(ribbons.flatMap(r => [r[4] * 10, r[5], r[6], r[7], r[8] * 10, r[9] * 10].map(Math.round))),
  runLines: new Int16Array(runs.flatMap(r => r.slice(0, 4).map(clamp))),
  runBytes: new Uint8Array(runs.flatMap(r => [r[4] * 10, r[5], r[6], r[7]].map(Math.round))),
  corners: new Int16Array(corners.flatMap(c => [clamp(c[0]), clamp(c[1]), Math.round(c[2] * 10), Math.round(c[3] * 10)])),
  parkPoints: new Uint16Array(parks.map(p => p.length)),
  parkShape: new Int16Array(parks.flatMap(p => p.flatMap(q => q.map(clamp)))),
  plotPoints: new Uint16Array(plots.map(p => p.r.length)),
  plotKinds: new Uint8Array(plots.map(p => p.kind)),
  plotShape: new Int16Array(plots.flatMap(p => p.r.flatMap(q => q.map(v => Math.round(v * 20))))), // (5 cm: they are small)
  trees: new Int16Array(trees.flatMap(p => p.map(clamp))),
  lights: new Int16Array(lights.flatMap(l => l.map(Math.round))),
  mask
};
const head = { unit: Q, mask: [MX0, MZ0, SIZE, H], arrays: {} };
let at = 0;
Object.entries(arrays).forEach(([name, a]) => {
  at = Math.ceil(at / 4) * 4;
  head.arrays[name] = [a.constructor.name, at, a.length];
  at += a.byteLength;
});
let text = JSON.stringify(head);
text += ' '.repeat((4 - ((text.length + 4) % 4)) % 4);
const file = Buffer.alloc(4 + text.length + at);
file.writeUInt32LE(text.length, 0);
file.write(text, 4, 'latin1');
Object.entries(arrays).forEach(([name, a]) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(file, 4 + text.length + head.arrays[name][1]));
writeFileSync(out, file);
console.log({ real, solids: solids.length, corners3d: solids.reduce((s, b) => s + b.r.length, 0), ribbons: ribbons.length, runs: runs.length, corners: corners.length, parks: parks.length, lights: lights.length, zones, land: mask.reduce((s, v) => s + (v > 127), 0) / mask.length, bytes: file.length });
const landmark = n => solids.filter(s => s.bytes[4]).length;
console.log('floodlit', landmark());
