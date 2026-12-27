// The telescope's eyepieces: magnification, how wide a field each shows (radians) and how far the wheel narrows it.
export const LENSES = [
  { name: 'Buscador', power: 6, field: 0.17, closest: 0.6 },
  { name: 'Ocular 40 mm', power: 22, field: 0.075, closest: 0.55 },
  { name: 'Ocular 20 mm', power: 45, field: 0.036, closest: 0.55 },
  { name: 'Ocular 10 mm', power: 90, field: 0.018, closest: 0.6 },
  { name: 'Lente lunar 5 mm', power: 180, field: 0.0215, closest: 0.16, moon: true }
];
