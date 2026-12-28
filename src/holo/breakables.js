import * as THREE from 'three';

// What the sword does to each thing in the office (wreck.js does the breaking): how many blows it takes, what happens
// at each, and which of the things one can click on no longer answer while it is broken. All that is not named here is
// marked by the blade as its material asks, and loses its small parts.
// hits are counted from 1; ids: the targets that go dead with it.
export function buildBreakables({ wreck, desk, tv, tvSet, tvPanel, servers, core, cell, holo, rover, chair, sofa, remote, contact, plate, mark, telescope, olive, snake, bin, pinboard, clock, portrait, spinners, areas, lighting, now }) {
  const { thing } = wreck;
  const place = (object, up = 0) => {
    const p = object.getWorldPosition(new THREE.Vector3());
    return wreck.inRoom(p).add(new THREE.Vector3(0, up, 0));
  };
  // (Where a thing that hangs is held: the middle of its top.)
  const top = object => {
    const box = new THREE.Box3().setFromObject(object);
    return wreck.inRoom(box.getCenter(new THREE.Vector3()).setY(box.max.y));
  };
  const solid = (...list) => list.forEach(m => m && (m.userData.solid = true));
  const state = { rover: true, core: true };

  // --- The screens on the desk: cracked, then dark, then in two over the arm that holds them ---
  [desk.left, desk.main, desk.right].forEach((screen, i) => {
    const { screen: glass } = screen.userData;
    thing(screen, {
      ids: [['formacao', 'projetos', 'competencias'][i]], cutAt: 3, brokenAt: 1, after: true, kind: 'plastic',
      kindOf: hit => (hit.mesh === glass || hit.mesh.parent === glass.parent ? 'glass' : undefined),
      glassy: true,
      foot: () => place(screen).setY(0.78),
      onHit(n, hit, blow, api) {
        const front = hit.mesh === glass || hit.mesh.parent === glass.parent;
        api.crack(glass, front ? hit : { ...hit, p: place(glass), n: hit.n }, 0.5);
        if (n === 1) api.fault(glass);
        else api.dark(glass);
        api.sputter(hit.p, n === 1 ? 1.2 : 2.4, n > 1);
      },
      onCut: (hit, blow, api) => api.sputter(hit.p, 3.5)
    });
  });

  // --- The television ---
  solid(tvPanel);
  thing(tvSet, {
    ids: ['tv'], cutAt: 3, brokenAt: 2, after: true, kind: 'plastic', glassy: true,
    kindOf: hit => (hit.mesh === tvPanel ? 'glass' : undefined),
    foot: () => place(tvPanel).add(new THREE.Vector3(0, 0, 0.05)),
    onHit(n, hit, blow, api) {
      api.crack(tvPanel, hit, 0.85);
      if (n === 1) api.fault(tvPanel);
      else {
        if (tv.on) tv.toggle(now());
        api.dark(tvPanel);
      }
      api.sputter(hit.p, n === 1 ? 1.4 : 3, n > 1);
    },
    before: () => tv.on && tv.toggle(now()),
    onCut: (hit, blow, api) => api.sputter(hit.p, 4)
  });

  // --- Servers: the glass door, then the machines behind it ---
  thing(servers.pane, {
    pane: true, brokenAt: 2,
    onHit(n, hit, blow, api) {
      if (n === 1) api.crack(servers.pane, hit, 0.7);
      else api.shatterPane(servers.pane, hit, blow);
    }
  });
  thing(servers.root, {
    ids: ['servidores'], brokenAt: 2, after: true,
    onHit(n, hit, blow, api) {
      api.sputter(hit.p, 1.5 + n, n > 1);
      if (n === 2) servers.kill(true);
    },
    onRepair: () => servers.kill(false)
  });

  // --- The core: its tube cracks, then falls, and the fire in it goes out ---
  thing(core.glass, {
    ids: ['nucleo'], pane: true, brokenAt: 2,
    onHit(n, hit, blow, api) {
      if (n === 1) return api.crack(core.glass, hit, 0.6);
      api.shatterPane(core.glass, hit, blow, 1.3);
      if (core.open) core.toggle();
      state.core = false;
      api.sputter(hit.p.clone().addScaledVector(blow.way, 0.3), 4);
    },
    onRepair: () => (state.core = true)
  });

  // --- The robot bench: either arm falls where it is cut; its display cracks, then falls ---
  const off = () => cell.mode !== 'desligar' && ((state.cell = true), cell.press('desligar'));
  const on = () => {
    if (state.cell && cell.mode === 'desligar') cell.press('desligar');
    state.cell = false;
  };
  const buttons = Object.keys(cell.buttons).map(id => `braco-${id}`);
  cell.arms.forEach(arm =>
    thing(arm.root, {
      ids: buttons, cutAt: 2, brokenAt: 1, after: true, kind: 'metal',
      foot: () => place(arm.root, 0.03), chain: arm.chain, along: arm.hoses,
      onHit(n, hit, blow, api) {
        off();
        api.sputter(hit.p, 2.5);
      },
      before: off,
      onCut: (hit, blow, api) => (api.sputter(hit.p, 5), api.puff(hit.p, '#2f3134', { to: 0.6, life: 2.2 })),
      onRepair: on
    })
  );
  solid(cell.screen);
  thing(cell.panel, {
    foot: () => top(cell.panel), cutAt: 2, kind: 'metal', glassy: true, kindOf: hit => (hit.mesh === cell.screen ? 'glass' : undefined),
    onHit: (n, hit, blow, api) => (api.crack(cell.screen, hit, 0.55), api.sputter(hit.p, 1.6, false)),
    onCut: (hit, blow, api) => api.sputter(hit.p, 2)
  });

  // --- The hologram table ---
  thing(holo.root, {
    ids: [...Object.keys(holo.keys).map(id => `mesa-${id}`), 'projeto', 'holograma'], cutAt: 3, brokenAt: 1, after: true, kind: 'metal', glassy: true,
    kindOf: hit => (hit.mesh === holo.glass ? 'glass' : undefined),
    onHit(n, hit, blow, api) {
      if (holo.on) (holo.press('ligar'), (state.holo = true));
      if (hit.mesh === holo.glass || n === 1) api.crack(holo.glass, hit.mesh === holo.glass ? hit : { ...hit, p: place(holo.glass), n: new THREE.Vector3(0, 1, 0) }, 0.5);
      api.sputter(hit.p, 1.4 + n);
    },
    before: () => holo.on && (holo.press('ligar'), (state.holo = true)),
    onCut: (hit, blow, api) => api.sputter(hit.p, 4),
    onRepair() {
      if (state.holo && !holo.on) holo.press('ligar');
      state.holo = false;
    }
  });

  // --- The guide robot stops where it is ---
  thing(rover.root, {
    ids: ['guia'], cutAt: 2, brokenAt: 1, after: true, kind: 'metal', stands: true, along: rover.arm.hoses,
    foot: () => place(rover.root, 0.03), chain: [rover.root, ...rover.arm.chain.slice(0, -1), [rover.arm.chain.at(-1), rover.screen]],
    onHit(n, hit, blow, api) {
      state.rover = false;
      Object.assign(rover.at, { speed: 0, turn: 0 });
      api.sputter(hit.p, 3);
    },
    before: () => ((state.rover = false), Object.assign(rover.at, { speed: 0, turn: 0 })),
    onCut: (hit, blow, api) => api.sputter(hit.p, 5),
    onRepair: () => (state.rover = true)
  });

  // --- To sit on ---
  thing(chair, { ids: ['cadeira'], cutAt: 3, kind: 'fabric', stands: true, plain: true });
  thing(sofa, { ids: ['sofa', 'comando'], cutAt: 4, kind: 'fabric', local: true, stands: true, plain: true, foot: () => place(sofa, 0.05).add(new THREE.Vector3(0, 0, 0.45)) });
  thing(remote, { ids: ['comando'], cutAt: 1, kind: 'plastic', both: true });

  // --- The contact panel ---
  let black = null; // (its glass: what in its plate is least like metal)
  plate.traverse(m => m.isMesh && (!black || m.material.metalness < black.material.metalness) && (black = m));
  thing(contact, {
    ids: ['contactos'], cutAt: 3, brokenAt: 2, after: true, kind: 'plastic', glassy: true, foot: () => place(contact).add(new THREE.Vector3(0, 0, 0.1)),
    kindOf: hit => (hit.mesh === black ? 'glass' : undefined),
    onHit(n, hit, blow, api) {
      api.crack(black, hit, 0.5);
      if (n === 2) contact.children.forEach(o => o !== plate && !o.userData.wreck && api.hide(o));
      api.sputter(hit.p, 1.4 + n, n > 1);
    }
  });

  // --- Lusora's projector ---
  thing(mark.root, {
    ids: ['lusora-marca', 'lusora-botao'], cutAt: 2, brokenAt: 1, after: true, kind: 'metal',
    onHit(n, hit, blow, api) {
      state.mark ??= mark.stop;
      mark.turn(-mark.stop);
      api.sputter(hit.p, 2.4);
    },
    before() {
      state.mark ??= mark.stop;
      mark.turn(-mark.stop);
    },
    onRepair() {
      mark.turn((state.mark ?? 2) - mark.stop);
      state.mark = null;
    }
  });

  // --- On the balcony, and the plants ---
  thing(telescope.root, { ids: ['telescopio'], cutAt: 2, kind: 'metal', stands: true, plain: true });
  thing(olive.root, { ids: ['planta-varanda'], cutAt: 3, kind: 'wood', leafy: true, stands: true, plain: true });
  thing(snake.root, {
    ids: ['planta-tv'], cutAt: 1, kind: 'ceramic', stands: true, plain: true,
    onCut: (hit, blow, api) => (api.burst(hit.p, blow, 'earth', 2), api.burst(hit.p, blow, 'leaf', 1.4))
  });

  // --- The bin: its papers jump out before it is cut ---
  const spill = (blow, api, many) => bin.balls.filter(b => b.visible && b.layers.mask).slice(0, many).forEach(ball => {
    const piece = api.free(ball, blow, { kind: 'paper' });
    if (piece) piece.v.set((Math.random() - 0.5) * 1.6, 1.6 + Math.random() * 1.2, 0.4 + Math.random() * 1.2);
  });
  thing(bin.root, {
    ids: ['balde'], cutAt: 2, kind: 'metal', stands: true, plain: true,
    onHit: (n, hit, blow, api) => spill(blow, api, 3),
    before: (hit, blow, api) => spill(blow, api, 5)
  });

  // --- The plans on the wall: cut across, the lower part comes down ---
  pinboard.papers.forEach(({ mesh: sheet, width, height, pins, shade }) => {
    const corner = (x, y) => wreck.inRoom(sheet.localToWorld(new THREE.Vector3((x * width) / 2, (y * height) / 2, 0)));
    const hanging = new Map(); // (what of it is still up: piece → its outline)
    thing(sheet, {
      cutAt: 1, kind: 'paper', sheet: true, kindOf: () => 'paper', parts: false,
      foot: () => corner(0, 1),
      pins: () => pins.map(([x, y]) => wreck.inRoom(sheet.localToWorld(new THREE.Vector3(x, y, 0)))),
      // The felt behind it is lit again where it hung (piece: what was cut now, if not the whole sheet).
      onSplit(piece, { plane }, parts) {
        const outline = piece ? hanging.get(piece) : [corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)];
        if (!outline) return;
        hanging.delete(piece);
        parts.filter(p => p.fixed).forEach(part => {
          const up = Math.sign(plane.distanceToPoint(part.pins[0]));
          const left = [];
          outline.forEach((p, i) => {
            const from = outline[(i + outline.length - 1) % outline.length];
            const [d0, d1] = [from, p].map(q => plane.distanceToPoint(q) * up);
            if (d0 > 0 !== d1 > 0) left.push(from.clone().lerp(p, d0 / (d0 - d1)));
            if (d1 > 0) left.push(p);
          });
          if (part.pins.length === 1 && left.length > 2) {
            // (By one pin only: its weight turns it, as far as the pin lets it.)
            const [pin] = part.pins;
            const heavy = left.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(left.length).sub(pin);
            const angle = Math.max(-0.42, Math.min(0.42, Math.atan2(heavy.x, -heavy.y) * -0.6));
            wreck.hang(part, pin, angle);
            const axis = new THREE.Vector3(0, 0, 1);
            left.forEach((p, i) => (left[i] = p.clone().sub(pin).applyAxisAngle(axis, angle).add(pin)));
          }
          hanging.set(part, left);
        });
        shade([...hanging.values()].map(shape => shape.map(p => [p.x, p.y])));
      },
      onRepair: () => (hanging.clear(), shade(null))
    });
  });

  // --- On the shelves ---
  thing(clock, { cutAt: 2, kind: 'wood', stands: true, plain: true });
  // (The photograph itself is never touched: its glass goes, then the frame falls as it is.)
  const { glass } = portrait.userData;
  thing(portrait, {
    pane: true, parts: false, brokenAt: 3,
    kindOf: () => (glass.layers.mask ? 'glass' : 'wood'),
    onHit(n, hit, blow, api) {
      if (n === 1) api.crack(glass, hit, 0.22);
      else if (n === 2) api.shatterPane(glass, hit, blow);
      else api.free(portrait, blow, { kind: 'wood', whole: true });
    }
  });
  spinners.forEach((s, i) => thing(s, { ids: [areas[i].id], cutAt: 1, stands: true, kind: ['plastic', 'metal', 'metal'][i], onCut: (hit, blow, api) => i && api.sputter(hit.p, 1.2, false) }));

  return {
    // Whether the robot still goes round, and the core still burns.
    get roverGoes() {
      return state.rover;
    },
    get coreBurns() {
      return state.core;
    },
    // What the room itself has, each time it is built anew: panes of glass (id: 'vidro' for those that darken), switches.
    room({ panes, switches }) {
      solid(...panes); // (what the weaker machines' glass is made of would be taken for light)
      panes.forEach(pane =>
        thing(pane, {
          pane: true, brokenAt: 2,
          onHit(n, hit, blow, api) {
            if (n === 1) api.crack(pane, hit, 1.1);
            else api.shatterPane(pane, hit, blow);
          }
        })
      );
      switches.forEach((s, i) =>
        thing(s, {
          ids: [`interruptor-${i}`], brokenAt: 1, after: true,
          onHit(n, hit, blow, api) {
            if (n > 1) return;
            state.light = lighting.ceiling;
            lighting.ceiling = 0;
            api.sputter(hit.p, 2.2);
          },
          onRepair: () => (lighting.ceiling = state.light ?? 1)
        })
      );
    }
  };
}
