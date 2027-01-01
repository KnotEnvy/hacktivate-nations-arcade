// Six pieces of stained glass, each with its own outline so they are told apart
// by shape before colour, plus the leaded overlays of the special panes.

import type { GemType, Special } from '../logic/board';
import { LayerCache, type Layer } from './cache';
import { GEM_COLORS, INK, LEAD } from './theme';

type Ctx = CanvasRenderingContext2D;

export const GEM_SIZE = 52;

const cache = new LayerCache(64);

/** The outline of each piece inside a 52 x 52 box. */
export function silhouette(c: Ctx, type: GemType): void {
  c.beginPath();
  switch (type) {
    case 'ember':
      c.moveTo(29, 2);
      c.bezierCurveTo(28, 12, 34, 14, 36, 19);
      c.bezierCurveTo(39, 17, 40, 14, 40, 11);
      c.bezierCurveTo(46, 20, 49, 27, 47, 35);
      c.bezierCurveTo(44, 46, 36, 50, 26, 50);
      c.bezierCurveTo(14, 50, 5, 43, 5, 31);
      c.bezierCurveTo(5, 22, 11, 18, 13, 11);
      c.bezierCurveTo(16, 16, 17, 19, 19, 21);
      c.bezierCurveTo(19, 12, 23, 6, 29, 2);
      break;
    case 'tide':
      c.moveTo(26, 2);
      c.lineTo(50, 26);
      c.lineTo(26, 50);
      c.lineTo(2, 26);
      break;
    case 'leaf':
      c.moveTo(19, 24);
      c.bezierCurveTo(8, 8, 18, 2, 26, 3);
      c.bezierCurveTo(34, 2, 44, 8, 33, 24);
      c.bezierCurveTo(46, 17, 52, 26, 49, 34);
      c.bezierCurveTo(46, 45, 34, 44, 28, 36);
      c.bezierCurveTo(29, 43, 31, 47, 34, 50);
      c.lineTo(18, 50);
      c.bezierCurveTo(21, 47, 23, 43, 24, 36);
      c.bezierCurveTo(18, 44, 6, 45, 3, 34);
      c.bezierCurveTo(0, 26, 6, 17, 19, 24);
      break;
    case 'dusk':
      c.moveTo(34, 3);
      c.bezierCurveTo(16, 0, 3, 13, 3, 27);
      c.bezierCurveTo(3, 40, 14, 50, 28, 50);
      c.bezierCurveTo(38, 50, 46, 44, 50, 35);
      c.bezierCurveTo(38, 41, 23, 36, 23, 23);
      c.bezierCurveTo(23, 13, 28, 6, 34, 3);
      break;
    case 'skull':
      c.moveTo(26, 3);
      c.bezierCurveTo(41, 3, 49, 13, 49, 24);
      c.bezierCurveTo(49, 31, 45, 34, 41, 36);
      c.lineTo(39, 48);
      c.lineTo(32, 46);
      c.lineTo(26, 49);
      c.lineTo(20, 46);
      c.lineTo(13, 48);
      c.lineTo(11, 36);
      c.bezierCurveTo(7, 34, 3, 31, 3, 24);
      c.bezierCurveTo(3, 13, 11, 3, 26, 3);
      break;
    case 'florin':
      c.arc(26, 26, 22, 0, Math.PI * 2);
      break;
    case 'blot':
      c.moveTo(24, 4);
      c.bezierCurveTo(32, 2, 30, 13, 38, 12);
      c.bezierCurveTo(50, 8, 50, 22, 43, 24);
      c.bezierCurveTo(52, 30, 50, 42, 39, 38);
      c.bezierCurveTo(40, 50, 28, 52, 26, 43);
      c.bezierCurveTo(20, 52, 6, 46, 12, 36);
      c.bezierCurveTo(0, 34, 2, 20, 12, 21);
      c.bezierCurveTo(6, 10, 16, 6, 24, 4);
      break;
  }
  c.closePath();
}

const shard = (c: Ctx, pts: number[], fill: string) => {
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    if (i) c.lineTo(pts[i], pts[i + 1]);
    else c.moveTo(pts[i], pts[i + 1]);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = 'rgba(20,14,18,0.8)';
  c.lineWidth = 1.5;
  c.stroke();
};

function paintGem(c: Ctx, type: GemType): void {
  const { main, deep, lit } = GEM_COLORS[type];
  c.save();
  silhouette(c, type);
  c.fillStyle = main;
  c.fill();
  c.clip();
  switch (type) {
    case 'ember':
      shard(c, [0, 30, 20, 34, 14, 56, 0, 56], deep);
      shard(c, [52, 30, 34, 36, 40, 56, 52, 56], deep);
      shard(c, [27, 17, 37, 33, 27, 45, 17, 32], lit);
      shard(c, [27, 26, 32, 35, 27, 42, 22, 34], '#ffd96a');
      break;
    case 'tide':
      shard(c, [26, 2, 50, 26, 26, 26], deep);
      shard(c, [26, 26, 26, 50, 2, 26], deep);
      shard(c, [26, 12, 40, 26, 26, 40, 12, 26], main);
      c.strokeStyle = lit;
      c.lineWidth = 2.4;
      for (const y of [22, 31]) {
        c.beginPath();
        c.moveTo(14, y);
        c.bezierCurveTo(19, y - 6, 23, y + 6, 28, y);
        c.bezierCurveTo(32, y - 5, 35, y + 2, 38, y - 1);
        c.stroke();
      }
      break;
    case 'leaf':
      shard(c, [26, 30, 26, 0, 46, 0, 40, 20], deep);
      shard(c, [26, 30, 52, 26, 52, 52, 32, 44], deep);
      shard(c, [26, 30, 0, 28, 6, 12, 20, 22], lit);
      c.strokeStyle = lit;
      c.lineWidth = 2;
      for (const [x, y] of [[26, 8], [42, 33], [10, 33]]) {
        c.beginPath();
        c.moveTo(26, 30);
        c.lineTo(x, y);
        c.stroke();
      }
      break;
    case 'dusk':
      shard(c, [0, 0, 26, 0, 16, 20, 0, 22], lit);
      shard(c, [0, 30, 20, 34, 16, 56, 0, 56], deep);
      shard(c, [20, 34, 34, 40, 34, 56, 16, 56], main);
      shard(c, [34, 40, 56, 30, 56, 56, 34, 56], deep);
      c.fillStyle = '#ffe9a8';
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 ? 2 : 6;
        const px = 13 + Math.cos(a) * r;
        const py = 27 + Math.sin(a) * r;
        if (i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.fill();
      break;
    case 'skull':
      shard(c, [0, 34, 16, 30, 14, 56, 0, 56], deep);
      shard(c, [52, 34, 36, 30, 38, 56, 52, 56], deep);
      shard(c, [12, 0, 30, 0, 22, 12], lit);
      c.fillStyle = '#1d0f14';
      for (const x of [17, 35]) {
        c.beginPath();
        c.ellipse(x, 24, 6.6, 7.4, x < 26 ? 0.35 : -0.35, 0, Math.PI * 2);
        c.fill();
      }
      c.beginPath();
      c.moveTo(26, 30);
      c.lineTo(30, 37);
      c.lineTo(22, 37);
      c.fill();
      c.strokeStyle = '#1d0f14';
      c.lineWidth = 2;
      for (const x of [20, 26, 32]) {
        c.beginPath();
        c.moveTo(x, 39);
        c.lineTo(x, 48);
        c.stroke();
      }
      c.fillStyle = '#c4361f';
      for (const x of [17, 35]) {
        c.beginPath();
        c.arc(x, 25, 2, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case 'florin':
      c.fillStyle = deep;
      c.beginPath();
      c.arc(26, 26, 17, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = main;
      c.beginPath();
      c.arc(26, 26, 14.5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = deep;
      c.lineWidth = 1.6;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        c.beginPath();
        c.moveTo(26 + Math.cos(a) * 18, 26 + Math.sin(a) * 18);
        c.lineTo(26 + Math.cos(a) * 22, 26 + Math.sin(a) * 22);
        c.stroke();
      }
      // A fleur struck into the face.
      c.fillStyle = '#7a520a';
      for (const [x, rx, ry, turn] of [[26, 3, 9, 0], [20, 2.4, 6.5, -0.7], [32, 2.4, 6.5, 0.7]]) {
        c.beginPath();
        c.ellipse(x, x === 26 ? 22 : 25, rx, ry, turn, 0, Math.PI * 2);
        c.fill();
      }
      c.fillRect(19, 31, 14, 3);
      c.fillRect(23.5, 34, 5, 4);
      break;
    case 'blot':
      c.fillStyle = lit;
      c.beginPath();
      c.ellipse(19, 17, 7, 4, -0.6, 0, Math.PI * 2);
      c.fill();
      break;
  }
  c.restore();
  silhouette(c, type);
  c.strokeStyle = LEAD;
  c.lineWidth = 3.6;
  c.lineJoin = 'round';
  c.stroke();
  if (type === 'blot') {
    // A pale wet rim, so a spoilt pane reads as ink and not as a hole.
    c.strokeStyle = '#a89ab8';
    c.lineWidth = 1.8;
    silhouette(c, type);
    c.stroke();
    c.fillStyle = '#cfc4dc';
    for (const [x, y, r] of [[18, 17, 3], [33, 31, 1.8], [46, 45, 2.6], [7, 9, 1.8]]) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  }
  // Light caught on the upper left of the glass.
  if (type !== 'blot') {
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    c.beginPath();
    const at: Record<string, [number, number, number, number]> = {
      ember: [11, 30, 16, 21],
      tide: [10, 24, 22, 12],
      leaf: [20, 12, 26, 8],
      dusk: [9, 23, 17, 11],
      skull: [10, 20, 18, 9],
      florin: [11, 21, 20, 11],
    };
    const [x0, y0, x1, y1] = at[type];
    c.moveTo(x0, y0);
    c.quadraticCurveTo(x0 + 1, y1 + 1, x1, y1);
    c.stroke();
  }
}

export const gemSprite = (type: GemType): Layer =>
  cache.get(type, GEM_SIZE, GEM_SIZE, c => paintGem(c, type));

function paintSpecial(c: Ctx, special: Special): void {
  const gold = '#ffe389';
  const trim = (draw: () => void, width: number) => {
    c.strokeStyle = INK;
    c.lineWidth = width + 2.4;
    draw();
    c.stroke();
    c.strokeStyle = gold;
    c.lineWidth = width;
    draw();
    c.stroke();
  };
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (special === 'row' || special === 'column') {
    if (special === 'column') {
      c.translate(26, 26);
      c.rotate(Math.PI / 2);
      c.translate(-26, -26);
    }
    trim(() => {
      c.beginPath();
      c.moveTo(6, 26);
      c.lineTo(46, 26);
      c.moveTo(12, 18);
      c.lineTo(3, 26);
      c.lineTo(12, 34);
      c.moveTo(40, 18);
      c.lineTo(49, 26);
      c.lineTo(40, 34);
    }, 3.4);
  } else if (special === 'burst') {
    trim(() => {
      c.beginPath();
      c.arc(26, 26, 13, 0, Math.PI * 2);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        c.moveTo(26 + Math.cos(a) * 17, 26 + Math.sin(a) * 17);
        c.lineTo(26 + Math.cos(a) * 24, 26 + Math.sin(a) * 24);
      }
    }, 2.8);
  } else if (special === 'rose') {
    trim(() => {
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const x = 26 + Math.cos(a) * 14;
        const y = 26 + Math.sin(a) * 14;
        c.moveTo(x + 8, y);
        c.arc(x, y, 8, 0, Math.PI * 2);
      }
      c.moveTo(33, 26);
      c.arc(26, 26, 7, 0, Math.PI * 2);
    }, 2.4);
  }
}

export const specialSprite = (special: Special): Layer =>
  cache.get(`special:${special}`, GEM_SIZE, GEM_SIZE, c => paintSpecial(c, special));
