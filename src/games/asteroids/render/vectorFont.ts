// A stroke alphabet for the vector monitor. Each pair of digits is a point on
// a 4 x 6 grid; a space lifts the beam.
const GLYPHS: Record<string, string> = {
  A: '0602204246 0444',
  B: '003041423303 3344453606 0006',
  C: '4130100105163645',
  D: '00204244260600',
  E: '40000646 0333',
  F: '400006 0333',
  G: '41301001051636454323',
  H: '0006 4046 0343',
  I: '1030 2026 1636',
  J: '4045361605',
  K: '0006 400346',
  L: '000646',
  M: '0600234046',
  N: '06004640',
  O: '103041453616050110',
  P: '06003041423303',
  Q: '103041453616050110 2446',
  R: '06003041423303 2346',
  S: '413010010213334445361605',
  T: '0040 2026',
  U: '000516364540',
  V: '002640',
  W: '0016233640',
  X: '0046 4006',
  Y: '002340 2326',
  Z: '00400646',
  '0': '103041453616050110 1432',
  '1': '112026 1636',
  '2': '01103041420646',
  '3': '004023334445361605',
  '4': '3036 300444',
  '5': '400003334445361605',
  '6': '30100105163645443303',
  '7': '004016',
  '8': '130201103041423313040516364544 3313',
  '9': '43130201103041453616',
  '.': '2526',
  ',': '2517',
  ':': '2223 2425',
  '!': '2024 2526',
  '?': '01103041322324 2526',
  '-': '1333',
  '+': '1333 2224',
  '/': '0640',
  '%': '0640 0011 3546',
  "'": '2021',
  '(': '30121436',
  ')': '10323416',
  '>': '113315',
  '<': '311335',
};

type Strokes = Array<Array<[number, number]>>;

const cache = new Map<string, Strokes>();

export function glyph(char: string): Strokes {
  let strokes = cache.get(char);
  if (!strokes) {
    strokes = (GLYPHS[char] ?? '')
      .split(' ')
      .filter(Boolean)
      .map(run =>
        Array.from({ length: run.length / 2 }, (_, i): [number, number] => [
          Number(run[i * 2]),
          Number(run[i * 2 + 1]),
        ])
      );
    cache.set(char, strokes);
  }
  return strokes;
}

/** Monospaced: every letter advances by its cap height. */
export const textWidth = (text: string, size: number): number =>
  text.length ? text.length * size - size / 3 : 0;
