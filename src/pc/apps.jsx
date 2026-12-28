import { useEffect, useRef, useState } from 'react';
import { AREAS } from '../areas';
import { profile, projects, stack } from '../content';
import Field, { blank } from './Field';
import { course, everything, find, fold, lusora, nodeOf, pathOf, PHOTOS, PLACES, plain, sizeOf } from './files';
import { iconUrl } from './icons';
import { setLook, WALLPAPERS } from './look';
import { Bars } from './scroll';
import { locale, t } from '../i18n';
import { TOUCH } from '../lib/tier';

// The computer's programs. Each is { name, icon, w, h, open(arg) → its first state, Body }. A Body is given `st`, its
// state, and `set(patch)`: nothing is kept inside, since every strip of the curved screen draws its own copy of it.
export const Icon = ({ name, size = 16 }) => <img className="pc-icon" src={iconUrl(name)} width={size} height={size} alt="" draggable={false} />;
const Glyph = ({ d, size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="pc-glyph">
    <path d={d} />
  </svg>
);
export const G = {
  back: 'M19 12H5m6-6-6 6 6 6',
  up: 'M12 19V5m-6 6 6-6 6 6',
  next: 'M9 5l7 7-7 7',
  before: 'M15 5l-7 7 7 7',
  out: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  send: 'M4 12 20 4l-5 16-3.500-6.500z',
  power: 'M12 4v8M7 7a7.500 7.500 0 1 0 10 0',
  moon: 'M20 14A8 8 0 1 1 10 4a6.500 6.500 0 0 0 10 10z',
  full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',
  warm: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
};
export { Glyph };

// --- File Explorer ------------------------------------------------------------------------------------------------
const Explorer = {
  name: 'Explorador de Ficheiros',
  icon: 'explorer',
  w: 760,
  h: 440,
  open: (at = 'pc') => ({ at: at || 'pc', past: [], picked: null, words: blank() }),
  title: st => nodeOf(st.at)?.name ?? 'Explorador',
  iconOf: st => nodeOf(st.at)?.icon,
  Body({ st, set, open }) {
    const node = nodeOf(st.at);
    const go = id => id !== st.at && set({ at: id, past: [...st.past, st.at], picked: null, words: blank() });
    const path = pathOf(st.at);
    const found = st.words.text.trim() ? find(st.words.text) : node.children;
    const picked = found.find(n => n.id === st.picked);
    const use = n => (n.kind === 'folder' ? go(n.id) : open(`file:${n.id}`));
    const { about } = node;
    return (
      <div className="ex">
        <div className="ex-bar">
          <button type="button" className="pc-tool" aria-label="Recuar" disabled={!st.past.length} onClick={() => set({ at: st.past.at(-1), past: st.past.slice(0, -1), picked: null, words: blank() })}>
            <Glyph d={G.back} />
          </button>
          <button type="button" className="pc-tool" aria-label="Subir um nível" disabled={path.length < 2} onClick={() => go(path.at(-2).id)}>
            <Glyph d={G.up} />
          </button>
          <nav className="ex-path" aria-label="Localização">
            <Icon name={node.icon} />
            {path.map((n, i) => (
              <span key={n.id}>
                {i > 0 && <Glyph d={G.next} size={11} />}
                <button type="button" onClick={() => go(n.id)}>
                  {n.name}
                </button>
              </span>
            ))}
          </nav>
          <Field className="ex-find" value={st.words} onChange={words => set({ words, picked: null })} label="Procurar nos ficheiros" placeholder={`Procurar em ${node.name}`} />
        </div>
        <div className="ex-main">
          <nav className="ex-places" aria-label="Locais">
            {[nodeOf('pc'), ...PLACES].map(n => (
              <button key={n.id} type="button" className={n.id === st.at ? 'is-on' : undefined} onClick={() => go(n.id)}>
                <Icon name={n.icon} /> {n.name}
              </button>
            ))}
          </nav>
          <div className="ex-list pc-scroll">
            <Bars />
            {about && !st.words.text && (
              <article className="ex-about">
                <h2>{about.title}</h2>
                <p className="ex-meta">{about.meta}</p>
                <p>{about.summary}</p>
                {about.details?.map((d, i) => <p key={i} className="ex-more">{d}</p>)}
                <ul className="pc-tags">{about.tags.map((t, i) => <li key={i}>{t}</li>)}</ul>
              </article>
            )}
            <div className="ex-head" aria-hidden="true">
              <span>Nome</span>
              <span>Tipo</span>
              <span>Tamanho</span>
            </div>
            {found.map(n => (
              <button key={n.id} type="button" className={`ex-row${n.id === st.picked ? ' is-on' : ''}`} onClick={() => (TOUCH ? use(n) : set({ picked: n.id }))} onDoubleClick={() => use(n)} onKeyDown={e => e.key === 'Enter' && use(n)}>
                <span>
                  <Icon name={n.icon} size={20} /> {n.name}
                </span>
                <span>{n.type}</span>
                <span>{sizeOf(n)}</span>
              </button>
            ))}
            {!found.length && <p className="pc-empty">{st.words.text ? 'Não encontrei nada com esse nome.' : node.empty ?? 'Esta pasta está vazia.'}</p>}
          </div>
        </div>
        <footer className="pc-status">
          <span>{found.length === 1 ? '1 item' : `${found.length} itens`}</span>
          {picked && <span>1 item selecionado</span>}
        </footer>
      </div>
    );
  }
};

// --- Notepad --------------------------------------------------------------------------------------------------------
const kept = new Map(); // (what the visitor changed, for as long as the page is open)
const Notes = {
  name: 'Bloco de notas',
  icon: 'notes',
  w: 560,
  h: 380,
  open: id => ({ id, words: blank(kept.get(id) ?? t(nodeOf(id)?.text ?? '')) }),
  title: st => `${st.words.text !== t(nodeOf(st.id)?.text ?? '') ? '● ' : ''}${t(nodeOf(st.id)?.name ?? 'Sem título.txt')}`,
  iconOf: () => 'text',
  Body({ st, set }) {
    const { text, b } = st.words;
    const before = text.slice(0, b).split('\n');
    return (
      <div className="nt">
        <div className="nt-page pc-scroll" data-line={22}>
          <Bars />
          <Field area value={st.words} onChange={words => (kept.set(st.id, words.text), set({ words }))} label="Texto" />
        </div>
        <footer className="pc-status">
          <span>
            Ln {before.length}, Col {before.at(-1).length + 1}
          </span>
          <span>{text.length} caracteres</span>
          <span>UTF-8</span>
        </footer>
      </div>
    );
  }
};

// --- Photos ----------------------------------------------------------------------------------------------------------
const Photos = {
  name: 'Fotografias',
  icon: 'photos',
  w: 720,
  h: 440,
  open: id => ({ id: nodeOf(id)?.src ? id : PHOTOS[0].id }),
  title: st => nodeOf(st.id).name,
  Body({ st, set }) {
    const list = PHOTOS.some(p => p.id === st.id) ? PHOTOS : [nodeOf(st.id)];
    const i = list.findIndex(p => p.id === st.id);
    const step = by => set({ id: list[(i + by + list.length) % list.length].id });
    return (
      <div className="ph">
        <div className="ph-stage">
          <img src={list[i].src} alt={list[i].name} draggable={false} />
          {list.length > 1 && (
            <>
              <button type="button" className="ph-step is-left" aria-label="Anterior" onClick={() => step(-1)}>
                <Glyph d={G.before} size={20} />
              </button>
              <button type="button" className="ph-step is-right" aria-label="Seguinte" onClick={() => step(1)}>
                <Glyph d={G.next} size={20} />
              </button>
            </>
          )}
        </div>
        {list.length > 1 && (
          <div className="ph-strip">
            {list.map(p => (
              <button key={p.id} type="button" className={p.id === st.id ? 'is-on' : undefined} aria-label={p.name} onClick={() => set({ id: p.id })}>
                <img src={p.src} alt="" draggable={false} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
};

// --- Browser ----------------------------------------------------------------------------------------------------------
const outside = href => (href.startsWith('mailto:') ? (window.location.href = href) : window.open(href, '_blank', 'noopener'));
const TILES = [
  { name: 'Lusora', page: 'lusora', letter: 'L', tint: '#ff8a2c' },
  ...profile.links.map(l => ({ name: l.label, href: l.href, letter: l.label[0], tint: l.id === 'github' ? '#c9d1d9' : '#5aa9f5' })),
  { name: 'Correio', app: 'mail', letter: '@', tint: '#6fd3b0' }
];
const Browser = {
  name: 'Navegador',
  icon: 'browser',
  w: 800,
  h: 460,
  open: page => ({ page: page || 'inicio', address: blank(page === 'lusora' ? plain(lusora.link) : '') }),
  title: st => (st.page === 'lusora' ? 'Lusora' : 'Novo separador'),
  Body({ st, set, open }) {
    const show = page => set({ page, address: blank(page === 'lusora' ? plain(lusora.link) : '') });
    const enter = words => {
      const want = words.trim();
      if (!want) return;
      if (fold(want).includes('lusora')) show('lusora');
      else if (/^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(want)) outside(/^https?:/.test(want) ? want : `https://${want}`);
      else outside(`https://duckduckgo.com/?q=${encodeURIComponent(want)}`);
    };
    return (
      <div className="br">
        <div className="br-bar">
          <button type="button" className="pc-tool" aria-label="Recuar" disabled={st.page === 'inicio'} onClick={() => show('inicio')}>
            <Glyph d={G.back} />
          </button>
          <button type="button" className="pc-tool" aria-label="Página inicial" onClick={() => show('inicio')}>
            <Glyph d={G.home} />
          </button>
          <Field className="br-address" value={st.address} onChange={address => set({ address })} onEnter={enter} label="Endereço" placeholder="Pesquisar ou escrever um endereço" />
          {st.page === 'lusora' && (
            <button type="button" className="pc-tool" aria-label="Abrir num separador do teu navegador" onClick={() => outside(lusora.link)}>
              <Glyph d={G.out} />
            </button>
          )}
        </div>
        {st.page === 'inicio' ? (
          <div className="br-page br-home pc-scroll">
            <Bars />
            <h2>{profile.fullName}</h2>
            <p>{profile.tagline}</p>
            <div className="br-tiles">
              {TILES.map(t => (
                <button key={t.name} type="button" onClick={() => (t.page ? show(t.page) : t.app ? open(t.app) : outside(t.href))}>
                  <i style={{ color: t.tint }}>{t.letter}</i>
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="br-page br-site pc-scroll">
            <Bars />
            <header>
              <img src={lusora.mark} alt="" draggable={false} />
              <strong>Lusora</strong>
              <button type="button" onClick={() => outside(`mailto:${lusora.email}`)}>
                {lusora.email}
              </button>
            </header>
            <h2>{lusora.summary}</h2>
            {lusora.details.map((d, i) => <p key={i}>{d}</p>)}
            <ul>{lusora.tags.map(t => <li key={t}>{t}</li>)}</ul>
            <button type="button" className="pc-main" onClick={() => outside(lusora.link)}>
              Abrir {plain(lusora.link)}
            </button>
          </div>
        )}
      </div>
    );
  }
};

// --- Terminal ----------------------------------------------------------------------------------------------------------
const HELP = [
  ['ajuda', 'esta lista'],
  ['ls [pasta]', 'o que há numa pasta'],
  ['cat <ficheiro>', 'ler um ficheiro'],
  ['abrir <nome>', 'abrir um ficheiro, pasta ou programa'],
  ['sobre', 'quem sou'],
  ['areas', 'o que faço'],
  ['stack', 'com o que trabalho'],
  ['contactos', 'como falar comigo'],
  ['limpar', 'limpar o ecrã'],
  ['sair', 'fechar o terminal']
];
const say = (t, c) => ({ t, c });
const run = (line, { open, close }) => {
  const [word, ...rest] = line.trim().split(/\s+/);
  const about = rest.join(' ');
  const one = (among = everything) => among.find(n => fold(t(n.name)) === fold(about)) ?? find(about, among)[0];
  switch (fold(word)) {
    case 'ajuda':
    case 'help':
      return HELP.map(([a, b]) => say(`  ${t(a).padEnd(18)}${t(b)}`));
    case 'ls':
    case 'dir': {
      const node = about ? one(everything.filter(n => n.kind === 'folder')) : nodeOf('desktop');
      if (!node) return [say(`ls: "${about}" não existe`, 'bad')];
      return node.children.length ? node.children.map(n => say(`  ${n.name}${n.kind === 'folder' ? '/' : ''}`, n.kind === 'folder' ? 'key' : undefined)) : [say('  (vazia)', 'dim')];
    }
    case 'cat': {
      const node = one(everything.filter(n => n.text));
      return node ? node.text.split('\n').map(t => say(t)) : [say(about ? `cat: "${about}" não existe` : 'cat: falta o nome do ficheiro', 'bad')];
    }
    case 'abrir':
    case 'open': {
      const app = Object.entries(APPS).find(([id, a]) => about && (fold(t(a.name)).startsWith(fold(about)) || id === fold(about)));
      const node = !app && about && one();
      if (!app && !node) return [say(about ? `abrir: não encontro "${about}"` : 'abrir: falta o nome', 'bad')];
      window.setTimeout(() => open(app ? app[0] : `file:${node.id}`), 120);
      return [say(t(`A abrir ${app ? app[1].name : node.name}`), 'dim')];
    }
    case 'sobre':
    case 'about':
    case 'whoami':
      return [say(profile.fullName, 'key'), say(profile.role), say(profile.tagline), ...profile.facts.map(([k, v]) => say(`  ${t(k).padEnd(12)}${t(v)}`))];
    case 'areas':
      return AREAS.flatMap(a => [say(a.title, 'key'), ...a.does.map(d => say(`  ${d}`))]);
    case 'stack':
      return [0, 1, 2, 3, 4, 5].map(r => say(`  ${stack.slice(r * 4, r * 4 + 4).map(s => s.padEnd(14)).join('')}`)).filter(l => l.t.trim());
    case 'contactos':
    case 'contacts':
      return [say(`  Email       ${profile.email}`), ...profile.links.map(l => say(`  ${l.label.padEnd(12)}${plain(l.href)}`))];
    case 'data':
    case 'date':
      return [say(new Date().toLocaleString(locale(), { dateStyle: 'full', timeStyle: 'short', timeZone: profile.timeZone }))];
    case 'sair':
    case 'exit':
      close();
      return [];
    case 'sudo':
      return [say('Aqui já mandas tu.', 'dim')];
    default:
      return [say(`${word}: comando desconhecido. Escreve "ajuda".`, 'bad')];
  }
};
const Terminal = {
  name: 'Terminal',
  icon: 'terminal',
  w: 640,
  h: 380,
  open: () => ({ lines: [say(`${profile.fullName} · ${profile.role}`, 'key'), say('Escreve "ajuda" para veres os comandos.', 'dim'), say('')], words: blank(), past: [], at: 0 }),
  title: () => 'Terminal',
  Body({ st, set, open, close, front }) {
    const end = useRef(null);
    useEffect(() => {
      const box = end.current?.parentElement;
      if (box) box.scrollTop = box.scrollHeight;
    }, [st.lines]);
    const enter = line => {
      const past = line.trim() ? [...st.past, line] : st.past;
      if (['limpar', 'clear', 'cls'].includes(line.trim().toLowerCase())) return set({ lines: [], words: { ...blank(), on: true }, past, at: past.length });
      const said = line.trim() ? run(line, { open, close }) : [];
      set({ lines: [...st.lines, { t: line, prompt: true }, ...said].slice(-160), words: { ...blank(), on: true }, past, at: past.length });
    };
    const onKey = event => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!by) return;
      event.preventDefault();
      const at = Math.max(0, Math.min(st.past.length, st.at + by));
      set({ at, words: { ...blank(st.past[at] ?? ''), on: true } });
    };
    const prompt = (
      <b>
        ricardo@aleluia<i>:~$</i>{' '}
      </b>
    );
    return (
      <div className="tm pc-scroll" data-line={20} onClick={event => event.currentTarget.querySelector('input')?.focus()}>
        <Bars />
        {st.lines.map((l, i) => (
          <p key={i} className={l.c ? `is-${l.c}` : undefined} translate={l.prompt ? 'no' : undefined}>
            {l.prompt && prompt}
            {l.t || ' '}
          </p>
        ))}
        <div className="tm-line" ref={end}>
          {prompt}
          <Field value={st.words} onChange={words => set({ words })} onEnter={enter} onKey={onKey} label="Linha de comandos" autoFocus={front} />
        </div>
      </div>
    );
  }
};

// --- Code --------------------------------------------------------------------------------------------------------------
const loaders = import.meta.glob(['../holo/keys.js', '../holo/card.js', '../holo/books.js', '../holo/scan.js', '../holo/rows.js', '../lib/loop.js', './look.js'], { query: '?raw', import: 'default' });
const SOURCES = [
  ['../holo/card.js', 'Os cartões de luz da estante'],
  ['../holo/keys.js', 'As teclas das mesas'],
  ['../holo/books.js', 'Os livros, encadernados'],
  ['../holo/scan.js', 'O varrimento da entrada'],
  ['../holo/rows.js', 'As linhas dos painéis'],
  ['../lib/loop.js', 'O relógio da cena'],
  ['./look.js', 'Este ambiente de trabalho']
].map(([path, about]) => ({ path, name: path.split('/').pop(), about }));
const read = new Map(); // (each file: its lines, cut into coloured pieces)
const WORDS = /\b(?:import|export|default|from|const|let|function|return|if|else|for|of|in|new|while|do|break|continue|typeof|null|true|false|undefined|async|await|class|extends|this|try|catch|get|set)\b/;
const TOKEN = new RegExp([/(\/\/.*$|\/\*.*?\*\/)/, /('(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*")/, /(\b\d[\d.e-]*\b|#[0-9a-f]{3,8}\b)/, new RegExp(`(${WORDS.source})`), /([A-Za-z_$][\w$]*)(?=\()/].map(r => r.source).join('|'), 'g');
const KINDS = ['note', 'text', 'number', 'word', 'call'];
const colour = line => {
  const out = [];
  let from = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index > from) out.push([null, line.slice(from, m.index)]);
    out.push([KINDS[m.slice(1).findIndex(Boolean)], m[0]]);
    from = m.index + m[0].length;
  }
  if (from < line.length) out.push([null, line.slice(from)]);
  return out;
};
const LINE = 19;
const AHEAD = 8; // (lines drawn beyond those in sight, so that not every line scrolled is a new picture)
const Code = {
  name: 'Código',
  icon: 'code',
  w: 940,
  h: 520,
  open: () => ({ path: SOURCES[0].path, top: 0, ready: 0 }),
  title: st => t(`${SOURCES.find(s => s.path === st.path).name} · escritório`),
  Body({ st, set, win }) {
    const lines = read.get(st.path);
    useEffect(() => {
      let on = true;
      if (!read.has(st.path)) loaders[st.path]().then(source => (read.set(st.path, source.trimEnd().split(/\r?\n/).map(colour)), on && set({ ready: Date.now() })));
      return () => (on = false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [st.path]);
    const page = useRef(null);
    const first = Math.max(0, st.top - AHEAD);
    const count = Math.ceil((win.max ? 1200 : win.h) / LINE) + AHEAD * 2;
    const file = SOURCES.find(s => s.path === st.path);
    return (
      <div className="cd">
        <nav className="cd-files" aria-label="Ficheiros">
          <p>Escritório</p>
          {SOURCES.map(s => (
            <button key={s.path} type="button" title={s.about} className={s.path === st.path ? 'is-on' : undefined} onClick={() => ((page.current.scrollTop = 0), set({ path: s.path, top: 0 }))}>
              <Icon name="code_file" /> {s.name}
            </button>
          ))}
        </nav>
        <div className="cd-page pc-scroll" data-line={LINE} ref={page} onScroll={event => (at => Math.abs(at - st.top) >= AHEAD / 2 && set({ top: at }))(Math.round(event.currentTarget.scrollTop / LINE))}>
          <Bars />
          <div style={{ height: (lines?.length ?? 1) * LINE }}>
            {lines?.slice(first, first + count).map((pieces, i) => (
              <p key={first + i} style={{ top: (first + i) * LINE }} translate="no">
                <i>{first + i + 1}</i>
                {pieces.map(([kind, words], k) => (kind ? <span key={k} className={`is-${kind}`} translate="no">{words}</span> : words))}
              </p>
            ))}
          </div>
        </div>
        <footer className="pc-status">
          <span>{file.about}</span>
          <span>{lines?.length ?? 0} linhas</span>
          <span>JavaScript</span>
        </footer>
      </div>
    );
  }
};

// --- Mail ----------------------------------------------------------------------------------------------------------------
const Mail = {
  name: 'Correio',
  icon: 'mail',
  w: 600,
  h: 420,
  open: () => ({ about: blank(), words: blank(), sent: false }),
  title: () => 'Nova mensagem',
  Body({ st, set }) {
    const send = () => {
      set({ sent: true });
      window.location.href = `mailto:${profile.email}?subject=${encodeURIComponent(st.about.text)}&body=${encodeURIComponent(st.words.text)}`;
    };
    return (
      <div className="ml">
        <div className="ml-bar">
          <button type="button" className="pc-main" onClick={send}>
            <Glyph d={G.send} /> Enviar
          </button>
          {st.sent && <span>Abri a mensagem no teu programa de correio. É lá que se envia.</span>}
        </div>
        <div className="ml-row">
          <span>Para</span>
          <b>
            {profile.fullName} &lt;{profile.email}&gt;
          </b>
        </div>
        <div className="ml-row">
          <span>Assunto</span>
          <Field value={st.about} onChange={about => set({ about })} label="Assunto" placeholder="Sobre o que é?" />
        </div>
        <div className="ml-page pc-scroll">
          <Bars />
          <Field area value={st.words} onChange={words => set({ words })} label="Mensagem" placeholder="Escreve aqui a tua mensagem." />
        </div>
      </div>
    );
  }
};

// --- CV --------------------------------------------------------------------------------------------------------------------
const Resume = {
  name: 'Currículo',
  icon: 'resume',
  w: 700,
  h: 470,
  open: () => ({}),
  title: () => 'Currículo',
  Body: () => (
    <div className="cv pc-scroll">
      <Bars />
      <article>
        <header>
          <div>
            <h2>{profile.fullName}</h2>
            <p>{profile.role}</p>
          </div>
          <address>
            {profile.email}
            {profile.links.map(l => <span key={l.id}>{plain(l.href)}</span>)}
          </address>
        </header>
        <p className="cv-lead">{profile.tagline}</p>
        <h3>O que faço</h3>
        <div className="cv-areas">
          {AREAS.map(a => (
            <section key={a.id}>
              <h4>{a.title}</h4>
              <ul>{a.does.map(d => <li key={d}>{d}</li>)}</ul>
            </section>
          ))}
        </div>
        <h3>Agora</h3>
        <p>
          <b>{lusora.title}</b>. {lusora.summary}
        </p>
        <h3>Formação</h3>
        <p>
          <b>{course.title}</b>, {course.meta}
        </p>
        <h3>Tecnologias</h3>
        <p>{stack.join(' · ')}</p>
        <h3>Línguas</h3>
        <p>{profile.facts.find(([k]) => k === 'Línguas')?.[1]}</p>
      </article>
    </div>
  )
};

// --- Settings ---------------------------------------------------------------------------------------------------------------
const Settings = {
  name: 'Definições',
  icon: 'settings',
  w: 680,
  h: 420,
  open: tab => ({ tab: tab || 'aspeto' }),
  title: () => 'Definições',
  Body({ st, set, look }) {
    const about = [
      ['Nome do computador', 'ALELUIA-PC'],
      ['Dono', profile.fullName],
      ['Ecrã', 'Ultralargo curvo, com dois ao lado'],
      ['O teu processador', `${navigator.hardwareConcurrency ?? '?'} núcleos`],
      ['A tua janela', `${window.innerWidth} × ${window.innerHeight}`],
      ['Sala', 'Three.js e WebGL, em tempo real']
    ];
    return (
      <div className="sg">
        <nav aria-label="Secções">
          {[['aspeto', 'Personalização', G.picture], ['sistema', 'Acerca', G.home]].map(([id, name, d]) => (
            <button key={id} type="button" className={st.tab === id ? 'is-on' : undefined} onClick={() => set({ tab: id })}>
              <Glyph d={d} /> {name}
            </button>
          ))}
        </nav>
        {st.tab === 'aspeto' ? (
          <div className="sg-page pc-scroll">
            <Bars />
            <h2>Personalização</h2>
            <h3>Fundo</h3>
            <div className="sg-walls">
              {WALLPAPERS.map(w => (
                <button key={w.id} type="button" className={look.wallpaper === w.id ? 'is-on' : undefined} onClick={() => setLook({ wallpaper: w.id })}>
                  <img src={w.src} alt="" draggable={false} />
                  {w.name}
                </button>
              ))}
            </div>
            <h3>Cores</h3>
            <div className="sg-modes">
              {[['escuro', 'Escuro'], ['claro', 'Claro']].map(([id, name]) => (
                <button key={id} type="button" className={look.theme === id ? 'is-on' : undefined} onClick={() => setLook({ theme: id })}>
                  {name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="sg-page pc-scroll">
            <Bars />
            <h2>Acerca</h2>
            <dl>
              {about.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    );
  }
};

// --- What is running -----------------------------------------------------------------------------------------------------------
const Monitor = {
  name: 'Gestor de Tarefas',
  icon: 'monitor',
  w: 600,
  h: 400,
  open: () => ({}),
  title: () => 'Gestor de Tarefas',
  Body({ windows, close, closeAny, speed }) {
    const list = speed.length ? speed : [0];
    const top = Math.max(60, ...list) * 1.1;
    const points = list.map((v, i) => `${(i / 59) * 300},${90 - (v / top) * 88}`).join(' ');
    return (
      <div className="tk">
        <section>
          <div>
            <h3>Imagens por segundo</h3>
            <strong>{speed.at(-1) ?? '…'}</strong>
            <p>A sala inteira, desenhada agora na tua placa gráfica.</p>
          </div>
          <svg viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true">
            <polygon points={`0,90 ${points} ${((list.length - 1) / 59) * 300},90`} />
            <polyline points={points} />
          </svg>
        </section>
        <div className="tk-list pc-scroll">
          <Bars />
          <div className="ex-head" aria-hidden="true">
            <span>Programas abertos ({windows.length})</span>
          </div>
          {windows.map(w => (
            <div key={w.id} className="tk-row">
              <Icon name={APPS[w.app].icon} size={18} />
              <span>{APPS[w.app].name}</span>
              <span>{APPS[w.app].title(w.st)}</span>
              <button type="button" onClick={() => (APPS[w.app] === Monitor ? close() : closeAny(w.id))}>
                Terminar
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }
};

export const APPS = { explorer: Explorer, browser: Browser, code: Code, terminal: Terminal, mail: Mail, photos: Photos, notes: Notes, resume: Resume, settings: Settings, monitor: Monitor };

/** How many pictures a second the page is drawing, one number a second, the last minute of them. */
export function useSpeed(on) {
  const [speed, setSpeed] = useState([]);
  useEffect(() => {
    if (!on) return undefined;
    let [count, since, id] = [0, performance.now(), 0];
    const tick = now => {
      count += 1;
      if (now - since >= 1000) {
        const fps = Math.round((count * 1000) / (now - since));
        [count, since] = [0, now];
        setSpeed(list => [...list, fps].slice(-60));
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [on]);
  return speed;
}
export { projects };
