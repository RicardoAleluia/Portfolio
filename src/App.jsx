import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GridScan from './GridScan';
import Stage3D from './Stage3D';
import Hud from './Hud';
import Boot from './Boot';
import Cursor from './Cursor';
import Matrix from './Matrix';
import { Eyepiece, ScreenNav } from './Closeup';
import ProjectModal from './ProjectModal';
import HoloDesktop from './HoloDesktop';
import BugScore from './BugScore';
import { UNFOLD_TIME } from './lib/unfold';
import HoloLabels from './HoloLabels';
import Info, { About } from './Info';
import { FADE_DEPTH, layout, PORTALS, ROOM_DEPTH, SHOWCASE, travelAt, UNFOLD_AT } from './layout';
import { profile, stack } from './content';
import { runCommand } from './commands';
import * as audio from './lib/audio';
import { loadSounds, play, startSounds } from './holo/sounds';
import { lisbonHour } from './lib/time';
import { mouseHeld, releaseMouse, takeMouse } from './lib/mouse';
import { CARD, FALLEN, isHigh, openAgain, opening, TIER, TOUCH } from './lib/tier';
import { useLang } from './i18n';
import Languages from './Languages';
import Touch from './Touch';
import Sideways, { Swipe } from './Sideways';
import { barsShown, CAN_FILL, fill, PHONE } from './lib/fullscreen';
import { useMedia } from './lib/media';

// The letters first: the room's signs and screens are painted with them as it is built. (Four seconds at most.)
const FONTS = ["500 20px 'Space Grotesk'", "600 20px 'Space Grotesk'", "400 20px 'JetBrains Mono'", "500 20px 'JetBrains Mono'", "600 20px 'JetBrains Mono'"];
const letters = Promise.race([
  Promise.all(FONTS.map(f => document.fonts?.load(f, 'Aãç€→'))).catch(() => null),
  new Promise(resolve => window.setTimeout(resolve, 4000))
]);
const loadScene = () => Promise.all([import('./HoloScene'), letters]).then(([scene]) => scene);
const HoloScene = lazy(loadScene);

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
// What the loading screen waits for, and how much of the wait each is. ('scene': all the room, made ready.)
const BOOT_TASKS = { webgl: 0.04, fonts: 0.04, robot: 0.08, data: 0.02, sounds: 0.06, scene: 0.76 };
const ANGER_LINES = {
  1: 'Ei! Isso faz cócegas.',
  3: 'Estou a tentar trabalhar aqui...',
  5: 'Hmm. Vais continuar?',
  7: 'Último aviso, visitante.',
  9: '...'
};

// Should the room fail to open (or fall over later on), never an empty page: it is opened again, on the weaker machines
// with less in it if it was too much for them, and when there is no more to try the same content is there as a plain page.
class Safe extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    console.error(error);
    openAgain(Boolean(error?.heavy) || /webgl|allocation|out of memory/i.test(error?.message ?? ''));
  }
  render() {
    return this.state.failed ? <Info trouble="again" /> : this.props.children;
  }
}

export default function App() {
  // (No 3D on this machine: the same content, as a plain page.)
  return TIER === 'none' ? <Info trouble={CARD !== null || FALLEN ? 'again' : 'card'} /> : <Safe><Experience /></Safe>;
}

function Experience() {
  const reduce = useMedia('(prefers-reduced-motion: reduce)');
  const touch = TOUCH;
  // A phone has to be turned on its side (Sideways.jsx), but for one that can't be: that one stays as it is.
  const [stays, setStays] = useState(false);
  const upright = useMedia('(orientation: portrait)') && PHONE && !stays;
  // And on an iPhone the browser's bars have to be scrolled away (but where they won't go).
  const [bars, setBars] = useState(barsShown);
  const [barred, setBarred] = useState(false);
  useEffect(() => {
    if (!PHONE || CAN_FILL) return undefined;
    const update = () => setBars(barsShown());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const unready = upright || (bars && !barred);
  const night = useMemo(() => lisbonHour() < 6, []);

  const viewRef = useRef(null);
  // A reload (or a link like /#lusora) starts right there: camera, scroll and robot included.
  const startIndex = useRef(Math.max(0, layout.findIndex(s => s.id === decodeURIComponent(window.location.hash.slice(1))))).current;
  const travelRef = useRef(travelAt(startIndex));
  const openRef = useRef(0); // 0..1: the room unfolding into space (GridScan writes, HoloScene reads)
  const controlRef = useRef(null);
  const terminalRef = useRef(null);
  const enterRef = useRef(null);
  const languagesRef = useRef(null);
  const labelsRef = useRef(new Map());
  const alertTimer = useRef(0);

  const [tasks, setTasks] = useState({});
  const [booted, setBooted] = useState(false);
  const [sceneLoaded, setSceneLoaded] = useState(0);
  const [loadingWhat, setLoadingWhat] = useState('A carregar a página');
  const [entered, setEntered] = useState(false);
  // At the very start the tunnel waits for the ENTRAR button (scroll does nothing until then);
  // pressing it turns the holographic grid into a real room. A reload further in skips this.
  const [started, setStarted] = useState(startIndex > 0);
  const [going, setGoing] = useState(false); // ENTRAR is pressed (a phone may still have to be turned)
  const [robotReady, setRobotReady] = useState(false);
  const [section, setSection] = useState(startIndex);
  const [hoverId, setHoverId] = useState(null);
  const [openItem, setOpenItem] = useState(null);
  const [desktop, setDesktop] = useState(false);
  // The computer hologram opens its desktop; every other hologram opens its detail card.
  const onOpenItem = useCallback(item => (item?.desktop ? setDesktop(true) : setOpenItem(item)), []);
  const closeDesktop = useCallback(() => {
    setDesktop(false);
    setScreen(null);
    // Coming from the room's PC: lean back from the screen to where the visitor was.
    controlRef.current?.unfocus?.();
    // (The fingers have the room again at once.)
    if (TOUCH) takeMouse();
  }, []);
  const [stackOn, setStackOn] = useState(false);
  const [alert, setAlert] = useState(false);
  const [matrix, setMatrix] = useState(false);
  const [glitch, setGlitch] = useState(0);
  const [muted, setMuted] = useState(audio.isMuted);

  // --- Boot: real loading tasks -------------------------------------------------------------
  const complete = useCallback(id => setTasks(t => (t[id] ? t : { ...t, [id]: true })), []);

  useEffect(() => {
    letters.then(() => complete('fonts'));
    loadSounds().finally(() => complete('sounds'));
    loadScene().finally(() => complete('robot'));
    fetch(profile.cv, { method: 'HEAD' })
      .catch(() => null)
      .finally(() => complete('data'));
    // Never get stuck on the boot screen.
    // (A slower machine is given the time it takes: let in before all of it is ready, it would stand still at every step.
    // Only the time it is in front of the visitor counts: put aside, a page hardly gets anything done.)
    const open = () => Object.keys(BOOT_TASKS).forEach(complete);
    let waited = 0;
    const id = isHigh ? window.setTimeout(open, 60000) : window.setInterval(() => !document.hidden && (waited += 1) === 150 && open(), 1000);
    opening.begin();
    return () => {
      window.clearTimeout(id); // (an interval too)
      opening.end();
    };
  }, [complete]);
  useEffect(() => {
    if (tasks.scene) opening.done();
  }, [tasks.scene]);
  // The card has given up on the room (too much for it, or taken away while the page was in the background): what is
  // left of it can't be mended, so it is opened again, with less in it if it was too much.
  const [lost, setLost] = useState(false);
  const onLost = useCallback(() => openAgain(true) || setLost(true), []);
  if (lost) throw new Error('App: the card is gone');

  const onLoad = useCallback((part, doing) => {
    if (doing) setLoadingWhat(doing);
    setSceneLoaded(was => Math.max(was, part));
    if (part >= 1) complete('scene');
  }, [complete]);
  const bootTarget = Object.entries(BOOT_TASKS).every(([id]) => tasks[id]) ? 1 : Math.min(0.99, Object.entries(BOOT_TASKS).reduce((sum, [id, share]) => sum + share * (tasks[id] ? 1 : id === 'scene' ? sceneLoaded : 0), 0));

  // --- Scroll drives the camera through the tunnel ------------------------------------------
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const f = window.scrollY / window.innerHeight;
      travelRef.current = travelAt(f);
      controlRef.current?.wake();
      setSection(Math.min(layout.length - 1, Math.max(0, Math.round(f))));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // We restore the position ourselves (the browser would do it too late, after we read 0).
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    window.scrollTo(0, startIndex * window.innerHeight);
    update();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Remember the section in the URL (#projetos; the first one is just #labs, see Home.jsx) so a reload (or a shared link) comes back to it.
  useEffect(() => {
    if (!entered) return;
    const url = new URL(window.location.href);
    url.hash = section > 0 ? layout[section].id : 'labs';
    window.history.replaceState(window.history.state, '', url);
  }, [section, entered]);

  const goToSection = useCallback(
    index => {
      setStarted(true);
      window.scrollTo({ top: index * window.innerHeight, behavior: reduce ? 'auto' : 'smooth' });
    },
    [reduce]
  );

  // --- Global classes -------------------------------------------------------------------------
  useEffect(() => {
    const root = document.documentElement;
    // (Under a finger the page would scroll away with the room.)
    root.classList.toggle('is-locked', !entered || !started || TOUCH);
    root.classList.toggle('is-alert', alert);
    root.classList.toggle('is-night', night);
  }, [entered, started, alert, night]);

  useEffect(
    () => () => document.documentElement.classList.remove('is-locked', 'is-alert', 'is-night'),
    []
  );

  // --- Sound ------------------------------------------------------------------------------------
  useEffect(() => audio.onMuteChange(setMuted), []);

  useEffect(() => {
    const onDown = event => {
      audio.unlock();
      startSounds();
      // The computer's own mouse and keyboard; M: no sound at all, or all of it again.
      const typing = event.target.closest?.('input, textarea, [contenteditable="true"]');
      if (event.target.closest?.('.desk-screen')) play(event.type === 'keydown' ? 'tecla' : 'rato', { volume: 0.45, every: 0.02 });
      if (event.type === 'keydown' && event.key.toLowerCase() === 'm' && !typing && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) audio.setMuted(!audio.isMuted());
      if (event.type === 'pointerdown' && !event.target.closest?.('[data-ui]')) audio.whoosh(0.4);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onDown);
    // (A finger only counts as a click, and may only start the sound, once it is lifted.)
    if (TOUCH) ['pointerup', 'click'].forEach(type => window.addEventListener(type, startSounds));
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onDown);
      ['pointerup', 'click'].forEach(type => window.removeEventListener(type, startSounds));
    };
  }, []);

  // --- Easter eggs ------------------------------------------------------------------------------
  const say = useCallback((lines, kind) => terminalRef.current?.say(lines, kind) ?? [], []);

  const triggerAlert = useCallback(() => {
    setAlert(true);
    audio.alarm();
    say(['ALERTA: código Konami detetado.', 'Modo festa ativado. Não contes a ninguém.']);
    window.clearTimeout(alertTimer.current);
    alertTimer.current = window.setTimeout(() => setAlert(false), 9000);
  }, [say]);

  useEffect(() => {
    let position = 0;
    const onKey = event => {
      if (event.target.closest?.('input, textarea')) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      position = key === KONAMI[position] ? position + 1 : key === KONAMI[0] ? 1 : 0;
      if (position === KONAMI.length) {
        position = 0;
        triggerAlert();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(alertTimer.current);
    };
  }, [triggerAlert]);

  // --- Robot ----------------------------------------------------------------------------------
  const onRobotClick = useCallback(
    count => {
      audio.blip(260 + count * 70, 0.06, 0.03);
      if (ANGER_LINES[count]) say(ANGER_LINES[count]);
    },
    [say]
  );
  const onExplode = useCallback(() => {
    audio.crackle();
    say('CHEGA! ERRO CRÍTICO. A desintegrar...');
  }, [say]);
  const onReassembled = useCallback(() => {
    audio.whoosh(0.8);
    say('...Pronto. Recomposto. Onde é que íamos?');
  }, [say]);
  const onRobotReady = useCallback(() => setRobotReady(true), []);
  // First person in the real room: the mouse is captured (pointer lock) to look around, a dot in
  // the middle aims, and clicking a screen or the PC opens what it stands for.
  const [locked, setLocked] = useState(false);
  const [aimed, setAimed] = useState(null);
  useEffect(() => {
    const onChange = () => setLocked(mouseHeld());
    document.addEventListener('pointerlockchange', onChange);
    return () => document.removeEventListener('pointerlockchange', onChange);
  }, []);
  // The chair: sit down (WASD then rolls it around, Space / E stands up). Any screen or the PC:
  // lean in to the middle screen and open the desktop on it.
  const [seated, setSeated] = useState(false);
  // Where the visitor last sat to watch TV: 'sofa'.
  const [seat, setSeat] = useState(null);
  // The sword in hand (HoloScene: click it on the shelf; G puts it back).
  const [sword, setSword] = useState(false);
  const [harmed, setHarmed] = useState(false); // (something is broken: C mends it)
  const [remote, setRemote] = useState(false);
  // Up close to the boards the contact panel or Lusora's card: 'quadro' (all of it), 'foto' (one of its sheets), 'painel', 'cartao' or 'texto' (a card with nothing to click but the way back).
  const [closeUp, setCloseUp] = useState(null);
  // One of the desk's screens fills the view: 'formacao', 'projetos' (the computer) or 'competencias'.
  const [screen, setScreen] = useState(null);
  const setupRef = useRef(null); // (HoloScene: where each thing is)
  // What the telescope shows: { power, name, away }, or null.
  const [scope, setScope] = useState(null);
  const planRef = useRef(null); // (the canvas of its map, drawn by HoloScene)
  const showScreen = useCallback((id, info) => {
    setScreen(id);
    setDesktop(false);
    // The computer is a live desktop once the camera has arrived; the others are read on the screen itself.
    controlRef.current?.focus?.(info ?? setupRef.current?.(id), id === 'projetos' && !setupRef.current?.broken?.(id) ? () => setDesktop(true) : undefined);
  }, []);
  const leaveScreens = useCallback(() => {
    setScreen(null);
    setDesktop(false);
    controlRef.current?.unfocus?.();
    // (In answer to a click or a key: the mouse turns the view again.)
    takeMouse();
  }, []);
  const onSetupClick = useCallback((id, info, view) => {
    // A click on nothing while seated: get up.
    if (!id) {
      controlRef.current?.stand?.();
      return;
    }
    // The boards, one of their sheets or the contact panel (no info: back to where the visitor was).
    if (id === 'cortica') {
      if (info) controlRef.current?.focus?.(info);
      else controlRef.current?.unfocus?.();
      setCloseUp(info ? view : null);
      return;
    }
    if (id === 'cadeira') {
      controlRef.current?.sit?.(info);
      return;
    }
    // The telescope: up to its eyepiece, and back. A plant to water, the same.
    if (id === 'telescopio' || id.startsWith('planta-')) {
      if (info) controlRef.current?.approach?.(info);
      else controlRef.current?.rise?.();
      return;
    }
    // The sofa: sit, facing the TV.
    if (id === 'sofa') {
      if (info) {
        setSeat(id);
        controlRef.current?.rest?.(info);
      }
      return;
    }
    // (Once this click is over: let go in the middle of it, the mouse would be taken again by the same click.)
    window.setTimeout(releaseMouse, 0);
    showScreen(id, info);
  }, [showScreen]);
  // The room and all that stands in it is there: only now can it be walked.
  useLang(); // (every text below is said again when it changes)
  const [formed, setFormed] = useState(startIndex > 0);
  const onFormed = useCallback(() => setFormed(true), []);
  const enter = useCallback(() => {
    audio.unlock();
    // The terminal goes with LUX: give the keys back to the room (WASD walks).
    document.activeElement?.blur?.();
    // Only now does the page take the mouse and the whole screen: while it loads, both are the visitor's.
    // (The mouse first: asking for the screen uses up the click.)
    takeMouse();
    fill();
    setGoing(true);
    if (!unready) setStarted(true);
    controlRef.current?.wake();
  }, [unready]);
  useEffect(() => {
    if (going && !unready) setStarted(true);
  }, [going, unready]);
  // From then on a phone keeps the whole screen: lost (as it is turned, or on coming back from another app), it is taken
  // again as the phone turns or at the next touch.
  useEffect(() => {
    if (!PHONE || !going) return undefined;
    if (!CAN_FILL) {
      // (Sideways.css: there is something to scroll.)
      document.documentElement.classList.add('is-long');
      return () => document.documentElement.classList.remove('is-long');
    }
    const turned = window.screen.orientation;
    turned?.addEventListener?.('change', fill);
    window.addEventListener('pointerup', fill, true);
    return () => {
      turned?.removeEventListener?.('change', fill);
      window.removeEventListener('pointerup', fill, true);
    };
  }, [going]);
  // --- Bug asteroids, out in space -------------------------------------------------------------
  const gameRef = useRef(null);
  const [game, setGame] = useState(null);
  const startGame = useCallback(() => {
    if (!gameRef.current) return false;
    gameRef.current.start();
    return true;
  }, []);
  // Phases: null → 'intro' (LUX presents the game, centred) → 'countdown' (3 2 1, LUX steps left,
  // the bubble closes) → 'playing' → 'over' (score board).
  const [phase, setPhase] = useState(null);
  const [count, setCount] = useState(0);
  const gameOn = phase === 'countdown' || phase === 'playing' || phase === 'over';
  const timers = useRef([]);
  const later = useCallback((ms, fn) => timers.current.push(window.setTimeout(fn, ms)), []);
  const clearTimers = useCallback(() => {
    timers.current.forEach(id => window.clearTimeout(id));
    timers.current = [];
  }, []);
  const beginCountdown = useCallback(() => {
    clearTimers();
    gameRef.current?.stop();
    setGame(null);
    setPhase('countdown');
    [3, 2, 1].forEach((n, i) =>
      later(400 + i * 900, () => {
        setCount(n);
        audio.blip(660, 0.09, 0.035, 'triangle');
      })
    );
    later(400 + 3 * 900, () => {
      setCount(0);
      audio.blip(1320, 0.18, 0.04, 'triangle');
      setPhase(startGame() ? 'playing' : null);
    });
  }, [clearTimers, later, startGame]);
  const endGameFlow = useCallback(() => {
    clearTimers();
    gameRef.current?.stop();
    setGame(null);
    setPhase(null);
    setCount(0);
  }, [clearTimers]);
  // Set once the room has opened for the first time: from then on, in space, the game can always
  // be (re)started from the dock, and LUX can be walked around between games.
  const [unfolded, setUnfolded] = useState(false);
  // The room at the end of the tunnel only opens into space when the button on its back wall is
  // pressed; leaving the last section closes it again.
  // Pressing it first dissolves the card on the back wall (cardOut); once it is gone, the walls go.
  const [opened, setOpened] = useState(false);
  const [cardOut, setCardOut] = useState(false);
  const exitRef = useRef(null);
  const openSpace = useCallback(() => {
    audio.unlock();
    audio.whoosh(0.35);
    setCardOut(true);
  }, []);
  const onCardGone = useCallback(() => setOpened(true), []);
  useEffect(() => {
    if (section === layout.length - 1) return;
    setOpened(false);
    setCardOut(false);
  }, [section]);
  const onUnfold = useCallback(() => {
    setUnfolded(true);
    audio.whoosh(0.6);
    setPhase('intro');
    // One line at a time, each given enough time to be read before the next.
    let at = 0;
    [
      ['Bem-vindo ao lado de fora.', 2400],
      ['Mas atenção: há bugs à solta no espaço e vêm direitos a mim!', 3800],
      ['Clica nas naves-bug para as eliminar antes que cheguem a produção.', 5200],
      ['Quando estiveres preparado, carrega em JOGAR. Até lá podes andar comigo com WASD.', 1200]
    ].forEach(([line, read]) => {
      later(at, () => say(line));
      at += read;
    });
    // The game never starts on its own: once LUX has explained it, the JOGAR button appears.
    later(at, () => setPhase(null));
  }, [say, later]);
  // Esc leaves a game half-way (the replay dock comes back).
  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'playing') return undefined;
    const onKey = event => {
      if (event.key === 'Escape') endGameFlow();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, endGameFlow]);
  // Out in space and not playing: the replay dock is up, WASD walks LUX, right-drag moves the view.
  const roaming = unfolded && opened && section === layout.length - 1 && !phase && !desktop && !openItem;
  // Leaving the space section cancels everything.
  useEffect(() => {
    if (section !== layout.length - 1 && phase) endGameFlow();
  }, [section, phase, endGameFlow]);
  useEffect(() => clearTimers, [clearTimers]);
  const onGameEvent = useCallback(
    event => {
      if (event.type === 'stop') {
        setGame(null);
        return;
      }
      if (event.type === 'end') setPhase('over');
      setGame({ ...event, active: event.type !== 'end' });
      if (event.type === 'start') audio.blip(880, 0.1, 0.03);
      if (event.type === 'kill') audio.blip(1500, 0.05, 0.03, 'sawtooth');
      if (event.type === 'leak') {
        audio.blip(120, 0.25, 0.05, 'sawtooth');
        say(`'${event.name}' chegou a produção! (${event.lives} ${event.lives === 1 ? 'vida' : 'vidas'})`);
      }
      if (event.type === 'end') {
        audio.crackle();
        say([
          `Os bugs venceram... desta vez. ${event.score} pontos, ${event.killed} bugs eliminados.`,
          'Carrega em JOGAR quando quiseres tentar outra vez. Entretanto anda comigo com WASD.'
        ]);
      }
    },
    [say]
  );

  const onPortal = useCallback(() => {
    audio.whoosh(1);
    if (!reduce) setGlitch(g => g + 1);
  }, [reduce]);

  const api = useMemo(
    () => ({
      say,
      update: (id, lines) => terminalRef.current?.update(id, lines),
      clear: () => terminalRef.current?.clear(),
      goTo: id => goToSection(Math.max(0, layout.findIndex(s => s.id === id))),
      showStack: () => setStackOn(true),
      openDesktop: () => setDesktop(true),
      startGame: beginCountdown,
      openSpace,
      inSpace: () => (openRef.current ?? 0) >= UNFOLD_TIME * 0.9,
      matrix: () => setMatrix(true)
    }),
    [say, goToSection, beginCountdown, openSpace]
  );

  // On a phone "back" closes what is open, as it does everywhere else there; it only leaves when nothing is.
  // (A sheet of the boards is one step further in than the board it is on.)
  const depth = (desktop || screen || openItem ? 1 : 0) + (closeUp === 'foto' ? 2 : closeUp || scope ? 1 : 0);
  const closeRef = useRef(null);
  closeRef.current = () => {
    if (openItem) closeModal();
    else if (screen || desktop) leaveScreens();
    else document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  };
  // (How many steps there are in the browser's history to go back from: some may be there from before a reload. They are
  // only ever put there when something is opened by a finger, as the browser skips the ones that a page adds by itself.)
  const ahead = useRef(TOUCH ? Number(window.history.state?.over) || 0 : 0);
  useEffect(() => {
    if (!TOUCH) return undefined;
    while (ahead.current < depth) window.history.pushState({ ...window.history.state, over: (ahead.current += 1) }, '');
    const onBack = () => {
      const at = Number(window.history.state?.over) || 0;
      const gone = at < ahead.current; // (not so when it was the page that took the step back, just below)
      ahead.current = at;
      if (gone && depth > at) closeRef.current();
    };
    window.addEventListener('popstate', onBack);
    // (Closed by its own button the step is taken back too: a moment later, as one thing often opens when another closes.)
    const id = ahead.current > depth ? window.setTimeout(() => {
      const steps = depth - ahead.current;
      ahead.current = depth;
      if (steps < 0) window.history.go(steps);
    }, 300) : 0;
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('popstate', onBack);
    };
  }, [depth]);

  const onCommand = useCallback(command => runCommand(command, api), [api]);
  // (Back in the room the mouse turns the view again at once, with no click needed.)
  const closeModal = useCallback(() => {
    setOpenItem(null);
    if (started) takeMouse();
  }, [started]);

  return (
    <>
      <div className="scroll-track" aria-hidden="true">
        {layout.map(s => (
          <div key={s.id} className="scroll-step" />
        ))}
      </div>

      <div className="stage">
        <GridScan
          linesColor={alert ? '#5b2730' : night ? '#2f2b37' : '#4d4757'}
          scanColor={alert ? '#f87171' : '#7dd3fc'}
          cells={8}
          depth={ROOM_DEPTH}
          fadeDepth={FADE_DEPTH}
          scanDuration={2.4}
          clickEffect="ping"
          autoScan={false}
          glow={night ? 0.45 : 0.6}
          // (An iPhone would ask for leave to feel itself move, just as one goes in.)
          enableGyro={touch && typeof window.DeviceOrientationEvent?.requestPermission !== 'function'}
          dpr={touch ? 1.5 : undefined}
          introStart={booted}
          walkable={started}
          onSeat={setSeated}
          viewRef={viewRef}
          controlRef={controlRef}
          travelRef={travelRef}
          portals={PORTALS}
          openRef={openRef}
          unfoldAt={UNFOLD_AT}
          onUnfold={onUnfold}
          frozen={desktop || Boolean(openItem) || phase === 'countdown' || phase === 'playing'}
          pannable={roaming}
          canOpen={opened}
          onReady={() => complete('webgl')}
          onIntroEnd={() => setEntered(true)}
          onPortal={onPortal}
        />

        <Stage3D viewRef={viewRef} visible={robotReady} gone={started} />
        <HoloLabels items={SHOWCASE} labelsRef={labelsRef} hoverId={hoverId} onHover={setHoverId} onOpen={onOpenItem} />

        <Suspense fallback={null}>
          <HoloScene
            viewRef={viewRef}
            enterRef={enterRef}
            languagesRef={languagesRef}
            labelsRef={labelsRef}
            items={SHOWCASE}
            hoverId={hoverId}
            onHoverItem={setHoverId}
            onOpenItem={onOpenItem}
            active={entered}
            mode={alert ? 'alert' : 'normal'}
            showStack={stackOn}
            stack={stack}
            portals={PORTALS}
            openRef={openRef}
            gameRef={gameRef}
            gameOn={gameOn}
            walk={roaming}
            exitRef={exitRef}
            canOpen={opened}
            cardOut={cardOut}
            onCardGone={onCardGone}
            onGameEvent={onGameEvent}
            reduce={reduce}
            onLost={onLost}
            onReady={onRobotReady}
            onLoad={onLoad}
            vanish={started}
            onSetupClick={onSetupClick}
            pcOpen={desktop}
            onAim={setAimed}
            onFormed={onFormed}
            setupRef={setupRef}
            onScope={setScope}
            planRef={planRef}
            screen={screen}
            onSword={setSword}
            onHarm={setHarmed}
            onRemote={setRemote}
            onRobotClick={onRobotClick}
            onExplode={onExplode}
            onReassembled={onReassembled}
          />
        </Suspense>

        {glitch > 0 && <div key={glitch} className="glitch" aria-hidden="true" />}
        {/* The CRT lines belong to the hologram: the real room is seen clean. */}
        {!started && <div className="scanlines" aria-hidden="true" />}
      </div>

      <Hud
        section={section}
        visible={entered && started && !closeUp && !screen && !scope}
        muted={muted}
        alert={alert}
        onNavigate={goToSection}
        onToggleMute={() => {
          audio.unlock();
          audio.setMuted(!muted);
        }}
      />

      {!booted && (
        <Boot
          target={bootTarget}
          doing={loadingWhat}
          reduce={reduce}
          onFinished={() => setBooted(true)}
        />
      )}
      {matrix && <Matrix reduce={reduce} onDone={() => setMatrix(false)} />}
      {openItem && <ProjectModal item={openItem} onClose={closeModal} />}
      {/* (On a phone the monitor would be a stamp: there the computer opens over the room.) */}
      {desktop && <HoloDesktop onClose={closeDesktop} screen={started && !touch} />}
      {phase === 'countdown' && count > 0 && (
        <div key={count} className="bug-countdown" aria-live="assertive">
          {count}
        </div>
      )}
      {game && <BugScore game={game} onReplay={beginCountdown} onClose={endGameFlow} />}
      {(phase === 'countdown' || phase === 'playing') && (
        <button type="button" className="bug-quit" data-ui onClick={endGameFlow}>
          ✕ SAIR DO JOGO <kbd>Esc</kbd>
        </button>
      )}
      <button ref={exitRef} type="button" className="wall-exit" data-ui onClick={openSpace} style={{ visibility: 'hidden' }}>
        <span className="wall-exit-icon" aria-hidden="true">⤢</span> SAIR DA SALA
      </button>
      {roaming && (
        <div className="bug-dock" data-ui>
          <button type="button" onClick={beginCountdown}>
            ▶ JOGAR
          </button>
          {!touch && (
            <span className="bug-dock-keys">
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> andar · botão direito arrasta a vista
            </span>
          )}
        </div>
      )}
      {entered && robotReady && !started && (
        <button ref={enterRef} type="button" className="enter-btn" data-ui aria-label="Entrar" onClick={enter} />
      )}
      {/* (HoloScene keeps them under that button.) */}
      {entered && robotReady && !formed && <Languages ref={languagesRef} gone={started} />}
      {screen && <ScreenNav at={screen} onGo={showScreen} onBack={leaveScreens} touch={(...how) => setupRef.current?.touch?.(screen, ...how)} slide={(...how) => controlRef.current?.slide?.(...how)} />}
      {scope && <Eyepiece view={scope} planRef={planRef} />}
      {started && !screen && !scope && (
        <div className={`crosshair${touch ? ' is-touch' : ''}${locked ? ' is-locked' : ''}${aimed ? ' is-aimed' : ''}${closeUp ? ' is-close-up' : ''}`} aria-hidden="true">
          <span className="crosshair-dot" />
          {/* (Under the robot's tablet, not over what it says.) */}
          {!touch && locked && aimed && (
            <span className={`crosshair-label${/robô/.test(aimed) ? ' is-low' : ''}`}>
              {aimed.split('\n').map((line, i) => (i ? <small key={i}>{line}</small> : line))}
            </span>
          )}
          {closeUp === 'quadro' && (
            <span className="crosshair-hint">
              Clica numa folha para a ver de perto · <kbd>Espaço</kbd> voltar
            </span>
          )}
          {(closeUp === 'painel' || closeUp === 'cartao') && (
            <span className="crosshair-hint">
              Clica {closeUp === 'cartao' ? 'numa linha' : 'num contacto'} · <kbd>Espaço</kbd> voltar
            </span>
          )}
          {closeUp === 'texto' && (
            <span className="crosshair-hint">
              <kbd>Espaço</kbd> voltar
            </span>
          )}
          {closeUp === 'foto' && (
            <span className="crosshair-hint">
              <kbd>←</kbd>
              <kbd>→</kbd> outra folha · Clica ou <kbd>Espaço</kbd> voltar ao quadro
            </span>
          )}
          {sword && !desktop && (
            <span className="crosshair-hint">
              Botão esquerdo corta · direito espeta · {harmed && <><kbd>C</kbd> arranjar tudo · </>}<kbd>G</kbd> guardar a espada
            </span>
          )}
          {harmed && !sword && !remote && !seated && !desktop && !closeUp && locked && (
            <span className="crosshair-hint">
              <kbd>C</kbd> arranjar tudo
            </span>
          )}
          {remote && !sword && !desktop && (
            <span className="crosshair-hint">
              Aponta para a televisão e clica · <kbd>←</kbd>
              <kbd>↑</kbd>
              <kbd>↓</kbd>
              <kbd>→</kbd> escolher · <kbd>Enter</kbd> abrir · <kbd>⌫</kbd> início · <kbd>R</kbd> pousar o comando
            </span>
          )}
          {seated === 'sit' && !sword && !remote && !desktop && (
            <span className="crosshair-hint">
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> rolar a cadeira · <kbd>Espaço</kbd> levantar
            </span>
          )}
          {seated === 'rest' && !sword && !remote && !desktop && (
            <span className="crosshair-hint">
              {seat === 'sofa' ? 'O comando da televisão está no braço do sofá, à tua direita' : 'Olha à volta com o rato'} · <kbd>Espaço</kbd> levantar
            </span>
          )}
          {formed && !seated && !sword && !remote && !locked && !desktop && !openItem && !closeUp && (
            <span className="crosshair-hint">
              Clica para olhar à volta · <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> andar · <kbd>Shift</kbd> agachar · <kbd>Esc</kbd> soltar o rato
            </span>
          )}
        </div>
      )}
      {touch && started && formed && (
        <Touch on={locked && !desktop && !openItem && !screen && !unready} controlRef={controlRef} setupRef={setupRef} aimed={aimed} closeUp={closeUp} scope={Boolean(scope)} sword={sword} harmed={harmed} remote={remote} seated={Boolean(seated)} />
      )}
      {upright && entered && (going || started) && <Sideways onStay={() => setStays(true)} />}
      {!upright && unready && entered && (going || started) && !desktop && !openItem && !screen && <Swipe onScrolled={() => (barsShown() ? setBarred(true) : setBars(false))} />}
      {!touch && !reduce && !locked && <Cursor />}

      <main className="sr-only">
        <About />
      </main>
    </>
  );
}
