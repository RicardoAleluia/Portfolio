import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { addMesh } from './materials';

/*
 * Showcase holograms. Each builder returns { group, top, update?(time) }:
 * the group is centred on its origin and `top` is its height above the origin (for the label).
 */

const texture = (width, height, draw) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
};

const random = seed => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

// Lines of "code": indented blocks of varying length.
const codeTexture = () =>
  texture(512, 512, (ctx, w, h) => {
    const rnd = random(7);
    let indent = 0;
    for (let y = 14; y < h; y += 22) {
      if (rnd() < 0.12) continue;
      indent = Math.max(0, Math.min(4, indent + (rnd() < 0.3 ? 1 : rnd() < 0.3 ? -1 : 0)));
      let x = 20 + indent * 28;
      const words = 1 + Math.floor(rnd() * 4);
      for (let i = 0; i < words && x < w - 30; i++) {
        const len = 24 + rnd() * 90;
        ctx.fillStyle = `rgba(255,255,255,${(0.35 + rnd() * 0.6).toFixed(2)})`;
        ctx.fillRect(x, y, len, 8);
        x += len + 12;
      }
    }
  });

// A small app UI: header, cards and a button.
const appTexture = () =>
  texture(256, 512, (ctx, w) => {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(24, 40, 120, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(24, 64, 180, 8);
    for (let i = 0; i < 4; i++) {
      const y = 100 + i * 92;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, y, w - 48, 76);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(40, y + 16, 44, 44);
      ctx.fillRect(100, y + 20, 90, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(100, y + 40, 110, 8);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(24, 470, w - 48, 30);
  });

function computer(mats) {
  const group = new THREE.Group();
  const map = codeTexture();
  const scroll = new THREE.Vector2();
  addMesh(group, new RoundedBoxGeometry(0.32, 0.2, 0.016, 3, 0.01), mats.body, [0, 0.06, 0], mats.line);
  addMesh(group, new THREE.PlaneGeometry(0.29, 0.17), mats.screen(map, scroll), [0, 0.06, 0.0095]);
  addMesh(group, new THREE.CylinderGeometry(0.01, 0.014, 0.06, 12), mats.body, [0, -0.065, -0.01]);
  addMesh(group, new RoundedBoxGeometry(0.12, 0.008, 0.06, 2, 0.003), mats.body, [0, -0.098, -0.01], mats.line);
  const keyboard = addMesh(group, new RoundedBoxGeometry(0.26, 0.01, 0.08, 2, 0.004), mats.body, [0, -0.1, 0.08], mats.line);
  const keys = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.PlaneGeometry(0.23, 0.06, 13, 4)), mats.line);
  keys.rotation.x = -Math.PI / 2;
  keys.position.y = 0.006;
  keyboard.add(keys);
  return { group, top: 0.17, update: time => scroll.set(0, (time * 0.04) % 1) };
}

function phone(mats) {
  const group = new THREE.Group();
  const scroll = new THREE.Vector2();
  addMesh(group, new RoundedBoxGeometry(0.11, 0.21, 0.012, 3, 0.014), mats.body, [0, 0, 0], mats.line);
  addMesh(group, new THREE.PlaneGeometry(0.096, 0.19), mats.screen(appTexture(), scroll), [0, 0, 0.0065]);
  addMesh(group, new THREE.CapsuleGeometry(0.004, 0.02, 3, 8), mats.glow, [0, 0.088, 0.008]).rotation.z = Math.PI / 2;
  return { group, top: 0.11, update: time => scroll.set(0, Math.sin(time * 0.4) * 0.08) };
}

function globe(mats) {
  const group = new THREE.Group();
  const sphere = new THREE.Group();
  group.add(sphere);
  addMesh(sphere, new THREE.SphereGeometry(0.12, 32, 20), mats.shell(0.02, 0.9));
  sphere.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.125, 2)), mats.line));
  const ring = addMesh(group, new THREE.TorusGeometry(0.18, 0.003, 6, 96), mats.glow);
  ring.rotation.x = 1.25;
  const satellite = addMesh(group, new THREE.SphereGeometry(0.012, 12, 10), mats.glow);
  return {
    group,
    top: 0.18,
    update: time => {
      sphere.rotation.y = time * 0.4;
      const a = time * 1.2;
      satellite.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18 * Math.cos(1.25), Math.sin(a) * 0.18 * Math.sin(1.25));
    }
  };
}

function code(mats) {
  const group = new THREE.Group();
  const material = mats.solid;
  const bar = (length, x, y, angle) => {
    const mesh = addMesh(group, new RoundedBoxGeometry(length, 0.024, 0.024, 2, 0.008), material, [x, y, 0], mats.line);
    mesh.rotation.z = angle;
  };
  bar(0.1, -0.119, 0.028, 0.6);
  bar(0.1, -0.119, -0.028, -0.6);
  bar(0.1, 0.119, 0.028, -0.6);
  bar(0.1, 0.119, -0.028, 0.6);
  bar(0.17, 0, 0, 1.15);
  return { group, top: 0.09 };
}

function cap(mats) {
  const group = new THREE.Group();
  const board = addMesh(group, new THREE.BoxGeometry(0.27, 0.014, 0.27), mats.body, [0, 0.045, 0], mats.line);
  board.rotation.y = Math.PI / 4;
  addMesh(group, new THREE.CylinderGeometry(0.085, 0.1, 0.075, 32), mats.body, [0, 0, 0], mats.line);
  addMesh(group, new THREE.SphereGeometry(0.013, 12, 10), mats.glow, [0, 0.055, 0]);
  const tassel = new THREE.Group();
  tassel.position.set(0, 0.055, 0);
  group.add(tassel);
  addMesh(tassel, new THREE.CylinderGeometry(0.003, 0.003, 0.13, 6), mats.glow, [0.065, 0, 0]).rotation.z = Math.PI / 2;
  addMesh(tassel, new THREE.CylinderGeometry(0.003, 0.003, 0.08, 6), mats.glow, [0.13, -0.04, 0]);
  addMesh(tassel, new THREE.ConeGeometry(0.012, 0.035, 12), mats.glow, [0.13, -0.09, 0]);
  return { group, top: 0.07, update: time => (tassel.rotation.y = Math.sin(time * 0.8) * 0.5) };
}

function diploma(mats) {
  const group = new THREE.Group();
  addMesh(group, new THREE.CylinderGeometry(0.032, 0.032, 0.26, 24), mats.body, [0, 0, 0], mats.line).rotation.z = Math.PI / 2;
  addMesh(group, new THREE.TorusGeometry(0.036, 0.006, 8, 32), mats.glow).rotation.y = Math.PI / 2;
  addMesh(group, new THREE.CylinderGeometry(0.026, 0.026, 0.006, 24), mats.glow, [0, -0.045, 0.035]).rotation.x = Math.PI / 2;
  [-1, 1].forEach(side => {
    const tail = addMesh(group, new THREE.BoxGeometry(0.012, 0.05, 0.002), mats.glow, [side * 0.012, -0.085, 0.035]);
    tail.rotation.z = side * 0.25;
  });
  return { group, top: 0.05 };
}

// The real brand mark (an image) as a volumetric hologram: the symbol is stacked in thin layers
// so it has depth, the wordmark floats underneath. Colours stay the brand's own.
function brandMark(mats, item) {
  const group = new THREE.Group();
  const symbol = new THREE.Group();
  group.add(symbol);
  const loader = new THREE.TextureLoader();
  const markTexture = loader.load(item.mark);
  markTexture.colorSpace = THREE.SRGBColorSpace;
  const H = 0.27;
  const W = H * (item.markAspect ?? 272 / 360);
  const geometry = new THREE.PlaneGeometry(W, H);
  const LAYERS = 9;
  for (let i = 0; i < LAYERS; i++) {
    const k = i / (LAYERS - 1); // 0 = back, 1 = front
    const layer = addMesh(symbol, geometry, mats.mark(markTexture, { layer: i === LAYERS - 1 ? 1 : 0.12 + k * 0.18 }), [0, 0.04, (k - 0.5) * 0.05]);
    layer.renderOrder = i;
  }
  if (item.wordmark) {
    const wordTexture = loader.load(item.wordmark);
    wordTexture.colorSpace = THREE.SRGBColorSpace;
    const crop = item.wordmarkCrop ?? [500 / 1600, 0.37, 940 / 1600, 0.213];
    const ww = 0.36;
    addMesh(group, new THREE.PlaneGeometry(ww, ww / (item.wordmarkAspect ?? 7.5)), mats.mark(wordTexture, { luma: true, crop }), [0, -0.135, 0.02]);
  }
  return {
    group,
    top: 0.19,
    update: time => {
      symbol.rotation.y = Math.sin(time * 0.6) * 0.45;
      symbol.position.y = Math.sin(time * 1.1) * 0.006;
    }
  };
}

function logo(mats, item) {
  if (item.mark) return brandMark(mats, item);
  const group = new THREE.Group();
  const ring = addMesh(group, new THREE.TorusGeometry(0.17, 0.004, 8, 96), mats.glow);
  const orbit = addMesh(group, new THREE.TorusGeometry(0.2, 0.002, 6, 96), mats.glow);
  const mark = new THREE.Group();
  group.add(mark);

  // Placeholder mark until the real logo SVG is provided (content.js → svg).
  const placeholder = () => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.06, 0.09);
    shape.lineTo(-0.02, 0.09);
    shape.lineTo(-0.02, -0.05);
    shape.lineTo(0.07, -0.05);
    shape.lineTo(0.07, -0.09);
    shape.lineTo(-0.06, -0.09);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
    geometry.center();
    addMesh(mark, geometry, mats.solid, [0, 0, 0], mats.line);
  };

  if (item.svg) {
    new SVGLoader().load(
      item.svg,
      data => {
        const shapes = data.paths.flatMap(path => SVGLoader.createShapes(path));
        if (!shapes.length) return placeholder();
        const geometry = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 10 });
        geometry.center();
        geometry.computeBoundingBox();
        const size = new THREE.Vector3();
        geometry.boundingBox.getSize(size);
        const s = 0.22 / Math.max(size.x, size.y);
        const mesh = addMesh(mark, geometry, mats.double, [0, 0, 0], mats.line);
        mesh.scale.set(s, -s, 0.035); // SVG y points down
      },
      undefined,
      placeholder
    );
  } else {
    placeholder();
  }

  return {
    group,
    top: 0.2,
    update: time => {
      ring.rotation.x = Math.sin(time * 0.6) * 0.3;
      orbit.rotation.set(1.2 + Math.sin(time * 0.4) * 0.2, time * 0.5, 0);
      mark.rotation.y = Math.sin(time * 0.7) * 0.35;
    }
  };
}

function components(mats, item) {
  const group = new THREE.Group();
  const card = new THREE.Group();
  card.position.set(0, 0.04, -0.04);
  group.add(card);
  addMesh(card, new RoundedBoxGeometry(0.22, 0.14, 0.01, 3, 0.012), mats.body, [0, 0, 0], mats.line);
  addMesh(card, new THREE.BoxGeometry(0.06, 0.04, 0.004), mats.solid, [-0.06, 0.025, 0.007]);
  addMesh(card, new THREE.BoxGeometry(0.08, 0.012, 0.004), mats.glow, [0.04, 0.04, 0.007]);
  addMesh(card, new THREE.BoxGeometry(0.08, 0.007, 0.004), mats.solid, [0.04, 0.018, 0.007]);
  addMesh(card, new THREE.BoxGeometry(0.18, 0.007, 0.004), mats.solid, [0, -0.025, 0.007]);
  addMesh(card, new THREE.BoxGeometry(0.14, 0.007, 0.004), mats.solid, [-0.02, -0.042, 0.007]);

  const button = new THREE.Group();
  button.position.set(0.05, -0.07, 0.04);
  group.add(button);
  addMesh(button, new THREE.CapsuleGeometry(0.022, 0.07, 4, 16), mats.glow).rotation.z = Math.PI / 2;

  const toggle = new THREE.Group();
  toggle.position.set(-0.08, -0.07, 0.04);
  group.add(toggle);
  addMesh(toggle, new THREE.CapsuleGeometry(0.016, 0.03, 4, 16), mats.body, [0, 0, 0], mats.line).rotation.z = Math.PI / 2;
  const knob = addMesh(toggle, new THREE.SphereGeometry(0.013, 14, 10), mats.glow, [0.015, 0, 0]);

  const tokens = item.tokens?.length ? item.tokens : ['#7dd3fc', '#a78bfa', '#f472b6', '#facc15'];
  const swatches = new THREE.Group();
  swatches.position.set(0, -0.14, 0.02);
  group.add(swatches);
  tokens.slice(0, 6).forEach((color, i, list) => {
    const x = (i - (list.length - 1) / 2) * 0.05;
    addMesh(swatches, new RoundedBoxGeometry(0.036, 0.036, 0.036, 2, 0.008), mats.shell(0.45, 0.6, { color }), [x, 0, 0]);
  });

  return {
    group,
    top: 0.12,
    update: time => {
      // Exploded view that gently breathes, like an inspector.
      card.position.z = -0.04 - (0.5 + 0.5 * Math.sin(time * 0.9)) * 0.03;
      button.position.z = 0.04 + (0.5 + 0.5 * Math.sin(time * 0.9 + 1)) * 0.02;
      knob.position.x = Math.sin(time * 1.5) > 0 ? 0.015 : -0.015;
      swatches.children.forEach((s, i) => (s.position.y = Math.sin(time * 2 + i * 0.7) * 0.008));
    }
  };
}

function constellation(mats) {
  const group = new THREE.Group();
  const count = 22;
  const points = [];
  const rnd = random(3);
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const radius = 0.13 + rnd() * 0.04;
    points.push(new THREE.Vector3(Math.cos(a) * r * radius, y * radius, Math.sin(a) * r * radius));
  }
  const nodes = points.map(p => addMesh(group, new THREE.SphereGeometry(0.009, 10, 8), mats.glow, [p.x, p.y, p.z]));
  const segments = [];
  points.forEach((p, i) => {
    points
      .map((q, j) => ({ j, d: p.distanceTo(q) }))
      .filter(({ j }) => j > i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .forEach(({ j }) => segments.push(p.x, p.y, p.z, points[j].x, points[j].y, points[j].z));
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
  group.add(new THREE.LineSegments(geometry, mats.line));
  addMesh(group, new THREE.IcosahedronGeometry(0.035, 1), mats.body, [0, 0, 0], mats.line);
  return {
    group,
    top: 0.17,
    update: time => {
      group.rotation.y = time * 0.25;
      nodes.forEach((node, i) => node.scale.setScalar(0.8 + 1.2 * Math.max(0, Math.sin(time * 1.6 - i * 0.55)) ** 8));
    }
  };
}

// Point cloud helper: positions plus per-point size and seed.
const pointCloud = (positions, sizes, mats) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(sizes.map((_, i) => (i * 0.618) % 1), 1));
  return new THREE.Points(geometry, mats.dots);
};

// Text on a transparent canvas (white, tinted by the hologram colour in the shader).
const label = (lines, { width = 512, height = 128, size = 56, weight = 700, align = 'center', frame = false } = {}) =>
  texture(width, height, (ctx, w, h) => {
    if (frame) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, w - 20, h - 20);
    }
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const list = Array.isArray(lines) ? lines : [lines];
    const step = h / (list.length + 1);
    list.forEach((line, i) => {
      const text = typeof line === 'string' ? { text: line } : line;
      ctx.font = `${text.weight ?? weight} ${text.size ?? size}px "Space Grotesk", "JetBrains Mono", sans-serif`;
      ctx.fillStyle = `rgba(255,255,255,${text.alpha ?? 0.95})`;
      const x = align === 'left' ? 48 : w / 2;
      ctx.fillText(text.text, x, step * (i + 1), w - 80);
    });
  });

const latLon = (lat, lon, r) => {
  const phi = (lat * Math.PI) / 180;
  const theta = (lon * Math.PI) / 180;
  return new THREE.Vector3(r * Math.cos(phi) * Math.sin(theta), r * Math.sin(phi), r * Math.cos(phi) * Math.cos(theta));
};

// Globe as a map of signals: dotted land, a home beacon and arcs that pulse out from it.
function signals(mats, item) {
  const group = new THREE.Group();
  const sphere = new THREE.Group();
  group.add(sphere);
  const R = 0.13;
  addMesh(sphere, new THREE.SphereGeometry(R, 32, 20), mats.shell(0.02, 0.8));
  // Dots on a Fibonacci sphere, kept where a cheap "continent" noise is positive.
  const positions = [];
  const sizes = [];
  const n = 900;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const land = Math.sin(x * 5.1 + 1.3) * Math.cos(y * 4.3 - 0.4) + Math.sin(z * 6.2 + y * 2.1) * 0.6;
    if (land < 0.15) continue;
    positions.push(x * R * 1.01, y * R * 1.01, z * R * 1.01);
    sizes.push(0.0035);
  }
  sphere.add(pointCloud(positions, sizes, mats));

  const home = latLon(item.home?.[0] ?? 38.7, item.home?.[1] ?? -9.1, R);
  addMesh(sphere, new THREE.SphereGeometry(0.009, 12, 10), mats.glow, home.toArray());
  const beacon = addMesh(sphere, new THREE.CylinderGeometry(0.002, 0.002, 0.08, 6), mats.glow, home.clone().multiplyScalar(1.3).toArray());
  beacon.lookAt(0, 0, 0);
  beacon.rotateX(Math.PI / 2);

  const targets = item.targets ?? [
    [51.5, -0.1],
    [40.7, -74],
    [52.5, 13.4],
    [-23.5, -46.6],
    [35.7, 139.7],
    [1.35, 103.8]
  ];
  const pulses = targets.map(([lat, lon], i) => {
    const end = latLon(lat, lon, R);
    const mid = home.clone().add(end).multiplyScalar(0.5);
    mid.setLength(R * (1.25 + home.distanceTo(end) * 1.2));
    const curve = new THREE.QuadraticBezierCurve3(home, mid, end);
    const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40));
    sphere.add(new THREE.Line(geometry, mats.line));
    addMesh(sphere, new THREE.SphereGeometry(0.005, 8, 6), mats.glow, end.toArray());
    const pulse = addMesh(sphere, new THREE.SphereGeometry(0.007, 10, 8), mats.glow);
    return { curve, pulse, offset: i / targets.length };
  });

  const ring = addMesh(group, new THREE.TorusGeometry(0.175, 0.002, 6, 96), mats.glow);
  ring.rotation.x = Math.PI / 2;
  sphere.rotation.y = -0.9; // start with Portugal facing the camera
  return {
    group,
    top: 0.19,
    update: time => {
      sphere.rotation.y = -0.9 + Math.sin(time * 0.25) * 0.7;
      pulses.forEach(({ curve, pulse, offset }) => {
        const k = (time * 0.35 + offset) % 1;
        curve.getPoint(k, pulse.position);
        pulse.scale.setScalar(Math.sin(k * Math.PI) * 1.2 + 0.2);
      });
      ring.scale.setScalar(1 + ((time * 0.5) % 1) * 0.15);
    }
  };
}

// A cube with one project on each face.
function cube(mats, item) {
  const group = new THREE.Group();
  const box = new THREE.Group();
  group.add(box);
  const S = 0.2;
  addMesh(box, new RoundedBoxGeometry(S, S, S, 3, 0.012), mats.body, [0, 0, 0], mats.line);
  const faces = (item.faces?.length ? item.faces : ['Projeto 1', 'Projeto 2', 'Projeto 3', 'Projeto 4', 'Projeto 5', 'Projeto 6']).slice(0, 6);
  const sides = [
    [0, 0, 1, 0, 0],
    [1, 0, 0, 0, Math.PI / 2],
    [0, 0, -1, 0, Math.PI],
    [-1, 0, 0, 0, -Math.PI / 2],
    [0, 1, 0, -Math.PI / 2, 0],
    [0, -1, 0, Math.PI / 2, 0]
  ];
  faces.forEach((face, i) => {
    const [x, y, z, rx, ry] = sides[i];
    const text = typeof face === 'string' ? { title: face } : face;
    const map = label(
      [
        { text: `0${i + 1}`, size: 30, weight: 500, alpha: 0.6 },
        { text: text.title, size: 50 },
        ...(text.meta ? [{ text: text.meta, size: 28, weight: 500, alpha: 0.6 }] : [])
      ],
      { width: 256, height: 256, size: 40, frame: true }
    );
    const plane = addMesh(box, new THREE.PlaneGeometry(S * 0.9, S * 0.9), mats.screen(map), [x * S * 0.505, y * S * 0.505, z * S * 0.505]);
    plane.rotation.set(rx, ry, 0, 'YXZ');
  });
  box.rotation.set(0.35, 0.6, 0);
  return {
    group,
    top: 0.17,
    update: time => {
      // Turns a quarter at a time so each face gets its moment.
      const step = time / 2.6;
      const k = Math.floor(step);
      const e = Math.min(1, (step - k) * 3);
      const ease = e * e * (3 - 2 * e);
      box.rotation.y = 0.6 + (k + ease) * (Math.PI / 2);
      box.rotation.x = 0.35 + Math.sin(time * 0.3) * 0.15;
    }
  };
}

// Skills on a slowly turning double helix.
function helix(mats, item) {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  group.add(spin);
  const skills = (item.skills?.length ? item.skills : ['React', 'Three.js', 'CSS', 'Figma']).slice(0, 24);
  // Taller (and with more turns) the more skills there are, so the tags keep their spacing.
  const H = Math.max(0.34, skills.length * 0.019);
  const R = 0.075;
  const turns = 1.6 * (H / 0.34);
  const strand = phase => {
    const points = [];
    for (let i = 0; i <= 80; i++) {
      const k = i / 80;
      const a = k * turns * Math.PI * 2 + phase;
      points.push(new THREE.Vector3(Math.cos(a) * R, -H / 2 + k * H, Math.sin(a) * R));
    }
    spin.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), mats.line));
    // A thin tube along the strand, so it has a body once the hologram turns solid.
    addMesh(spin, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 120, 0.0022, 6), mats.solid);
  };
  strand(0);
  strand(Math.PI);
  const tags = skills.map((skill, i) => {
    const k = (i + 0.5) / skills.length;
    const a = k * turns * Math.PI * 2;
    const y = -H / 2 + k * H;
    const p = new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R);
    const q = new THREE.Vector3(-p.x, y, -p.z);
    const rung = new THREE.BufferGeometry().setFromPoints([p, q]);
    spin.add(new THREE.Line(rung, mats.line));
    addMesh(spin, new THREE.TubeGeometry(new THREE.LineCurve3(p, q), 1, 0.0012, 5), mats.solid);
    addMesh(spin, new THREE.SphereGeometry(0.007, 10, 8), mats.glow, p.toArray());
    addMesh(spin, new THREE.SphereGeometry(0.007, 10, 8), mats.glow, q.toArray());
    const map = label(skill, { width: 256, height: 64, size: 40 });
    const tag = addMesh(group, new THREE.PlaneGeometry(0.11, 0.0275), mats.screen(map));
    return { tag, anchor: p, side: i % 2 ? 1 : -1 };
  });
  return {
    group,
    top: H / 2 + 0.02,
    fit: 0.46, // sized by its width, not its height (a tall helix keeps readable tags)
    update: time => {
      spin.rotation.y = time * 0.5;
      tags.forEach(({ tag, anchor, side }) => {
        // Tags hang next to their node and always face the viewer (the group itself sways).
        const world = anchor.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spin.rotation.y);
        tag.position.set(world.x + side * 0.085, world.y, world.z);
        tag.rotation.y = -group.rotation.y;
      });
    }
  };
}

// A floating business card.
function card(mats, item) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const W = 0.3;
  const Hc = 0.175;
  addMesh(body, new RoundedBoxGeometry(W, Hc, 0.006, 3, 0.012), mats.body, [0, 0, 0], mats.line);
  const lines = item.card ?? ['Nome', 'Função', 'email@exemplo.com'];
  // Hologram phase: just the text, glowing.
  const map = label(
    [
      { text: lines[0], size: 64 },
      { text: lines[1] ?? '', size: 34, weight: 500, alpha: 0.75 },
      { text: '', size: 10 },
      { text: lines[2] ?? '', size: 30, weight: 500, alpha: 0.9 },
      { text: lines[3] ?? '', size: 30, weight: 500, alpha: 0.6 }
    ],
    { width: 600, height: 350, align: 'left' }
  );
  // Solid phase: the printed card.
  const print = texture(1600, 934, (ctx, w, h) => drawCard(ctx, w, h, lines));
  document.fonts?.ready.then(() => {
    drawCard(print.image.getContext('2d'), print.image.width, print.image.height, lines);
    print.needsUpdate = true;
  });
  const face = addMesh(body, new THREE.PlaneGeometry(W * 0.97, Hc * 0.97), mats.screen(map), [0, 0, 0.0035]);
  face.userData.solid = 'print';
  face.userData.solidMap = print;
  // Small orbiting sparks (not when it hangs on a wall).
  const sparks = [0, 1, 2].map(i => ({ mesh: addMesh(group, new THREE.SphereGeometry(0.005, 8, 6), mats.glow), offset: (i * Math.PI * 2) / 3 }));
  if (item.wall) sparks.forEach(({ mesh }) => (mesh.visible = false));
  return {
    group,
    top: 0.12,
    printed: true, // its text is printed on the solid card, so the glowing text can fade away
    update: time => {
      if (item.wall) return;
      body.rotation.set(Math.sin(time * 0.7) * 0.12, Math.sin(time * 0.5) * 0.35, Math.sin(time * 0.9) * 0.04);
      body.position.y = Math.sin(time * 1.1) * 0.012;
      sparks.forEach(({ mesh, offset }) => {
        const a = time * 0.9 + offset;
        mesh.position.set(Math.cos(a) * 0.19, Math.sin(a * 1.3) * 0.05, Math.sin(a) * 0.08);
      });
    }
  };
}

// The printed face of the business card: deep navy, a cyan glow, monogram, name, role, contacts.
function drawCard(ctx, w, h, [name = '', role = '', email = '', links = ''] = []) {
  const grotesk = (weight, size) => `${weight} ${size}px "Space Grotesk", system-ui, sans-serif`;
  const mono = (weight, size) => `${weight} ${size}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#111d33');
  bg.addColorStop(0.55, '#0a1222');
  bg.addColorStop(1, '#05080f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.86, h * 0.08, 0, w * 0.86, h * 0.08, w * 0.6);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  // Fine grid, fading to the left.
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 44) {
    ctx.strokeStyle = `rgba(125, 211, 252, ${0.06 * (x / w)})`;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 44) {
    const line = ctx.createLinearGradient(0, 0, w, 0);
    line.addColorStop(0, 'rgba(125, 211, 252, 0)');
    line.addColorStop(1, 'rgba(125, 211, 252, 0.06)');
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Thin frame.
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(28, 28, w - 56, h - 56, 26);
  ctx.stroke();
  // Accent bar.
  const bar = ctx.createLinearGradient(0, 170, 0, h - 170);
  bar.addColorStop(0, '#7dd3fc');
  bar.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = bar;
  ctx.fillRect(118, 190, 6, h - 380);
  // Monogram.
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map(part => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(w - 250, 250, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e6f6ff';
  ctx.font = grotesk(700, 92);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, w - 250, 256);
  // Name, role.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = grotesk(700, 124);
  ctx.fillText(name, 170, 330, w - 560);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = mono(600, 42);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '10px';
  ctx.fillText(role.toUpperCase(), 174, 410, w - 560);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  // Divider.
  const rule = ctx.createLinearGradient(170, 0, w - 170, 0);
  rule.addColorStop(0, 'rgba(125, 211, 252, 0.7)');
  rule.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = rule;
  ctx.fillRect(170, 480, w - 340, 3);
  // Contacts.
  ctx.font = mono(500, 46);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('@', 170, 600);
  ctx.fillStyle = 'rgba(235, 247, 255, 0.95)';
  ctx.fillText(email, 230, 600, w - 420);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('↗', 170, 690);
  ctx.fillStyle = 'rgba(235, 247, 255, 0.7)';
  ctx.fillText(links, 230, 690, w - 420);
  // Small print.
  ctx.font = mono(500, 28);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(125, 211, 252, 0.5)';
  ctx.fillText('PORTFOLIO · PORTUGAL', w - 110, h - 90);
}
// "About me" panel: a floating data pad with a few facts (label: value).
function info(mats, item) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const W = 0.34;
  const Hp = 0.24;
  addMesh(body, new RoundedBoxGeometry(W, Hp, 0.01, 3, 0.012), mats.body, [0, 0, 0], mats.line);
  const facts = item.facts ?? [['Base', 'Portugal']];
  const map = texture(680, 480, (ctx, w, h) => {
    const font = (weight, size) => `${weight} ${size}px "Space Grotesk", "JetBrains Mono", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = font(600, 24);
    ctx.fillText('SOBRE MIM', 44, 52);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = font(700, 46);
    ctx.fillText(item.heading ?? item.title ?? 'Quem sou', 44, 100, w - 88);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(44, 140, w - 88, 2);
    const top = 182;
    const step = Math.min(58, (h - top - 20) / facts.length);
    facts.forEach(([key, value], i) => {
      const y = top + i * step;
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = font(500, 22);
      ctx.fillText(String(key).toUpperCase(), 44, y);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.font = font(600, 28);
      ctx.fillText(String(value), 250, y, w - 290);
    });
  });
  addMesh(body, new THREE.PlaneGeometry(W * 0.94, Hp * 0.94), mats.screen(map), [0, 0, 0.0056]);
  // Accent strip down the left edge and a status lamp in the corner.
  addMesh(body, new RoundedBoxGeometry(0.006, Hp * 0.8, 0.004, 2, 0.002), mats.solid, [-W / 2 + 0.008, 0, 0.006]);
  addMesh(body, new THREE.SphereGeometry(0.006, 12, 10), mats.glow, [W / 2 - 0.02, Hp / 2 - 0.02, 0.007]);
  return {
    group,
    top: Hp / 2 + 0.01,
    update: time => {
      body.rotation.set(Math.sin(time * 0.6) * 0.06, Math.sin(time * 0.45) * 0.2, 0);
      body.position.y = Math.sin(time * 1.0) * 0.01;
    }
  };
}

// A breathing orb of particles with a bright core.
function orb(mats) {
  const group = new THREE.Group();
  const rnd = random(11);
  const count = 700;
  const base = [];
  const positions = [];
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const shell = i < count * 0.6;
    const r = shell ? 0.12 + rnd() * 0.012 : Math.cbrt(rnd()) * 0.11;
    const s = Math.sqrt(1 - u * u);
    base.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
    positions.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
    sizes.push(shell ? 0.004 : 0.003 + rnd() * 0.004);
  }
  const cloud = pointCloud(positions, sizes, mats);
  group.add(cloud);
  addMesh(group, new THREE.SphereGeometry(0.03, 20, 14), mats.glow);
  addMesh(group, new THREE.SphereGeometry(0.06, 24, 16), mats.shell(0.02, 0.9));
  const attribute = cloud.geometry.getAttribute('position');
  return {
    group,
    top: 0.15,
    update: time => {
      const arr = attribute.array;
      for (let i = 0; i < count; i++) {
        const j = i * 3;
        const wave = 1 + Math.sin(time * 1.8 + base[j + 1] * 40 + i * 0.01) * 0.06;
        const swirl = time * 0.4 * (i % 2 ? 1 : -0.6);
        const c = Math.cos(swirl);
        const s = Math.sin(swirl);
        arr[j] = (base[j] * c - base[j + 2] * s) * wave;
        arr[j + 1] = base[j + 1] * wave;
        arr[j + 2] = (base[j] * s + base[j + 2] * c) * wave;
      }
      attribute.needsUpdate = true;
    }
  };
}

const BUILDERS = { computer, phone, globe, code, cap, diploma, logo, components, constellation, signals, cube, helix, card, info, orb };

export const buildModel = (mats, item) => (BUILDERS[item.model] ?? globe)(mats, item);

// What each hologram is made of once it turns solid (see solidify in materials.js).
const LOOKS = {
  // Graphite aluminium monitor and keyboard.
  computer: { base: '#2c3240', accent: '#5b6578', lamp: '#bfe9ff', grain: 140, shine: 0.7 },
  // Black felt cap with a gold button and tassel.
  cap: { base: '#16171d', accent: '#3a3b44', lamp: '#e8b923', grain: 260, shine: 0.05 },
  diploma: { base: '#e9e1cc', accent: '#8f1d1d', lamp: '#c9a227', grain: 220, shine: 0.1 },
  // Navy card stock (the face is printed, see drawCard).
  card: { base: '#0b1222', accent: '#7dd3fc', lamp: '#bfe9ff', grain: 180, noise: 0.08, shine: 0.3 },
  // Graphite data pad, blue accent strip.
  info: { base: '#1b2130', accent: '#38bdf8', lamp: '#7cffb2', grain: 140, shine: 0.6 },
  // Glossy skill nodes.
  helix: { base: '#2c3240', accent: '#a9bbcf', lamp: '#7dd3fc', grain: 120, shine: 0.6, accentShine: 0.9 },
  logo: { base: '#2c3240', accent: '#ff7a1a', lamp: '#ffb347', grain: 120, shine: 0.6 }
};

export const solidLook = item => LOOKS[item.model] ?? {};