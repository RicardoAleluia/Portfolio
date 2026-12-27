// The degree's machines and programs, moving. (See studies.js.)
import { arrow, comma, dice, dot, ease, mix, path } from './studies-kit';

// A function that calls itself: the calls pile up, then the answers come back down.
export const calls = (g, t, c, { W, H, say, box, code }) => {
  const [N, each] = [5, 0.8];
  const at = (t % (each * (N * 2 + 1) + 2)) / each;
  const back = at > N;
  const deep = back ? Math.max(0, Math.min(N, N * 2 - at + 1)) : at;
  const line = at > N * 2 ? -1 : !back ? (at % 1 < 0.45 ? 1 : 3) : at < N + 0.6 ? 2 : 3;
  if (line >= 0) box(24, 128 + line * 50, W * 0.55, 48, 8, c.hover);
  code('int fatorial(int n) {\n  if (n <= 1)\n    return 1;\n  return n * fatorial(n - 1);\n}', 40, 162, 29, 50);
  say('fatorial(5)', 40, 62, 32, c.text, 600);
  const x = W * 0.62;
  const w = W - x - 40;
  const h = 86;
  const worth = n => (n <= 1 ? 1 : n * worth(n - 1));
  for (let i = 0; i < Math.ceil(deep) && i < N; i++) {
    const n = N - i;
    const k = ease(Math.min(1, deep - i) / 0.5);
    const y = H - 40 - (i + 1) * (h + 12) - (1 - k) * 40;
    const last = i === Math.ceil(deep) - 1 || i === N - 1;
    g.globalAlpha = k;
    box(x, y, w, h, 12, back && last ? c.good : last ? c.accent : c.raised, last ? null : c.edge);
    say(`fatorial(${n})`, x + 24, y + 54, 30, last ? c.onAccent : c.text, 600);
    say(back && last ? `= ${worth(n)}` : n > 1 ? `${n} × ?` : '1', x + w - 24, y + 54, 30, last ? c.onAccent : c.soft, 600, 'right');
    g.globalAlpha = 1;
  }
  say(back && deep <= 0.4 ? 'Resultado: 120' : back ? 'As respostas voltam para trás' : 'Cada chamada espera pela seguinte', W - 40, 62, 27, back && deep <= 0.4 ? c.good : c.soft, back && deep <= 0.4 ? 600 : 400, 'right');
};

// Two numbers added the way the hardware does it, the carry going from one adder to the next.
const SUMS = [[6, 7], [11, 5], [9, 3], [13, 14]];
export const adder = (g, t, c, { W, H, say, box }) => {
  const each = 7;
  const [a, b] = SUMS[Math.floor(t / each) % SUMS.length];
  const step = (t % each) / 0.95 - 0.6;
  const bit = (n, i) => (n >> i) & 1;
  const carry = [0];
  for (let i = 0; i < 4; i++) carry.push((bit(a, i) + bit(b, i) + carry[i]) >> 1);
  const [w, gap, y] = [160, 66, 256];
  const X = i => W - 90 - w - i * (w + gap);
  const lamp = (x, yy, v, seen = 1) => {
    dot(g, x, yy, 27, seen && v ? c.warm : c.raised, seen && v ? null : c.edge);
    if (seen) say(String(v), x, yy + 11, 30, v ? c.onAccent : c.soft, 600, 'center');
  };
  for (let i = 0; i < 4; i++) {
    const [x, k] = [X(i), ease(step - i)];
    const busy = step > i && step < i + 1;
    [[46, a], [w - 46, b]].forEach(([dx, n]) => {
      path(g, [[x + dx, 172], [x + dx, y]], step > i && bit(n, i) ? c.warm : c.line, 5);
      lamp(x + dx, 146, bit(n, i));
    });
    box(x, y, w, 128, 14, busy ? c.accent : c.raised, busy ? null : c.edge);
    say('+', x + w / 2, y + 86, 64, busy ? c.onAccent : c.text, 600, 'center');
    path(g, [[x + w / 2, y + 128], [x + w / 2, 478]], k >= 1 && bit(a + b, i) ? c.warm : c.line, 5);
    lamp(x + w / 2, 506, bit(a + b, i), k >= 1);
    // The carry, on to the left.
    const from = [x, y + 64];
    const to = [x - gap, y + 64];
    path(g, [from, to], c.line, 5);
    if (carry[i + 1] && step > i + 0.5) path(g, [from, [mix(x, x - gap, ease((step - i - 0.5) / 0.5)), y + 64]], c.warm, 7);
  }
  lamp(X(3) - gap - 28, y + 64, carry[4], step > 4);
  say(`${a} + ${b} = ${step > 4 ? a + b : ''}`, 40, 62, 34, c.text, 600);
  say(`${a.toString(2).padStart(4, '0')} + ${b.toString(2).padStart(4, '0')} em binário`, W - 40, 62, 27, c.soft, 400, 'right');
  say('Soma', 40, 516, 27, c.soft);
  say('Quando dá dois, vai um para o somador do lado.', W / 2, H - 38, 26, c.soft, 400, 'center');
};

// A small neural network that really learns, here and now, to tell what is inside a ring from what is outside.
const HIDDEN = 6;
let brain = null;
const born = turn => {
  const roll = dice(20 + turn * 13);
  const size = HIDDEN * 4 + 1;
  const points = Array.from({ length: 90 }, (_, i) => {
    const [r, a] = [i % 2 ? 0.1 + roll() * 0.42 : 0.72 + roll() * 0.34, roll() * Math.PI * 2];
    return [Math.cos(a) * r, Math.sin(a) * r, i % 2];
  });
  return { turn, step: 0, loss: 1, points, w: Array.from({ length: size }, () => (roll() - 0.5) * 3.2), m: new Array(size).fill(0), v: new Array(size).fill(0) };
};
// (w: for each hidden neuron its two inputs, its bias and its way out; last, the bias of the answer.)
const think = (w, x, y, hidden) => {
  let sum = w[HIDDEN * 4];
  for (let j = 0; j < HIDDEN; j++) {
    const h = Math.tanh(w[j * 4] * x + w[j * 4 + 1] * y + w[j * 4 + 2]);
    if (hidden) hidden[j] = h;
    sum += h * w[j * 4 + 3];
  }
  return 1 / (1 + Math.exp(-sum));
};
const study = net => {
  const { w, m, v, points } = net;
  const slope = new Array(w.length).fill(0);
  const hidden = [];
  let loss = 0;
  points.forEach(([x, y, want]) => {
    const p = think(w, x, y, hidden);
    const e = (p - want) / points.length;
    loss -= Math.log(Math.max(1e-6, want ? p : 1 - p)) / points.length;
    slope[HIDDEN * 4] += e;
    for (let j = 0; j < HIDDEN; j++) {
      const d = e * w[j * 4 + 3] * (1 - hidden[j] ** 2);
      slope[j * 4] += d * x;
      slope[j * 4 + 1] += d * y;
      slope[j * 4 + 2] += d;
      slope[j * 4 + 3] += e * hidden[j];
    }
  });
  net.step++;
  net.loss = loss;
  w.forEach((_, i) => {
    m[i] = 0.9 * m[i] + 0.1 * slope[i];
    v[i] = 0.99 * v[i] + 0.01 * slope[i] ** 2;
    w[i] -= (0.09 * (m[i] / (1 - 0.9 ** net.step))) / (Math.sqrt(v[i] / (1 - 0.99 ** net.step)) + 1e-8);
  });
};
export const learn = (g, t, c, { W, H, say }) => {
  const [loop, pace] = [13, 45];
  const turn = Math.floor(t / loop);
  const want = Math.floor(Math.min(t % loop, 10) * pace);
  if (brain?.turn !== turn || brain.step > want) brain = born(turn);
  while (brain.step < want) study(brain);
  const { w, points } = brain;
  // The network: the thicker the thread, the more it weighs.
  const thread = v => [v > 0 ? c.accent : c.warm, 1 + Math.min(9, Math.abs(v) * 1.5)];
  const Y = j => 128 + j * ((H - 200) / (HIDDEN - 1));
  const [x0, x1, x2] = [84, 290, 480];
  const inY = i => H / 2 + 28 + (i ? 74 : -74);
  g.globalAlpha = 0.75;
  for (let j = 0; j < HIDDEN; j++) {
    [0, 1].forEach(i => path(g, [[x0, inY(i)], [x1, Y(j)]], ...thread(w[j * 4 + i])));
    path(g, [[x1, Y(j)], [x2, H / 2 + 28]], ...thread(w[j * 4 + 3]));
  }
  g.globalAlpha = 1;
  ['x', 'y'].forEach((name, i) => (dot(g, x0, inY(i), 30, c.raised, c.edge), say(name, x0, inY(i) + 9, 28, c.text, 600, 'center')));
  for (let j = 0; j < HIDDEN; j++) dot(g, x1, Y(j), 25, c.raised, c.edge);
  dot(g, x2, H / 2 + 28, 32, c.raised, c.edge);
  say('?', x2, H / 2 + 39, 30, c.text, 600, 'center');
  // What it thinks of each place, and the examples it learns from.
  const [px, py, size, cells] = [W - 40 - 510, 96, 510, 34];
  const cell = size / cells;
  g.save();
  g.beginPath();
  g.roundRect(px, py, size, size, 14);
  g.fillStyle = c.sunk;
  g.fill();
  g.clip();
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const p = think(w, ((i + 0.5) / cells) * 2.4 - 1.2, 1.2 - ((j + 0.5) / cells) * 2.4) - 0.5;
      g.globalAlpha = Math.abs(p) * 0.85;
      g.fillStyle = p > 0 ? c.accent : c.warm;
      g.fillRect(px + i * cell, py + j * cell, cell, cell);
    }
  g.globalAlpha = 1;
  points.forEach(([x, y, k]) => dot(g, px + ((x + 1.2) / 2.4) * size, py + ((1.2 - y) / 2.4) * size, 7.5, k ? c.accent : c.warm, c.window));
  g.restore();
  const right = points.filter(([x, y, k]) => think(w, x, y) > 0.5 === !!k).length / points.length;
  say('Uma rede neuronal a aprender', 40, 62, 30, c.text, 600);
  say(`tentativa ${brain.step}   acerta ${Math.round(right * 100)}%`, W - 40, 62, 28, right > 0.97 ? c.good : c.soft, 600, 'right');
};

// One line of code on its way to the processor: words, tree, instructions.
const WORDS = [['x', 'nome'], ['=', 'atribuir'], ['2', 'número'], ['+', 'somar'], ['3', 'número'], ['*', 'multiplicar'], ['y', 'nome']];
const TREE = [['=', 0.5, 0, -1], ['x', 0.22, 1, 0], ['+', 0.68, 1, 0], ['2', 0.42, 2, 2], ['*', 0.86, 2, 2], ['3', 0.66, 3, 4], ['y', 1, 3, 4]];
const CODE = [['PUSH 2', 3], ['PUSH 3', 5], ['LOAD y', 6], ['MUL', 4], ['ADD', 2], ['STORE x', 0]];
export const compiler = (g, t, c, { W, H, say, box, code }) => {
  const at = t % 13;
  code('x = 2 + 3 * y;', 40, 66, 36, 40);
  say('1  Palavras', 40, 136, 25, at < 3 ? c.accent : c.soft, 600);
  const w = (W - 80 - 6 * 14) / 7;
  WORDS.forEach(([word, kind], i) => {
    const k = ease((at - 0.4 - i * 0.3) / 0.35);
    if (!k) return;
    g.globalAlpha = k;
    const x = 40 + i * (w + 14);
    box(x, 154, w, 84, 12, c.raised, c.edge);
    say(word, x + w / 2, 192, 30, c.text, 600, 'center');
    say(kind, x + w / 2, 222, 20, c.soft, 400, 'center', w - 12);
    g.globalAlpha = 1;
  });
  const now = Math.floor((at - 7) / 0.7);
  if (at > 2.8) say('2  Árvore', 40, 296, 25, at < 6.6 ? c.accent : c.soft, 600);
  const spot = ([, x, y]) => [70 + x * (W * 0.5 - 60), 326 + y * 88];
  TREE.forEach((node, i) => {
    const k = ease((at - 3 - i * 0.45) / 0.4);
    if (!k || node[3] < 0) return;
    const [a, b] = [spot(TREE[node[3]]), spot(node)];
    path(g, [a, [mix(a[0], b[0], k), mix(a[1], b[1], k)]], c.line, 4);
  });
  TREE.forEach((node, i) => {
    const k = ease((at - 3.1 - i * 0.45) / 0.35);
    if (!k) return;
    const lit = CODE[now]?.[1] === i;
    const [x, y] = spot(node);
    dot(g, x, y, 30 * k, lit ? c.warm : c.raised, lit ? null : c.edge);
    if (k > 0.6) say(node[0], x, y + (node[0] === '*' ? 14 : 10), 30, lit ? c.onAccent : c.text, 600, 'center');
  });
  if (at < 6.8) return;
  const x = W * 0.64;
  say('3  Instruções', x, 296, 25, c.accent, 600);
  box(x, 314, W - x - 40, H - 336, 12, c.sunk);
  CODE.forEach(([line], i) => i <= now && (i === now && box(x + 8, 326 + i * 47, W - x - 56, 44, 7, c.hover), code(line, x + 26, 358 + i * 47, 28, 40)));
};

// A solid from nothing: points, threads, faces, light.
const RING = (() => {
  const [M, N] = [26, 13];
  const at = (i, j) => {
    const [u, v] = [(i / M) * Math.PI * 2, (j / N) * Math.PI * 2];
    return [Math.cos(u) * (1 + 0.43 * Math.cos(v)), 0.43 * Math.sin(v), Math.sin(u) * (1 + 0.43 * Math.cos(v))];
  };
  const faces = [];
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) faces.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
  return faces;
})();
const STAGES = ['Pontos', 'Arestas', 'Faces', 'Luz'];
export const render = (g, t, c, { W, H, say, box }) => {
  const each = 2.6;
  const stage = Math.floor(t / each) % 5;
  const s = Math.min(3, stage);
  const [a, b] = [t * 0.5, 0.95 + Math.sin(t * 0.4) * 0.25];
  const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  const turn = ([x, y, z]) => {
    const [x1, z1] = [x * ca - z * sa, x * sa + z * ca];
    return [x1, y * cb - z1 * sb, y * sb + z1 * cb];
  };
  const seen = ([x, y, z]) => [W * 0.42 + (x * 770) / (4.4 - z), H / 2 + 20 - (y * 770) / (4.4 - z)];
  const light = [-0.45, 0.72, 0.53];
  const faces = RING.map(f => f.map(turn)).map(f => ({ f, z: f.reduce((n, p) => n + p[2], 0) })).sort((p, q) => p.z - q.z);
  faces.forEach(({ f }) => {
    const p = f.map(seen);
    if (s === 0) return dot(g, ...p[0], 3 + f[0][2], c.accent);
    if (s === 1) return path(g, [p[1], p[0], p[3]], c.accent, 1.6);
    const [u, v] = [f[1].map((x, i) => x - f[0][i]), f[3].map((x, i) => x - f[0][i])];
    const n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]];
    const size = Math.hypot(...n);
    const lit = Math.max(0, (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / size);
    const shine = lit ** 14 * 0.75;
    const tone = [52, 148, 245].map(x => Math.round(mix(x * (0.16 + 0.84 * lit), 255, shine)));
    g.fillStyle = s === 2 ? c.accent : `rgb(${tone})`;
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    g.strokeStyle = s === 2 ? c.window : g.fillStyle;
    g.lineWidth = s === 2 ? 1.5 : 1;
    g.stroke();
  });
  STAGES.forEach((name, i) => {
    const y = 190 + i * 76;
    box(W - 270, y, 230, 60, 10, i === s ? c.accent : c.sunk);
    say(name, W - 246, y + 40, 28, i === s ? c.onAccent : i < s ? c.text : c.soft, 600);
  });
  say('Do ponto à luz', 40, 62, 30, c.text, 600);
  say(`${RING.length} faces`, W - 40, 62, 27, c.soft, 400, 'right');
};

// The same work done by one processor and by four at once.
export const parallel = (g, t, c, { W, H, say, box }) => {
  const [ALL, many] = [24, 4];
  const share = ALL / many;
  const at = (t % 13) / 0.4;
  const w = (W - 80) / ALL;
  const [one, four] = [Math.min(ALL, at), Math.min(share + 1, at)];
  const hues = [c.accent, c.good, c.warm, c.text];
  say('Um processador', 40, 62, 30, c.text, 600);
  say(`${Math.floor(one)} passos`, W - 40, 62, 30, one === ALL ? c.text : c.soft, 600, 'right');
  for (let i = 0; i < ALL; i++) {
    box(40 + i * w + 2, 84, w - 4, 62, 6, c.sunk);
    const k = Math.min(1, one - i);
    if (k > 0) box(40 + i * w + 2, 84, (w - 4) * k, 62, 6, hues[Math.floor(i / share)]);
  }
  say('Quatro ao mesmo tempo', 40, 226, 30, c.text, 600);
  say(four > share ? `${Math.floor(four)} passos, já com tudo junto` : `${Math.floor(four)} passos`, W - 40, 226, 30, four > share ? c.good : c.soft, 600, 'right');
  const whole = ease(at - share);
  for (let r = 0; r < many; r++) {
    const y = 250 + r * 66;
    for (let i = 0; i < share; i++) {
      box(40 + i * w + 2, y, w - 4, 54, 6, c.sunk);
      const k = Math.min(1, four - i);
      if (k > 0) box(40 + i * w + 2, y, (w - 4) * k, 54, 6, hues[r]);
    }
    const end = 40 + share * w;
    if (four > share) arrow(g, [end + 12, y + 27], [mix(end + 12, W * 0.52, whole), mix(y + 27, 376, whole)], c.soft, 4, 18);
  }
  if (whole > 0.9) for (let i = 0; i < ALL; i++) box(W * 0.55 + i * ((W * 0.45 - 40) / ALL), 340, (W * 0.45 - 40) / ALL - 3, 72, 4, hues[Math.floor(i / share)]);
  if (one === ALL) say(`${comma(ALL / (share + 1), 1)} vezes mais rápido. Não chega a 4, porque juntar também custa.`, 40, H - 44, 27, c.soft);
};
