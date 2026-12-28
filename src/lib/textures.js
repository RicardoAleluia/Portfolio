import * as THREE from 'three';
import { isHigh, isLow } from './tier';

// How the weaker machines take in the photographs (imported before anything is built; a good computer is left alone).

// On a phone each file has a smaller copy (public/textures/small, made by tools/build-small.py): less to fetch, to
// unpack and to keep, all at once. The leaves are cut out by the pixel, and what is small already has none.
const SMALLER = /^\/textures\/(?!small\/|moon\/small|city\/(?:leaves|around))(.+)\.(?:jpg|webp)$/;
if (isLow) THREE.DefaultLoadingManager.setURLModifier(url => url.replace(SMALLER, '/textures/small/$1.webp'));

// The same file asked for twice goes to the card once: every texture made of it shares the one picture. (three gives
// each its own, and sends it again; how it is laid and read stays each one's own.)
if (!isHigh) {
  const first = new Map();
  const load = THREE.TextureLoader.prototype.load;
  THREE.TextureLoader.prototype.load = function (url, done, progress, failed) {
    const name = `${this.path ?? ''}${url}`;
    const known = first.get(name);
    if (known) {
      const texture = new THREE.Texture();
      texture.source = known.texture.source;
      // (Its version alone: `needsUpdate` would have the shared picture sent over again.)
      const ready = () => (texture.version++, done?.(texture));
      known.ready ? queueMicrotask(ready) : known.waiting.push([ready, failed]);
      return texture;
    }
    const it = { ready: false, waiting: [] };
    first.set(name, it);
    const over = () => it.waiting.splice(0);
    it.texture = load.call(
      this,
      url,
      texture => {
        it.ready = true;
        done?.(texture);
        over().forEach(([ready]) => ready());
      },
      progress,
      error => {
        first.delete(name);
        failed?.(error);
        over().forEach(([, fail]) => fail?.(error));
      }
    );
    return it.texture;
  };
}
