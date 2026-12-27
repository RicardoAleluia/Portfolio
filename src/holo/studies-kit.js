// What the animations of the desk's left screen share (studies.js, studies-maths.js, studies-machines.js).
export const ease = x => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x));
export const mix = (a, b, k) => a + (b - a) * k;
export const comma = (x, digits) => x.toFixed(digits).replace('.', ',').replace('-', '−');

export const path = (g, points, colour, width) => {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
export const dot = (g, x, y, r, fill, edge) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  if (fill) (g.fillStyle = fill), g.fill();
  if (edge) (g.strokeStyle = edge), (g.lineWidth = 2.5), g.stroke();
};
export const arrow = (g, a, b, colour, width, head = 16) => {
  const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  path(g, [a, [b[0] - Math.cos(turn) * head * 0.7, b[1] - Math.sin(turn) * head * 0.7]], colour, width);
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(...b);
  [0.42, -0.42].forEach(s => g.lineTo(b[0] - Math.cos(turn + s) * head, b[1] - Math.sin(turn + s) * head));
  g.fill();
};
// The same numbers every time (0..1).
export const dice = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
