// Especies y razas de animales (datos puros). zone: granja | bosque | nieve
const H = (h) => h;
export const SPECIES = [
  // ---------------- granja y praderas ----------------
  { id: 'vaca', name: 'Vaca', zone: 'granja', len: 2.1, bh: 0.78, bw: 0.72, leg: 0.72, neck: 0.5, hl: 0.5, hw: 0.26, ears: 'side', horns: 'cow', tail: 'tuft', udder: true, speed: 5.5, flee: 7, group: [3, 7], breeds: [
    { id: 'holstein', name: 'Holstein', body: 0xf1eee8, dark: 0x1c1b1d, pattern: 'patches' },
    { id: 'hereford', name: 'Hereford', body: 0x9a4a22, dark: 0xf2eee6, pattern: 'whiteface' },
    { id: 'angus', name: 'Angus negra', body: 0x1d1b1a, dark: 0x0e0d0d, pattern: 'none', horns: null },
    { id: 'jersey', name: 'Jersey', body: 0xb98a55, dark: 0x6b4a2a, pattern: 'none' },
  ] },
  { id: 'oveja', name: 'Oveja', zone: 'granja', len: 1.1, bh: 0.55, bw: 0.5, leg: 0.42, neck: 0.3, hl: 0.3, hw: 0.15, ears: 'side', horns: null, tail: 'short', wool: true, speed: 5.5, flee: 7, group: [4, 9], breeds: [
    { id: 'merino', name: 'Merino', body: 0xece6d6, dark: 0xd6cdb4, face: 0xcbb99a, legs: 0xcbb99a },
    { id: 'suffolk', name: 'Suffolk', body: 0xe9e4d8, dark: 0xd8d0be, face: 0x1b1a1a, legs: 0x1b1a1a },
    { id: 'corriedale', name: 'Corriedale', body: 0xf3efe4, dark: 0xded7c4, face: 0xf0e6d6, legs: 0xe6dcc8 },
  ] },
  { id: 'cabra', name: 'Cabra', zone: 'granja', len: 1.0, bh: 0.5, bw: 0.38, leg: 0.5, neck: 0.32, hl: 0.3, hw: 0.13, ears: 'side', horns: 'goat', beard: true, tail: 'short', speed: 6, flee: 8, group: [3, 6], breeds: [
    { id: 'saanen', name: 'Saanen', body: 0xf2efe8, dark: 0xd8d2c4, pattern: 'none' },
    { id: 'boer', name: 'Boer', body: 0xf0e8dc, dark: 0x7a3f1e, pattern: 'redhead' },
    { id: 'alpina', name: 'Alpina', body: 0x8a5a34, dark: 0x1f1a17, pattern: 'dorsal' },
  ] },
  { id: 'cerdo', name: 'Cerdo', zone: 'granja', len: 1.35, bh: 0.62, bw: 0.55, leg: 0.28, neck: 0.12, hl: 0.34, hw: 0.2, ears: 'floppy', horns: null, tail: 'curl', snout: 0.14, speed: 5, flee: 6, group: [2, 5], breeds: [
    { id: 'yorkshire', name: 'Yorkshire', body: 0xe8b4a6, dark: 0xd89d8f, pattern: 'none' },
    { id: 'duroc', name: 'Duroc', body: 0x9a4a2a, dark: 0x6e301a, pattern: 'none' },
    { id: 'pietrain', name: 'Pietrain', body: 0xe6cdbd, dark: 0x30292a, pattern: 'patches' },
  ] },
  { id: 'gallina', name: 'Gallina', zone: 'granja', len: 0.36, bh: 0.28, bw: 0.2, leg: 0.17, legs: 2, neck: 0.16, hl: 0.1, hw: 0.06, ears: 'none', horns: null, tail: 'feather', comb: true, speed: 4, flee: 3.5, group: [4, 8], view: 70, breeds: [
    { id: 'leghorn', name: 'Leghorn', body: 0xf4f1ea, dark: 0xd9d2c4, pattern: 'none' },
    { id: 'rhodeisland', name: 'Rhode Island', body: 0x7c2f1a, dark: 0x1d120d, pattern: 'none' },
    { id: 'sussex', name: 'Sussex', body: 0xf0ebe0, dark: 0x1e1c1c, pattern: 'neck' },
  ] },
  // ---------------- bosque ----------------
  { id: 'ciervo', name: 'Ciervo', zone: 'bosque', len: 1.55, bh: 0.62, bw: 0.4, leg: 0.95, neck: 0.62, hl: 0.4, hw: 0.14, ears: 'big', horns: 'antler', tail: 'short', speed: 9.5, flee: 22, group: [2, 5], breeds: [
    { id: 'colorado', name: 'Ciervo colorado', body: 0x9a5a30, dark: 0x6b3a1c, belly: 0xe2cfa8, pattern: 'none' },
    { id: 'gamo', name: 'Gamo', body: 0xb98050, dark: 0xf2ecd9, belly: 0xf2ecd9, pattern: 'spots' },
  ] },
  { id: 'jabali', name: 'Jabalí', zone: 'bosque', len: 1.45, bh: 0.7, bw: 0.55, leg: 0.5, neck: 0.1, hl: 0.5, hw: 0.2, ears: 'small', horns: 'tusk', tail: 'short', snout: 0.16, speed: 8, flee: 14, group: [2, 5], breeds: [
    { id: 'europeo', name: 'Jabalí europeo', body: 0x3a2e27, dark: 0x1c1613, pattern: 'dorsal', hump: true },
    { id: 'pardo', name: 'Jabalí pardo', body: 0x5c4630, dark: 0x2c2219, pattern: 'dorsal', hump: true },
  ] },
  { id: 'zorro', name: 'Zorro', zone: 'bosque', len: 0.75, bh: 0.3, bw: 0.22, leg: 0.3, neck: 0.18, hl: 0.26, hw: 0.1, ears: 'point', horns: null, tail: 'bushy', snout: 0.08, speed: 8, flee: 16, group: [1, 2], breeds: [
    { id: 'rojo', name: 'Zorro rojo', body: 0xc5602a, dark: 0x2a1c14, belly: 0xf2e8d8, tip: 0xf4f0e8, pattern: 'none' },
    { id: 'gris', name: 'Zorro gris', body: 0x8a8a88, dark: 0x2a2a2a, belly: 0xe8e2d4, tip: 0x2a2a2a, pattern: 'none' },
  ] },
  { id: 'conejo', name: 'Conejo', zone: 'bosque', len: 0.42, bh: 0.2, bw: 0.17, leg: 0.1, neck: 0.08, hl: 0.14, hw: 0.07, ears: 'long', horns: null, tail: 'puff', speed: 7, flee: 9, group: [2, 4], view: 70, breeds: [
    { id: 'silvestre', name: 'Conejo silvestre', body: 0x8a7458, dark: 0x4e402e, belly: 0xe4dac4, pattern: 'none' },
    { id: 'gigante', name: 'Conejo gris', body: 0x9a9a98, dark: 0x5a5a5a, belly: 0xe8e8e4, pattern: 'none' },
  ] },
  // ---------------- nieve ----------------
  { id: 'lobo', name: 'Lobo', zone: 'nieve', len: 1.2, bh: 0.4, bw: 0.28, leg: 0.58, neck: 0.3, hl: 0.34, hw: 0.13, ears: 'point', horns: null, tail: 'bushy', snout: 0.12, speed: 9, flee: 0, fearless: true, group: [2, 5], breeds: [
    { id: 'gris', name: 'Lobo gris', body: 0x7c7a76, dark: 0x3a3836, belly: 0xcfcac0, tip: 0x3a3836, pattern: 'saddle' },
    { id: 'artico', name: 'Lobo ártico', body: 0xeeeeea, dark: 0xd2d2cc, belly: 0xf6f6f2, tip: 0xf6f6f2, pattern: 'none' },
    { id: 'negro', name: 'Lobo negro', body: 0x24221f, dark: 0x12110f, belly: 0x3a3733, tip: 0x12110f, pattern: 'none' },
  ] },
  { id: 'zorroartico', name: 'Zorro ártico', zone: 'nieve', len: 0.7, bh: 0.28, bw: 0.22, leg: 0.26, neck: 0.16, hl: 0.22, hw: 0.1, ears: 'round', horns: null, tail: 'bushy', snout: 0.06, speed: 8, flee: 14, group: [1, 2], breeds: [
    { id: 'blanco', name: 'Zorro ártico blanco', body: 0xf3f3f0, dark: 0x2a2a2a, belly: 0xffffff, tip: 0xffffff, pattern: 'none' },
    { id: 'azul', name: 'Zorro ártico azulado', body: 0x6c7480, dark: 0x2a2c30, belly: 0xb8bcc2, tip: 0x8a909a, pattern: 'none' },
  ] },
  { id: 'alce', name: 'Alce', zone: 'nieve', len: 2.0, bh: 0.95, bw: 0.55, leg: 1.2, neck: 0.8, hl: 0.65, hw: 0.2, ears: 'big', horns: 'palm', tail: 'short', speed: 9, flee: 20, hump: true, group: [1, 3], breeds: [
    { id: 'europeo', name: 'Alce europeo', body: 0x4e3a2a, dark: 0x2a1e15, belly: 0x6a5240, pattern: 'none' },
    { id: 'claro', name: 'Alce de tundra', body: 0x7a604a, dark: 0x4a382a, belly: 0xa08a70, pattern: 'none' },
  ] },
  { id: 'oso', name: 'Oso', zone: 'nieve', len: 1.9, bh: 0.95, bw: 0.85, leg: 0.55, neck: 0.2, hl: 0.45, hw: 0.26, ears: 'round', horns: null, tail: 'stub', snout: 0.18, speed: 6, flee: 0, fearless: true, hump: true, group: [1, 1], breeds: [
    { id: 'pardo', name: 'Oso pardo', body: 0x5a3b24, dark: 0x2e1d12, pattern: 'none' },
    { id: 'polar', name: 'Oso polar', body: 0xf1efe6, dark: 0x2a2a2a, pattern: 'none' },
  ] },
  { id: 'liebre', name: 'Liebre blanca', zone: 'nieve', len: 0.5, bh: 0.22, bw: 0.18, leg: 0.15, neck: 0.1, hl: 0.16, hw: 0.07, ears: 'long', horns: null, tail: 'puff', speed: 10, flee: 11, group: [1, 3], view: 80, breeds: [
    { id: 'artica', name: 'Liebre ártica', body: 0xf4f4f1, dark: 0x2a2a2a, belly: 0xffffff, pattern: 'none' },
    { id: 'variable', name: 'Liebre variable', body: 0xb6b2a8, dark: 0x4a4640, belly: 0xf0f0ea, pattern: 'none' },
  ] },
];
export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
export const LOBIZON = { id: 'lobizon', name: 'Lobizón', len: 1.75, bh: 0.62, bw: 0.42, leg: 0.98, neck: 0.55, hl: 0.5, hw: 0.2, ears: 'point', horns: null, tail: 'bushy', snout: 0.2, hump: true, claws: true, eyes: 0xff1a0a, speed: 13, flee: 0, fearless: true, breeds: [{ id: 'bestia', name: 'Lobizón', body: 0x2c2723, dark: 0x14110f, belly: 0x4b4037, tip: 0x14110f, pattern: 'none' }] };
void H;

// Caza: vida de cada especie, carne que da al faenarla y daño de mordida de los depredadores.
export const HUNT = {
  vaca: { hp: 140, meat: 5 }, oveja: { hp: 45, meat: 2 }, cabra: { hp: 45, meat: 2 }, cerdo: { hp: 65, meat: 3 }, gallina: { hp: 10, meat: 1 },
  ciervo: { hp: 75, meat: 3 }, jabali: { hp: 90, meat: 3 }, zorro: { hp: 28, meat: 1 }, conejo: { hp: 12, meat: 1 },
  lobo: { hp: 75, meat: 2, bite: 9 }, zorroartico: { hp: 26, meat: 1 }, alce: { hp: 160, meat: 5 }, oso: { hp: 200, meat: 4, bite: 22 }, liebre: { hp: 14, meat: 1 },
};

// Botín del faenado (además de la carne): [material, cantidad]. Los trofeos sólo salen con un buen cuchillo.
export const MATS = {
  madera: 'Madera', cuero: 'Cuero', piel: 'Piel', lana: 'Lana', plumas: 'Plumas', hueso: 'Huesos', grasa: 'Grasa',
  tr_cuernos: 'Trofeo · Cuernos', tr_astas: 'Trofeo · Astas', tr_colmillos: 'Trofeo · Colmillos', tr_garras: 'Trofeo · Garras',
};
export const LOOT = {
  vaca: [['cuero', 3], ['hueso', 3], ['grasa', 2], ['tr_cuernos', 1]],
  oveja: [['lana', 3], ['hueso', 2], ['grasa', 1]],
  cabra: [['cuero', 2], ['hueso', 2], ['grasa', 1], ['tr_cuernos', 1]],
  cerdo: [['cuero', 2], ['hueso', 2], ['grasa', 3]],
  gallina: [['plumas', 3], ['hueso', 1]],
  ciervo: [['piel', 2], ['hueso', 3], ['grasa', 1], ['tr_astas', 1]],
  jabali: [['piel', 2], ['hueso', 2], ['grasa', 2], ['tr_colmillos', 1]],
  zorro: [['piel', 1], ['hueso', 1]],
  conejo: [['piel', 1], ['hueso', 1]],
  lobo: [['piel', 2], ['hueso', 2], ['grasa', 1], ['tr_colmillos', 1]],
  zorroartico: [['piel', 1], ['hueso', 1]],
  alce: [['piel', 3], ['hueso', 4], ['grasa', 2], ['tr_astas', 1]],
  oso: [['piel', 3], ['hueso', 4], ['grasa', 3], ['tr_garras', 1]],
  liebre: [['piel', 1], ['hueso', 1]],
};
