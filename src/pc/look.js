// What the computer looks like at rest: measures, wallpapers and what stands on its desktop. Shared by the live
// desktop (HoloDesktop) and by the still picture of it on the room's monitor (holo/pcscreen.js), so that nothing
// moves when one takes the other's place.
export const TASKBAR = 48;
export const CELL = 44; // a button on the taskbar
export const GAP = 4;
export const SEARCH = 190; // the search box on it
export const TRAY = { pad: 6, clock: 86, signs: 70, sign: 17 };
export const ICON = { left: 12, top: 12, wide: 92, high: 96, gap: 4, size: 46, down: 9 };

export const WALLPAPERS = [
  { id: 'ondas', name: 'Ondas', src: '/pc/ondas.webp' },
  { id: 'nevoa', name: 'Névoa', src: '/pc/nevoa.webp' },
  { id: 'cidade', name: 'Vista da varanda', src: '/pc/cidade.webp' }
];
export const PINNED = ['explorer', 'browser', 'code', 'terminal', 'mail', 'photos'];
// [what it opens, icon, name]
export const ON_DESKTOP = [
  ['explorer:pc', 'pc', 'Este PC'],
  ['explorer:projetos', 'projects', 'Projetos'],
  ['explorer:lusora', 'folder', 'Lusora'],
  ['resume', 'resume', 'Currículo'],
  ['file:leia-me', 'text', 'LEIA-ME.txt'],
  ['explorer:reciclagem', 'bin', 'Reciclagem']
];

const KEY = 'aleluia-pc-2';
const listeners = new Set();
let look = { wallpaper: 'ondas', theme: 'escuro' };
try {
  look = { ...look, ...JSON.parse(localStorage.getItem(KEY)) };
} catch {
  // (No storage: as it comes.)
}
export const getLook = () => look;
export const setLook = patch => {
  look = { ...look, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // (It lasts as long as the page.)
  }
  listeners.forEach(fn => fn(look));
};
export const onLook = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const wallpaperOf = id => WALLPAPERS.find(w => w.id === id) ?? WALLPAPERS[0];

const pictures = new Map();
/** A picture, loaded once: a promise of it, or of null if it can't be had. */
export const picture = src => {
  if (!pictures.has(src))
    pictures.set(
      src,
      new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = src;
      })
    );
  return pictures.get(src);
};
