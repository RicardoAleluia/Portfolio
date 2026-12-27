import * as THREE from 'three';
import { block, seeded, turned } from './kit';
import { lang, onLang } from '../i18n';

// The wall above the computer: three felt boards, one to each panel, with the drawings this portfolio was
// made from. The drawings are taken from the models themselves (plan, elevation, exploded arm), the map
// from the real streets, the photographs from the site. Metres; origin on the wall, at the boards' middle.
const HIGH = 1.06;
const FELT = 0.012;

// Where each picture is: a file of its own, or its place in a shared one [file, x, y, w, h] (of the whole).
const own = file => [file, 0, 0, 1, 1];
const photo = (x, y, w, h) => ['fotos', x / 2048, y / 2048, w / 2048, h / 2048];
const note = i => ['notas', (i % 3) / 3, Math.floor(i / 3) / 2, 1 / 3, 1 / 2];
// [board, name, width, height, x, y (mm, from the middle of its board), picture, how it is held]
const SHEETS = [
  [0, 'Planta do escritório', 841, 594, -168, 168, own('planta'), 'corners'],
  [0, 'Mapa da vista', 297, 420, 440, 255, own('mapa')],
  [0, 'Alçado da parede do fundo', 420, 297, -378, -317, own('alcado')],
  [0, 'Foto: da varanda, à noite', 300, 200, 22, -268, photo(0, 1200, 1020, 680), 'photo'],
  [0, 'Foto: a Lua pelo telescópio', 297, 200, 440, -95, photo(1020, 1200, 1010, 680), 'photo'],
  [0, 'Nota', 76, 76, 380, -290, note(0), 'note'],
  [0, 'Nota', 76, 76, 494, -290, note(1), 'note'],
  [1, 'Foto: a secretária', 210, 150, -548, 390, photo(0, 0, 840, 600), 'photo'],
  [1, 'Foto: a rua pelo telescópio', 210, 150, -548, 210, photo(840, 0, 840, 600), 'photo'],
  [1, 'Axonometria do escritório', 841, 594, 0, 168, own('axonometria'), 'corners'],
  [1, 'Foto: o escritório', 210, 150, 548, 390, photo(0, 600, 840, 600), 'photo'],
  [1, 'Foto: os braços a montar', 210, 150, 548, 210, photo(840, 600, 840, 600), 'photo'],
  [1, 'Arquitetura do site', 420, 297, -230, -317, own('arquitetura')],
  [1, 'Esboço dos ecrãs', 420, 297, 230, -317, own('ecras')],
  [1, 'Nota', 76, 76, -548, 40, note(2), 'note'],
  [1, 'Nota', 76, 76, 548, 40, note(3), 'note'],
  [2, 'Telescópio', 297, 420, -486, 255, own('telescopio')],
  [2, 'Braço, de lado', 297, 420, -149, 255, own('braco')],
  [2, 'Robô-guia', 420, 297, -424, -144, own('robo')],
  [2, 'Marca Lusora', 148, 210, -75, -100, own('lusora')],
  [2, 'Braço: vista explodida', 594, 841, 337, 44, own('explodida'), 'corners'],
  [2, 'Nota', 76, 76, -500, -380, note(4), 'note'],
  [2, 'Nota', 76, 76, -386, -380, note(5), 'note']
];

/** step: from one board's middle to the next (the wall's panels); y: how high the middle hangs. */
export function buildPinboard(kit, { step, y }) {
  const { mats, std, basic, tex } = kit;
  const WIDE = step - 0.06;
  const root = new THREE.Group();
  const still = new THREE.Group();
  root.add(still);
  const put = (geometry, material, x, py, z, parent = still) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, py, z);
    parent.add(mesh);
    return mesh;
  };
  const rand = seeded(61);
  const loader = new THREE.TextureLoader();
  const papers = {};
  const paper = file => {
    if (papers[file]) return papers[file];
    // (The drawings are written on: each language has its own.)
    const source = () => `/textures/board/${lang() === 'pt' ? '' : 'en/'}${file}.webp`;
    const map = tex(loader.load(source()));
    onLang(() => {
      const wanted = source();
      new THREE.ImageLoader().load(wanted, image => {
        if (wanted !== source()) return;
        map.image = image;
        map.needsUpdate = true;
      });
    });
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 16;
    const gloss = file === 'fotos';
    papers[file] = std({ map, color: '#c2c1be', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.05, vertexColors: true, metalness: 0, roughness: gloss ? 0.34 : 0.92 });
    return papers[file];
  };

  // A sheet hanging from its pins: flat where it is held, standing off the felt a little where it isn't.
  const sheet = (w, h, [, u0, v0, uw, vh], held) => {
    const [nx, ny] = [28, 28];
    const geometry = new THREE.PlaneGeometry(w, h, nx, ny);
    const { position, uv } = geometry.attributes;
    const colour = new Float32Array(position.count * 3);
    const [curlA, curlB, belly] = [0.4 + rand() * 0.8, 0.4 + rand() * 0.8, 0.5 + rand() * 0.6];
    for (let i = 0; i < position.count; i++) {
      const [u, v] = [uv.getX(i), uv.getY(i)]; // (v: 1 at the top)
      const corner = (cu, cv, reach) => Math.max(0, 1 - Math.hypot((u - cu) * w, (v - cv) * h) / reach) ** 2;
      let z = 0.0012;
      if (held === 'corners') z += belly * 0.0045 * (Math.sin(Math.PI * u) * 0.7 + Math.sin(Math.PI * v) * 0.6);
      else if (held === 'note') z += 0.011 * belly * (1 - v) ** 2.2;
      else {
        const reach = Math.min(w, h) * 0.75;
        z += (held === 'photo' ? 0.006 : 0.016) * (curlA * corner(0, 0, reach) + curlB * corner(1, 0, reach)) + 0.003 * belly * (1 - v) * Math.sin(Math.PI * u);
      }
      position.setZ(i, z);
      uv.setXY(i, u0 + u * uw, 1 - v0 - (1 - v) * vh);
    }
    geometry.computeVertexNormals();
    position.needsUpdate = true;
    colour.fill(1);
    geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    return geometry;
  };

  const pin = turned([[0, 0], [0.0052, 0], [0.0056, 0.0008], [0.0052, 0.0018], [0.0031, 0.0026], [0.0026, 0.0055], [0.0029, 0.0084], [0.0047, 0.0098], [0.005, 0.0106], [0.0046, 0.0114], [0, 0.0118]], 28).rotateX(Math.PI / 2);
  const shade = tex((() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const s = g.createRadialGradient(32, 32, 3, 32, 32, 31);
    s.addColorStop(0, 'rgba(0,0,0,0.75)');
    s.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })());
  const cast = basic({ map: shade, transparent: true, depthWrite: false });

  const lamp = basic({ color: '#ffe2bd', toneMapped: false });
  const felts = [];
  const sheets = [];
  const spots = new THREE.PlaneGeometry(0.018, 0.024);
  [0, 1, 2].forEach(b => {
    const x = (b - 1) * step;
    const mine = SHEETS.filter(s => s[0] === b);
    // The felt, with what the sheets keep the lamp off drawn into it.
    const [cw, ch] = [1024, Math.round((1024 * HIGH) / WIDE)];
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const g = canvas.getContext('2d');
    const k = cw / (WIDE * 1000);
    // (left: of a sheet that has been cut, by its number, the outlines of what still hangs there: [[[x, y], …], …], in metres.)
    const paint = left => {
      const light = g.createLinearGradient(0, 0, 0, ch);
      light.addColorStop(0, '#5d6066');
      light.addColorStop(0.35, '#45484e');
      light.addColorStop(1, '#33363b');
      g.fillStyle = light;
      g.fillRect(0, 0, cw, ch);
      mine.forEach(([, , w, h, sx, sy, , held], i) => {
        const shapes = left.get(i) ?? [[[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => [x + (sx + (u * w) / 2) / 1000, y + (sy + (v * h) / 2) / 1000])];
        [[held === 'corners' ? 16 : 12, 9, 0.75], [5, 3, 0.7]].forEach(([blur, down, dark]) => {
          g.shadowColor = `rgba(0,0,0,${dark})`;
          g.shadowBlur = blur;
          g.shadowOffsetY = down * k + ch * 4;
          g.fillStyle = '#000';
          g.beginPath();
          shapes.forEach(shape => shape.forEach(([u, v], j) => g[j ? 'lineTo' : 'moveTo'](cw / 2 + (u - x) * 1000 * k, ch / 2 - (v - y) * 1000 * k - ch * 4)));
          g.fill();
        });
      });
      g.shadowColor = 'transparent';
    };
    const torn = new Map();
    paint(torn);
    const map = tex(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    // (Its weave in metres, the picture over the whole board.)
    map.repeat.set(1 / WIDE, 1 / HIGH);
    map.offset.set(0.5, 0.5);
    const felt = std({ map, normalMap: mats.weave.normalMap, normalScale: new THREE.Vector2(0.45, 0.45), emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16, metalness: 0, roughness: 1 });
    felts.push(felt);
    const face = new THREE.PlaneGeometry(WIDE, HIGH);
    const { position, uv } = face.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getY(i));
    put(face, felt, x, y, FELT, root);
    // A thin aluminium frame, and over it the lamp: a slim profile with its strip turned down to the papers.
    put(block(WIDE, HIGH, 0.008, 0.001), mats.dark, x, y, 0.005);
    [-1, 1].forEach(s => put(block(0.009, HIGH + 0.018, 0.02, 0.0015), mats.alu, x + s * (WIDE / 2 + 0.0045), y, 0.01));
    [-1, 1].forEach(s => put(block(WIDE, 0.009, 0.02, 0.0015), mats.alu, x, y + s * (HIGH / 2 + 0.0045), 0.01));
    const over = y + HIGH / 2 + 0.05;
    [-0.42, 0.42].forEach(s => put(block(0.02, 0.012, 0.09, 0.002), mats.alu, x + s, over, 0.045));
    put(block(WIDE, 0.016, 0.026, 0.003), mats.alu, x, over, 0.098);
    put(block(WIDE - 0.02, 0.002, 0.012, 0.0005), lamp, x, over - 0.0088, 0.096, root);

    mine.forEach(([, name, w, h, sx, sy, picture, held], i) => {
      const [mw, mh] = [w / 1000, h / 1000];
      const mesh = put(sheet(mw, mh, picture, held), paper(picture[0]), x + sx / 1000, y + sy / 1000, FELT + 0.0004, root);
      // (Straight, but put up by hand.)
      mesh.rotation.z = held === 'note' ? (rand() - 0.5) * 0.09 : held === 'photo' ? (rand() - 0.5) * 0.02 : 0;
      const shade = shapes => {
        if (shapes) torn.set(i, shapes);
        else torn.delete(i);
        paint(torn);
        map.needsUpdate = true;
      };
      sheets.push({ name, mesh, shade, spots: [], order: b * 100 + i, centre: [mesh.position.x, mesh.position.y, FELT], width: mw, height: mh });
      const at = held === 'note' ? [] : held === 'photo' ? [[0, 1]] : held === 'corners' ? [[-1, 1], [1, 1], [-1, -1], [1, -1]] : [[-1, 1], [1, 1]];
      const inset = held === 'photo' ? 0.007 : 0.012;
      // (Where it is held, from its middle; a note: by its gummed edge.)
      sheets.at(-1).pins = at.length ? at.map(([px, py]) => [px * (mw / 2 - inset), py * (mh / 2 - inset)]) : [[0, mh / 2 - 0.006]];
      at.forEach(([px, py]) => {
        const [ax, ay] = [mesh.position.x + px * (mw / 2 - inset), mesh.position.y + py * (mh / 2 - inset)];
        put(pin, mats.chrome, ax, ay, FELT + 0.0022);
        const s = put(spots, cast, ax, ay - 0.006, FELT + 0.0034, root);
        s.renderOrder = 1;
        sheets.at(-1).spots.push(s);
      });
    });
  });
  // Easier to aim at than its sheets and pins.
  const aim = put(new THREE.BoxGeometry(step * 2 + WIDE, HIGH, 0.03), mats.black, 0, y, 0.03, root);
  aim.visible = false;

  return {
    root,
    still,
    aim,
    // All of them: { mesh, pins, shade(shapes): what of it still keeps the light off the felt (null: all) }.
    papers: [...sheets],
    sheets: sheets.filter(s => s.name !== 'Nota'),
    frame: { centre: [0, y, FELT], width: step * 2 + WIDE, height: HIGH },
    // ceiling: how lit the room is; its own lamp stays on.
    update(ceiling) {
      Object.values(papers).forEach(m => (m.emissiveIntensity = 0.22 - 0.18 * ceiling));
      felts.forEach(m => (m.emissiveIntensity = 0.3 - 0.14 * ceiling));
    }
  };
}
