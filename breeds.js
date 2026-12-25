// Razas de caballos del valle (datos puros: los usan el mundo y el modelo 3D)
export const BREEDS = [
  { id: 'criollo', trot: 5.5, gallop: 11.5, stam: 14, name: 'Criollo', coat: 'bayo', desc: 'Resistente caballo de campo de la pampa. Bayo, con raya oscura en el lomo.',
    size: 0.96, bulk: 1.0, body: 0xb78f58, dark: 0x2b2118, mane: 0x2b2118, legs: 0x2f251b, pattern: 'dorsal', neck: 0.0 },
  { id: 'appaloosa', trot: 5.5, gallop: 11.0, stam: 12, name: 'Appaloosa', coat: 'manchado', desc: 'Pelaje claro con manchas oscuras sobre la grupa.',
    size: 1.0, bulk: 1.0, body: 0xdcd3c1, dark: 0x4e3626, mane: 0x6b5240, legs: 0xcfc6b2, pattern: 'appaloosa', neck: 0.0 },
  { id: 'pinto', trot: 5.3, gallop: 10.5, stam: 12, name: 'Pinto', coat: 'overo', desc: 'Manchas marrones y blancas bien marcadas.',
    size: 1.0, bulk: 1.02, body: 0x7a4a2a, dark: 0x2a1d14, mane: 0xeee8da, legs: 0xeee8da, pattern: 'pinto', neck: 0.0 },
  { id: 'percheron', trot: 4.6, gallop: 8.6, stam: 20, name: 'Percherón', coat: 'tordillo', desc: 'Gigante de tiro, fuerte y tranquilo. Gris rodado.',
    size: 1.17, bulk: 1.28, body: 0x8d9096, dark: 0x5f636a, mane: 0x3c3f44, legs: 0x70747b, pattern: 'dapple', neck: -0.05, feather: 1 },
  { id: 'arabe', trot: 6.0, gallop: 13.2, stam: 22, name: 'Árabe', coat: 'tordillo claro', desc: 'Fino, veloz y de cuello arqueado. Casi blanco.',
    size: 0.93, bulk: 0.84, body: 0xe9e6df, dark: 0xb9b4a8, mane: 0xd4d0c6, legs: 0xdcd8cf, pattern: 'none', neck: 0.1 },
  { id: 'frison', trot: 5.5, gallop: 10.0, stam: 12, name: 'Frisón', coat: 'negro', desc: 'Negro azabache, de crines largas y patas emplumadas.',
    size: 1.08, bulk: 1.12, body: 0x17171b, dark: 0x0b0b0e, mane: 0x0b0b0e, legs: 0x141418, pattern: 'none', neck: 0.05, feather: 2, longMane: true },
  { id: 'palomino', trot: 5.6, gallop: 11.5, stam: 13, name: 'Palomino', coat: 'dorado', desc: 'Pelaje dorado con crines claras como la miel.',
    size: 1.0, bulk: 0.98, body: 0xd8a64c, dark: 0x9c7430, mane: 0xf3e8c8, legs: 0xcf9d44, pattern: 'none', neck: 0.03, blaze: true },
  { id: 'purasangre', trot: 6.2, gallop: 14.5, stam: 9, name: 'Pura sangre', coat: 'alazán', desc: 'Alto y esbelto, color castaño rojizo con medias blancas.',
    size: 1.07, bulk: 0.86, body: 0x9b4f27, dark: 0x6a3216, mane: 0x6a3216, legs: 0x8c4522, pattern: 'none', neck: 0.06, socks: true, blaze: true, longLegs: 1.06 },
];
