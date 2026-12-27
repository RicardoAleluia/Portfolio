// A tree's file (public/city/trees) unpacked beside the page, so that nothing stands still meanwhile.
const unpack = file => {
  const [n, m, l, boughs] = new Uint32Array(file, 0, 4); // (the wood's thickest parts come first)
  let at = 16;
  const take = (Type, count) => {
    const a = new Type(file, at, count);
    at += Math.ceil((count * Type.BYTES_PER_ELEMENT) / 4) * 4;
    return a;
  };
  const [centre, out, normal, uv] = [take(Int16Array, n * 3), take(Int16Array, n * 3), take(Int8Array, n * 4), take(Float32Array, n * 2)];
  const open = take(Uint8Array, n * 2 + ((n * 2) % 4 ? 4 - ((n * 2) % 4) : 0));
  const [index, place, way, more] = [take(Uint32Array, m), take(Int16Array, l * 4), take(Int8Array, l * 8), take(Uint8Array, l * 4)];
  const [trunk, away, up] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3)];
  for (let i = 0; i < n * 3; i++) {
    trunk[i] = centre[i] / 16000;
    away[i] = out[i] / 32000;
    up[i] = normal[Math.floor(i / 3) * 4 + (i % 3)] / 127;
  }
  // A leaf: six points, folded a little along its rib and bent down at the tip.
  const [P, S, N, C, O] = [new Float32Array(l * 18), new Float32Array(l * 18), new Int8Array(l * 24), new Uint8Array(l * 24), new Uint8Array(l * 24)];
  const I = new Uint32Array(l * 12);
  for (let i = 0; i < l; i++) {
    const size = place[i * 4 + 3] / 10000;
    const o = [0, 1, 2].map(k => way[i * 8 + k] / 127);
    const f = [0, 1, 2].map(k => way[i * 8 + 4 + k] / 127);
    const w = [o[1] * f[2] - o[2] * f[1], o[2] * f[0] - o[0] * f[2], o[0] * f[1] - o[1] * f[0]];
    for (let v = 0; v < 6; v++) {
      const [a, b] = [(v % 3) - 1, Math.floor(v / 3)]; // across, and from stalk to tip
      const lift = 0.13 * Math.abs(a) - 0.16 * b + 0.02;
      for (let k = 0; k < 3; k++) {
        P[(i * 6 + v) * 3 + k] = place[i * 4 + k] / 16000;
        S[(i * 6 + v) * 3 + k] = (o[k] * b + w[k] * a * 0.5 + f[k] * lift) * size;
        N[(i * 6 + v) * 4 + k] = Math.round(f[k] * 127);
      }
      C.set([(a + 1) * 127, b * 255, more[i * 4 + 2], more[i * 4 + 3]], (i * 6 + v) * 4);
      O.set([more[i * 4], more[i * 4 + 1], 0, 0], (i * 6 + v) * 4);
    }
    I.set([0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4].map(v => v + i * 6), i * 12);
  }
  return { boughs, count: l, wood: { position: trunk, aOut: away, normal: up, aUv: uv.slice(), aOpen: open.slice(), index: index.slice() }, leaves: { position: P, aOut: S, normal: N, aLeaf: C, aOpen: O, index: I } };
};

self.onmessage = ({ data }) => {
  const tree = unpack(data.file);
  self.postMessage({ id: data.id, tree }, [tree.wood, tree.leaves].flatMap(part => Object.values(part).map(a => a.buffer)));
};
