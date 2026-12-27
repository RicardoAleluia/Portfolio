// The mathematics and the physics of the degree, moving. (See studies.js.)
import { arrow, comma, dice, dot, ease, mix, path } from './studies-kit';

// sin x, put together from powers of x, one more at a time.
const POWERS = ['x', 'x³/3!', 'x⁵/5!', 'x⁷/7!', 'x⁹/9!', 'x¹¹/11!', 'x¹³/13!'];
export const taylor = (g, t, c, { W, H, say }) => {
  const each = 1.7;
  const at = (t % (each * POWERS.length + 2.5)) / each;
  const n = Math.min(POWERS.length, Math.floor(at) + 1);
  const [x0, y0, sx, sy] = [W / 2, H / 2 + 54, 62, 108];
  const [top, foot] = [128, H - 20];
  path(g, [[40, y0], [W - 40, y0]], c.line, 2);
  path(g, [[x0, top], [x0, foot]], c.line, 2);
  [-2, -1, 1, 2].forEach(k => {
    path(g, [[x0 + k * Math.PI * sx, y0 - 7], [x0 + k * Math.PI * sx, y0 + 7]], c.line, 2);
    say(`${k < 0 ? '−' : ''}${Math.abs(k) === 1 ? '' : 2}π`, x0 + k * Math.PI * sx, y0 + 36, 22, c.soft, 400, 'center');
  });
  const curve = f => {
    const list = [];
    for (let px = 40; px <= W - 40; px += 5) list.push([px, y0 - f((px - x0) / sx) * sy]);
    return list;
  };
  const sum = x => {
    let [term, all] = [x, 0];
    for (let k = 0; k < n; k++) {
      all += term * (k === n - 1 && k ? ease((at - k) / 0.55) : 1);
      term *= (-x * x) / ((2 * k + 2) * (2 * k + 3));
    }
    return all;
  };
  path(g, curve(Math.sin), c.line, 9);
  g.save();
  g.beginPath();
  g.rect(40, top, W - 80, foot - top);
  g.clip();
  path(g, curve(sum), c.accent, 5);
  g.restore();
  let x = 40 + say('sen x ≈ ', 40, 66, 32, c.text, 600);
  for (let k = 0; k < n; k++) x += say(`${k ? (k % 2 ? ' − ' : ' + ') : ''}${POWERS[k]}`, x, 66, 32, k === n - 1 ? c.accent : c.text, 600);
};

// A matrix bends the whole plane; two directions only stretch.
const A = [[1.25, 0.75], [0.75, 1.25]];
export const linear = (g, t, c, { W, H, say }) => {
  const at = t % 8;
  const k = ease((at - 0.8) / 2.2) * (1 - ease((at - 6.6) / 1.2));
  const M = [[mix(1, A[0][0], k), mix(0, A[0][1], k)], [mix(0, A[1][0], k), mix(1, A[1][1], k)]];
  const [x0, y0, s] = [W * 0.68, H / 2 + 8, 84];
  const to = (x, y) => [x0 + (M[0][0] * x + M[0][1] * y) * s, y0 - (M[1][0] * x + M[1][1] * y) * s];
  g.save();
  g.beginPath();
  g.roundRect(W * 0.4, 20, W * 0.6 - 40, H - 40, 14);
  g.fillStyle = c.sunk;
  g.fill();
  g.clip();
  for (let i = -6; i <= 6; i++) {
    path(g, [to(i, -6), to(i, 6)], i ? c.line : c.soft, i ? 2 : 3);
    path(g, [to(-6, i), to(6, i)], i ? c.line : c.soft, i ? 2 : 3);
  }
  arrow(g, to(0, 0), to(1, 0), c.accent, 6, 22);
  arrow(g, to(0, 0), to(0, 1), c.accent, 6, 22);
  arrow(g, to(0, 0), to(1, 1), c.warm, 6, 22);
  arrow(g, to(0, 0), to(1, -1), c.warm, 6, 22);
  g.restore();
  say('A =', 40, 118, 34, c.text, 600);
  A.forEach((row, r) => row.forEach((v, i) => say(comma(v, 2), 142 + i * 112, 94 + r * 50, 32, c.text, 600)));
  [[124, 1], [352, -1]].forEach(([x, d]) => path(g, [[x + d * 12, 56], [x, 56], [x, 160], [x + d * 12, 160]], c.soft, 3));
  say('Vetores da base', 40, 260, 27, c.accent, 600);
  say('mudam de direção', 40, 296, 27, c.soft);
  say('Vetores próprios', 40, 370, 27, c.warm, 600);
  say('só esticam ou encolhem', 40, 406, 27, c.soft);
  say('λ₁ = 2      λ₂ = 0,5', 40, 456, 30, c.text, 600);
};

// Balls falling left or right by chance, and the curve they always end up drawing.
const ROWS = 10;
const BALLS = (() => {
  const roll = dice(41);
  const list = Array.from({ length: 150 }, () => Array.from({ length: ROWS }, () => (roll() < 0.5 ? 0 : 1)));
  return list.map(way => ({ way, bin: way.reduce((a, b) => a + b, 0) }));
})();
export const galton = (g, t, c, { W, H, say, box }) => {
  const [every, fall] = [0.09, 1.5];
  const at = t % (BALLS.length * every + fall + 3.5);
  const [cx, dx, top, dy, foot] = [W / 2, 66, 96, 24, H - 24];
  const base = top + ROWS * dy + 14;
  for (let r = 0; r < ROWS; r++) for (let i = 0; i <= r; i++) dot(g, cx + (i - r / 2) * dx, top + r * dy, 4.5, c.soft);
  const bins = new Array(ROWS + 1).fill(0);
  let down = 0;
  BALLS.forEach(({ way, bin }, i) => {
    const s = at - i * every;
    if (s < 0) return;
    if (s >= fall + 0.3) return bins[bin]++, down++;
    if (s >= fall) return dot(g, cx + (bin - ROWS / 2) * dx, mix(base - 10, foot - 12, ((s - fall) / 0.3) ** 2), 8, c.warm);
    const row = (s / fall) * (ROWS + 1);
    const r = Math.min(ROWS, Math.floor(row));
    const gone = way.slice(0, r).reduce((a, b) => a + b, 0);
    const f = row - r;
    const from = gone - r / 2;
    const next = r < ROWS ? gone + way[r] - (r + 1) / 2 : from;
    dot(g, cx + mix(from, next, ease(f)) * dx, top - 14 + row * dy - Math.sin(f * Math.PI) * 5, 8, c.warm);
  });
  const unit = (foot - base - 26) / 46;
  bins.forEach((n, i) => {
    const x = cx + (i - ROWS / 2) * dx;
    if (n) box(x - dx / 2 + 4, foot - n * unit, dx - 8, n * unit, 5, c.accent);
  });
  // (The normal curve for as many balls as have come down.)
  if (down > 8) {
    const list = [];
    for (let x = -5.4; x <= 5.4; x += 0.15) list.push([cx + x * dx, foot - ((down * Math.exp((-x * x) / (ROWS / 2))) / Math.sqrt((Math.PI * ROWS) / 2)) * unit]);
    path(g, list, c.text, 4);
  }
  path(g, [[cx - 5.6 * dx, foot], [cx + 5.6 * dx, foot]], c.line, 3);
  say('Esquerda ou direita, ao acaso', 40, 62, 30, c.text, 600);
  say(`${down} ${down === 1 ? 'bola' : 'bolas'}`, W - 40, 62, 28, c.soft, 400, 'right');
};

// The square root of 2, by following tangents down to where the curve is nought.
const GUESSES = [3];
while (GUESSES.length < 6) GUESSES.push((GUESSES.at(-1) + 2 / GUESSES.at(-1)) / 2);
export const newton = (g, t, c, { W, H, say }) => {
  const each = 1.7;
  const at = (t % (each * 5 + 3)) / each;
  const n = Math.min(4, Math.floor(at));
  const right = W * 0.6;
  // (Going in closer as the steps get smaller.)
  const close = ease((at - 1.1) / 1.4);
  const [lo, hi] = [mix(0.9, 1.3, close), mix(3.25, 1.95, close)];
  const high = mix(7.6, 1.6, close);
  const X = x => 40 + ((x - lo) / (hi - lo)) * (right - 60);
  const Y = y => H - 110 - (y / high) * (H - 240);
  const f = x => x * x - 2;
  g.save();
  g.beginPath();
  g.rect(40, 96, right - 60, H - 130);
  g.clip();
  path(g, [[40, Y(0)], [right, Y(0)]], c.line, 3);
  path(g, Array.from({ length: 60 }, (_, i) => mix(lo, hi, i / 59)).map(x => [X(x), Y(f(x))]), c.accent, 5);
  for (let i = 0; i <= n; i++) {
    const [a, b] = [GUESSES[i], GUESSES[i + 1]];
    const k = i < n ? 1 : at - i;
    const [up, along] = [ease(k / 0.35), ease((k - 0.35) / 0.4)];
    g.globalAlpha = i < n - 1 ? 0.35 : 1;
    g.setLineDash([9, 9]);
    path(g, [[X(a), Y(0)], [X(a), Y(f(a) * up)]], c.soft, 3);
    g.setLineDash([]);
    if (along) path(g, [[X(a), Y(f(a))], [X(mix(a, b, along)), Y(f(a) * (1 - along))]], c.warm, 4);
    dot(g, X(a), Y(0), 8, c.warm);
  }
  g.restore();
  say('Onde é que x² − 2 dá zero?', 40, 62, 30, c.text, 600);
  say('x₀ = 3, e depois', right + 40, 150, 26, c.soft);
  say('x − f(x) / f ′(x)', right + 40, 190, 30, c.text, 600);
  GUESSES.slice(0, 6).forEach((x, i) => {
    if (i > at + 0.25) return;
    const text = comma(x, 9);
    const sure = i ? [...text].findIndex((d, k) => d !== comma(Math.SQRT2, 9)[k]) : 0;
    const good = sure < 0 ? text.length : sure;
    const y = 262 + i * 54;
    const wide = say(text.slice(0, good), right + 40, y, 34, c.good, 600);
    say(text.slice(good), right + 40 + wide, y, 34, c.soft);
  });
};

// Two double pendulums let go a thousandth apart: worked out once (Runge-Kutta), then shown.
let swings = null;
const swing = first => {
  const [G, step] = [9.81, 1 / 600];
  const rate = ([a, b, u, v]) => {
    const d = a - b;
    const m = 3 - Math.cos(2 * d);
    return [u, v, (-3 * G * Math.sin(a) - G * Math.sin(a - 2 * b) - 2 * Math.sin(d) * (v * v + u * u * Math.cos(d))) / m, (2 * Math.sin(d) * (2 * u * u + 2 * G * Math.cos(a) + v * v * Math.cos(d))) / m];
  };
  const add = (s, r, h) => s.map((x, i) => x + r[i] * h);
  let s = [first, 2.5, 0, 0];
  const list = [];
  for (let i = 0; i < 18 * 600; i++) {
    if (i % 10 === 0) list.push([s[0], s[1]]);
    const k1 = rate(s);
    const k2 = rate(add(s, k1, step / 2));
    const k3 = rate(add(s, k2, step / 2));
    const k4 = rate(add(s, k3, step));
    s = s.map((x, j) => x + ((k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]) * step) / 6);
  }
  return list;
};
export const chaos = (g, t, c, { W, H, say }) => {
  swings ??= [swing(2.1), swing(2.101)];
  const i = Math.min(swings[0].length - 1, Math.floor((t % 18) * 60));
  const [x0, y0, L] = [W * 0.6, H / 2 + 6, 142];
  const ends = ([a, b]) => {
    const p = [x0 + Math.sin(a) * L, y0 + Math.cos(a) * L];
    return [p, [p[0] + Math.sin(b) * L, p[1] + Math.cos(b) * L]];
  };
  swings.forEach((list, k) => {
    const colour = k ? c.warm : c.accent;
    for (let j = Math.max(0, i - 110); j < i; j += 2) {
      g.globalAlpha = (1 - (i - j) / 112) * 0.7;
      path(g, [ends(list[j])[1], ends(list[Math.min(i, j + 2)])[1]], colour, 4);
    }
    g.globalAlpha = 1;
    const [p, q] = ends(list[i]);
    path(g, [[x0, y0], p, q], colour, 5);
    dot(g, ...p, 13, colour);
    dot(g, ...q, 17, colour);
  });
  dot(g, x0, y0, 8, c.text);
  const [[, p], [, q]] = [ends(swings[0][i]), ends(swings[1][i])];
  say('Dois pêndulos duplos', 40, 62, 30, c.text, 600);
  say('largados com 0,001 rad', 40, 104, 26, c.soft);
  say('de diferença', 40, 138, 26, c.soft);
  say('Distância agora', 40, H - 86, 26, c.soft);
  say(`${comma(Math.hypot(p[0] - q[0], p[1] - q[1]) / L, 2)} m`, 40, H - 38, 46, c.text, 600);
};

// A machine of three states that knows the multiples of three.
const WORDS = ['110', '1011', '10101', '11110', '1000'];
export const automaton = (g, t, c, { W, H, say, box }) => {
  let at = t % WORDS.reduce((a, w) => a + w.length * 0.9 + 2.6, 0);
  const word = WORDS.find(w => (at < w.length * 0.9 + 2.6 ? true : ((at -= w.length * 0.9 + 2.6), false))) ?? WORDS[0];
  const read = Math.min(word.length, Math.max(0, (at - 0.7) / 0.9));
  const n = Math.floor(read);
  const states = [0];
  [...word].forEach(b => states.push((states.at(-1) * 2 + Number(b)) % 3));
  const [X, y, r] = [[W * 0.2, W * 0.5, W * 0.8], 380, 62];
  const done = n === word.length;
  const yes = done && states[n] === 0;
  // The ways from state to state.
  const bow = (a, b, up, text, lit) => {
    const [xa, xb] = [X[a] + (b > a ? 52 : -52), X[b] + (b > a ? -58 : 58)];
    const list = Array.from({ length: 21 }, (_, i) => [mix(xa, xb, i / 20), y + up * (36 + 44 * Math.sin((i / 20) * Math.PI))]);
    path(g, list.slice(0, 20), lit ? c.warm : c.line, lit ? 6 : 4);
    arrow(g, list[17], list[20], lit ? c.warm : c.soft, 4, 20);
    say(text, (xa + xb) / 2, y + up * 104 + 10, 30, lit ? c.warm : c.text, 600, 'center');
  };
  const loop = (a, text, lit) => {
    const list = Array.from({ length: 25 }, (_, i) => mix(Math.PI * 0.78, Math.PI * 2.22, i / 24)).map(k => [X[a] + Math.cos(k) * 38, y - 84 + Math.sin(k) * 38]);
    path(g, list, lit ? c.warm : c.line, lit ? 6 : 4);
    arrow(g, list[21], list[24], lit ? c.warm : c.soft, 4, 20);
    say(text, X[a], y - 136, 30, lit ? c.warm : c.text, 600, 'center');
  };
  const on = (a, b) => !done && read > 0 && read - n > 0.15 && states[n] === a && states[n + 1] === b;
  loop(0, '0', on(0, 0));
  loop(2, '1', on(2, 2));
  bow(0, 1, -1, '1', on(0, 1));
  bow(1, 0, 1, '1', on(1, 0));
  bow(1, 2, -1, '0', on(1, 2));
  bow(2, 1, 1, '0', on(2, 1));
  X.forEach((x, i) => {
    const here = states[n] === i;
    dot(g, x, y, r, here ? (done ? (yes ? c.good : c.warm) : c.accent) : c.raised, here ? null : c.edge);
    if (!i) dot(g, x, y, r - 8, null, here ? c.onAccent : c.edge);
    say(`resto ${i}`, x, y + 10, 27, here ? c.onAccent : c.text, 600, 'center');
  });
  say('É múltiplo de 3?', 40, 62, 30, c.text, 600);
  [...word].forEach((b, i) => {
    const now = i === n && read > 0;
    box(330 + i * 58, 24, 50, 56, 10, now ? c.warm : i < n ? c.raised : c.sunk, c.edge);
    say(b, 355 + i * 58, 64, 32, now ? c.onAccent : c.text, 600, 'center');
  });
  if (done) say(`${parseInt(word, 2)}: ${yes ? 'sim' : 'não'}`, W - 40, 64, 34, yes ? c.good : c.warm, 600, 'right');
};
