// The lane as it looks this frame: oil, pins, ball, posts and the pinsetter.

import { dimScenery, mark, markBox } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { POST_R } from '../content/tricks';
import type { VenueId } from '../content/venues';
import { LANE_HALF, type OilLane } from '../logic/oil';
import { BALL_R, PIN_R } from '../logic/physics';
import type { Pin } from '../logic/physics';
import type { Deck } from '../state/deck';
import { drawBall } from './ball';
import { drawAlley, drawSign } from './alley';
import { lanePath, makeLayer, project, strip, type Ctx } from './camera';
import { deckRow, enterWall, type View } from './view';
import { drawCrowd } from './crowd';
import { drawPin, drawPinShadow } from './pins';

let sheen: { canvas: HTMLCanvasElement; ctx: Ctx } | null = null;
let sheenOf: OilLane | null = null;
let sheenVersion = -1;
let sheenFor: View | null = null;

/** Where the six faces stay in view of an upright lane, in wall units. */
const TALL_SEATS = [28, 70, 112, 688, 730, 772].map(x => 400 + (x - 400) / 1.2);

/** The oil, as the shine it leaves on the wood. Repainted only when it changes. */
function drawOil(ctx: Ctx, deck: Deck, view: View): void {
  if (!sheen || sheen.canvas.height !== view.h) {
    sheen = makeLayer(800, view.h, 1);
    sheenOf = null;
  }
  if (!sheen) return;
  const oil = deck.oil;
  if (sheenOf !== oil || sheenVersion !== deck.oilVersion || sheenFor !== view) {
    sheenOf = oil;
    sheenVersion = deck.oilVersion;
    sheenFor = view;
    const g = sheen.ctx;
    g.clearRect(0, 0, 800, view.h);
    const width = (LANE_HALF * 2) / oil.cols;
    for (let j = 0; j < oil.rows; j++) {
      for (let i = 0; i < oil.cols; i++) {
        const depth = oil.cells[j * oil.cols + i];
        if (depth <= 0.02) continue;
        g.fillStyle = `rgba(190,225,255,${(depth * 0.17).toFixed(3)})`;
        strip(g, -LANE_HALF + i * width, -LANE_HALF + (i + 1) * width, j * 36, (j + 1) * 36 + 0.5);
        g.fill();
      }
    }
    // Two long reflections of the deck lamps.
    g.fillStyle = 'rgba(255,248,225,0.11)';
    for (const x of [-8, 8]) {
      strip(g, x - 1.4, x + 1.4, 60, oil.pattern.feet * 12);
      g.fill();
    }
  }
  ctx.drawImage(sheen.canvas, 0, 0, 800, view.h);
}

function drawPost(ctx: Ctx, x: number, z: number): void {
  const base = project(x, 0, z);
  const top = project(x, 11, z);
  const r = POST_R * base.s;
  ctx.fillStyle = 'rgba(40,18,5,0.35)';
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, r * 1.2, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8641c';
  ctx.fillRect(base.x - r, top.y, r * 2, base.y - top.y);
  ctx.fillStyle = '#fbf4e4';
  ctx.fillRect(base.x - r, top.y + (base.y - top.y) * 0.3, r * 2, (base.y - top.y) * 0.22);
  ctx.fillStyle = '#ffa45c';
  ctx.beginPath();
  ctx.ellipse(top.x, top.y, r, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSweep(ctx: Ctx, deck: Deck): void {
  if (deck.sweep < 0) return;
  const k = deck.sweep / 0.95;
  const height = k < 0.25 ? 22 - (k / 0.25) * 20 : k > 0.85 ? 2 + ((k - 0.85) / 0.15) * 20 : 2;
  const z = deck.sweepZ();
  lanePath(ctx, [[-27, z], [27, z]], height + 5);
  const left = project(-27, height, z);
  const right = project(27, height, z);
  const top = project(-27, height + 5, z);
  ctx.fillStyle = '#3a3f48';
  ctx.fillRect(left.x, top.y, right.x - left.x, left.y - top.y);
  ctx.fillStyle = '#d9dde2';
  ctx.fillRect(left.x, top.y, right.x - left.x, 3);
  ctx.fillStyle = '#e8a93c';
  for (let x = left.x + 8; x < right.x - 12; x += 34) ctx.fillRect(x, top.y + 6, 17, left.y - top.y - 8);
}

export interface SceneView {
  venue: VenueId;
  time: number;
  mood: number;
  deck: Deck;
  /** 0 at the foul line view, 1 closed in on the pins. */
  zoom: number;
  view: View;
  /** How high a struck pin is thrown just now, in inches. */
  hop?: (pin: Pin) => number;
}

/** Applies the pin camera: a push in on the deck. */
export function pinCamera(ctx: Ctx, zoom: number, view: View): void {
  // No push in at all with Reduce motion: the view stays at the foul line.
  if (zoom <= 0.001 || getPlayerSettings().reducedMotion) return;
  const k = 1 + zoom * 0.85;
  const pivot = view.tall ? deckRow() - 8 : 262;
  // Upright, the deck comes down to the middle of the taller picture.
  const push = view.tall ? view.board + (view.h - view.board) * 0.42 - pivot : 130;
  ctx.translate(400, pivot + zoom * push);
  ctx.scale(k, k);
  ctx.translate(-400, -pivot);
}

export function drawScene(ctx: Ctx, scene: SceneView): void {
  const { deck, time, view } = scene;
  drawAlley(ctx, scene.venue, view);
  ctx.save();
  enterWall(ctx, view);
  drawCrowd(ctx, time, scene.mood, view.tall ? TALL_SEATS : undefined);
  ctx.restore();
  // The house drops back behind the pins and the ball.
  dimScenery(ctx, 0, 0, 800, view.h, 0.45);
  drawSign(ctx, scene.venue, view);
  drawOil(ctx, deck, view);

  const ball = deck.delivery?.ball ?? null;
  const lift = deck.lift();
  // Far things first, with the ball and posts slotted in by depth.
  const items: Array<{ z: number; draw: () => void }> = [];
  for (const pin of deck.pins) {
    if (pin.status === 'gone') continue;
    if (lift < 1) drawPinShadow(ctx, pin);
    const air = scene.hop?.(pin) ?? 0;
    items.push({ z: pin.status === 'standing' ? pin.z : pin.z + PIN_R, draw: () => drawPin(ctx, pin, time, lift + air) });
  }
  for (const post of deck.posts) items.push({ z: post.z, draw: () => drawPost(ctx, post.x, post.z) });
  if (ball) items.push({ z: ball.z - 2, draw: () => drawBall(ctx, ball, deck.oil.at(ball.x, ball.z)) });
  items.sort((a, b) => b.z - a.z);
  for (const item of items) item.draw();
  drawSweep(ctx, deck);
  for (const post of deck.posts) {
    const base = project(post.x, 0, post.z);
    const top = project(post.x, 11, post.z);
    markBox(ctx, 'danger', base.x - POST_R * base.s, top.y, POST_R * base.s * 2, base.y - top.y, 3, 2);
  }
  if (ball) {
    const at = project(ball.x, BALL_R, ball.z);
    mark(ctx, 'player', at.x, at.y, BALL_R * at.s + 4);
  }
}
