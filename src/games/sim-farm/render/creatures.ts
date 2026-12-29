// The animals in the yard and the neighbours, with a bit of personality.

import {
  brushLine,
  dab,
  makeLayer,
  paintBlob,
  paintPoly,
  type Ctx,
  type Layer,
} from './brush';
import type { VillagerId } from '../content/town';
import type { HelperId } from '../content/farm';
import { INK } from './palette';

const cache = new Map<string, Layer>();

function sprite(
  key: string,
  w: number,
  h: number,
  paint: (ctx: Ctx) => void
): Layer {
  let layer = cache.get(key);
  if (!layer) {
    layer = makeLayer(w, h, 2);
    paint(layer.ctx);
    cache.set(key, layer);
  }
  return layer;
}

const eye = (ctx: Ctx, x: number, y: number, r = 1.4) => {
  dab(ctx, x, y, r * 2, r * 2.2, 0, '#231612');
  dab(ctx, x - r * 0.35, y - r * 0.4, r * 0.8, r * 0.8, 0, '#ffffff');
};

/** 40x36, feet at y 34, facing left. `peck` lowers the head. */
export function hen(variant: number, peck: boolean): Layer {
  return sprite(`hen:${variant}:${peck}`, 40, 36, ctx => {
    const body = ['#fbf3e0', '#b9713c', '#e2b36a'][variant % 3];
    dab(ctx, 22, 33, 24, 6, 0, '#2c2018', 0.25);
    brushLine(ctx, 18, 26, 17, 34, 1.6, '#e08a1e');
    brushLine(ctx, 24, 26, 25, 34, 1.6, '#e08a1e');
    paintBlob(ctx, 23, 22, 12, 9, body, 800 + variant);
    paintPoly(ctx, [[31, 18], [39, 11], [37, 22]], body, 801, { jitter: 0.4 });
    paintBlob(ctx, 25, 23, 7, 5, variant === 0 ? '#efe1c0' : '#8f522c', 802);
    const hx = peck ? 8 : 12;
    const hy = peck ? 24 : 13;
    paintBlob(ctx, hx, hy, 6.5, 6.5, body, 803 + variant);
    paintPoly(ctx, [[hx - 2, hy - 6], [hx, hy - 10], [hx + 2, hy - 7], [hx + 4, hy - 9], [hx + 4, hy - 4]], '#d8402f', 804, { jitter: 0.3, rim: null });
    paintPoly(ctx, [[hx - 5, hy - 1], [hx - 11, hy + 1], [hx - 5, hy + 3]], '#f0a21e', 805, { jitter: 0.2 });
    dab(ctx, hx - 4, hy + 5, 3, 5, 0.2, '#d8402f');
    eye(ctx, hx - 2, hy - 1);
  });
}

/** 62x46, feet at y 43, facing left. */
export function cow(variant: number, graze: boolean): Layer {
  return sprite(`cow:${variant}:${graze}`, 62, 46, ctx => {
    const patch = variant % 2 ? '#8a5030' : '#4c3a36';
    dab(ctx, 34, 42, 46, 8, 0, '#2c2018', 0.25);
    for (const x of [22, 29, 41, 48]) {
      brushLine(ctx, x, 30, x, 42, 4.4, '#efe4cc');
      dab(ctx, x, 42, 5.4, 3.4, 0, '#4c3a30');
    }
    paintBlob(ctx, 36, 24, 20, 12.5, '#f6ecd6', 810 + variant, { wobble: 0.05 });
    paintBlob(ctx, 40, 19, 8, 6, patch, 811 + variant, { wobble: 0.3, rim: null });
    paintBlob(ctx, 28, 29, 6, 5, patch, 812 + variant, { wobble: 0.3, rim: null });
    paintBlob(ctx, 50, 27, 4.5, 5, patch, 813, { wobble: 0.3, rim: null });
    brushLine(ctx, 55, 18, 59, 32, 1.6, '#6e5446', 4);
    dab(ctx, 59, 33, 3.6, 6, 0.2, patch);
    dab(ctx, 38, 36, 11, 6, 0, '#eeb0a6');
    const hx = graze ? 12 : 14;
    const hy = graze ? 32 : 17;
    paintBlob(ctx, hx, hy, 9.5, 9, '#f6ecd6', 814 + variant, { wobble: 0.05 });
    paintBlob(ctx, hx + 4, hy - 5, 5, 4, patch, 815, { rim: null });
    paintBlob(ctx, hx - 3, hy + 5, 7, 5, '#efb6a8', 816, { wobble: 0.04 });
    dab(ctx, hx - 6, hy + 5, 2, 2.4, 0, '#8a4a44');
    dab(ctx, hx - 1, hy + 5, 2, 2.4, 0, '#8a4a44');
    dab(ctx, hx + 10, hy - 3, 9, 4.4, 0.5, patch);
    brushLine(ctx, hx - 4, hy - 7, hx - 8, hy - 12, 2.2, '#d9c59a', -2);
    brushLine(ctx, hx + 4, hy - 8, hx + 7, hy - 13, 2.2, '#d9c59a', 2);
    eye(ctx, hx - 3, hy - 2);
    eye(ctx, hx + 3, hy - 2);
  });
}

/** 50x40, feet at y 37, facing left. */
export function sheep(shorn: boolean, graze: boolean): Layer {
  return sprite(`sheep:${shorn}:${graze}`, 50, 40, ctx => {
    dab(ctx, 28, 36, 36, 7, 0, '#2c2018', 0.25);
    for (const x of [20, 26, 32, 38]) brushLine(ctx, x, 26, x, 36, 3.2, '#3d302c');
    const wool = shorn ? '#e9d9c4' : '#fbf6ea';
    const s = shorn ? 0.82 : 1;
    for (const [x, y, r] of [
      [20, 22, 8],
      [27, 17, 9],
      [36, 19, 8.5],
      [39, 25, 7],
      [30, 25, 9],
      [22, 26, 7],
    ]) {
      paintBlob(ctx, x, y, r * s, r * s, wool, 820 + x, { wobble: 0.14, shade: '#d8ccb6' });
    }
    const hx = graze ? 10 : 12;
    const hy = graze ? 29 : 18;
    paintBlob(ctx, hx, hy, 6, 7.5, '#4a3a36', 830, { wobble: 0.04 });
    dab(ctx, hx + 7, hy - 4, 8, 3.6, 0.45, '#4a3a36');
    paintBlob(ctx, hx + 2, hy - 7, 5, 3.6, wool, 831, { wobble: 0.3, rim: null });
    eye(ctx, hx - 2, hy - 1, 1.3);
  });
}

export function hive(): Layer {
  return sprite('hive', 28, 40, ctx => {
    dab(ctx, 16, 38, 24, 5, 0, '#2c2018', 0.25);
    for (const [y, c] of [
      [26, '#f2e3b8'],
      [15, '#f6d98a'],
    ] as const) {
      paintPoly(ctx, [[5, y], [23, y], [23, y + 11], [5, y + 11]], c, 840 + y, { jitter: 0.5 });
    }
    paintPoly(ctx, [[2, 15], [14, 6], [26, 15]], '#b4503c', 842, { jitter: 0.5 });
    ctx.fillStyle = INK;
    ctx.fillRect(10, 32, 8, 2.4);
  });
}

/** A dog that keeps the farmer company; 46x34, paws at y 31. */
export function dog(sleeping: boolean, wag: boolean): Layer {
  return sprite(`dog:${sleeping}:${wag}`, 46, 34, ctx => {
    const coat = '#c8853f';
    dab(ctx, 24, 31, 34, 6, 0, '#2c2018', 0.25);
    if (sleeping) {
      paintBlob(ctx, 26, 24, 15, 8, coat, 850);
      paintBlob(ctx, 14, 25, 7.5, 6.5, coat, 851);
      dab(ctx, 10, 22, 6, 10, 0.8, '#8a5228');
      brushLine(ctx, 11, 25, 14, 26, 1.2, '#3a2416', -2);
      dab(ctx, 7, 27, 4, 3.4, 0, '#2c1c14');
      brushLine(ctx, 39, 25, 30, 30, 4, coat, 4);
      return;
    }
    paintBlob(ctx, 27, 21, 11, 9, coat, 850);
    paintBlob(ctx, 23, 24, 6, 6, '#f4dfb8', 852);
    brushLine(ctx, 20, 24, 20, 31, 3.6, coat);
    brushLine(ctx, 28, 26, 29, 31, 3.6, coat);
    brushLine(ctx, 37, 19, wag ? 44 : 42, wag ? 9 : 14, 4, coat, 3);
    paintBlob(ctx, 17, 12, 8.5, 8, coat, 853);
    paintBlob(ctx, 14, 15, 5.5, 4, '#f4dfb8', 854);
    dab(ctx, 23, 9, 6, 12, -0.4, '#8a5228');
    dab(ctx, 12, 7, 6, 9, 0.5, '#8a5228');
    dab(ctx, 10.5, 14, 4, 3.4, 0, '#2c1c14');
    eye(ctx, 15, 10);
    eye(ctx, 20, 10);
  });
}

interface Look {
  skin: string;
  hair: string;
  shirt: string;
  hat: 'straw' | 'cap' | 'bun' | 'chef' | 'top' | 'scarf' | 'none';
  hatColor: string;
  beard?: string;
  glasses?: boolean;
}

export type PersonId = VillagerId | HelperId;

const LOOKS: Record<PersonId, Look> = {
  hazel: { skin: '#f0c29c', hair: '#c9c2bc', shirt: '#7a9a5a', hat: 'bun', hatColor: '#c9c2bc', glasses: true },
  fennel: { skin: '#e2a878', hair: '#5a3a28', shirt: '#56618a', hat: 'top', hatColor: '#3f3550', beard: '#7a5238' },
  rosa: { skin: '#c98a5c', hair: '#3a2418', shirt: '#d86a5a', hat: 'chef', hatColor: '#fdf6e6' },
  odo: { skin: '#f2bd98', hair: '#a8522a', shirt: '#8a5a7a', hat: 'none', hatColor: '#000000', beard: '#b4622e' },
  juniper: { skin: '#8d5a3c', hair: '#2a1a14', shirt: '#4f8a8a', hat: 'scarf', hatColor: '#e8a52e' },
  birch: { skin: '#e8b48a', hair: '#efeae0', shirt: '#8a6a48', hat: 'cap', hatColor: '#6d6258', beard: '#efeae0' },
  pip: { skin: '#f4c6a0', hair: '#d9922e', shirt: '#e0a92e', hat: 'cap', hatColor: '#4f7ab0' },
  bram: { skin: '#b87a50', hair: '#2e2018', shirt: '#a84a3a', hat: 'straw', hatColor: '#e3bf62' },
  nell: { skin: '#f0bc94', hair: '#6a3a24', shirt: '#6a8a4a', hat: 'scarf', hatColor: '#c8463c' },
  tilly: { skin: '#a86c48', hair: '#1f1410', shirt: '#7a5aa0', hat: 'straw', hatColor: '#d9b45a' },
};

function headOf(ctx: Ctx, look: Look, x: number, y: number, s: number): void {
  if (look.hat === 'bun') paintBlob(ctx, x, y - 12 * s, 6 * s, 5 * s, look.hair, 901);
  if (look.hat === 'scarf' || look.hat === 'bun') {
    paintBlob(ctx, x, y + 1 * s, 12 * s, 12 * s, look.hair, 902);
  }
  paintBlob(ctx, x, y, 10 * s, 10.5 * s, look.skin, 903, { wobble: 0.04, alpha: 0.2 });
  if (look.hat !== 'chef') {
    paintBlob(ctx, x, y - 7 * s, 10 * s, 5.5 * s, look.hair, 904, { wobble: 0.16 });
  }
  if (look.beard) {
    paintBlob(ctx, x, y + 8 * s, 8.5 * s, 6 * s, look.beard, 905, { wobble: 0.16 });
  }
  eye(ctx, x - 3.6 * s, y, 1.3 * s);
  eye(ctx, x + 3.6 * s, y, 1.3 * s);
  dab(ctx, x - 6 * s, y + 3.4 * s, 4 * s, 2.6 * s, 0, '#e06a5a', 0.5);
  dab(ctx, x + 6 * s, y + 3.4 * s, 4 * s, 2.6 * s, 0, '#e06a5a', 0.5);
  brushLine(ctx, x - 3 * s, y + 5 * s, x + 3 * s, y + 5 * s, 1.2 * s, '#8a3a30', 0);
  if (look.glasses) {
    ctx.strokeStyle = '#4a3a30';
    ctx.lineWidth = 0.9 * s;
    for (const dx of [-3.6, 3.6]) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y, 3 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (look.hat === 'straw') {
    paintBlob(ctx, x, y - 7 * s, 16 * s, 4.6 * s, look.hatColor, 906, { wobble: 0.05 });
    paintBlob(ctx, x, y - 11 * s, 8 * s, 6 * s, look.hatColor, 907);
    brushLine(ctx, x - 8 * s, y - 9 * s, x + 8 * s, y - 9 * s, 2.2 * s, '#b4503c');
  } else if (look.hat === 'cap') {
    paintBlob(ctx, x, y - 8.5 * s, 10.5 * s, 6 * s, look.hatColor, 908);
    dab(ctx, x - 8 * s, y - 6 * s, 9 * s, 4 * s, 0.15, look.hatColor);
  } else if (look.hat === 'chef') {
    paintBlob(ctx, x - 5 * s, y - 14 * s, 6 * s, 6 * s, look.hatColor, 909);
    paintBlob(ctx, x + 5 * s, y - 14 * s, 6 * s, 6 * s, look.hatColor, 910);
    paintBlob(ctx, x, y - 16 * s, 7 * s, 7 * s, look.hatColor, 911);
    paintPoly(ctx, [[x - 8 * s, y - 13 * s], [x + 8 * s, y - 13 * s], [x + 8 * s, y - 7 * s], [x - 8 * s, y - 7 * s]], look.hatColor, 912, { jitter: 0.3 });
  } else if (look.hat === 'top') {
    paintPoly(ctx, [[x - 7 * s, y - 20 * s], [x + 7 * s, y - 20 * s], [x + 8 * s, y - 8 * s], [x - 8 * s, y - 8 * s]], look.hatColor, 913, { jitter: 0.4 });
    brushLine(ctx, x - 12 * s, y - 8 * s, x + 12 * s, y - 8 * s, 2.6 * s, look.hatColor);
    brushLine(ctx, x - 7 * s, y - 11 * s, x + 7 * s, y - 11 * s, 2 * s, '#e8a417');
  } else if (look.hat === 'scarf') {
    paintBlob(ctx, x, y - 8 * s, 11 * s, 5.6 * s, look.hatColor, 914);
    dab(ctx, x + 10 * s, y - 5 * s, 7 * s, 4 * s, 0.9, look.hatColor);
  }
}

/** Head and shoulders for cards and speech; 52x52. */
export function portrait(id: PersonId): Layer {
  return sprite(`face:${id}`, 52, 52, ctx => {
    const look = LOOKS[id];
    paintBlob(ctx, 26, 50, 19, 14, look.shirt, 920);
    headOf(ctx, look, 26, 28, 1.25);
  });
}

/** A whole little person walking about the farm; 34x52, feet at y 49. */
export function walker(id: HelperId | 'hazel', step: boolean): Layer {
  return sprite(`walk:${id}:${step}`, 34, 52, ctx => {
    const look = LOOKS[id];
    dab(ctx, 18, 49, 24, 6, 0, '#2c2018', 0.25);
    brushLine(ctx, 14, 38, step ? 11 : 14, 48, 4.4, '#4a4a6a');
    brushLine(ctx, 20, 38, step ? 23 : 20, 48, 4.4, '#4a4a6a');
    paintBlob(ctx, 17, 32, 8.5, 10, look.shirt, 930);
    brushLine(ctx, 10, 28, step ? 5 : 8, 36, 3.6, look.shirt);
    brushLine(ctx, 24, 28, step ? 28 : 26, 37, 3.6, look.shirt);
    headOf(ctx, look, 17, 18, 0.78);
    if (id === 'pip') {
      paintPoly(ctx, [[26, 34], [33, 34], [32, 42], [27, 42]], '#6f9ab0', 931, { jitter: 0.3 });
      brushLine(ctx, 32, 35, 35, 31, 1.6, '#6f9ab0');
    } else if (id === 'bram') {
      paintPoly(ctx, [[1, 36], [11, 36], [9, 43], [3, 43]], '#b98a4a', 932, { jitter: 0.3 });
    }
  });
}

export function clearCreatureCache(): void {
  cache.clear();
}
