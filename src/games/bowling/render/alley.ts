// The room: lane, neighbours, gutters, pit, masking unit and lounges. It never
// moves, so each house is painted once into a cache, for each shape of canvas.

import { getPlayerSettings } from '@/lib/playerSettings';
import { createRng } from '@/games/shared/fx/juice';
import { displayFont } from '@/games/shared/hud/canvasUi';
import { VENUES, type Venue, type VenueId } from '../content/venues';
import { BOARD, boardX } from '../logic/boards';
import { rack, ALL_PINS } from '../logic/physics';
import { HEAD_Z, LANE_HALF } from '../logic/oil';
import { lanePath, makeLayer, project, setLens, strip, type Ctx } from './camera';
import { drawPin, drawPinShadow } from './pins';
import { END, enterWall, MASK_BOTTOM, MASK_TOP, type View } from './view';

const NEIGHBOURS = 70;
const NEAR = -130;
/** An upright canvas shows the approach all the way to its foot. */
const TALL_NEAR = -280;

function paintLane(ctx: Ctx, v: Venue, cx: number, seed: number, NEAR: number): void {
  const rng = createRng(seed);
  // Gutters.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1c130e';
    strip(ctx, cx + side * LANE_HALF, cx + side * 30, NEAR, END);
    ctx.fill();
    ctx.fillStyle = '#4a382c';
    strip(ctx, cx + side * 23.6, cx + side * 27, NEAR, END);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,215,0.35)';
    strip(ctx, cx + side * LANE_HALF, cx + side * (LANE_HALF + 0.6), NEAR, END);
    ctx.fill();
    // The divider between lanes, with its chrome rail.
    ctx.fillStyle = v.wood[2];
    strip(ctx, cx + side * 30, cx + side * 40, NEAR, END);
    ctx.fill();
    ctx.fillStyle = v.stripes[2];
    strip(ctx, cx + side * 33, cx + side * 37, NEAR, 640);
    ctx.fill();
    ctx.fillStyle = v.cream;
    strip(ctx, cx + side * 30, cx + side * 31, NEAR, 640);
    ctx.fill();
  }
  // Boards.
  for (let i = 0; i < 39; i++) {
    const x0 = cx - LANE_HALF + i * BOARD;
    ctx.fillStyle = v.wood[rng() < 0.5 ? 0 : 1];
    strip(ctx, x0, x0 + BOARD + 0.05, NEAR, END);
    ctx.fill();
    ctx.fillStyle = `rgba(110,55,15,${(rng() * 0.16).toFixed(2)})`;
    strip(ctx, x0, x0 + BOARD, NEAR, END);
    ctx.fill();
    // Grain and butt joints.
    ctx.strokeStyle = 'rgba(90,45,10,0.22)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 7; k++) {
      const z = NEAR + rng() * (END - NEAR);
      const x = x0 + rng() * BOARD;
      lanePath(ctx, [[x, z], [x + (rng() - 0.5) * 0.3, z + 20 + rng() * 60]]);
      ctx.stroke();
    }
  }
  // The darker inlays at the pin deck and the foul line.
  ctx.fillStyle = 'rgba(120,60,20,0.20)';
  strip(ctx, cx - LANE_HALF, cx + LANE_HALF, HEAD_Z - 22, END);
  ctx.fill();
  ctx.fillStyle = '#7c2b1d';
  strip(ctx, cx - 30, cx + 30, -1.6, 1.6);
  ctx.fill();
  ctx.fillStyle = v.cream;
  strip(ctx, cx - LANE_HALF, cx + LANE_HALF, 1.6, 2.6);
  ctx.fill();
  // Approach dots and target arrows.
  ctx.fillStyle = '#5a2c10';
  for (const n of [5, 10, 15, 20, 25, 30, 35]) {
    const x = cx + boardX(n);
    for (const z of [-60, 84]) {
      strip(ctx, x - 0.42, x + 0.42, z - 2.5, z + 2.5);
      ctx.fill();
    }
  }
  [5, 10, 15, 20, 25, 30, 35].forEach((n, i) => {
    const x = cx + boardX(n);
    const z = 150 + (3 - Math.abs(i - 3)) * 16;
    lanePath(ctx, [[x, z + 26], [x + 1.3, z - 8], [x, z], [x - 1.3, z - 8]]);
    ctx.fill();
  });
}

function paintKickbacks(ctx: Ctx, v: Venue, cx: number): void {
  for (const side of [-1, 1]) {
    const x = cx + side * 28;
    const wall = (y: number, z: number) => project(x, y, z);
    const corners = [wall(0, 650), wall(17, 670), wall(17, END), wall(0, END)];
    ctx.beginPath();
    corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = v.stripes[3];
    ctx.fill();
    ctx.strokeStyle = v.cream;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.stroke();
  }
}

function paintBackWall(ctx: Ctx, v: Venue, seed: number, view: View): void {
  const rng = createRng(seed);
  const floor = view.wallAt;
  ctx.fillStyle = v.wall;
  ctx.fillRect(0, 0, 800, view.h);
  ctx.fillStyle = v.carpet;
  ctx.fillRect(0, floor, 800, view.h - floor);
  for (let i = 0; i < 260; i++) {
    const x = rng() * 800;
    const y = floor + 30 + rng() * (view.h - floor);
    ctx.strokeStyle = v.carpetMotif[i % 2];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 5 + rng() * 9, rng() * 6, rng() * 6 + 2);
    ctx.stroke();
  }
}

/**
 * The wall over the masking unit, which only a tall picture can see: a row of
 * marquee bulbs, house stripes and hanging lamps, so the push in on the pins
 * never opens a blank band under the console.
 */
function paintHighWall(ctx: Ctx, v: Venue): void {
  const top = MASK_TOP - 200;
  // Panelling with a lighter strip every other board.
  ctx.fillStyle = 'rgba(255,215,150,0.07)';
  for (let x = 0; x < 800; x += 64) ctx.fillRect(x, top, 32, 200);
  // The house stripes, running the width of the room.
  [v.stripes[2], v.stripes[1], v.stripes[0]].forEach((colour, i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, MASK_TOP - 46 + i * 9, 800, 7);
  });
  // Marquee bulbs along a trim board, right over the lounges.
  ctx.fillStyle = v.trim;
  ctx.fillRect(0, MASK_TOP - 17, 800, 17);
  for (let x = 12; x < 800; x += 25) {
    ctx.fillStyle = 'rgba(255,214,130,0.35)';
    ctx.beginPath();
    ctx.arc(x, MASK_TOP - 8.5, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(x, MASK_TOP - 8.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Globe lamps and starbursts between them.
  for (let i = 0; i < 7; i++) {
    const x = 70 + i * 110;
    const y = MASK_TOP - 78 - (i % 2) * 20;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 1.5, top, 3, y - top);
    const light = ctx.createRadialGradient(x, y, 2, x, y, 40);
    light.addColorStop(0, 'rgba(255,220,150,0.7)');
    light.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = light;
    ctx.fillRect(x - 40, y - 40, 80, 80);
    ctx.fillStyle = v.stripes[i % 2];
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(x - 3, y - 4, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = v.cream;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const sx = x + 55;
    const sy = MASK_TOP - 100 + (i % 2) * 22;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      const r = k % 2 ? 9 : 16;
      ctx.moveTo(sx - Math.cos(a) * r, sy - Math.sin(a) * r);
      ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    ctx.stroke();
  }
}

function paintPit(ctx: Ctx, v: Venue, view: View): void {
  // Curtain behind the deck.
  const top = view.wallAt - 4;
  const bottom = project(0, 0, END).y;
  const shade = ctx.createLinearGradient(0, top, 0, bottom);
  shade.addColorStop(0, '#2a1a14');
  shade.addColorStop(1, '#070403');
  ctx.fillStyle = shade;
  ctx.fillRect(0, top, 800, bottom - top);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 6; x < 800; x += 17) ctx.fillRect(x, top, 6, bottom - top);
  // Light from under the masking unit.
  const deep = 34 * view.wall;
  const glow = ctx.createLinearGradient(0, top, 0, top + deep);
  glow.addColorStop(0, v.lamp);
  glow.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = glow;
  ctx.fillRect(400 - 224 * view.wall, top, 448 * view.wall, deep);
  ctx.globalAlpha = 1;
}

function paintSign(ctx: Ctx, v: Venue, name: string): void {
  // Name board.
  ctx.font = displayFont(22, 800);
  const plate = Math.min(400, ctx.measureText(name.toUpperCase()).width + 44 || 300);
  ctx.fillStyle = v.wall;
  ctx.strokeStyle = v.cream;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(400 - plate / 2, MASK_TOP + 9, plate, 36, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = v.cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.toUpperCase(), 400, MASK_TOP + 28);
  ctx.textBaseline = 'alphabetic';
}

function paintMasking(ctx: Ctx, v: Venue, name: string): void {
  const left = 176;
  const width = 448;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, MASK_TOP, width, MASK_BOTTOM - MASK_TOP);
  ctx.clip();
  ctx.fillStyle = v.wall;
  ctx.fillRect(left, MASK_TOP, width, MASK_BOTTOM - MASK_TOP);
  // Sunburst rising from the deck.
  const rays = 24;
  for (let i = 0; i < rays; i++) {
    const a = Math.PI + (i / rays) * Math.PI;
    const b = Math.PI + ((i + 0.5) / rays) * Math.PI;
    ctx.fillStyle = v.stripes[i % 2 === 0 ? 1 : 0];
    ctx.beginPath();
    ctx.moveTo(400, MASK_BOTTOM + 6);
    ctx.lineTo(400 + Math.cos(a) * 320, MASK_BOTTOM + 6 + Math.sin(a) * 320);
    ctx.lineTo(400 + Math.cos(b) * 320, MASK_BOTTOM + 6 + Math.sin(b) * 320);
    ctx.closePath();
    ctx.fill();
  }
  [62, 50, 38].forEach((r, i) => {
    ctx.fillStyle = v.stripes[3 - i];
    ctx.beginPath();
    ctx.arc(400, MASK_BOTTOM + 6, r, Math.PI, 0);
    ctx.fill();
  });
  ctx.fillStyle = v.cream;
  ctx.beginPath();
  ctx.arc(400, MASK_BOTTOM + 6, 24, Math.PI, 0);
  ctx.fill();
  ctx.restore();
  paintSign(ctx, v, name);
  // Chrome lip.
  ctx.fillStyle = '#d9dde2';
  ctx.fillRect(left, MASK_BOTTOM - 7, width, 4);
  ctx.fillStyle = '#6c737c';
  ctx.fillRect(left, MASK_BOTTOM - 3, width, 3);
  ctx.fillStyle = v.trim;
  ctx.fillRect(left - 5, MASK_TOP, 6, MASK_BOTTOM - MASK_TOP);
  ctx.fillRect(left + width - 1, MASK_TOP, 6, MASK_BOTTOM - MASK_TOP);
}

function paintLounge(ctx: Ctx, v: Venue, x: number, seed: number): void {
  const rng = createRng(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, MASK_TOP, 171, MASK_BOTTOM - MASK_TOP);
  ctx.clip();
  // Panelling.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#5b3318' : '#6a3d1e';
    ctx.fillRect(x + i * 15, MASK_TOP, 15, MASK_BOTTOM - MASK_TOP);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, MASK_TOP, 171, MASK_BOTTOM - MASK_TOP);
  // Booth back.
  ctx.fillStyle = v.stripes[2];
  ctx.beginPath();
  ctx.roundRect(x + 8, MASK_TOP + 40, 155, 60, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 8 + i * 19.4, MASK_TOP + 42);
    ctx.lineTo(x + 8 + i * 19.4, MASK_BOTTOM);
    ctx.stroke();
  }
  // Pendant lamps.
  for (const lx of [x + 46, x + 125]) {
    ctx.fillStyle = '#20120a';
    ctx.fillRect(lx - 1, MASK_TOP, 2, 12);
    ctx.fillStyle = v.stripes[rng() < 0.5 ? 0 : 1];
    ctx.beginPath();
    ctx.arc(lx, MASK_TOP + 20, 10, Math.PI, 0);
    ctx.fill();
    const light = ctx.createRadialGradient(lx, MASK_TOP + 22, 1, lx, MASK_TOP + 30, 42);
    light.addColorStop(0, 'rgba(255,215,140,0.5)');
    light.addColorStop(1, 'rgba(255,215,140,0)');
    ctx.fillStyle = light;
    ctx.fillRect(lx - 44, MASK_TOP + 20, 88, 60);
  }
  ctx.restore();
}

function paintAlley(ctx: Ctx, id: VenueId, view: View): void {
  const v = VENUES[id];
  const near = view.tall ? TALL_NEAR : NEAR;
  paintBackWall(ctx, v, 11, view);
  paintPit(ctx, v, view);
  for (const cx of [-NEIGHBOURS, NEIGHBOURS, 0]) {
    paintKickbacks(ctx, v, cx);
    paintLane(ctx, v, cx, 40 + cx, near);
  }
  // Neighbouring lanes wait with full racks, dimmed so ours reads first.
  for (const cx of [-NEIGHBOURS, NEIGHBOURS]) {
    const pins = rack(ALL_PINS).reverse();
    for (const pin of pins) {
      pin.x += cx;
      drawPinShadow(ctx, pin);
      drawPin(ctx, pin, 0);
    }
  }
  ctx.fillStyle = v.cosmic ? 'rgba(20,6,60,0.55)' : 'rgba(30,12,4,0.34)';
  for (const side of [-1, 1]) {
    strip(ctx, side * 40, side * 112, near, END);
    ctx.fill();
  }
  // Blacklight wash, or warm light pooling on the deck.
  if (v.cosmic) {
    ctx.fillStyle = 'rgba(60,20,140,0.22)';
    strip(ctx, -30, 30, near, END);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = side < 0 ? v.stripes[0] : v.stripes[3];
      strip(ctx, side * LANE_HALF, side * (LANE_HALF + 1.2), near, END);
      ctx.fill();
    }
    const rng = createRng(77);
    const floor = view.wallAt;
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = v.stripes[i % 4];
      ctx.fillRect(rng() * 800, floor + rng() * (view.tall ? view.h - floor : 400), 2, 2);
    }
  }
  const deck = project(0, 0, HEAD_Z + 16);
  const wide = view.lens.zoom;
  const pool = ctx.createRadialGradient(400, deck.y, 10, 400, deck.y, 190 * wide);
  pool.addColorStop(0, 'rgba(255,236,190,0.34)');
  pool.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(400 - 200 * wide, deck.y - 60 * wide, 400 * wide, 150 * wide);
  ctx.save();
  enterWall(ctx, view);
  if (view.tall) paintHighWall(ctx, v);
  paintLounge(ctx, v, 0, 3);
  paintLounge(ctx, v, 629, 9);
  paintMasking(ctx, v, v.name);
  ctx.restore();
}

const cache = new Map<string, HTMLCanvasElement | null>();

/** High contrast: the name board again, over the dimmed house. */
export function drawSign(ctx: Ctx, id: VenueId, view: View): void {
  if (!getPlayerSettings().highContrast) return;
  ctx.save();
  enterWall(ctx, view);
  paintSign(ctx, VENUES[id], VENUES[id].name);
  ctx.restore();
}

export function drawAlley(ctx: Ctx, id: VenueId, view: View): void {
  const key = view.tall ? `${id}:${view.h}:${view.board}` : id;
  let layer = cache.get(key);
  if (layer === undefined) {
    // Tall pictures are large, and only one shape is ever on screen.
    if (view.tall) for (const old of cache.keys()) if (old.includes(':')) cache.delete(old);
    // A phone shows the canvas at half its size or less, so 1.5 is sharp enough.
    const made = makeLayer(800, view.h, view.tall ? 1.5 : 2);
    if (made) {
      setLens(view.lens);
      paintAlley(made.ctx, id, view);
    }
    layer = made?.canvas ?? null;
    cache.set(key, layer);
  }
  if (layer) ctx.drawImage(layer, 0, 0, 800, view.h);
}
