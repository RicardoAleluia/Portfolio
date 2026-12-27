import * as THREE from 'three';
import { profile } from '../content';
import { canvasTexture, glowParams } from './kit';
import { buildRows } from './rows';
import { locale } from '../i18n';

// The black glass panel by the door. From across the room, what it is for; once the visitor leans in to it,
// the contacts themselves, each a row to click. Metres; origin at the panel's middle, facing +z.
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const SANS = "'Space Grotesk', system-ui, sans-serif";
const [WIDE, HIGH] = [0.47, 0.793];
const [W, H] = [1024, 1728];
const FACE = 0.0455;
const [CYAN, WARM, SOFT] = ['#7fe3ff', '#ffc88a', '#93a7b3'];

const short = href => href.replace(/^https?:\/\/(www\.)?|\/$/g, '');
const ROWS = [
  { id: 'email', label: 'Email', value: profile.email, href: `mailto:${profile.email}`, top: 470 },
  { id: 'copiar', value: 'Copiar o email', copy: profile.email, top: 660, high: 120 },
  ...profile.links.map((l, i) => ({ id: l.id, label: l.label, value: short(l.href), href: l.href, top: 830 + i * 190 })),
  { id: 'voltar', value: 'Voltar à sala', back: true, top: 1490, high: 130 }
].map(row => ({ high: 180, ...row }));

export function buildContact(kit, root) {
  const { basic, tex } = kit;
  const layer = (map, z) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, HIGH), basic({ ...glowParams, map }));
    mesh.position.z = z;
    root.add(mesh);
    return mesh;
  };

  const cover = layer(tex(canvasTexture(W, H, g => {
    g.scale(W / 320, W / 320);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 320, 540);
    g.textAlign = 'center';
    g.strokeStyle = CYAN;
    g.lineWidth = 5;
    g.strokeRect(98, 60, 124, 84);
    g.beginPath();
    g.moveTo(98, 62);
    g.lineTo(160, 112);
    g.lineTo(222, 62);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = `600 44px ${SANS}`;
    g.fillText('Contactos', 160, 216);
    g.fillStyle = CYAN;
    g.font = `500 25px ${MONO}`;
    ['Email', ...profile.links.map(l => l.label)].forEach((t, i) => g.fillText(t, 160, 290 + i * 46));
    g.fillStyle = WARM;
    g.fillText('ABRIR', 160, 480);
    g.strokeStyle = WARM;
    g.lineWidth = 3;
    g.strokeRect(90, 446, 140, 50);
  })), FACE);

  let copied = 0;
  const paint = (g, now = new Date()) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'left';
    // (Smaller where it would not fit.)
    const say = (text, x, y, size, colour, weight = 500, to = W - 70) => {
      g.font = `${weight} ${size}px ${SANS}`;
      const wide = g.measureText(text).width;
      if (wide > to - x) g.font = `${weight} ${(size * (to - x)) / wide}px ${SANS}`;
      g.fillStyle = colour;
      g.fillText(text, x, y);
    };
    say('Vamos falar?', 84, 226, 112, '#ffffff', 600);
    say(profile.fullName, 88, 306, 42, '#dfe9ee');
    say(`${profile.role} · ${profile.location}`, 88, 364, 36, SOFT);
    g.lineCap = g.lineJoin = 'round';
    ROWS.forEach(row => {
      const middle = row.top + row.high / 2;
      if (row.label) {
        g.fillStyle = 'rgba(127, 227, 255, 0.28)';
        g.fillRect(88, row.top - 1, W - 176, 2);
        say(row.label, 88, middle - 20, 34, CYAN);
        say(row.value, 88, middle + 38, 48, '#ffffff', 500, 850);
        g.strokeStyle = CYAN;
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(888, middle + 22);
        g.lineTo(928, middle - 18);
        g.moveTo(896, middle - 18);
        g.lineTo(928, middle - 18);
        g.lineTo(928, middle + 14);
        g.stroke();
      } else if (row.back) {
        g.strokeStyle = WARM;
        g.lineWidth = 5;
        g.strokeRect(272, row.top, W - 544, row.high);
        g.textAlign = 'center';
        g.font = `600 44px ${SANS}`;
        g.fillStyle = WARM;
        g.fillText(row.value, W / 2, middle + 15);
        g.textAlign = 'left';
      } else {
        say(copied > 0 ? 'Copiado' : row.value, 88, middle + 13, 40, copied > 0 ? '#8df0b4' : WARM, 600);
      }
    });
    const time = new Intl.DateTimeFormat(locale(), { timeZone: profile.timeZone, hour: '2-digit', minute: '2-digit' }).format(now);
    say(`Agora são ${time} em ${profile.location}`, 88, 1380, 36, SOFT);
  };
  const inside = tex(canvasTexture(W, H, g => paint(g)));
  const repaint = () => {
    paint(inside.image.getContext('2d'));
    inside.needsUpdate = true;
  };
  document.fonts?.ready.then(repaint);
  const sheet = layer(inside, FACE + 0.0004);

  const { rows, whole, hover, update: light } = buildRows(kit, root, ROWS.map(row => ({ ...row, wide: row.back ? (W - 544) / W : 0.93 })), { WIDE, HIGH, W, H, face: FACE });

  let open = false;
  let shown = 0;
  const show = () => {
    cover.material.color.setScalar(1 - Math.min(1, shown * 2));
    sheet.material.color.setScalar(Math.max(0, shown * 2 - 1));
    cover.visible = shown < 0.5;
    sheet.visible = shown > 0.5;
  };
  show();
  return {
    rows,
    whole,
    size: [WIDE, HIGH],
    face: FACE,
    open(on) {
      if (on && !open) repaint();
      open = on;
      if (!on) hover(-1);
    },
    hover,
    copied() {
      copied = 1.8;
      repaint();
    },
    update(dt) {
      if (copied > 0 && (copied -= dt) <= 0) repaint();
      const want = open ? 1 : 0;
      if (shown !== want) {
        shown = open ? Math.min(1, shown + dt / 0.55) : Math.max(0, shown - dt / 0.4);
        show();
      }
      light(dt, Math.max(0, shown * 2 - 1));
    }
  };
}
