import { listen, play, sustain } from './sounds.js';

// Which thing in the office makes which sound, and when. What moves by itself is listened to as it moves (the arms, the
// guide, the door); what is clicked answers in toggled().
const clamp = x => Math.min(1, Math.max(0, x));
const JOINTS = ['yaw', 'a', 'b', 'c', 'roll'];

/** parts: { core, cell, rover, servers, holo, mark, clock, chair, drawers: [...], wall (see office.js), bin, tv }. */
export function buildSoundscape({ core, cell, rover, servers, holo, mark, clock, chair, drawers, wall, bin, tv }) {
  const arms = cell.arms.map(arm => ({ arm, was: null, effort: 0 }));
  let was = { flash: 0, on: core.on, chairX: chair.position.x, chairZ: chair.position.z, dim: 0 };
  let strikes = 0;
  let rolling = 0;
  const from = object => ({ at: object });

  return {
    // id was clicked, and did something (now: what is open, see office.js).
    toggled(id, now) {
      if (id.startsWith('interruptor-')) play('interruptor', { at: wall.switches[Number(id.slice(12))], volume: 0.7, near: 2.5 });
      else if (id.startsWith('braco-')) play('botao', { ...from(cell.root), volume: 0.6 });
      else if (id === 'nucleo') play('botao', { ...from(core.root), volume: 0.7, rate: 0.8 });
      else if (id.startsWith('mesa-') || id === 'holograma') play('botao', { ...from(holo.root), volume: 0.5, rate: 1.15 });
      else if (id.startsWith('lusora-')) play('botao', { ...from(mark.root), volume: 0.5, rate: 1.25 });
      else if (id === 'guia') play('botao', { ...from(rover.root), volume: 0.5, rate: 1.4 });
      else if (id === 'tv') play('comando', { volume: 0.4 });
      else if (id === 'balde') play('papel', { volume: 0.6 });
      else if (id === 'varanda') play(now.varanda ? 'porta-abrir' : 'porta-fechar', { at: wall.door, volume: 0.9, rate: 1.22, near: 2 });
      else if (id === 'vidro') return; // (the glass darkens without a sound)
      else {
        const drawer = drawers.flatMap(set => set.list).find(d => d.id === id);
        if (drawer) play(drawer.open ? 'gaveta-abrir' : 'gaveta-fechar', { at: drawer.aim, volume: 0.65, rate: drawer.open ? 1.3 : 1.15 });
      }
    },
    landed: () => play('papel-cai', { at: bin.root, volume: 0.7 }),
    update(dt, { dim, seated }) {
      if (dt <= 0) return;
      // The core: soft low air, barely there until it is open; a breath each time another ring takes light, higher every time.
      if (core.flash > was.flash + 0.3) play('anel', { ...from(core.root), volume: 0.28, rate: 0.9 + 0.07 * strikes++, near: 1.5 });
      if (core.on !== was.on) strikes = 0;
      sustain('nucleo', 'nucleo', core.on ? 0.22 : 0.06, { at: core.root, near: 0.8, soft: 0.6 });
      // The arms' motors: as hard as their joints turn.
      arms.forEach((a, i) => {
        const now = a.arm.joints;
        let turning = 0;
        if (a.was) JOINTS.forEach(k => (turning += Math.min(4, Math.abs(Math.atan2(Math.sin(now[k] - a.was[k]), Math.cos(now[k] - a.was[k]))) / dt)));
        a.was = { ...now };
        const want = clamp(turning / 3.2 + (cell.splitting ? 0.35 : 0));
        a.effort += (want - a.effort) * Math.min(1, dt * 9);
        sustain(`braco-${i}`, 'servo', a.effort < 0.03 ? 0 : 0.03 + 0.15 * a.effort, { at: a.arm.root, rate: 0.72 + 0.4 * a.effort + 0.07 * i, near: 1, soft: 0.07 });
      });
      sustain('painel', 'subir', cell.sliding ? 0.42 : 0, { at: cell.root, rate: 1.05, near: 1.4, loud: true });
      // The guide's wheels.
      const speed = clamp(Math.abs(rover.at.speed) / 0.46 + Math.abs(rover.at.turn) * 0.35);
      sustain('guia', 'motor', speed < 0.05 ? 0 : 0.08 + 0.2 * speed, { at: rover.root, rate: 0.85 + 0.55 * speed, near: 0.9 });
      sustain('servidores', 'sala', 0.3, { at: servers.root, rate: 1.35, near: 0.8 });
      sustain('relogio', 'relogio', 0.5, { at: clock, near: 0.5 });
      // The chair, rolled by who sits in it.
      const moved = (Math.hypot(chair.position.x - was.chairX, chair.position.z - was.chairZ) * 2.8) / dt;
      rolling += (clamp(seated ? moved / 0.5 : 0) - rolling) * Math.min(1, dt * 10);
      sustain('cadeira', 'rodas', rolling < 0.04 ? 0 : 0.5 * rolling, { rate: 0.8 + 0.4 * rolling, soft: 0.06, loud: true });
      was = { flash: core.flash, on: core.on, chairX: chair.position.x, chairZ: chair.position.z, dim };
    },
    // camera: the ears; open: 0 shut in … 1 on the balcony; present: 0…1 (the room is coming in).
    hear(camera, open, present) {
      sustain('sala', 'sala', 0.045 * present * (1 - open), { rate: 0.8, soft: 0.5 });
      listen(camera, open, Boolean(tv.sounding), present);
    }
  };
}
