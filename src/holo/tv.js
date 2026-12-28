import * as THREE from 'three';
import { isMuted, onMuteChange } from '../lib/audio.js';
import { profile, projects, sections } from '../content';
import { lang, onLang, t } from '../i18n';
import { byTier, TOUCH } from '../lib/tier';

// --- ALELUIA PLAY: the streaming app -----------------------------------------------------------------
// Ricardo's own streaming service (its own name and look): the portfolio's projects and story as
// shows. Browsed with the remote; a show plays its summary and details as scenes with subtitles.
const PLAY_ROWS = [
  { label: 'Os meus projetos', shows: projects },
  { label: 'A minha história', shows: sections.flatMap(s => s.items ?? []).filter(i => ['ualg-curso', 'lusora-produto', 'skills', 'info'].includes(i.id)) }
];
const PLAY_LOOKS = [
  ['#0f766e', '#f59e0b'], ['#4338ca', '#22d3ee'], ['#9d174d', '#fbbf24'], ['#14532d', '#a3e635'],
  ['#1e3a8a', '#f472b6'], ['#7c2d12', '#fde047'], ['#155e75', '#c4b5fd'], ['#3f3f46', '#2dd4bf']
];
const INTRO = 4; // seconds of title at the start of a show
const SCENE = 7; // seconds per scene
const playApp = (g, W, H, font, wrap, hit) => {
  const app = { row: 0, cols: PLAY_ROWS.map(() => 0), playing: null, paused: false, at: 0, last: 0, seen: {}, scroll: PLAY_ROWS.map(() => 0) };
  const current = () => PLAY_ROWS[app.row].shows[app.cols[app.row]];
  const lines = show => [show.summary, ...(show.details ?? [])].filter(Boolean);
  const length = show => INTRO + lines(show).length * SCENE;
  // A show's cover: its two colours and one of four moving patterns.
  const cover = (row, col, x, y, w, h, t) => {
    const n = row * 4 + col;
    const [dark, light] = PLAY_LOOKS[n % PLAY_LOOKS.length];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    const bg = g.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, dark);
    bg.addColorStop(1, '#0b0f14');
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    g.strokeStyle = g.fillStyle = light;
    g.lineWidth = Math.max(1, h * 0.012);
    const cx = x + w * 0.72;
    const cy = y + h * 0.45;
    if (n % 4 === 0) {
      for (let i = 0; i < 6; i++) {
        g.globalAlpha = 0.75 - i * 0.11;
        g.beginPath();
        g.arc(cx, cy, h * (0.08 + i * 0.09 + 0.015 * Math.sin(t * 1.5 + i)), t * 0.3 + i, t * 0.3 + i + 4.4);
        g.stroke();
      }
    } else if (n % 4 === 1) {
      for (let i = 0; i < 11; i++) {
        g.globalAlpha = 0.3 + 0.05 * i;
        const bar = h * (0.2 + 0.28 * (1 + Math.sin(t * 1.4 + i * 0.8)) * 0.5 + i * 0.02);
        g.fillRect(x + w * (0.48 + i * 0.045), y + h * 0.82 - bar, w * 0.028, bar);
      }
    } else if (n % 4 === 2) {
      for (let i = 0; i < 7; i++) {
        g.globalAlpha = 0.7 - i * 0.08;
        g.beginPath();
        for (let k = 0; k <= 24; k++) g.lineTo(x + (w * k) / 24, y + h * (0.32 + i * 0.09) + Math.sin(k * 0.45 + t + i * 0.6) * h * 0.07);
        g.stroke();
      }
    } else {
      for (let i = 0; i < 5; i++) {
        g.save();
        g.globalAlpha = 0.8 - i * 0.13;
        g.translate(cx, cy);
        g.rotate(t * 0.2 + i * 0.25);
        const s = h * (0.12 + i * 0.1);
        g.strokeRect(-s, -s, s * 2, s * 2);
        g.restore();
      }
    }
    g.restore();
  };
  const cut = (text, width) => {
    if (g.measureText(text).width <= width) return text;
    while (text && g.measureText(`${text}…`).width > width) text = text.slice(0, -1);
    return `${text}…`;
  };
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const browse = t => {
    const show = current();
    cover(app.row, app.cols[app.row], W * 0.3, 0, W * 0.7, 236, t);
    let shade = g.createLinearGradient(W * 0.3, 0, W * 0.72, 0);
    shade.addColorStop(0, '#0b0f14');
    shade.addColorStop(1, 'rgba(11,15,20,0)');
    g.fillStyle = shade;
    g.fillRect(W * 0.3, 0, W * 0.7, 236);
    shade = g.createLinearGradient(0, 150, 0, 236);
    shade.addColorStop(0, 'rgba(11,15,20,0)');
    shade.addColorStop(1, '#0b0f14');
    g.fillStyle = shade;
    g.fillRect(W * 0.3, 150, W * 0.7, 87);
    g.fillStyle = '#2dd4bf';
    g.font = font(700, 20);
    g.fillText('ALELUIA', 32, 40);
    const brand = g.measureText('ALELUIA ').width;
    g.fillStyle = '#f59e0b';
    g.fillText('PLAY ▸', 32 + brand, 40);
    g.fillStyle = '#ffffff';
    g.font = font(700, 38);
    g.fillText(cut(show.title, W * 0.62), 32, 96);
    g.fillStyle = '#9fb3c8';
    g.font = font(500, 16);
    g.fillText(`${show.meta ?? ''} · ${clock(length(show))}`, 32, 121);
    g.fillStyle = 'rgba(255,255,255,0.88)';
    g.font = font(400, 18);
    wrap(show.summary ?? '', 32, 149, W * 0.52, 23);
    PLAY_ROWS.forEach(({ label, shows }, r) => {
      const y = 246 + r * 96;
      g.fillStyle = r === app.row ? '#ffffff' : '#7f8c99';
      g.font = font(600, 15);
      g.fillText(label, 32, y);
      const cw = 166;
      const ch = 66;
      // Slide along so the chosen card is always in view.
      const goal = Math.max(0, app.cols[r] - 3) * (cw + 12);
      app.scroll[r] += (goal - app.scroll[r]) * 0.35;
      shows.forEach((s, c) => {
        const x = 32 + c * (cw + 12) - app.scroll[r];
        const chosen = r === app.row && c === app.cols[r];
        if (x > -cw && x < W) hit(x, y + 9, cw, ch, null, now => open(r, c, now));
        const grow = chosen ? 3 : 0;
        cover(r, c, x - grow, y + 9 - grow, cw + grow * 2, ch + grow * 2, chosen ? t : 0);
        g.fillStyle = 'rgba(6,9,13,0.45)';
        g.fillRect(x - grow, y + 9 - grow, cw + grow * 2, ch + grow * 2);
        g.fillStyle = '#ffffff';
        g.font = font(700, 15);
        g.fillText(cut(s.title, cw - 20), x + 10, y + 62);
        const seen = app.seen[s.id];
        if (seen) {
          g.fillStyle = 'rgba(255,255,255,0.3)';
          g.fillRect(x, y + 71, cw, 4);
          g.fillStyle = '#f59e0b';
          g.fillRect(x, y + 71, cw * seen, 4);
        }
        if (chosen) {
          g.strokeStyle = '#2dd4bf';
          g.lineWidth = 4;
          g.strokeRect(x - grow, y + 9 - grow, cw + grow * 2, ch + grow * 2);
        }
      });
    });
  };
  const watch = t => {
    const { show, row, col } = app.playing;
    const total = length(show);
    if (!app.paused) app.at += Math.min(0.5, Math.max(0, t - app.last));
    app.seen[show.id] = Math.min(1, app.at / total);
    if (app.at >= total) {
      app.playing = null;
      browse(t);
      return;
    }
    cover(row, col, 0, 0, W, H, app.at);
    const all = lines(show);
    const scene = Math.floor((app.at - INTRO) / SCENE);
    g.textAlign = 'center';
    if (scene < 0) {
      g.fillStyle = 'rgba(6,9,13,0.5)';
      g.fillRect(0, 0, W, H);
      g.globalAlpha = Math.min(1, app.at, (INTRO - app.at) * 2);
      g.fillStyle = '#ffffff';
      g.font = font(700, 52);
      g.fillText(cut(show.title, W - 80), W / 2, H / 2);
      g.fillStyle = '#2dd4bf';
      g.font = font(600, 18);
      g.fillText('UM ORIGINAL ALELUIA PLAY', W / 2, H / 2 + 40);
    } else {
      const into = (app.at - INTRO) % SCENE;
      g.globalAlpha = Math.min(1, into * 2, (SCENE - into) * 2);
      g.fillStyle = 'rgba(6,9,13,0.72)';
      g.fillRect(50, H - 178, W - 100, 104);
      g.fillStyle = '#ffffff';
      g.font = font(500, 24);
      wrap(all[scene], W / 2, H - 138, W - 160, 31);
    }
    g.globalAlpha = 1;
    g.textAlign = 'left';
  };
  const open = (row, col, t) => {
    app.row = row;
    app.cols[row] = col;
    const show = current();
    // Carry on where it was left, unless it had ended.
    const seen = app.seen[show.id] ?? 0;
    app.playing = { show, row, col };
    app.at = seen < 1 ? seen * length(show) : 0;
    app.paused = false;
    app.last = t;
  };
  return {
    get tint() {
      const [row, col] = app.playing ? [app.playing.row, app.playing.col] : [app.row, app.cols[app.row]];
      return PLAY_LOOKS[(row * 4 + col) % PLAY_LOOKS.length][1];
    },
    // What OK does now.
    get action() {
      return app.playing ? (app.paused ? 'Continuar' : 'Pôr em pausa') : `Ver «${current().title}»`;
    },
    // What the TV's controls work on (null: nothing is playing).
    get player() {
      if (!app.playing) return null;
      const total = length(app.playing.show);
      return { at: app.at, total, paused: app.paused, toggle: () => (app.paused = !app.paused), seek: k => (app.at = k * total) };
    },
    draw(t) {
      g.fillStyle = '#0b0f14';
      g.fillRect(0, 0, W, H);
      if (app.playing) watch(t);
      else browse(t);
      app.last = t;
    },
    // A button of the remote. False if there's nothing to go back to here.
    press(button, t) {
      if (app.playing) {
        if (button === 'ok') app.paused = !app.paused;
        else if (button === 'left') app.at = Math.max(0, app.at - 5);
        else if (button === 'right') app.at += 5;
        else if (button === 'back') app.playing = null;
        return true;
      }
      const { shows } = PLAY_ROWS[app.row];
      if (button === 'back') return false;
      if (button === 'left') app.cols[app.row] = Math.max(0, app.cols[app.row] - 1);
      else if (button === 'right') app.cols[app.row] = Math.min(shows.length - 1, app.cols[app.row] + 1);
      else if (button === 'up') app.row = Math.max(0, app.row - 1);
      else if (button === 'down') app.row = Math.min(PLAY_ROWS.length - 1, app.row + 1);
      else if (button === 'ok') open(app.row, app.cols[app.row], t);
      return true;
    }
  };
};

// --- A film (public/video) ---------------------------------------------------------
// It has sound, louder the nearer one stands.
const filmApp = (g, W, H, font, hit, src) => {
  // (Each language has its own.)
  const source = () => `/video/${lang() === 'pt' ? '' : 'en/'}${src}.mp4`;
  const film = Object.assign(document.createElement('video'), { playsInline: true, preload: 'none', muted: isMuted(), src: source() });
  onMuteChange(m => (film.muted = m));
  const picture = new THREE.VideoTexture(film);
  picture.colorSpace = THREE.SRGBColorSpace;
  let [volume, wanted, sampled] = [0.6, false, -9];
  const tint = new THREE.Color('#7fb7ff');
  const dab = document.createElement('canvas');
  dab.width = dab.height = 1;
  const drop = dab.getContext('2d', { willReadFrequently: true });
  // (Refused with sound, it goes without; not so when it was only stopped before it had come.)
  const start = () => film.play().catch(error => {
    if (error.name !== 'NotAllowedError' || !wanted) return;
    film.muted = true;
    film.play().catch(() => {});
  });
  const again = () => ((film.currentTime = 0), start());
  const pause = () => (film.ended ? again() : film.paused ? start() : film.pause());
  onLang(() => {
    const at = film.currentTime;
    film.src = source();
    if (at) film.currentTime = at;
    if (wanted) start();
  });
  document.addEventListener('visibilitychange', () => wanted && (document.hidden ? film.pause() : !film.ended && start()));
  const app = {
    tint,
    // The film itself, in full HD: it goes on the glass as it is, and the picture drawn here over it.
    picture,
    get ready() {
      return film.readyState >= 2;
    },
    get action() {
      return film.ended ? 'Ver outra vez' : film.paused ? 'Continuar' : 'Pôr em pausa';
    },
    get player() {
      if (film.readyState < 2 || film.ended) return null;
      return {
        at: film.currentTime,
        total: film.duration || 1,
        paused: film.paused,
        toggle: pause,
        seek: k => (film.currentTime = Math.min(film.duration - 0.1, k * film.duration)),
        volume: film.muted ? 0 : volume,
        sound(k) {
          film.muted = k < 0.05;
          volume = Math.max(0.1, k);
        }
      };
    },
    // Its beginning, so that it starts at once when asked for.
    fetch: () => (film.preload = 'auto'),
    // Seen (its channel is on), or not any more.
    show(on) {
      if (on === wanted) return;
      wanted = on;
      if (!on) return film.pause();
      if (film.ended) film.currentTime = 0;
      start();
    },
    hear(away) {
      film.volume = volume * Math.min(1, Math.max(0.12, 1.2 - away / 9));
    },
    // The colour it throws into the room.
    sample(t) {
      if (!app.ready || t - sampled < 0.3) return;
      sampled = t;
      drop.drawImage(film, 0, 0, 1, 1);
      const [r, gr, b] = drop.getImageData(0, 0, 1, 1).data;
      tint.setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace);
    },
    draw() {
      if (!app.ready) {
        g.fillStyle = '#000';
        g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.font = font(500, 22);
        g.textAlign = 'center';
        g.fillText('A carregar o filme', W / 2, H / 2);
        g.textAlign = 'left';
        // (The phone may have refused to start it: then this does.)
        if (TOUCH) hit(0, 0, W, H, 'Ver o filme', start);
        return;
      }
      g.clearRect(0, 0, W, H);
      if (film.ended) hit.button(W / 2 - 130, H / 2 - 34, 260, 68, 'Ver outra vez', again, 26);
      else hit(0, 0, W, H, film.paused ? 'Continuar' : 'Pôr em pausa', pause);
    },
    press(button) {
      if (button === 'ok') pause();
      else if (button === 'left' || button === 'right') film.currentTime = Math.min((film.duration || 0) - 0.1, Math.max(0, film.currentTime + (button === 'left' ? -5 : 5)));
      else if (button === 'up' || button === 'down') {
        film.muted = false;
        volume = Math.min(1, Math.max(0, Math.round(volume * 10 + (button === 'up' ? 1 : -1)) / 10));
      }
    },
    dispose() {
      film.pause();
      film.removeAttribute('src');
      picture.dispose();
      wanted = false;
    }
  };
  return app;
};

// --- The TV: a live screen ---------------------------------------------------------------------------
// It is used by pointing at it: switched on it shows what there is to see, and everything on it that can be clicked says so
// (the crosshair's label) and lights up. The remote does the same with its arrows and OK. Off, a dark glossy panel.
const CHANNELS = [
  { name: 'Apresentação', about: 'Quem sou e o que sei fazer', film: 'apresentacao' },
  { name: 'Lusora', about: 'A empresa e o que faz', film: 'lusora' },
  { name: 'Projetos', about: 'O que já construí, um a um' },
  { name: 'Sobre mim', about: 'Quem sou e o que faço' },
  { name: 'Aleluia Play', about: 'O meu percurso' }
];
const [FILM, LUSORA, PROJECTS, ABOUT, PLAY] = [0, 1, 2, 3, 4];
const HOME = -1;
const ACCENT = '#4aa8ff';
export const TV_CHANNEL_COUNT = CHANNELS.length;
export const tvScreen = () => {
  const canvas = document.createElement('canvas');
  // (Laid out on 768 × 432, painted finer.)
  const [W, H] = [768, 432];
  canvas.width = byTier(1280, 1280, 896);
  canvas.height = byTier(720, 720, 504);
  const g = canvas.getContext('2d');
  g.scale(canvas.width / W, canvas.height / H);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.premultiplyAlpha = true;
  // keyed: where it was pointed at when an arrow was pressed; the arrows' choice holds until the aim moves away.
  // at: where it is pointed at (in its own units), or null. focus: the choice the remote is on.
  const state = { on: false, channel: HOME, focus: 0, at: null, was: { x: 0, y: 0 }, movedAt: -9, held: false, keyed: null, shownAt: -9, poweredAt: -9, last: -1, project: 0, turnedAt: 0, tint: new THREE.Color('#7fb7ff') };
  const font = (weight, size) => `${weight} ${size}px "Space Grotesk", system-ui, sans-serif`;
  const wrap = (text, x, y, width, lineH) => {
    let line = '';
    for (const word of t(text).split(' ')) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > width && line) {
        g.fillText(line, x, y);
        y += lineH;
        line = word;
      } else line = test;
    }
    if (line) g.fillText(line, x, y);
  };
  // --- what can be clicked in the picture being drawn: the last one laid over the others wins
  let spots = [];
  const inside = (s, p = state.at) => p && p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h;
  // A film is playing; and whoever holds the remote has just moved it or pressed something.
  const filming = () => state.on && Boolean(CHANNELS[state.channel]?.film);
  const watching = () => filming() && Boolean(film().player);
  const attended = (time = performance.now() / 1000) => state.held && (film().player?.paused || time - Math.max(state.movedAt, state.shownAt) < 3);
  const pointed = () => spots.findLast(s => inside(s)) ?? null;
  // Adds one, and says if it is being pointed at. (No label: what it does is written on it.)
  const hit = (x, y, w, h, label, act) => {
    const spot = { x, y, w, h, label, act };
    spots.push(spot);
    return inside(spot);
  };
  const plate = (x, y, w, h, r, fill) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
  };
  hit.button = (x, y, w, h, label, act, size = 16) => {
    const hot = hit(x, y, w, h, null, act);
    plate(x, y, w, h, h / 2, hot ? '#ffffff' : 'rgba(30,38,48,0.92)');
    g.fillStyle = hot ? '#0b1016' : '#ffffff';
    g.font = font(600, size);
    g.textAlign = 'center';
    g.fillText(label, x + w / 2, y + h / 2 + size * 0.35);
    g.textAlign = 'left';
    return hot;
  };
  const play = playApp(g, W, H, font, wrap, hit);
  const films = CHANNELS.filter(c => c.film).map(c => filmApp(g, W, H, font, hit, c.film));
  const posters = films.map((_, i) => Object.assign(new Image(), { src: `/video/${CHANNELS[i].film}.webp` }));
  const film = () => films[state.channel] ?? films[0];
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  const off = () => {
    const base = g.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#16181c');
    base.addColorStop(1, '#050607');
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    const streak = g.createLinearGradient(0, 0, W, H);
    streak.addColorStop(0.3, 'rgba(255,255,255,0)');
    streak.addColorStop(0.42, 'rgba(255,255,255,0.07)');
    streak.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.fillStyle = streak;
    g.fillRect(0, 0, W, H);
  };
  const power = time => tv.toggle(time);
  const home = time => tv.setChannel(HOME, time);

  // The first picture: the two films, large, and the other three under them.
  const TILES = [[28, 92, 349, 197], [391, 92, 349, 197], [28, 303, 228, 92], [270, 303, 228, 92], [512, 303, 228, 92]];
  const menu = () => {
    g.fillStyle = '#0b0f14';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff';
    g.font = font(600, 34);
    g.fillText('O que queres ver?', 28, 62);
    hit.button(626, 30, 114, 40, 'Desligar', power);
    TILES.forEach(([x, y, w, h], i) => {
      const { name, about } = CHANNELS[i];
      if (hit(x, y, w, h, null, time => tv.setChannel(i, time)) && !state.keyed) state.focus = i;
      const on = state.focus === i;
      g.save();
      g.beginPath();
      g.roundRect(x, y, w, h, 12);
      g.clip();
      g.fillStyle = on ? '#1d4f86' : '#1a222c';
      g.fillRect(x, y, w, h);
      const poster = posters[i];
      if (poster) {
        if (poster.naturalWidth) g.drawImage(poster, 0, 0, poster.naturalWidth, poster.naturalHeight, x, y, w, h);
        const shade = g.createLinearGradient(0, y + h, 0, y + h * 0.2);
        shade.addColorStop(0, 'rgba(6,10,15,0.96)');
        shade.addColorStop(0.45, 'rgba(6,10,15,0.75)');
        shade.addColorStop(1, 'rgba(6,10,15,0)');
        g.fillStyle = shade;
        g.fillRect(x, y, w, h);
      }
      g.restore();
      if (on) {
        g.beginPath();
        g.roundRect(x, y, w, h, 12);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 4;
        g.stroke();
      }
      g.fillStyle = '#ffffff';
      if (poster) {
        plate(x + 18, y + h - 64, 46, 46, 23, on ? '#ffffff' : 'rgba(255,255,255,0.86)');
        g.fillStyle = '#0b1016';
        g.beginPath();
        g.moveTo(x + 35, y + h - 51);
        g.lineTo(x + 51, y + h - 41);
        g.lineTo(x + 35, y + h - 31);
        g.fill();
        g.fillStyle = '#ffffff';
        g.font = font(600, 25);
        g.fillText(name, x + 78, y + h - 43);
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.font = font(400, 15);
        g.fillText(about, x + 79, y + h - 22);
      } else {
        g.font = font(600, 23);
        g.fillText(name, x + 20, y + 42);
        g.fillStyle = 'rgba(255,255,255,0.78)';
        g.font = font(400, 15);
        g.fillText(about, x + 20, y + 66);
      }
    });
    state.tint.set('#5f8fff');
  };
  // One project at a time; they turn by themselves until one is chosen.
  const turn = (by, time) => {
    state.project = (state.project + by + projects.length) % projects.length;
    state.turnedAt = time + 12;
  };
  const works = () => {
    const p = projects[state.project];
    g.fillStyle = '#0c1a2b';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#8fc7ff';
    g.font = font(600, 18);
    g.fillText(`Projeto ${state.project + 1} de ${projects.length}`, 48, 66);
    g.fillStyle = '#ffffff';
    g.font = font(600, 50);
    g.fillText(p.title, 46, 122);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.font = font(500, 19);
    g.fillText(p.meta ?? '', 48, 153);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = font(400, 23);
    wrap(p.summary ?? '', 48, 200, W - 96, 32);
    let x = 48;
    g.font = font(500, 16);
    (p.tags ?? []).forEach(tag => {
      const tw = g.measureText(tag).width + 26;
      if (x + tw > W - 48) return;
      plate(x, 312, tw, 32, 16, 'rgba(74,168,255,0.2)');
      g.fillStyle = '#cfe6ff';
      g.fillText(tag, x + 13, 333);
      x += tw + 9;
    });
    hit(0, 0, W, H, 'Projeto seguinte', time => turn(1, time));
    state.tint.set('#5f8fff');
  };
  const me = () => {
    g.fillStyle = '#0c1a2b';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = font(600, 46);
    g.fillText(profile.fullName, W / 2, 128);
    g.fillStyle = '#8fc7ff';
    g.font = font(500, 25);
    g.fillText(profile.role, W / 2, 168);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = font(400, 23);
    wrap(profile.tagline ?? '', W / 2, 232, W - 170, 33);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.font = font(500, 18);
    g.fillText([profile.status, profile.location].filter(Boolean).join(' · '), W / 2, 334);
    g.textAlign = 'left';
    state.tint.set('#6fd0ff');
  };
  const pictures = {
    [HOME]: menu,
    [FILM]: () => film().draw(),
    [LUSORA]: () => film().draw(),
    [PROJECTS]: works,
    [ABOUT]: me,
    [PLAY]: t => {
      play.draw(t);
      state.tint.set(play.tint);
    }
  };
  // Along the bottom, while it is pointed at (or the remote has just been used): back to the start, what is playing, off.
  const controls = () => {
    const y = H - 62;
    const shade = g.createLinearGradient(0, H, 0, H - 110);
    shade.addColorStop(0, 'rgba(5,8,12,0.94)');
    shade.addColorStop(0.6, 'rgba(5,8,12,0.75)');
    shade.addColorStop(1, 'rgba(5,8,12,0)');
    g.fillStyle = shade;
    g.fillRect(0, H - 110, W, 110);
    hit.button(24, y, 86, 42, 'Início', home);
    hit.button(W - 122, y, 98, 42, 'Desligar', power);
    const player = filming() ? film().player : state.channel === PLAY ? play.player : null;
    if (state.channel === PROJECTS) {
      hit.button(W / 2 - 134, y, 126, 42, 'Anterior', time => turn(-1, time));
      hit.button(W / 2 + 8, y, 126, 42, 'Seguinte', time => turn(1, time));
    }
    if (!player) return;
    const hot = hit(120, y, 42, 42, player.paused ? 'Continuar' : 'Pôr em pausa', player.toggle);
    plate(120, y, 42, 42, 21, hot ? '#ffffff' : 'rgba(30,38,48,0.92)');
    g.fillStyle = hot ? '#0b1016' : '#ffffff';
    if (player.paused) {
      g.beginPath();
      g.moveTo(135, y + 12);
      g.lineTo(150, y + 21);
      g.lineTo(135, y + 30);
      g.fill();
    } else [133, 143].forEach(x => g.fillRect(x, y + 12, 6, 18));
    // A line to be clicked anywhere along it.
    const line = (x, w, k, label, act) => {
      const on = hit(x - 6, y, w + 12, 42, label, () => act(Math.min(1, Math.max(0, (state.at.x - x) / w))));
      spots.at(-1).line = true;
      const thick = on ? 10 : 6;
      plate(x, y + 21 - thick / 2, w, thick, thick / 2, 'rgba(255,255,255,0.32)');
      if (k > 0) plate(x, y + 21 - thick / 2, Math.max(thick, w * k), thick, thick / 2, ACCENT);
      if (on) plate(x + w * Math.min(1, Math.max(0, (state.at.x - x) / w)) - 1.5, y + 9, 3, 24, 1.5, '#ffffff');
      return on;
    };
    const wide = player.sound ? 226 : 360;
    const at = Math.min(1, Math.max(0, ((state.at?.x ?? 0) - 178) / wide));
    line(178, wide, player.at / player.total, `Saltar para ${clock(at * player.total)}`, player.seek);
    g.fillStyle = '#ffffff';
    g.font = font(500, 15);
    g.fillText(`${clock(player.at)} / ${clock(player.total)}`, 178 + wide + 14, y + 26);
    if (!player.sound) return;
    g.fillText('Som', 502, y + 26);
    line(542, 88, player.volume, player.volume ? 'Volume' : 'Ligar o som', player.sound);
  };
  off();
  // away: how far the visitor stands (metres).
  const update = (time, away = 4) => {
    films.forEach((f, i) => (f.show(state.on && state.channel === i), f.hear(away)));
    if (time - state.last < 1 / 31) return;
    state.last = time;
    if (!state.on) {
      if (state.painted !== 'off') {
        spots = [];
        off();
        texture.needsUpdate = true;
        state.painted = 'off';
      }
      return;
    }
    // (Drawn and sent to the card again only when something in it is not as it was; the app's covers move, 15 a second.)
    const player = filming() ? film().player : state.channel === PLAY ? play.player : null;
    const shown = state.channel !== HOME && Boolean(watching() ? attended(time) : state.at || time - state.shownAt < 4 || player?.paused);
    const spot = pointed();
    if (state.channel === PROJECTS && time - state.turnedAt > 7) turn(1, time - 12);
    const now = [lang(), state.channel, state.focus, state.project, shown, spot && `${spot.x},${spot.y}`, spot?.line && Math.round(state.at.x / 3), time - state.poweredAt < 0.5 ? time : 0, posters.every(p => p.complete), shown && player && [Math.floor(player.at), player.paused, player.volume].join(), filming() && [film().ready, Boolean(film().player)].join(), state.channel === PLAY && Math.floor(time * 15)].join();
    if (filming()) {
      film().sample(time);
      state.tint.copy(film().tint);
    }
    if (now === state.painted) return;
    state.painted = now;
    spots = [];
    pictures[state.channel](time);
    if (shown) controls();
    // Switching on: the picture opens out from a line.
    const t = time - state.poweredAt;
    if (t < 0.4) {
      const open = (H / 2) * (t / 0.4);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H / 2 - open);
      g.fillRect(0, H / 2 + open, W, H / 2 - open);
    }
    texture.needsUpdate = true;
  };
  const tv = {
    texture,
    // A film is playing and can be heard.
    get sounding() {
      return Boolean(watching() && !film().player.paused && film().player.volume);
    },
    // The film's own picture, to go behind that one, while it is what is on.
    get film() {
      return filming() && film().ready ? film().picture : null;
    },
    get on() {
      return state.on;
    },
    get channel() {
      return state.channel;
    },
    tint: state.tint,
    update,
    dispose: () => films.forEach(f => f.dispose()),
    // Pointed at (u, v: 0 to 1, from the lower left), or not (null).
    // held: the remote is in the hand. Without it a film is only watched: nothing comes up over it.
    point(u, v, held = false) {
      state.held = held;
      state.at = u === null || u < 0 || u > 1 || v < 0 || v > 1 || (watching() && !held) ? null : { x: u * W, y: (1 - v) * H };
      if (!state.at) return;
      if (state.keyed && Math.hypot(state.keyed.x - state.at.x, state.keyed.y - state.at.y) > 30) state.keyed = null;
      if (Math.hypot(state.was.x - state.at.x, state.was.y - state.at.y) > 2) state.movedAt = performance.now() / 1000;
      state.was = state.at;
    },
    // What a click where it is pointed at does (the crosshair's label), and doing it.
    get label() {
      if (!state.on) return 'Ligar a televisão';
      return watching() && !attended() ? null : pointed()?.label ?? null;
    },
    click(time) {
      if (!state.on) tv.toggle(time);
      else pointed()?.act(time);
      state.shownAt = time;
      state.last = -1;
    },
    // (Any film's picture: what shows them is built with it.)
    picture: films[0].picture,
    fetch: () => films.forEach(f => f.fetch()),
    toggle(time) {
      state.on = !state.on;
      if (state.on) state.channel = HOME;
      state.poweredAt = state.shownAt = time;
      state.last = -1;
    },
    // What the remote's OK button does now.
    get action() {
      if (!state.on) return 'Ligar a televisão';
      if (state.channel === HOME) return `Ver ${CHANNELS[state.focus].name}`;
      return state.channel === PLAY ? play.action : filming() ? film().action : state.channel === PROJECTS ? 'Projeto seguinte' : 'Voltar ao início';
    },
    // Straight to a channel (switching the TV on if need be); -1 is the start.
    setChannel(n, time) {
      if (!state.on) tv.toggle(time);
      const many = CHANNELS.length + 1;
      state.channel = ((((n + 1) % many) + many) % many) - 1;
      if (state.channel !== HOME) state.focus = state.channel;
      state.turnedAt = time;
      state.shownAt = time;
      state.last = -1;
      // (At once, on a phone: a film with sound may only be started by the finger that asked for it.)
      if (TOUCH) films.forEach((f, i) => f.show(state.channel === i));
    },
    // A button of the remote: power, next, prev, up, down, left, right, ok, back. Off, any of them switches it on.
    press(button, time) {
      state.last = -1;
      state.shownAt = time;
      const { channel, focus } = state;
      state.keyed = state.at;
      if (button === 'power' || !state.on) tv.toggle(time);
      else if (button === 'next') tv.setChannel(channel + 1, time);
      else if (button === 'prev') tv.setChannel(channel - 1, time);
      else if (channel === HOME) {
        if (button === 'ok') tv.setChannel(focus, time);
        else if (button === 'left') state.focus = focus === PROJECTS ? focus : Math.max(0, focus - 1);
        else if (button === 'right') state.focus = Math.min(CHANNELS.length - 1, focus + 1);
        else if (button === 'down') state.focus = [PROJECTS, PLAY][focus] ?? focus;
        else if (button === 'up') state.focus = focus > LUSORA ? (focus === PLAY ? LUSORA : FILM) : focus;
      } else if (channel === PLAY) {
        if (!play.press(button, time)) home(time);
      } else if (button === 'back') home(time);
      else if (CHANNELS[channel].film) film().press(button);
      else if (channel === PROJECTS) turn(button === 'left' || button === 'down' ? -1 : 1, time);
      else if (button === 'ok') home(time);
    }
  };
  return tv;
};
