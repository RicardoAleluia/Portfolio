/**
 * Conteúdo do portfolio. O site inteiro (hologramas do túnel, terminal e HUD) lê daqui.
 * Tudo o que tem [preencher] é provisório: substitui pelos teus dados reais.
 */

export const profile = {
  name: 'Ricardo',
  fullName: 'Ricardo Miguel Brás Aleluia',
  knownAs: 'Ricardo Aleluia', // (como te procuram)
  role: 'Full-Stack Developer e Empreendedor',
  tagline: 'Construo software de ponta a ponta: web, mobile, backend, sistemas, 3D e produto.',
  location: 'Portugal',
  timeZone: 'Europe/Lisbon',
  email: 'ricardo.aleluia@lusora.pt',
  links: [
    { id: 'github', label: 'GitHub', href: 'https://github.com/RicardoAleluia' },
    { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/ricardo-aleluia-156ab72a1/' }
  ],
  // Coloca o ficheiro em public/cv.pdf
  cv: '/cv.pdf',
  status: 'A construir a Lusora', // [preencher]
  // As tuas informações: aparecem no painel da secção Sobre mim (rótulo: valor).
  facts: [
    ['Base', 'Portugal'],
    ['Formação', 'Eng. Informática · UAlg'],
    ['Faço', 'Web, mobile, backend, sistemas, 3D'],
    ['Agora', 'A construir a Lusora'],
    ['Línguas', 'Português · Inglês']
  ]
};

// As tecnologias que usas: aparecem na hélice do Sobre mim e a orbitar o robô com /stack.
export const stack = [
  'JavaScript',
  'TypeScript',
  'React',
  'Next.js',
  'Node.js',
  'Python',
  'Java',
  'C',
  'C#',
  'SQL',
  'PostgreSQL',
  'MongoDB',
  'Docker',
  'Linux',
  'Git',
  'REST APIs',
  'Three.js',
  'WebGL',
  'HTML',
  'CSS',
  'Tailwind',
  'Figma'
];

// (No site publicado, um projeto que ainda tenha [preencher] fica escondido: aparece assim que o preencheres.)
// [preencher] Os teus projetos. Cada um é uma pasta no ambiente de trabalho do computador
// holográfico (secção Projetos). `files` são os ficheiros dentro da pasta (opcional):
//   { name: 'demo.mp4' | 'site.url' | 'README.md' ..., href: 'link opcional', text: 'conteúdo opcional' }
const allProjects = [
  {
    id: 'projeto-1',
    title: '[Projeto 1]',
    meta: '20XX · [tipo]',
    summary: '[preencher] O que é, para quem, e o que fizeste.',
    details: ['[preencher] Contexto.', '[preencher] Solução e resultado.'],
    tags: ['React'],
    link: '',
    files: [{ name: 'README.md' }, { name: 'capturas/' }]
  },
  {
    id: 'projeto-2',
    title: '[Projeto 2]',
    meta: '20XX · [tipo]',
    summary: '[preencher] O que é, para quem, e o que fizeste.',
    details: ['[preencher]'],
    tags: ['[tecnologia]'],
    link: ''
  },
  {
    id: 'projeto-3',
    title: '[Projeto 3]',
    meta: '20XX · [tipo]',
    summary: '[preencher] O que é, para quem, e o que fizeste.',
    details: ['[preencher]'],
    tags: ['[tecnologia]'],
    link: ''
  },
  {
    id: 'portfolio',
    title: 'Este portfolio',
    meta: '2026 · WebGL',
    summary: 'Um escritório em 3D onde se anda à vontade: cada objeto mostra uma parte do meu trabalho.',
    details: [
      'Sala, mobília, braços robóticos e cidade em three.js, com texturas reais e luz física, no browser.',
      'Computador que funciona, mesa holográfica, telescópio e um robô que faz a visita guiada.'
    ],
    // (No quadro da mesa de projetos: como funciona, e com que é feito.)
    how: [
      'Sala, mobília e braços robóticos modelados em código, peça a peça, com texturas de materiais reais.',
      'A cidade parte do mapa verdadeiro de Manhattan, com trânsito, semáforos e pessoas a andar.',
      'O que a espada corta fica mesmo cortado: a malha divide-se onde o golpe passou e cai com física.',
      'Computador, televisão, telescópio e robô-guia funcionam dentro da própria sala.'
    ],
    stack: [
      ['React', 'interface e estado da página'],
      ['Three.js · WebGL 2', 'a sala e a cidade em 3D'],
      ['GLSL', 'vidro, água, luzes e hologramas'],
      ['Rapier', 'a física do que cai'],
      ['Web Audio', 'som que vem de cada objeto'],
      ['Vite', 'compilação'],
      ['Cloudflare Workers', 'alojamento']
    ],
    tags: ['React', 'WebGL2', 'Three.js'],
    files: [{ name: 'codigo.url', href: 'https://github.com/RicardoAleluia' }]
  }
];
export const projects = allProjects.filter(project => import.meta.env.DEV || !JSON.stringify(project).includes('[preencher]'));

// Cada secção é uma fase do túnel. Cada item aparece como um objeto holográfico 3D (máximo 5 por secção).
// model: cap | diploma | computer | phone | globe | code | logo | components | constellation | signals | cube | helix | card | info | orb
export const sections = [
  {
    id: 'inicio',
    label: 'Início',
    title: 'Início'
  },
  {
    id: 'ualg',
    label: 'UAlg',
    title: 'Universidade do Algarve',
    kicker: 'Fase 01 · Formação',
    robotLine: 'Fase 01: Universidade do Algarve. Foi aqui que tudo começou.',
    items: [
      {
        id: 'ualg-curso',
        model: 'cap',
        title: 'Engenharia Informática',
        meta: 'UAlg · 2022 – 2026',
        summary: 'Licenciatura em Engenharia Informática: onde aprendi a pensar em sistemas, do algoritmo ao produto.',
        details: [
          'Matemática a sério: análise, álgebra linear, análise numérica, probabilidades e física.',
          'Programação, algoritmos, compiladores, computação gráfica e inteligência artificial.',
          'Arquitetura de computadores, sistemas operativos, redes, bases de dados e sistemas distribuídos.',
          'Projetos em equipa do início ao fim: análise, arquitetura, código e entrega.'
        ],
        tags: ['Algoritmos', 'Inteligência Artificial', 'Matemática', 'Sistemas Operativos', 'Redes', 'Bases de Dados', 'Engenharia de Software']
      }
    ]
  },
  {
    id: 'projetos',
    label: 'Projetos',
    title: 'Projetos',
    kicker: 'Fase 02 · Trabalho',
    robotLine: 'Fase 02: projetos. Clica no computador para o ligar e abrir as pastas.',
    items: [
      {
        id: 'computador',
        model: 'computer',
        desktop: true, // ao clicar abre o ambiente de trabalho holográfico com as pastas de `projects`
        title: 'O meu computador',
        meta: 'Projetos',
        summary: 'Clica para ligar o ecrã: cada pasta é um projeto.',
        details: [],
        tags: []
      }
    ]
  },  {
    id: 'lusora',
    label: 'Lusora',
    title: 'Lusora',
    kicker: 'Fase 03 · Agora',
    robotLine: 'Fase 03: Lusora. O que o Ricardo está a construir agora.',
    items: [
      {
        id: 'lusora-produto',
        model: 'logo',
        // O logo verdadeiro: o símbolo (L dobrado) em camadas holográficas e o lettering por baixo.
        mark: '/lusora-mark.webp',
        wordmark: '/lusora-logo.jpeg',
        title: 'Lusora',
        meta: 'Produto',
        // (O que a Lusora é, tal como está no site.)
        summary: 'Software, plataformas e automação para empresas e entidades públicas.',
        details: ['Desenha, desenvolve e mantém soluções à medida dos processos de cada organização.'],
        tags: ['Software e apps à medida', 'Plataformas SaaS', 'Automação e IA', 'Integrações e APIs', 'Dados e dashboards', 'Segurança informática', 'Cloud e sistemas', 'Sites e lojas online'],
        link: 'https://lusora.pt/',
        email: 'geral@lusora.pt'
      }
    ]
  },
  {
    id: 'sobre',
    label: 'Sobre',
    title: 'Sobre mim',
    kicker: 'Fase 04 · Quem sou',
    robotLine: 'Fase 04: quem é o Ricardo. O que sabe fazer e como o encontras.',
    items: [
      {
        id: 'skills',
        model: 'helix',
        place: 'center', // no meio da sala
        title: 'Skills',
        meta: 'ADN técnico',
        summary: 'As ferramentas com que construo, enroladas numa hélice.',
        details: ['Escreve /stack no terminal para as pôr a orbitar o robô.'],
        tags: []
      },
      {
        id: 'info',
        model: 'info',
        place: 'right', // centrado na metade direita
        title: 'Quem sou',
        meta: 'Informações',
        summary: profile.tagline,
        details: [],
        tags: []
      }
    ]
  },
  {
    // Fim do túnel: o cartão de visita está colado à parede do fundo, com um botão por baixo.
    // Só ao carregar nele é que as paredes se desdobram e ficamos no espaço (jogo dos bugs).
    id: 'espaco',
    label: 'Espaço',
    title: 'Fora da sala',
    kicker: 'Fim · Espaço',
    hideTitle: true,
    robotLine: 'Fim do túnel. Fica com o meu cartão. E quando quiseres, carrega no botão para sair da sala.',
    items: [
      {
        id: 'cartao',
        model: 'card',
        wall: true, // colado à parede do fundo (cai com ela quando a sala se abre)
        title: 'Cartão de visita',
        meta: 'Contacto',
        summary: 'Vamos falar? Email, GitHub e LinkedIn.',
        details: [],
        tags: ['Contacto']
      }
    ]
  }
];

// Dados derivados para os objetos do Sobre (hélice de skills e painel de informações) e do cartão.
const byId = Object.fromEntries(sections.flatMap(section => section.items ?? []).map(item => [item.id, item]));
byId.skills.skills = stack;
byId.skills.tags = stack;
byId.info.heading = profile.fullName;
byId.info.facts = profile.facts;
byId.info.details = profile.facts.map(([key, value]) => `${key}: ${value}`);
byId.cartao.card = [profile.fullName, profile.role, profile.email, profile.links.map(link => link.label).join(' · ')];
byId.cartao.details = [`Email: ${profile.email}`, ...profile.links.map(link => `${link.label}: ${link.href}`)];
