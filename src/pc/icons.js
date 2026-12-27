// The computer's icons, drawn here once as SVG: the live desktop shows them as pictures, and the still picture of it
// on the room's monitor paints the very same ones.
const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48"><defs>${defs}</defs>${body}</svg>`;
const down = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const across = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
// A rounded tile, as an application has.
const tile = (a, b, body) => svg(`<rect x="4" y="4" width="40" height="40" rx="10" fill="url(#t)"/><rect x="4.5" y="4.5" width="39" height="39" rx="9.5" fill="none" stroke="#fff" stroke-opacity=".22"/>${body}`, across('t', a, b));
const folder = inside =>
  svg(
    `<path d="M4 12.5A3.5 3.5 0 0 1 7.500 9h9.700c1 0 1.900.4 2.600 1.100L22.600 13H40.500A3.500 3.500 0 0 1 44 16.500V20H4Z" fill="url(#b)"/>${inside}<path d="M4 19.500A3 3 0 0 1 7 16.500h34a3 3 0 0 1 3 3v17A3.500 3.500 0 0 1 40.500 40h-33A3.500 3.500 0 0 1 4 36.500Z" fill="url(#f)"/><path d="M5 19.700A2.200 2.200 0 0 1 7.200 17.500h33.600A2.200 2.200 0 0 1 43 19.700" fill="none" stroke="#fff" stroke-opacity=".55"/>`,
    down('b', '#e8a62c', '#cf8a18') + down('f', '#ffd972', '#f6b73c')
  );
const sheet = (body, tint = '#5b6b7d') =>
  svg(
    `<path d="M11 4h18l10 10v27a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" fill="url(#p)" stroke="#a9b4c0" stroke-width=".7"/><path d="M29 4l10 10H31.500A2.500 2.500 0 0 1 29 11.500Z" fill="#c9d2dc"/><g stroke="${tint}" stroke-width="2" stroke-linecap="round" fill="none">${body}</g>`,
    down('p', '#ffffff', '#e9eef3')
  );
const rule = (...rows) => rows.map(([y, x = 32]) => `<path d="M14 ${y}H${x}"/>`).join('');

export const ICONS = {
  // The start button: Ricardo's own mark.
  start: svg('<path d="M9 39 24 8l15 31" fill="none" stroke="url(#m)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.500 29.500h13" stroke="url(#m)" stroke-width="5" stroke-linecap="round"/>', `<linearGradient id="m" gradientUnits="userSpaceOnUse" x1="8" y1="8" x2="40" y2="40"><stop offset="0" stop-color="#7fd4ff"/><stop offset=".55" stop-color="#3f8cf2"/><stop offset="1" stop-color="#ff9a5a"/></linearGradient>`),
  folder: folder(''),
  projects: folder('<rect x="9" y="11.500" width="30" height="12" rx="1.500" fill="#fff"/><rect x="11.500" y="13.500" width="12" height="2" rx="1" fill="#5aa2f0"/>'),
  explorer: folder('<rect x="9" y="11.500" width="30" height="12" rx="1.500" fill="#4aa3ff"/>').replace('</svg>', '<path d="M17 40v-7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v7Z" fill="#2f86ea"/></svg>'),
  pc: svg('<rect x="4" y="7" width="40" height="27" rx="3" fill="#2a3340"/><rect x="6" y="9" width="36" height="23" rx="1.500" fill="url(#s)"/><path d="M19 34h10l1.500 6h-13Z" fill="#8d99a6"/><rect x="13" y="39.500" width="22" height="2.500" rx="1.250" fill="#c3ccd5"/>', across('s', '#5fc3ff', '#2c5fd0')),
  bin: svg('<path d="M12 14h24l-2.300 27a3 3 0 0 1-3 2.700H17.300a3 3 0 0 1-3-2.700Z" fill="url(#g)" stroke="#9fb1c1" stroke-width=".8"/><rect x="9.500" y="9.500" width="29" height="4.500" rx="1.800" fill="#dbe4ec" stroke="#9fb1c1" stroke-width=".8"/><path d="M19 9.500V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2.500" fill="none" stroke="#b9c7d3" stroke-width="2"/><path d="M18.800 19.500 20 38M24 19.500V38M29.200 19.500 28 38" stroke="#8ea2b4" stroke-width="1.800" stroke-linecap="round"/>', down('g', '#f4f8fb', '#c4d2de')),
  text: sheet(rule([20], [25], [30], [35, 25])),
  doc: sheet(`<rect x="14" y="17" width="8" height="9" rx="1" fill="#3f7fe0" stroke="none"/><path d="M26 19h8M26 24h8M14 31h20M14 36h13"/>`, '#6d86a6'),
  url: sheet('<circle cx="23.500" cy="27" r="9" fill="#e7f1ff" stroke="#3f7fe0"/><path d="M14.500 27h18M23.500 18c5 5.500 5 12.500 0 18c-5-5.500-5-12.500 0-18Z" stroke="#3f7fe0" stroke-width="1.600"/>'),
  code_file: sheet('<path d="M20 21l-6 6 6 6M27 21l6 6-6 6" stroke="#2f8f6b" stroke-width="2.600" stroke-linejoin="round"/>'),
  image: svg('<rect x="5" y="9" width="38" height="30" rx="3" fill="#fff" stroke="#a9b4c0" stroke-width=".7"/><rect x="8" y="12" width="32" height="24" rx="1.500" fill="url(#k)"/><circle cx="32" cy="18.500" r="3" fill="#ffe7a8"/><path d="M8 34l9-11 7 8 5-5 11 10H8Z" fill="#16335f"/>', down('k', '#3f7fe0', '#ffb07a')),
  browser: svg('<circle cx="24" cy="24" r="20" fill="url(#o)"/><path d="M24 4a20 20 0 0 1 19.500 15.500C38 13 28 12 21 17s-9 13-5 20C6 32 1 20 8.500 11.500A20 20 0 0 1 24 4Z" fill="#8fe6ff" fill-opacity=".85"/><circle cx="25" cy="25" r="8" fill="#0f2c66"/><circle cx="25" cy="25" r="6" fill="#dff4ff"/>', across('o', '#35b6f5', '#2746c9')),
  terminal: tile('#30363f', '#12161c', '<path d="M12 17l7 7-7 7" fill="none" stroke="#8ef0b4" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/><path d="M23 32h12" stroke="#f2f5f8" stroke-width="3.400" stroke-linecap="round"/>'),
  code: tile('#38a3f5', '#1b52c4', '<path d="M18 15l-8 9 8 9M30 15l8 9-8 9" fill="none" stroke="#fff" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/><path d="M26.500 13l-5 22" stroke="#bfe2ff" stroke-width="2.800" stroke-linecap="round"/>'),
  notes: tile('#ffe18a', '#f3a63a', '<rect x="12" y="11" width="24" height="27" rx="3" fill="#fffdf6"/><path d="M16 18h16M16 23.500h16M16 29h10" stroke="#c79a4a" stroke-width="2.200" stroke-linecap="round"/>'),
  mail: tile('#6cc5ff', '#2a62e2', '<rect x="9.500" y="14" width="29" height="21" rx="3" fill="#fff"/><path d="M10.500 16l13.500 10.500L37.500 16" fill="none" stroke="#3b7be6" stroke-width="2.600" stroke-linejoin="round"/>'),
  photos: tile('#ff8fae', '#7b5cf0', '<circle cx="31" cy="17" r="3.600" fill="#fff3c9"/><path d="M8 36l10-13 7.500 8.500L31 26l9 10v1a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5Z" fill="#fff" fill-opacity=".94"/>'),
  settings: tile('#97a3b2', '#4a5565', `<g fill="none" stroke="#fff"><circle cx="24" cy="24" r="8.500" stroke-width="4"/>${[...Array(8).keys()].map(k => `<path d="M24 9.500v4" stroke-width="4.600" transform="rotate(${k * 45} 24 24)"/>`).join('')}</g>`),
  monitor: tile('#5fe0b0', '#118a86', '<path d="M9 27h6l4-12 6 20 5-13 3 5h6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  resume: tile('#ff9f6b', '#dc4b3f', '<rect x="13" y="10" width="22" height="28" rx="2.500" fill="#fff"/><circle cx="24" cy="18.500" r="4" fill="#dc6a4c"/><path d="M17 30c.6-4.500 3-6 7-6s6.400 1.500 7 6M17.500 34h13" fill="none" stroke="#dc6a4c" stroke-width="2.200" stroke-linecap="round"/>')
};
// Signs of one line, for bars and buttons; `colour` is painted in.
const line = body => colour => `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><g fill="none" stroke="${colour}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
export const SIGNS = {
  wifi: line('<path d="M3 9.500a13 13 0 0 1 18 0M6 13a8.700 8.700 0 0 1 12 0M9 16.300a4.300 4.300 0 0 1 6 0"/><circle cx="12" cy="19.300" r=".9"/>'),
  sound: line('<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4Z"/><path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'),
  search: line('<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>')
};

const urls = new Map();
const urlOf = (key, source) => {
  if (!urls.has(key)) urls.set(key, `data:image/svg+xml,${encodeURIComponent(source())}`);
  return urls.get(key);
};
export const iconUrl = name => urlOf(name, () => ICONS[name] ?? ICONS.text);
export const signUrl = (name, colour) => urlOf(`${name}|${colour}`, () => SIGNS[name](colour));
