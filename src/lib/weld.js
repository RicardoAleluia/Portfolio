import * as THREE from 'three';

// What spares the card and the memory without changing a single pixel: a shape's corners told once each instead of
// three to every triangle, and nothing kept by the page of what the card already has. For the weaker machines.

const words = array => new Uint32Array(array.buffer, array.byteOffset, array.byteLength >> 2);

/** Gives a shape made of loose triangles an index, joining the corners that are the same to the last bit. (What is told once for each instance stays as it is.) */
export function weld(geometry) {
  const attributes = Object.entries(geometry.attributes).filter(([, a]) => !a.isInstancedBufferAttribute);
  const count = geometry.attributes.position?.count ?? 0;
  if (geometry.index || count < 12 || Object.keys(geometry.morphAttributes).length) return geometry;
  if (attributes.some(([, a]) => a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.count !== count)) return geometry;
  const all = attributes.map(([, a]) => words(a.array));
  const each = attributes.map(([, a]) => a.itemSize);
  const kinds = all.length;
  let size = 64;
  while (size < count * 1.6) size *= 2;
  const table = new Int32Array(size).fill(-1);
  const index = new Uint32Array(count);
  const first = new Uint32Array(count); // (where each corner that is kept came from)
  let kept = 0;
  for (let i = 0; i < count; i++) {
    let h = 2166136261;
    for (let s = 0; s < kinds; s++) {
      const w = all[s];
      const n = each[s];
      for (let k = i * n, end = k + n; k < end; k++) h = Math.imul(h ^ w[k], 16777619) ^ (h >>> 15);
    }
    let slot = (h ^ (h >>> 13)) & (size - 1);
    let at = table[slot];
    while (at >= 0) {
      const from = first[at];
      let same = true;
      for (let s = 0; same && s < kinds; s++) {
        const w = all[s];
        const n = each[s];
        for (let k = 0; same && k < n; k++) same = w[from * n + k] === w[i * n + k];
      }
      if (same) break;
      slot = (slot + 1) & (size - 1);
      at = table[slot];
    }
    if (at < 0) {
      at = kept++;
      first[at] = i;
      table[slot] = at;
    }
    index[i] = at;
  }
  if (kept > count * 0.9) return geometry;
  attributes.forEach(([name, a]) => {
    const n = a.itemSize;
    const array = new Float32Array(kept * n);
    for (let i = 0; i < kept; i++) for (let k = 0, from = first[i] * n; k < n; k++) array[i * n + k] = a.array[from + k];
    geometry.setAttribute(name, new THREE.BufferAttribute(array, n, a.normalized));
  });
  geometry.setIndex(new THREE.BufferAttribute(kept < 65535 ? Uint16Array.from(index) : index, 1));
  return geometry;
}

/** What nobody will read again on the page's side goes, once the card has it. (Whatever is drawn has to have been measured before: computeBoundingSphere.) */
export function handOver(geometry) {
  const gone = function () {
    this.array = null;
  };
  [...Object.values(geometry.attributes), geometry.index].forEach(a => a && !a.isInterleavedBufferAttribute && a.onUpload(gone));
}
