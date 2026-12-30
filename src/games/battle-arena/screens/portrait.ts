// Fighters posed for the menus: the same figures the arena draws, placed by
// screen position and played through their moves.

import { getPlayerSettings } from '@/lib/playerSettings';
import { KITS } from '../content/fighters';
import { animate, type Stance } from '../render/animate';
import { drawFigure, type Figure } from '../render/figure';
import type { Palette } from '../render/palettes';
import { SIZE } from '../render/pose';
import { CREAM, CX, CY, SQUASH } from '../render/view';
import { createFighter, moveLength } from '../sim/fighter';
import type { Crest, Fighter, KindId } from '../sim/types';

const pose = new Float32Array(SIZE);
const stance: Stance = { face: 0, lift: 0, extend: 0, lying: false };
const models = new Map<KindId, Fighter>();

function model(kind: KindId): Fighter {
  let f = models.get(kind);
  if (!f) {
    f = createFighter(1, { kind, name: '', x: 0, y: 0 });
    models.set(kind, f);
  }
  return f;
}

/** Cycles stance, the whole string, the heavy and a salute. */
function rehearse(f: Fighter, time: number): void {
  const kit = KITS[f.kind];
  const moves = [...kit.lights, kit.heavy];
  const beats: Array<{ length: number; set: (t: number) => void }> = [
    {
      length: 1.1,
      set: t => {
        f.state = 'free';
        f.t = t;
      },
    },
    ...moves.map(m => ({
      length: moveLength(f, m) + 0.06,
      set: (t: number) => {
        f.state = 'attack';
        f.move = m;
        f.dur = moveLength(f, m);
        f.t = Math.min(t, f.dur);
      },
    })),
    {
      length: 1.2,
      set: t => {
        f.state = 'victory';
        f.t = t;
      },
    },
  ];
  const total = beats.reduce((s, b) => s + b.length, 0);
  let left = time % total;
  for (const beat of beats) {
    if (left < beat.length) return beat.set(left);
    left -= beat.length;
  }
}

export function portrait(
  ctx: CanvasRenderingContext2D,
  kind: KindId,
  palette: Palette,
  x: number,
  y: number,
  scale: number,
  face: number,
  time: number,
  animated: boolean,
  crest: Crest | null = null
): void {
  const f = model(kind);
  f.face = face;
  // Reduce motion: the fighter stands for the picture.
  const moving = animated && !getPlayerSettings().reducedMotion;
  if (moving) rehearse(f, time);
  else {
    f.state = 'free';
    f.t = 0;
  }
  animate(f, 0, moving ? time : 0, pose, stance);
  const figure: Figure = {
    kind,
    x: x - CX,
    y: (y - CY) / SQUASH,
    scale,
    palette,
    silhouette: CREAM,
    grow: Math.min(7, 3 * scale),
    trail: null,
    crest,
  };
  drawFigure(ctx, figure, pose, stance);
  figure.silhouette = null;
  figure.grow = 0;
  drawFigure(ctx, figure, pose, stance);
}
