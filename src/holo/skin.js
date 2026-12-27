import * as THREE from 'three';

const canvas = (w, h, paint) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

// Skin close up, 1 cm tiling: the fine diamond net of creases, pores where they cross, a little
// unevenness (r: height; g: blotches, for the colour).
export const skinDetail = () => {
  const S = 512;
  const t = canvas(S, S, g => {
    const rand = (seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647))(4711);
    g.fillStyle = 'rgb(168,128,0)';
    g.fillRect(0, 0, S, S);
    // Everything is drawn wrapped round the edges, so the tile repeats without a seam.
    const wrapped = (x, y, reach, draw) => {
      [-S, 0, S].forEach(dx => [-S, 0, S].forEach(dy => {
        if (x + dx < -reach || x + dx > S + reach || y + dy < -reach || y + dy > S + reach) return;
        g.save();
        g.translate(x + dx, y + dy);
        draw();
        g.restore();
      }));
    };
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const r = 50 + rand() * 70;
      const up = rand() < 0.5;
      wrapped(rand() * S, rand() * S, r, () => {
        const b = g.createRadialGradient(0, 0, 0, 0, 0, r);
        b.addColorStop(0, up ? 'rgba(10,46,0,0.8)' : 'rgba(0,14,0,0.8)');
        b.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = b;
        g.fillRect(-r, -r, 2 * r, 2 * r);
      });
    }
    // Creases, in two leaning directions, wavering; multiplied so only the height goes down.
    g.globalCompositeOperation = 'multiply';
    g.lineCap = 'round';
    for (let i = 0; i < 620; i++) {
      const a = (rand() < 0.5 ? 0.6 : -0.6) + (rand() - 0.5) * 0.5;
      const l = 14 + rand() * 26;
      const bend = (rand() - 0.5) * 7;
      const depth = 150 + Math.floor(rand() * 70);
      const width = 1 + rand() * 1.5;
      wrapped(rand() * S, rand() * S, l, () => {
        g.rotate(a);
        g.strokeStyle = `rgb(${depth},255,255)`;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(-l / 2, 0);
        g.quadraticCurveTo(0, bend, l / 2, 0);
        g.stroke();
      });
    }
    // Pores.
    for (let i = 0; i < 420; i++) {
      const r = 1.6 + rand() * 2.2;
      wrapped(rand() * S, rand() * S, r * 2, () => {
        const b = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.6);
        b.addColorStop(0, 'rgb(120,235,255)');
        b.addColorStop(1, 'rgb(255,255,255)');
        g.fillStyle = b;
        g.beginPath();
        g.arc(0, 0, r * 1.6, 0, Math.PI * 2);
        g.fill();
      });
    }
  });
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
