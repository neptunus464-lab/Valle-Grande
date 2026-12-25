// Dibujos propios (SVG) para el dial y la barra de objetos.
const svg = (d) => '<svg class="ico" viewBox="0 0 48 32" aria-hidden="true" stroke="#1b1f1a" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">' + d + '</svg>';
const r = (x, y, w, h, c, rx = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${c}"/>`;
const p = (d, c) => `<path d="${d}" fill="${c}"/>`;

export const ICONS = {
  hands: svg(p('M15 30V19l-5-6q0-4 4-1l3 3V6q2-3 4 0v8V4q2-3 4 0v10V6q2-3 4 0v9V9q3-3 4 0v12q-1 6-5 9z', '#e3b08a')),
  pistol: svg(p('M7 8h33v7H23l-3 14h-9l3-14H7z', '#9aa1a8') + p('M22 15q5 9 9 0', 'none') + r(36, 6, 3, 2, '#5b6168')),
  rifle: svg(p('M2 18l13-6 3 6-14 8z', '#9a6432') + r(15, 12, 15, 6, '#7d858c') + r(29, 12, 17, 3, '#5b6168') + r(29, 15, 11, 3, '#9a6432') + p('M17 18q2 9 11 0', 'none')),
  revolver: svg(r(3, 9, 31, 5, '#8b9299', 1) + '<ellipse cx="25" cy="14.5" rx="6.5" ry="5.5" fill="#6f767d"/>' + p('M18 8h16v10h-5l-2 3H14v-5h4z', '#7d858c') + p('M27 18l8 1 3 12h-9l-5-9z', '#9a6432') + p('M20 19q1 7 7 1', 'none') + r(2, 8, 3, 2, '#5b6168')),
  shotgun: svg(p('M1 15l11-4 4 6-13 8z', '#9a6432') + r(16, 12, 13, 7, '#6f767d') + r(27, 10, 19, 5, '#565d64') + r(28, 16, 12, 4, '#9a6432') + p('M18 19q2 8 10 0', 'none') + r(45, 10, 2, 5, '#3f454b')),
  highpower: svg(r(5, 7, 35, 8, '#7f868d', 1) + p('M9 7h31v8H26l-2 4H10z', '#6c737a') + p('M24 19l9 1 4 11h-9l-4-8z', '#e6ddc8') + p('M15 19q3 8 9 1', 'none') + r(38, 6, 3, 2, '#4d545b') + r(41, 9, 2, 4, '#3f454b')),
  apple: svg(p('M24 10q14-6 13 8-4 13-13 10-9 3-13-10-1-14 13-8z', '#d33a2c') + p('M24 10V3', 'none') + p('M25 6q6-5 10-1-5 5-10 1z', '#57a23a')),
  bread: svg(p('M6 27V16Q8 5 24 5t18 11v11z', '#d79a4c') + p('M15 9l4 6M23 8l4 6M31 9l4 6', 'none')),
  beans: svg(r(13, 4, 22, 25, '#b9bcc0', 3) + r(13, 9, 22, 15, '#b23a26', 0) + '<ellipse cx="24" cy="16.5" rx="6" ry="4" fill="#f0e4c0"/>'),
  bandage: svg(p('M22 24h22v5H22z', '#f2efe6') + '<circle cx="19" cy="16" r="13" fill="#f2efe6"/><circle cx="19" cy="16" r="5" fill="#c9b48a"/>'),
  medkit: svg(p('M18 8V4h12v4', 'none') + r(7, 8, 34, 21, '#d8423a', 3) + p('M21 12h6v4h5v6h-5v4h-6v-4h-5v-6h5z', '#fff')),
  energy: svg(r(16, 3, 16, 27, '#2f78c4', 4) + r(19, 1, 10, 3, '#b9bcc0') + p('M27 7l-8 12h5l-3 8 9-12h-5z', '#ffd93b')),
  choco: svg(r(8, 6, 32, 21, '#6b3f22', 2) + p('M19 6v21M29 6v21M8 16h32', 'none') + p('M27 5h14v23H27l3-6-3-5 3-6z', '#d9a62e')),
  meat: svg(p('M5 21Q3 8 18 6Q33 4 34 16Q34 27 20 28Q8 29 5 21z', '#b8392e') + p('M10 12Q17 8 26 11', 'none') + r(32, 14, 11, 4, '#efe6d0', 2) + '<circle cx="44" cy="13" r="3" fill="#efe6d0"/><circle cx="44" cy="19" r="3" fill="#efe6d0"/>'),
};
