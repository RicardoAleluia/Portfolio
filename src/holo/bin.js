import * as THREE from 'three';
import { block, canvasTexture, disc, ringOf, seeded, turned } from './kit';

// The waste bin beside the desk: brushed steel, dark inside, with a rolled rim, and in it the drafts that did not make it
// into the portfolio. A click crumples one more and throws it in.
const [HIGH, WIDE, FOOT] = [0.34, 0.148, 0.118];
const MANY = 9;
const A4 = [0.21, 0.297];
const PAGES = 3; // (drafts drawn on the one picture, side by side, and after them the blank back of a sheet)

// A sheet of paper, screwed up: flat to begin with, it is folded over again and again along a plane just inside
// whatever still sticks out, until all of it fits in a ball `size` across the middle. Folding only ever turns a part
// of it over, so the paper is never stretched and each crease is where it would be.
const crumple = (seed, size, page) => {
  const rand = seeded(seed);
  const [n, far, v] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  // (Each piece: its corners, [place, u, v], and which side of it is the drawn one.)
  let pieces = [];
  const N = 5;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      pieces.push({ side: 1, at: [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => [new THREE.Vector3((x / N - 0.5) * A4[0], (y / N - 0.5) * A4[1], 0), x / N, y / N]) });
  // (First a few loose bends right across it, so that it does not start as a flat packet.)
  const bend = (p, k) => p.set(p.x, p.y, 0.03 * Math.sin(p.x * 21 + k) + 0.034 * Math.sin(p.y * 17 + k * 2) + 0.02 * Math.sin((p.x + p.y) * 26 + k * 3));
  pieces.forEach(({ at }) => at.forEach(([p]) => bend(p, seed)));
  for (let fold = 0; fold < 46; fold++) {
    let most = 0;
    pieces.forEach(({ at }) => at.forEach(([p]) => p.lengthSq() > most && ((most = p.lengthSq()), far.copy(p))));
    if (Math.sqrt(most) < size * 1.12) break;
    n.copy(far).normalize().add(v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.7)).normalize();
    const d = size * (0.72 + rand() * 0.3);
    const next = [];
    pieces.forEach(piece => {
      const away = piece.at.map(([p]) => p.dot(n) - d);
      if (away.every(a => a <= 1e-6)) return next.push(piece);
      const [inside, outside] = [[], []];
      piece.at.forEach((corner, i) => {
        const k = (i + 1) % piece.at.length;
        (away[i] <= 0 ? inside : outside).push([corner[0].clone(), corner[1], corner[2]]);
        if (away[i] <= 0 === away[k] <= 0) return;
        const t = away[i] / (away[i] - away[k]);
        const to = piece.at[k];
        const cut = () => [corner[0].clone().lerp(to[0], t), corner[1] + (to[1] - corner[1]) * t, corner[2] + (to[2] - corner[2]) * t];
        inside.push(cut());
        outside.push(cut());
      });
      // (Turned over it is not quite flat on itself: a hand leaves air in it.)
      outside.forEach(([p]) => p.addScaledVector(n, -(1.86 + 0.1 * Math.sin(p.x * 60 + fold)) * Math.max(0, p.dot(n) - d)));
      if (inside.length > 2) next.push({ side: piece.side, at: inside });
      if (outside.length > 2) next.push({ side: piece.side, at: outside });
    });
    pieces = next;
  }
  const [position, normal, uv, colour] = [[], [], [], []];
  const [e, f] = [new THREE.Vector3(), new THREE.Vector3()];
  pieces.forEach(({ at }) => {
    for (let i = 1; i + 1 < at.length; i++) {
      const three = [at[0], at[i], at[i + 1]];
      e.subVectors(three[1][0], three[0][0]).cross(f.subVectors(three[2][0], three[0][0]));
      if (e.lengthSq() < 1e-14) continue;
      e.normalize();
      [1, -1].forEach(face =>
        (face > 0 ? three : [three[0], three[2], three[1]]).forEach(([p, u, w]) => {
          position.push(p.x + e.x * 0.00006 * face, p.y + e.y * 0.00006 * face, p.z + e.z * 0.00006 * face);
          normal.push(e.x * face, e.y * face, e.z * face);
          uv.push((Math.min(0.995, Math.max(0.005, face > 0 ? u : 1 - u)) + (face > 0 ? page : PAGES)) / (PAGES + 1), w);
          // (Little light gets into its folds.)
          const k = Math.min(1, p.length() / size);
          colour.push(...[1, 0.985, 0.95].map(c => c ** (2 - 2 * k) * (0.3 + 0.7 * k * k)));
        })
      );
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  return g;
};

// Three drafts of this portfolio, in pencil and red ink, and the back of the paper.
const drafts = (g, w, h) => {
  const rand = seeded(77);
  const page = w / (PAGES + 1);
  g.fillStyle = '#f3f1ea';
  g.fillRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  const pencil = (width = 2) => ((g.strokeStyle = `rgba(52,56,64,${0.62 + rand() * 0.25})`), (g.lineWidth = width));
  const red = () => ((g.strokeStyle = 'rgba(190,40,34,0.85)'), (g.lineWidth = 3.4));
  const path = points => {
    g.beginPath();
    points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + (rand() - 0.5) * 1.6, y + (rand() - 0.5) * 1.6));
    g.stroke();
  };
  const box = (x, y, bw, bh) => path([[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh], [x, y - 1]]);
  // (A line of handwriting: words of quick loops.)
  const hand = (x, y, long, size) => {
    const end = x + long;
    while (x < end) {
      const word = size * (1.6 + rand() * 3.4);
      g.beginPath();
      for (let t = 0; t <= word && x + t < end; t += 1.4) g[t ? 'lineTo' : 'moveTo'](x + t + Math.sin(t * 1.7) * size * 0.12, y - Math.abs(Math.sin((t * 2.6) / size)) * size * (Math.sin(t * 0.61 + x) > 0.72 ? 1 : 0.5));
      g.stroke();
      x += word + size * 0.6;
    }
  };
  for (let k = 0; k < PAGES; k++) {
    g.save();
    g.translate(k * page, 0);
    g.beginPath();
    g.rect(0, 0, page, h);
    g.clip();
    if (k !== 1) {
      g.strokeStyle = 'rgba(70,120,170,0.2)';
      g.lineWidth = 1;
      for (let i = 1; i * 15 < h; i++) path([[0, i * 15], [page, i * 15]]);
      for (let i = 1; i * 15 < page; i++) path([[i * 15, 0], [i * 15, h]]);
    }
    pencil(2.6);
    hand(26, 52, page * 0.6, 17);
    pencil();
    if (k === 0) {
      // The page, in boxes.
      box(26, 78, page - 52, 150);
      [0, 1, 2].forEach(i => box(26 + (i * (page - 52)) / 3 + 5, 250, (page - 52) / 3 - 12, 96));
      path([[34, 220], [page * 0.32, 128], [page * 0.5, 186], [page * 0.68, 112], [page - 34, 220]]);
      for (let i = 0; i < 9; i++) hand(28, 380 + i * 22, (page - 60) * (0.55 + rand() * 0.45), 9);
    } else if (k === 1) {
      // The office, in perspective.
      box(page * 0.32, 180, page * 0.36, 120);
      [[0, 80, 0.32, 180], [1, 80, 0.68, 180], [0, 440, 0.32, 300], [1, 440, 0.68, 300]].forEach(([x, y, u, q]) => path([[x * page, y], [u * page, q]]));
      [0.38, 0.47, 0.56].forEach(x => box(page * x, 226, page * 0.075, 26));
      path([[page * 0.36, 268], [page * 0.65, 268]]);
      for (let i = 0; i < 5; i++) hand(30, 470 + i * 21, (page - 70) * (0.5 + rand() * 0.5), 9);
    } else {
      // How it is put together: boxes and arrows.
      [[0.3, 100], [0.06, 210], [0.55, 210], [0.3, 330]].forEach(([x, y], i) => (box(page * x, y, page * 0.38, 56), hand(page * x + 12, y + 34, page * 0.28, 11 - (i % 2))));
      [[0.4, 156, 0.26, 208], [0.6, 156, 0.74, 208], [0.26, 268, 0.42, 328], [0.74, 268, 0.58, 328]].forEach(([x, y, u, q]) => path([[x * page, y], [u * page, q], [u * page - 8, q - 9], [u * page, q], [u * page + 9, q - 8]]));
      for (let i = 0; i < 6; i++) hand(28, 430 + i * 21, (page - 60) * (0.5 + rand() * 0.5), 9);
    }
    red();
    if (k === 1) (path([[24, 30], [page - 24, h - 40]]), path([[page - 30, 40], [30, h - 30]]));
    else (g.beginPath(), g.ellipse(page * 0.5, k ? 356 : 154, page * 0.3, 60, 0.08, 0, 6.5), g.stroke(), hand(page * 0.5, k ? 316 : 96, page * 0.4, 14));
    g.restore();
  }
  // (What shows through on the back, hardly.)
  g.globalAlpha = 0.07;
  g.save();
  g.translate(w, 0);
  g.scale(-1, 1);
  const k = g.canvas.width / w; // (it may be on a smaller sheet)
  g.drawImage(g.canvas, 0, 0, page * k, h * k, 0, 0, page, h);
  g.restore();
  g.globalAlpha = 1;
};

export const buildBin = kit => {
  const { mats, std, tex, surface } = kit;
  const root = new THREE.Group();
  const mesh = (parent, geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  // The wall of the bin, out and in, open at the top: rolled from one sheet of brushed steel, the grain round it.
  const at = y => FOOT + (WIDE - FOOT) * ((y - 0.006) / (HIGH - 0.006));
  const outer = turned([[FOOT - 0.012, 0.006], [FOOT - 0.002, 0.009], [FOOT, 0.018], [at(0.05), 0.05], [at(0.052) + 0.0016, 0.052], [at(0.06) + 0.0016, 0.06], [at(0.062), 0.062], [WIDE, HIGH]], 96);
  const inner = turned([[WIDE - 0.0022, HIGH], [at(0.03) - 0.0024, 0.03], [FOOT - 0.016, 0.0125], [0, 0.0125]], 96);
  const steel = std({ color: '#a9adb3', metalness: 1, roughness: 0.74, ...surface('brushed', 6, { normal: 0.5 }) });
  // (Powder-coated inside, and darker the deeper it goes.)
  const coat = std({ color: '#3a3d42', metalness: 0.2, roughness: 0.82, roughnessMap: mats.black.roughnessMap, vertexColors: true });
  {
    const p = inner.attributes.position;
    const shade = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) shade.fill(0.16 + 0.84 * (p.getY(i) / HIGH) ** 1.6, i * 3, i * 3 + 3);
    inner.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  }
  mesh(root, outer, steel, 0, 0, 0);
  mesh(root, inner, coat, 0, 0, 0);
  // Where the sheet closes on itself, at the back: a flat seam and its rivets.
  const lean = Math.atan2(WIDE - FOOT, HIGH - 0.018);
  const seam = mesh(root, block(0.016, HIGH - 0.09, 0.0014, 0.0005), steel, 0, 0.2, -at(0.2) - 0.0003);
  seam.rotation.x = -lean;
  [0.1, 0.2, 0.3].forEach(y => (mesh(root, disc(0.0032, 0.0016, 0.0007, 20).rotateX(-Math.PI / 2), mats.chrome, 0, y, -at(y) - 0.0009).rotation.x = -lean));
  mesh(root, ringOf(WIDE + 0.0032, WIDE - 0.0034, 0.0066, 0.003, 96), mats.chrome, 0, HIGH - 0.003, 0);
  mesh(root, disc(FOOT - 0.004, 0.008, 0.003, 64), mats.rubber, 0, 0, 0);
  // The sheets.
  const rand = seeded(77);
  const sheet = tex(canvasTexture(1760, 620, drafts));
  sheet.anisotropy = 8;
  const paper = std({ color: '#ffffff', map: sheet, metalness: 0, roughness: 0.93, vertexColors: true });
  const shapes = [[11, 0.044, 0], [29, 0.05, 1], [53, 0.046, 2], [71, 0.053, 0], [97, 0.045, 1]].map(how => crumple(...how));
  // Where each comes to rest, the bottom ones first.
  const balls = Array.from({ length: MANY }, (_, i) => {
    const size = 0.05;
    const turn = i * 2.4 + rand() * 0.5;
    const layer = Math.floor(i / 3);
    const y = 0.06 + layer * 0.066 + rand() * 0.012;
    const out = Math.max(0, at(y) - size - 0.008) * (i % 3 === 2 && layer === 2 ? 0.2 : 0.95);
    const ball = new THREE.Mesh(shapes[(i * 2) % shapes.length], paper);
    ball.castShadow = ball.receiveShadow = true;
    ball.rotation.set(rand() * 6, rand() * 6, rand() * 6);
    ball.position.set(Math.cos(turn) * out, y, Math.sin(turn) * out);
    ball.userData.live = true;
    root.add(ball);
    return { ball, rest: ball.position.clone(), turned: ball.rotation.clone() };
  });
  // (Some are in there from the start.)
  let inside = 5;
  balls.forEach(({ ball }, i) => (ball.visible = i < inside));
  let flight = null;
  const from = new THREE.Vector3();
  return {
    root,
    aim: root.children[0],
    balls: balls.map(b => b.ball),
    radius: WIDE + 0.01,
    // One more, thrown from `eye` (the world). False while another is in the air.
    toss(eye) {
      if (flight) return false;
      // (Full: it is emptied first.)
      if (inside >= MANY) {
        inside = 0;
        balls.forEach(({ ball }) => (ball.visible = false));
      }
      root.worldToLocal(from.copy(eye));
      from.y -= 0.32;
      from.multiplyScalar(0.84);
      flight = { ...balls[inside++], t: 0 };
      flight.ball.visible = true;
      return true;
    },
    // Says when one has landed.
    update(dt) {
      if (!flight) return false;
      const long = 0.62;
      flight.t = Math.min(1, flight.t + dt / long);
      const { ball, rest, turned: end, t } = flight;
      // Over the rim, then down into it.
      const over = Math.min(1, t / 0.78);
      const k = over < 1 ? 0 : (t - 0.78) / 0.22;
      const rim = HIGH + 0.05;
      ball.position.set(from.x + (rest.x - from.x) * over, from.y + (rim - from.y) * over + 0.42 * Math.sin(Math.PI * over), from.z + (rest.z - from.z) * over);
      ball.position.y += (rest.y - rim) * k * k;
      ball.rotation.set(end.x + (1 - t) * 9, end.y + (1 - t) * 4, end.z + (1 - t) * 6);
      if (t < 1) return false;
      flight = null;
      return true;
    }
  };
};
