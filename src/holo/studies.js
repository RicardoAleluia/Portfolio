// The small animations that explain what Ricardo studied, on the desk's left screen. Each draws itself in a W × H box:
// draw(g, t, c, tools), t in seconds since it was chosen, c the theme's colours.
import { ease, mix } from './studies-kit';
import { automaton, chaos, galton, linear, newton, taylor } from './studies-maths';
import { adder, calls, compiler, learn, parallel, render } from './studies-machines';

// A search tree in which a number is looked for.
const VALUES = [32, 16, 48, 8, 24, 40, 56, 4, 12, 20, 28, 36, 44, 52, 60];
const WANTED = [44, 12, 52, 28, 60, 4, 36];
const tree = (g, t, c, { W, H, say }) => {
  const each = 5;
  const turn = Math.floor(t / each);
  const at = t % each;
  const want = WANTED[turn % WANTED.length];
  const way = [0];
  while (VALUES[way[way.length - 1]] !== want) way.push(way[way.length - 1] * 2 + (want < VALUES[way[way.length - 1]] ? 1 : 2));
  const [top, step] = [150, (H - 230) / 3];
  const spot = i => {
    const d = Math.floor(Math.log2(i + 1));
    return [((i + 1 - 2 ** d + 0.5) / 2 ** d) * (W - 90) + 45, top + d * step];
  };
  const gone = at / 0.75; // (levels passed)
  VALUES.forEach((_, i) => {
    if (!i) return;
    const [a, b] = [spot((i - 1) >> 1), spot(i)];
    const k = way.indexOf(i);
    const line = (to, colour, width) => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(mix(a[0], b[0], to), mix(a[1], b[1], to));
      g.stroke();
    };
    line(1, c.line, 3);
    if (k > 0) line(ease(gone - k + 0.4), c.accent, 6);
  });
  let steps = 0;
  VALUES.forEach((v, i) => {
    const [x, y] = spot(i);
    const k = way.indexOf(i);
    const lit = k >= 0 && gone > k;
    const found = lit && v === want;
    if (lit) steps = Math.max(steps, k + 1);
    g.beginPath();
    g.arc(x, y, found ? 34 + 3 * Math.sin(t * 5) : 32, 0, Math.PI * 2);
    g.fillStyle = found ? c.warm : lit ? c.accent : c.raised;
    g.fill();
    g.strokeStyle = lit ? 'transparent' : c.edge;
    g.lineWidth = 2;
    g.stroke();
    say(String(v), x, y + 10, 28, lit ? c.onAccent : c.soft, 600, 'center');
  });
  say(`Procurar o ${want}`, 40, 66, 30, c.text, 600);
  say(steps === way.length ? `Encontrado em ${steps} passo${steps > 1 ? 's' : ''}` : 'Menor: esquerda. Maior: direita.', W - 40, 66, 26, steps === way.length ? c.warm : c.soft, 400, 'right');
};

// Work going across a board; one thing fails its test and goes back.
const COLUMNS = ['Análise', 'Arquitetura', 'Código', 'Entrega'];
const TASKS = ['Entrevistas', 'Modelo de dados', 'Início de sessão', 'Pesquisa', 'Pagamentos', 'Relatórios'];
const board = (g, t, c, { W, H, say, box }) => {
  const [M, gap] = [40, 20];
  const cw = (W - M * 2 - gap * 3) / 4;
  COLUMNS.forEach((name, i) => {
    const x = M + i * (cw + gap);
    say(name, x + 4, 62, 27, c.text, 600);
    box(x, 84, cw, H - 120, 14, c.sunk);
  });
  const loop = 13;
  const at = t % loop;
  const fade = Math.min(1, at / 0.4, (loop - at) / 0.5);
  // Where each task is as time goes by: [second, column], and the row it takes there.
  const moves = TASKS.map((_, i) => {
    const s = i * 0.75;
    const list = [[-1, 0], [1 + s, 1], [2.6 + s, 2]];
    if (i === 3) list.push([5.6 + s, 3], [6.6 + s, 2], [8.4 + s, 3]);
    else list.push([4.4 + s, 3]);
    return list;
  });
  const columnAt = (list, time) => list.reduce((now, [s, col]) => (time >= s ? col : now), 0);
  const rowAt = (i, time) => {
    const col = columnAt(moves[i], time);
    return TASKS.filter((_, k) => k < i && columnAt(moves[k], time) === col).length;
  };
  g.globalAlpha = Math.max(0, fade);
  const slots = TASKS.map((name, i) => {
    // (Smoothly: the mean of where it is over the last half second.)
    let [x, y, n] = [0, 0, 0];
    for (let s = 0; s <= 10; s++) {
      const w = ease(1 - Math.abs(s / 5 - 1)) + 0.05;
      x += w * columnAt(moves[i], at - s * 0.05);
      y += w * rowAt(i, at - s * 0.05);
      n += w;
    }
    return { name, i, x: x / n, y: y / n };
  });
  slots.forEach(({ name, i, x, y }) => {
    const [px, py, h] = [M + x * (cw + gap) + 10, 96 + y * 78, 66];
    const back = i === 3 && at > 6.6 + i * 0.75 && at < 8.4 + i * 0.75;
    box(px, py, cw - 20, h, 10, c.raised, c.edge);
    box(px + 12, py + 14, 6, h - 28, 3, back ? c.warm : x > 2.9 ? c.good : c.accent);
    say(back ? 'Corrigir teste' : name, px + 30, py + 42, 24, back ? c.warm : c.text, 400, 'left', cw - 62);
  });
  g.globalAlpha = 1;
};

// Two tables and the question that joins them.
const CLIENTS = [[1, 'Ana'], [2, 'Rui'], [3, 'Marta'], [4, 'Tomé']];
const ORDERS = [[101, 3, 80], [102, 1, 35], [103, 3, 120], [104, 4, 60], [105, 1, 45]];
const tables = (g, t, c, { W, H, say, box, code }) => {
  const at = t % 10;
  const n = Math.min(ORDERS.length, Math.floor(Math.max(0, at - 1.2) / 1.1) + (at > 1.2 ? 1 : 0));
  const now = at > 1.2 && at < 1.2 + ORDERS.length * 1.1 ? n - 1 : -1;
  code("SELECT nome, SUM(total) FROM clientes\nJOIN encomendas ON cliente = clientes.id GROUP BY nome;", 40, 58, 25, 36);
  const table = (x, y, w, name, heads, widths, rows, lit) => {
    say(name, x, y - 14, 25, c.text, 600);
    const h = 50;
    box(x, y, w, h * (rows.length + 1), 12, c.sunk);
    let hx = x + 20;
    heads.forEach((head, i) => (say(head, hx, y + 33, 22, c.soft), (hx += widths[i])));
    rows.forEach((row, r) => {
      const k = lit(row, r);
      if (k) (g.globalAlpha = 0.24 * k), box(x + 6, y + h * (r + 1) + 3, w - 12, h - 6, 8, c.accent), (g.globalAlpha = 1);
      let rx = x + 20;
      row.forEach((v, i) => (say(String(v), rx, y + h * (r + 1) + 34, 25, k ? c.text : c.soft, k ? 600 : 400), (rx += widths[i])));
    });
    return r => [y + h * (r + 1.5)];
  };
  const Y = 190;
  const gap = 60;
  const w = (W - 80 - gap * 2) / 3;
  const who = now >= 0 ? ORDERS[now][1] : -1;
  const left = table(40, Y, w, 'clientes', ['id', 'nome'], [70, 100], CLIENTS, row => (row[0] === who ? 1 : 0));
  const right = table(40 + w + gap, Y, w, 'encomendas', ['id', 'cliente', 'total'], [78, 104, 60], ORDERS, (_, r) => (r === now ? 1 : 0));
  if (now >= 0) {
    const [[y0], [y1]] = [left(CLIENTS.findIndex(x => x[0] === who)), right(now)];
    const k = ease(((at - 1.2) % 1.1) / 0.35);
    g.strokeStyle = c.accent;
    g.lineWidth = 4;
    g.beginPath();
    const [x0, x1] = [40 + w - 4, 40 + w + gap + 4];
    g.moveTo(x1, y1);
    for (let i = 1; i <= 20; i++) {
      const s = (i / 20) * k;
      g.lineTo(mix(x1, x0, s), mix(y1, y0, ease(s)));
    }
    g.stroke();
  }
  const sums = new Map();
  ORDERS.slice(0, n).forEach(([, id, v]) => sums.set(id, (sums.get(id) ?? 0) + v));
  table(40 + (w + gap) * 2, Y, w, 'resultado', ['nome', 'soma'], [110, 80], [...sums].map(([id, v]) => [CLIENTS.find(x => x[0] === id)[1], v]), row => (now >= 0 && CLIENTS.find(x => x[0] === who)?.[1] === row[0] ? 1 : 0));
};

// A page asked for and brought: each message on its way between the three that talk.
const PLACES = ['Browser', 'DNS', 'Servidor'];
const TALK = [[0, 1, 'Onde fica lusora.pt?'], [1, 0, 'O endereço é este'], [0, 2, 'SYN'], [2, 0, 'SYN, ACK'], [0, 2, 'ACK'], [0, 2, 'GET / (cifrado)'], [2, 0, '200 OK e a página']];
const net = (g, t, c, { W, H, say, box }) => {
  const X = [150, W * 0.42, W - 150];
  const each = 1.15;
  const at = t % (TALK.length * each + 3);
  const [top, foot] = [104, H - 30];
  PLACES.forEach((name, i) => {
    box(X[i] - 96, 34, 192, 58, 12, c.raised, c.edge);
    say(name, X[i], 73, 27, c.text, 600, 'center');
    g.strokeStyle = c.line;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(X[i], top);
    g.lineTo(X[i], foot);
    g.stroke();
  });
  const step = (foot - top - 40) / TALK.length;
  TALK.forEach(([a, b, text], i) => {
    const k = ease((at - i * each) / 0.8);
    if (k <= 0) return;
    const [y0, y1] = [top + 36 + i * step, top + 36 + (i + 0.42) * step];
    const [x, y] = [mix(X[a], X[b], k), mix(y0, y1, k)];
    const last = i === TALK.length - 1;
    g.strokeStyle = last ? c.good : c.accent;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(X[a], y0);
    g.lineTo(x, y);
    g.stroke();
    g.fillStyle = last ? c.good : k < 1 ? c.warm : c.accent;
    g.beginPath();
    g.arc(x, y, k < 1 ? 11 : 7, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = k;
    // (The label clear of the line in the middle, on the side with room.)
    say(text, (a === 1 || b === 1 ? (X[0] + X[1]) / 2 : (X[1] + X[2]) / 2), Math.min(y0, y1) - 2, 23, last ? c.good : c.text, 400, 'center');
    g.globalAlpha = 1;
  });
};

// One processor and four programs: who runs in each slice of time.
const PROGRAMS = [['Browser', 5], ['Editor', 3], ['Música', 4], ['Cópia', 6]];
const ORDER = (() => {
  const left = PROGRAMS.map(([, n]) => n);
  const list = [];
  while (left.some(n => n > 0)) left.forEach((n, i) => n > 0 && (list.push(i), (left[i] -= 1)));
  return list;
})();
const cpu = (g, t, c, { W, H, say, box }) => {
  const slice = 0.5;
  const at = t % (ORDER.length * slice + 2.4);
  const now = at / slice;
  const [x0, x1] = [210, W - 40];
  const sw = (x1 - x0) / ORDER.length;
  const rh = (H - 150) / PROGRAMS.length;
  say('A correr:', 40, 62, 28, c.soft);
  const running = now < ORDER.length ? ORDER[Math.floor(now)] : -1;
  say(running < 0 ? 'nada, acabaram todos' : PROGRAMS[running][0], 180, 62, 28, running < 0 ? c.good : c.warm, 600);
  PROGRAMS.forEach(([name], r) => {
    const y = 104 + r * rh;
    say(name, 40, y + rh / 2 + 6, 27, r === running ? c.text : c.soft, r === running ? 600 : 400);
    box(x0, y + 8, x1 - x0, rh - 28, 8, c.sunk);
    ORDER.forEach((p, i) => {
      if (p !== r || i >= now) return;
      const k = Math.min(1, now - i);
      box(x0 + i * sw + 2, y + 8, Math.max(1, (sw - 4) * k), rh - 28, 5, i === Math.floor(now) ? c.warm : c.accent);
    });
  });
  const x = x0 + Math.min(now, ORDER.length) * sw;
  g.strokeStyle = c.text;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x, 98);
  g.lineTo(x, H - 50);
  g.stroke();
  say('tempo', x1, H - 18, 23, c.soft, 400, 'right');
};

export const DEMOS = { tree, board, tables, net, cpu, taylor, linear, galton, newton, chaos, automaton, calls, adder, learn, compiler, render, parallel };
