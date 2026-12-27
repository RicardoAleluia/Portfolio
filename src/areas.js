import { stack } from './content';

// The three areas Ricardo works in: on the shelf's cards, on the server rack's console and in the CV on the computer.
const pick = names => stack.filter(name => names.includes(name));
// (summary: the area in a few words; detail: Ricardo's part in it; does: what he makes.)
const area = (id, title, summary, detail, does, names) => ({ id, title, meta: 'Área de competência', kicker: 'Área de competência', summary, details: [detail], does, tags: pick(names) });
export const AREAS = [
  area('area-interface', 'Interfaces e 3D', 'O que as pessoas veem e usam.', 'Trato de tudo, do primeiro esboço ao site ou app no ar: desenho os ecrãs, programo-os e afino-os até serem rápidos, claros e fáceis de usar.', [
    'Sites e lojas online',
    'Aplicações web e mobile',
    'Painéis de gestão e dashboards',
    'Design de interfaces e protótipos',
    'Cenas 3D em tempo real, como este escritório',
    'Desempenho e acessibilidade'
  ], ['JavaScript', 'TypeScript', 'React', 'Next.js', 'Three.js', 'WebGL', 'HTML', 'CSS', 'Tailwind', 'Figma']),
  area('area-dados', 'Software e dados', 'O que faz tudo funcionar por trás.', 'Construo a parte que não se vê: a lógica, os dados e os servidores. Penso a arquitetura, escrevo o código, publico e mantenho tudo seguro.', [
    'Software de gestão à medida',
    'APIs e ligação entre sistemas',
    'Bases de dados, do modelo às consultas',
    'Plataformas com contas e permissões',
    'Servidores, publicação e cópias de segurança',
    'Cibersegurança: testar, proteger e corrigir'
  ], ['Node.js', 'Java', 'C', 'C#', 'SQL', 'PostgreSQL', 'MongoDB', 'Docker', 'Linux', 'Git']),
  area('area-ia', 'IA e automação', 'O que tira trabalho repetitivo às pessoas.', 'Pego nas tarefas que se repetem todos os dias e ponho-as a correr sozinhas. As pessoas só entram quando é preciso decidir.', [
    'Automação de processos',
    'Assistentes e chatbots com IA',
    'Leitura e resumo de documentos',
    'Recolha e tratamento de dados',
    'Relatórios e avisos automáticos',
    'Programas que passam a falar entre si'
  ], ['Python', 'Node.js', 'REST APIs', 'Docker'])
];
