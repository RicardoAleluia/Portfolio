import { profile, projects, sections } from '../content';
import { locale, t } from '../i18n';
import { SKILLS as SKILLS_BY_GROUP } from '../skills';

// What is on the computer: folders and files, all of it from the site's own content (content.js).
const itemOf = id => sections.flatMap(s => s.items ?? []).find(item => item.id === id);
const course = itemOf('ualg-curso');
const lusora = itemOf('lusora-produto');
const plain = href => href.replace(/^https?:\/\/(www\.)?|^mailto:|\/$/g, '');

const text = (id, name, lines) => ({ id, name, kind: 'text', icon: 'text', type: 'Documento de texto', text: lines.filter(l => l !== null && l !== undefined).join('\n') });
const link = (id, name, href) => ({ id, name, kind: 'link', icon: 'url', type: 'Atalho da Internet', href });
const image = (id, name, src) => ({ id, name, kind: 'image', icon: 'image', type: 'Imagem', src });
const folder = (id, name, children, more = {}) => ({ id, name, kind: 'folder', icon: 'folder', type: 'Pasta de ficheiros', children, ...more });

const TYPES = { url: ['link', 'url', 'Atalho da Internet'], md: ['text', 'text', 'Ficheiro Markdown'], txt: ['text', 'text', 'Documento de texto'], png: ['image', 'image', 'Imagem'], jpg: ['image', 'image', 'Imagem'], webp: ['image', 'image', 'Imagem'] };
const own = (project, entry) => {
  const id = `${project.id}/${entry.name}`;
  if (entry.name.endsWith('/')) return folder(id, entry.name.slice(0, -1), []);
  const [kind, icon, type] = TYPES[entry.name.split('.').pop()] ?? ['text', 'text', 'Ficheiro'];
  if (entry.href) return { id, name: entry.name, kind: 'link', icon, type, href: entry.href };
  return { id, name: entry.name, kind, icon, type, src: entry.src, text: entry.text ?? [project.title, project.meta, '', project.summary, '', ...(project.details ?? [])].join('\n') };
};
const projectFolder = p =>
  folder(
    p.id,
    p.title,
    [
      text(`${p.id}/sobre`, 'Sobre o projeto.txt', [p.title, p.meta, '', p.summary, '', ...(p.details ?? []), '', `Tecnologias: ${p.tags.join(', ')}`]),
      p.link ? link(`${p.id}/site`, 'Abrir o projeto.url', p.link) : null,
      ...(p.id === 'portfolio' ? SHOTS : []),
      ...(p.files ?? []).map(entry => own(p, entry))
    ].filter(Boolean),
    { about: p }
  );

const SHOTS = [
  ['secretaria', 'Secretária'],
  ['bracos', 'Mesa dos braços'],
  ['varanda', 'Varanda'],
  ['estante', 'Estante'],
  ['mesa', 'Mesa de projetos']
].map(([id, name]) => image(`imagem-${id}`, `${name}.webp`, `/pc/${id}.webp`));

export const README = text('leia-me', 'LEIA-ME.txt', [
  `Olá! Este é o computador do ${profile.name}. Podes mexer à vontade.`,
  '',
  'Projetos       uma pasta para cada um',
  'Currículo      a versão curta, numa página',
  'Código         ficheiros verdadeiros deste escritório',
  'Terminal       escreve "ajuda"',
  'Correio        escreve-me daqui mesmo',
  '',
  'Duplo clique abre. As janelas arrastam-se, encostam aos lados e mudam de tamanho.',
  'Esc fecha a janela da frente; com tudo fechado, volta à sala.'
]);
const ABOUT = text('sobre-mim', 'Sobre mim.txt', [profile.fullName, profile.role, '', profile.tagline, '', ...profile.facts.map(([k, v]) => `${k}: ${v}`)]);
const COURSE = text('formacao', 'Formação.txt', [course.title, course.meta, '', course.summary, '', ...course.details.map(d => `- ${d}`)]);
const SKILLS = text('competencias', 'Competências.txt', SKILLS_BY_GROUP.flatMap(({ group, items }) => [group, ...items.map(s => `- ${s.name}`), '']).slice(0, -1));
const CONTACTS = text('contactos', 'Contactos.txt', [`Email: ${profile.email}`, ...profile.links.map(l => `${l.label}: ${plain(l.href)}`)]);
const RESUME = { id: 'curriculo', name: 'Currículo', kind: 'app', app: 'resume', icon: 'resume', type: 'Documento' };

const PROJECTS = folder('projetos', 'Projetos', projects.map(projectFolder), { icon: 'projects' });
const DOCUMENTS = folder('documentos', 'Documentos', [RESUME, ABOUT, COURSE, SKILLS, CONTACTS]);
const PICTURES = folder('imagens', 'Imagens', SHOTS);
const LUSORA = folder('lusora', 'Lusora', [
  text('lusora/sobre', 'O que é a Lusora.txt', [lusora.title, '', lusora.summary, '', ...lusora.details, '', ...lusora.tags.map(t => `- ${t}`), '', plain(lusora.link), lusora.email]),
  link('lusora/site', 'lusora.pt.url', lusora.link),
  image('lusora/logo', 'Logótipo.jpeg', lusora.wordmark)
]);
const BIN = folder('reciclagem', 'Reciclagem', [], { icon: 'bin', empty: 'A reciclagem está vazia.' });
const DESKTOP = folder('desktop', 'Ambiente de trabalho', [PROJECTS, LUSORA, RESUME, README], { icon: 'pc' });
export const PC = folder('pc', 'Este PC', [DESKTOP, PROJECTS, DOCUMENTS, PICTURES, LUSORA], { icon: 'pc' });

export const PLACES = [DESKTOP, PROJECTS, DOCUMENTS, PICTURES, LUSORA, BIN];
export const PHOTOS = SHOTS;

const all = new Map();
const parents = new Map();
const gather = (node, parent) => {
  if (!all.has(node.id)) {
    all.set(node.id, node);
    parents.set(node.id, parent);
  }
  node.children?.forEach(child => gather(child, node));
};
gather(PC, null);
gather(BIN, PC);
// (Projetos and Lusora are known by the computer, not by the desktop they also stand on.)
[PROJECTS, LUSORA].forEach(node => parents.set(node.id, PC));
parents.set(README.id, DESKTOP);
parents.set(RESUME.id, DOCUMENTS);

export const nodeOf = id => all.get(id) ?? null;
export const pathOf = id => {
  const path = [];
  for (let node = all.get(id); node; node = parents.get(node.id)) path.unshift(node);
  return path;
};
export const everything = [...all.values()].filter(node => node !== PC && node !== DESKTOP);
export const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** What a person typed, among the files: by its name, whole or in part. */
export const find = (words, among = everything) => {
  const want = fold(words.trim());
  if (!want) return [];
  return among.filter(node => fold(t(node.name)).includes(want));
};
export const sizeOf = node => {
  if (node.kind === 'folder') return `${node.children.length} ${node.children.length === 1 ? 'item' : 'itens'}`;
  if (node.kind === 'text') return `${Math.max(1, Math.round((new TextEncoder().encode(t(node.text)).length / 1024) * 10) / 10).toLocaleString(locale())} KB`;
  return '';
};
export { course, lusora, plain };
