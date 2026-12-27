import { profile, projects, sections, stack } from './content';
import { layout } from './layout';

export const COMMAND_NAMES = ['/ajuda', '/projetos', '/stack', '/contacto', '/cv', '/ualg', '/lusora', '/limpar'];

const BAR = 22;
const bar = p => {
  const n = Math.round(Math.min(1, p) * BAR);
  return `[${'█'.repeat(n)}${'░'.repeat(BAR - n)}] ${String(Math.round(p * 100)).padStart(3)}%  cv.pdf`;
};

const contactLines = () => [
  ['Email: ', { label: profile.email, href: `mailto:${profile.email}` }],
  ...profile.links.map(link => [`${link.label}: `, { label: link.href.replace(/^https?:\/\//, ''), href: link.href }])
];

async function downloadCv(api) {
  api.say('A estabelecer ligação segura...', 'system');
  const [progressId] = api.say(bar(0), 'system');
  let real = 0;
  let failed = false;
  const start = performance.now();
  const paint = new Promise(resolve => {
    const tick = () => {
      if (failed) return resolve();
      const p = Math.min(real, (performance.now() - start) / 1400);
      api.update(progressId, bar(p));
      if (p >= 1) resolve();
      else requestAnimationFrame(tick);
    };
    tick();
  });
  try {
    const response = await fetch(profile.cv);
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !type.includes('pdf')) throw new Error('missing');
    const total = Number(response.headers.get('content-length')) || 0;
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      real = total ? received / total : 0.5;
    }
    real = 1;
    await paint;
    const url = URL.createObjectURL(new Blob(chunks, { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `CV-${profile.name}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    api.say('Transferência concluída. Boa leitura!');
  } catch {
    failed = true;
    await paint;
    api.update(progressId, '[ERRO] cv.pdf indisponível de momento.');
    api.say(['O CV está a ser atualizado. Pede-mo por email:', ['→ ', { label: profile.email, href: `mailto:${profile.email}` }]]);
    console.warn('[portfolio] Falta o ficheiro public/cv.pdf');
  }
}

/**
 * Runs a terminal command. `api` gives access to the terminal and the experience:
 * say, update, clear, goTo(sectionId), showStack, matrix.
 */
export function runCommand(raw, api) {
  const input = raw.trim().replace(/\s+/g, ' ');
  const cmd = input.toLowerCase();
  const name = cmd.startsWith('/') ? cmd : `/${cmd}`;

  if (cmd === 'sudo hire ricardo' || cmd === `sudo hire ${profile.name.toLowerCase()}`) {
    api.say(
      [
        '[sudo] password para visitante: ********',
        'A verificar credenciais... OK',
        'A gerar proposta de contrato... OK',
        `Excelente decisão. O ${profile.name} está pronto para começar.`,
        ['Assina aqui → ', { label: profile.email, href: `mailto:${profile.email}?subject=Vamos%20trabalhar%20juntos` }]
      ],
      'robot'
    );
    return;
  }
  if (cmd.startsWith('sudo')) {
    api.say('visitante não está no ficheiro sudoers. Este incidente será reportado.');
    return;
  }
  if (cmd === 'ls -la' || cmd === 'ls') {
    api.say(
      [
        'drwxr-xr-x  ricardo  staff   ualg/',
        'drwxr-xr-x  ricardo  staff   projetos/',
        'drwxr-xr-x  ricardo  staff   lusora/',
        '-rw-r--r--  ricardo  staff   cv.pdf',
        '-rw-------  ricardo  staff   .segredos   (acesso negado)'
      ],
      'system'
    );
    return;
  }
  if (cmd === 'matrix') {
    api.say('A carregar a Matrix... segue o coelho branco.');
    api.matrix();
    return;
  }
  if (['ola', 'olá', 'oi', 'hello', 'hi'].includes(cmd)) {
    api.say('Olá! Escreve /ajuda para veres o que sei fazer.');
    return;
  }

  switch (name) {
    case '/ajuda':
    case '/help':
      api.say(
        [
          'Comandos disponíveis:',
          '  /projetos   ver os projetos',
          '  /ualg       a formação',
          '  /lusora     o que estou a construir',
          '  /stack      tecnologias que uso',
          '  /contacto   falar comigo',
          '  /cv         descarregar o CV',
          '  /limpar     limpar o terminal',
          'Há também comandos escondidos...'
        ],
        'system'
      );
      return;
    case '/projetos':
      api.goTo('projetos');
      api.say('A ligar o computador...');
      api.say(projects.map(project => `  ▸ ${project.title}/  — ${project.summary}`), 'system');
      api.openDesktop?.();
      return;
    case '/ualg':
    case '/lusora': {
      const id = name.slice(1);
      const section = sections.find(s => s.id === id);
      if (layout.some(s => s.id === id)) {
        api.goTo(id);
        api.say(`A saltar para: ${section.title}.`);
      } else api.say(`${section.title}:`);
      api.say(section.items.map(item => `  • ${item.title} — ${item.summary}`), 'system');
      return;
    }
    case '/jogar':
      if (!layout.some(s => s.id === 'espaco')) {
        api.say('O jogo está desligado por agora.');
        return;
      }
      if (!api.inSpace()) {
        api.say('Os bugs só aparecem lá fora. A levar-te ao fim do túnel: carrega em SAIR DA SALA.');
        api.goTo('espaco');
        return;
      }
      api.say('Bugs a caminho! Clica neles antes que cheguem a produção.');
      api.startGame();
      return;
    case '/stack':
      api.showStack();
      api.say(['Tecnologias em órbita:', `  ${stack.join(' · ')}`]);
      return;
    case '/contacto':
    case '/contato':
      api.say('Canais abertos:');
      api.say(contactLines(), 'system');
      return;
    case '/cv':
      downloadCv(api);
      return;
    case '/limpar':
    case '/clear':
      api.clear();
      return;
    default:
      api.say(`comando não encontrado: ${input}. Escreve /ajuda.`, 'system');
  }
}
