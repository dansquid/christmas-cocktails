// Drawn glasses, bottles and jars, so every item has a picture.
import { LEVELS } from './logic.js';

const svg = (box, body) => `<svg viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;
let n = 0;

// liquid: the area that gets filled. top: where the surface sits. outline: the glass itself.
const GLASSES = {
  martini: {
    label: 'Martini glass',
    liquid: 'M23 34 H97 L60 72 Z', surface: [60, 34, 37],
    outline: 'M12 23 H108 L60 73 Z M60 73 V126 M36 128 Q60 121 84 128',
  },
  coupe: {
    label: 'Coupe or cocktail glass',
    liquid: 'M19 38 H101 Q97 69 60 71 Q23 69 19 38 Z', surface: [60, 38, 41],
    outline: 'M16 27 Q16 72 60 73 Q104 72 104 27 M60 73 V126 M36 128 Q60 121 84 128',
  },
  rocks: {
    label: 'Short tumbler',
    liquid: 'M26 60 H94 L90 116 H30 Z', surface: [60, 60, 34], ice: [[38, 66, -9], [62, 74, 12], [43, 91, 6]],
    outline: 'M22 36 H98 L92 126 H28 Z',
  },
  highball: {
    label: 'Tall glass',
    liquid: 'M36 36 H84 L80 120 H40 Z', surface: [60, 36, 24], ice: [[42, 42, -8], [56, 62, 11], [43, 84, -5]],
    outline: 'M33 14 H87 L82 128 H38 Z',
  },
  flute: {
    label: 'Champagne flute',
    liquid: 'M48 26 H72 Q73 60 67 76 Q62 82 60 82 Q58 82 53 76 Q47 60 48 26 Z', surface: [60, 26, 12],
    outline: 'M47 10 Q45 60 52 78 Q56 84 60 84 Q64 84 68 78 Q75 60 73 10 M60 84 V126 M42 128 Q60 122 78 128',
  },
  wine: {
    label: 'Wine glass',
    liquid: 'M33 40 H87 Q85 66 60 76 Q35 66 33 40 Z', surface: [60, 40, 27], ice: [[42, 45, -8], [60, 49, 10]],
    outline: 'M34 14 Q30 62 60 78 Q90 62 86 14 M60 78 V126 M38 128 Q60 122 82 128',
  },
  mug: {
    label: 'Mug',
    liquid: 'M29 44 H83 V118 Q83 123 79 123 H33 Q29 123 29 118 Z', surface: [56, 44, 27], ice: [[34, 50, -8], [56, 58, 11]],
    outline: 'M26 32 H86 V120 Q86 126 80 126 H32 Q26 126 26 120 Z M86 48 Q104 48 104 68 Q104 88 86 88',
  },
  shot: {
    label: 'Shot glass',
    liquid: 'M41 86 H79 L76 123 H44 Z', surface: [60, 86, 19],
    outline: 'M40 76 H80 L76 126 H44 Z',
  },
};
export const GLASS_IDS = Object.keys(GLASSES);
export const glassName = (id) => GLASSES[id].label;

export function glass({ glass: id, colour, foam }) {
  const g = GLASSES[id];
  const [x, y, rx] = g.surface;
  const ice = (g.ice ?? []).map(([ix, iy, r]) =>
    `<rect x="${ix}" y="${iy}" width="19" height="19" rx="4" fill="#fff" fill-opacity=".28" stroke="#fff" stroke-opacity=".4" transform="rotate(${r} ${ix + 9} ${iy + 9})"/>`).join('');
  return svg('0 0 120 136', `
    <path d="${g.liquid}" fill="${colour}"/>${ice}
    <ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${foam ? 5 : 3.5}" fill="${foam ?? '#fff'}" fill-opacity="${foam ? 1 : 0.25}"/>
    <path d="${g.outline}" fill="#fff" fill-opacity=".06" stroke="#f3e3c8" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`);
}

const FRUIT = new Set(['lime', 'lemon', 'orange', 'passion-fruit']);
const JAR = new Set(['sugar', 'vanilla-sugar', 'espresso', 'salt', 'cocktail-cherry', 'pickled-onion', 'passion-fruit-puree']);
const SHAPES = {
  bottle: { path: 'M32 8 H48 V34 Q48 42 56 48 Q62 53 62 62 V112 Q62 118 56 118 H24 Q18 118 18 112 V62 Q18 53 24 48 Q32 42 32 34 Z', top: 40, cap: [30, 3, 20, 11] },
  jar: { path: 'M20 46 Q14 50 14 58 V108 Q14 118 24 118 H56 Q66 118 66 108 V58 Q66 50 60 46 Z', top: 50, cap: [17, 34, 46, 12] },
};

export function stockPicture(item, category) {
  if (item.photoUrl) return `<img src="${item.photoUrl}" alt="">`;
  if (item.image) return `<img src="img/bottles/${item.image}.webp" alt="" loading="lazy">`;
  if (FRUIT.has(item.use)) {
    return svg('0 0 80 120', `<circle cx="40" cy="78" r="27" fill="${item.colour}"/><circle cx="31" cy="69" r="8" fill="#fff" fill-opacity=".25"/><path d="M40 51 Q42 38 55 37 Q53 50 40 51Z" fill="#5f8f4e"/>`);
  }
  const s = JAR.has(item.use) || category.startsWith('Garnishes') ? SHAPES.jar : SHAPES.bottle;
  const y = 118 - (118 - s.top) * LEVELS[item.level].fill;
  const id = `clip${n++}`;
  const [cx, cy, cw, ch] = s.cap;
  return svg('0 0 80 120', `
    <clipPath id="${id}"><path d="${s.path}"/></clipPath>
    <path d="${s.path}" fill="#fff" fill-opacity=".1"/>
    <rect x="0" y="${y}" width="80" height="${120 - y}" fill="${item.colour}" clip-path="url(#${id})"/>
    <rect x="${s === SHAPES.jar ? 14 : 18}" y="70" width="${s === SHAPES.jar ? 52 : 44}" height="26" fill="#f3e3c8"/>
    <path d="M28 79 H52 M33 87 H47" stroke="#6b4a35" stroke-width="2.5" stroke-linecap="round"/>
    <path d="${s.path}" fill="none" stroke="#f3e3c8" stroke-opacity=".6" stroke-width="2"/>
    <rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="2.5" fill="#c9974a"/>`);
}
