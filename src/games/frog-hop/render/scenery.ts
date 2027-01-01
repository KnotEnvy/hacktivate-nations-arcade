// The still part of each diorama, painted once per place: banks, water, road,
// verges and everything growing on them.

import { HEIGHT, HUD_H, PAD_X, WIDTH } from '../content/layout';
import type { Place } from '../content/places';
import { createRng } from '@/games/shared/fx/juice';
import { box, ellipse, line, makeLayer, poly, type Ctx } from './draw';
import { WIDE_VIEW, type View } from './view';

const WATER_TOP = 108;
const WATER_BOTTOM = 328;
const ROAD_TOP = 372;
const ROAD_BOTTOM = 548;

type Rng = () => number;

/**
 * The flat ground is stretched with the rows of a tall view. Anything that
 * stands on it (a flower, a rock, a painted arrow) is drawn through this, which
 * keeps its shape at its stretched place.
 */
type Stand = (x: number, y: number, draw: () => void) => void;

function standOn(g: Ctx, view: View): Stand {
  return (x, y, draw) => {
    if (!view.tall) return draw();
    g.save();
    g.translate(x, y);
    g.scale(view.s, view.s / view.k);
    g.translate(-x, -y);
    draw();
    g.restore();
  };
}

function tuft(g: Ctx, x: number, y: number, color: string, rng: Rng): void {
  g.strokeStyle = color;
  g.lineWidth = 1.6;
  g.beginPath();
  for (let i = -2; i <= 2; i++) {
    g.moveTo(x + i * 1.6, y);
    g.lineTo(x + i * 3.4 + (rng() - 0.5) * 3, y - 6 - rng() * 6);
  }
  g.stroke();
}

function flower(g: Ctx, x: number, y: number, r: number, color: string): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ellipse(g, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8, r * 0.8, color);
  }
  ellipse(g, x, y, r * 0.6, r * 0.6, '#f2a83a');
}

function rock(g: Ctx, x: number, y: number, r: number, snow: boolean): void {
  ellipse(g, x + 2, y + 3, r, r * 0.6, 'rgba(0,0,0,0.22)');
  ellipse(g, x, y, r, r * 0.72, snow ? '#8fa0b2' : '#77736d');
  ellipse(g, x - r * 0.2, y - r * 0.2, r * 0.62, r * 0.38, snow ? '#f3f9ff' : '#a19d92');
}

function cattail(g: Ctx, x: number, y: number, h: number, snow: boolean, rng: Rng): void {
  const lean = (rng() - 0.5) * 8;
  line(g, x, y, x + lean, y - h, snow ? '#8d8a5c' : '#4d7a2c', 2);
  line(g, x, y, x - 8 + lean, y - h * 0.6, snow ? '#a09a6a' : '#6a9a37', 1.6);
  box(g, x + lean - 2.5, y - h - 2, 5, 12, 2.5, '#6b3f1f');
}

function bush(g: Ctx, x: number, y: number, r: number, dark: string, light: string, rng: Rng): void {
  ellipse(g, x + 3, y + 6, r * 1.2, r * 0.7, 'rgba(0,0,0,0.2)');
  for (let i = 0; i < 6; i++) {
    ellipse(g, x + (rng() - 0.5) * r * 1.6, y + (rng() - 0.5) * r * 0.8, r * 0.62, r * 0.55, dark);
  }
  for (let i = 0; i < 5; i++) {
    ellipse(g, x + (rng() - 0.6) * r * 1.3, y - r * 0.2 + (rng() - 0.5) * r * 0.5, r * 0.34, r * 0.28, light);
  }
}

function lantern(g: Ctx, x: number, y: number): void {
  line(g, x, y + 16, x, y - 10, '#3b2b33', 2.5);
  const glow = g.createRadialGradient(x, y - 14, 2, x, y - 14, 24);
  glow.addColorStop(0, 'rgba(255,190,90,0.7)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ellipse(g, x, y - 14, 24, 24, glow);
  box(g, x - 6, y - 21, 12, 15, 5, '#e8542f');
  box(g, x - 3, y - 19, 6, 11, 3, '#ffd27a');
  box(g, x - 7, y - 23, 14, 3, 1.5, '#3b2b33');
}

function water(g: Ctx, place: Place, rng: Rng): void {
  const p = place.palette;
  const depth = g.createLinearGradient(0, WATER_TOP, 0, WATER_BOTTOM);
  depth.addColorStop(0, p.waterDeep);
  depth.addColorStop(0.5, p.water);
  depth.addColorStop(1, p.waterDeep);
  g.fillStyle = depth;
  g.fillRect(0, WATER_TOP - 4, WIDTH, WATER_BOTTOM - WATER_TOP + 8);
  for (let i = 0; i < 90; i++) {
    ellipse(g, rng() * WIDTH, WATER_TOP + rng() * 220, 10 + rng() * 34, 3 + rng() * 7,
      rng() < 0.5 ? 'rgba(0,20,40,0.12)' : 'rgba(190,240,255,0.06)');
  }
  if (place.weather === 'lanterns' || place.night) {
    for (const x of [12, 160, 320, 480, 640, 788]) {
      for (let i = 0; i < 9; i++) {
        ellipse(g, x + (rng() - 0.5) * 12, WATER_TOP + 8 + i * 13, 11 - i, 2.5, `rgba(255,170,90,${0.3 - i * 0.028})`);
      }
    }
  }
  // Weed and pebbles showing through the shallows.
  for (let i = 0; i < 26; i++) {
    const x = rng() * WIDTH;
    const y = rng() < 0.5 ? WATER_TOP + 8 + rng() * 14 : WATER_BOTTOM - 10 - rng() * 12;
    ellipse(g, x, y, 4 + rng() * 7, 2 + rng() * 3, 'rgba(20,60,40,0.35)', rng() * 3);
  }
}

/**
 * Light on the water: the far bank's green hanging in it, long glints and a
 * few sparkles. Nothing here is round and solid enough to look like footing.
 */
function shimmer(g: Ctx, place: Place, stand: Stand, rng: Rng): void {
  const p = place.palette;
  for (let i = 0; i < 70; i++) {
    const x = rng() * WIDTH;
    const deep = rng();
    ellipse(g, x, WATER_TOP + 3 + deep * 20, 5 + rng() * 16, 1.6 + rng() * 1.8, `${p.bankDark}70`);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 80; i++) {
    const x = rng() * WIDTH;
    const y = WATER_TOP + 14 + rng() * (WATER_BOTTOM - WATER_TOP - 30);
    const w = 8 + rng() * 22;
    g.strokeStyle = rng() < 0.5 ? 'rgba(205,250,255,0.17)' : 'rgba(255,255,255,0.09)';
    g.lineWidth = 1.2 + rng() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + w / 2, y - 2 - rng() * 3, x + w, y);
    g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = rng() * WIDTH;
    const y = WATER_TOP + 14 + rng() * (WATER_BOTTOM - WATER_TOP - 30);
    stand(x, y, () => {
      line(g, x - 3.5, y, x + 3.5, y, 'rgba(240,255,255,0.4)', 1.2);
      line(g, x, y - 3, x, y + 3, 'rgba(240,255,255,0.4)', 1.2);
    });
  }
}

/** Sun patches, pebbles, toadstools and clover along the resting banks. */
function bankDetail(g: Ctx, place: Place, stand: Stand, top: number, h: number, rng: Rng): void {
  const snow = place.id === 'frost';
  for (let i = 0; i < 12; i++) {
    const x = rng() * WIDTH;
    const y = top + rng() * h;
    const rx = 24 + rng() * 40;
    stand(x, y, () => ellipse(g, x, y, rx, rx * 0.3, snow ? 'rgba(255,255,255,0.22)' : 'rgba(255,246,160,0.14)'));
  }
  for (let i = 0; i < 7; i++) {
    const x = rng() * WIDTH;
    const y = top + 10 + rng() * Math.max(2, h - 20);
    const red = rng() < 0.5;
    stand(x, y, () => {
      ellipse(g, x + 1, y + 4, 6, 2.4, 'rgba(0,0,0,0.2)');
      box(g, x - 2, y - 2, 4, 6, 2, '#f4ead2');
      ellipse(g, x, y - 2.5, 5.5, 3.6, snow ? '#cfe0ee' : red ? '#d8563f' : '#e2a23c');
      ellipse(g, x - 1.8, y - 3.5, 1.2, 1, '#fff6e0');
      ellipse(g, x + 2, y - 2, 1, 0.9, '#fff6e0');
    });
  }
}

function road(g: Ctx, place: Place, stand: Stand, rng: Rng): void {
  const p = place.palette;
  const snow = place.id === 'frost';
  g.fillStyle = p.road;
  g.fillRect(0, ROAD_TOP, WIDTH, ROAD_BOTTOM - ROAD_TOP);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
    g.fillRect(rng() * WIDTH, ROAD_TOP + rng() * 176, 2 + rng() * 2, 2);
  }
  // Wheel tracks in each lane.
  for (let lane = 0; lane < 4; lane++) {
    const cy = ROAD_TOP + 22 + lane * 44;
    g.fillStyle = snow ? 'rgba(235,244,255,0.16)' : 'rgba(0,0,0,0.10)';
    g.fillRect(0, cy - 14, WIDTH, 7);
    g.fillRect(0, cy + 7, WIDTH, 7);
  }
  for (let lane = 1; lane < 4; lane++) {
    const y = ROAD_TOP + lane * 44;
    g.fillStyle = p.roadLine;
    g.globalAlpha = 0.7;
    for (let x = 10; x < WIDTH; x += 56) g.fillRect(x, y - 1.5, 28, 3);
    g.globalAlpha = 1;
  }
  laneArrows(g, place, stand);
  for (let i = 0; i < 5; i++) {
    const x = 60 + i * 170 + rng() * 60;
    const y = ROAD_TOP + 44 * (1 + (i % 3)) - 22;
    stand(x, y, () => {
      ellipse(g, x, y, 13, 11, 'rgba(0,0,0,0.3)');
      ellipse(g, x, y, 11, 9, 'rgba(150,145,150,0.28)');
      line(g, x - 7, y, x + 7, y, 'rgba(0,0,0,0.3)', 1.5);
      line(g, x, y - 6, x, y + 6, 'rgba(0,0,0,0.3)', 1.5);
    });
  }
  for (let i = 0; i < 9; i++) {
    let x = rng() * WIDTH;
    let y = ROAD_TOP + 8 + rng() * 160;
    for (let n = 0; n < 3; n++) {
      const nx = x + 6 + rng() * 12;
      const ny = y + (rng() - 0.5) * 10;
      line(g, x, y, nx, ny, 'rgba(0,0,0,0.22)', 1.2);
      x = nx;
      y = ny;
    }
  }
  if (snow) {
    for (let i = 0; i < 70; i++) {
      const edge = rng() < 0.5 ? ROAD_TOP + 3 : ROAD_BOTTOM - 4;
      ellipse(g, rng() * WIDTH, edge, 8 + rng() * 20, 2 + rng() * 4, '#eef5fc');
    }
  }
  if (place.weather === 'rain') {
    for (let i = 0; i < 22; i++) {
      ellipse(g, rng() * WIDTH, ROAD_TOP + 10 + rng() * 156, 14 + rng() * 26, 4 + rng() * 4, 'rgba(150,190,230,0.17)');
    }
  }
  for (const y of [ROAD_TOP, ROAD_BOTTOM - 5]) {
    g.fillStyle = p.curb;
    g.fillRect(0, y, WIDTH, 5);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < WIDTH; x += 36) g.fillRect(x, y, 2, 5);
  }
}

/** The quay is cobbled, with crates, fruit and a line of paper flags. */
function quay(g: Ctx, view: View, fieldTop: number, fieldH: number, rng: Rng): void {
  // Laid in canvas units, so the cobbles stay cobbles on a tall view.
  const top = view.y(fieldTop);
  const h = view.y(fieldTop + fieldH) - top;
  g.save();
  if (view.tall) {
    g.scale(1, 1 / view.k);
    g.translate(0, -view.y(0));
  }
  g.fillStyle = '#5a4a55';
  g.fillRect(0, top, WIDTH, h);
  const stones = ['#8d7a7e', '#9b8486', '#7f6d76', '#a68f88'];
  for (let y = top, row = 0; y < top + h; y += 13, row++) {
    for (let x = row % 2 ? -12 : 0; x < WIDTH; x += 27) {
      box(g, x + 1, y + 1, 24 + rng() * 2, 11, 5, stones[Math.floor(rng() * stones.length)]);
      box(g, x + 4, y + 2.5, 14, 2, 1, 'rgba(255,230,200,0.18)');
    }
  }
  for (const x of [56, 268, 540, 742]) {
    const cx = x + (rng() - 0.5) * 30;
    // The far quay's crates sit mid-strip; a deep one keeps them near its top.
    const cy = top + Math.min(h / 2, 40 * view.k);
    ellipse(g, cx + 4, cy + 12, 22, 6, 'rgba(0,0,0,0.25)');
    box(g, cx - 18, cy - 11, 36, 24, 3, '#6b4428');
    box(g, cx - 16, cy - 9, 32, 20, 2, '#a8743f');
    for (let i = 0; i < 7; i++) {
      ellipse(g, cx - 11 + (i % 4) * 7.5, cy - 4 + Math.floor(i / 4) * 8, 4, 4, i % 2 ? '#f08a3c' : '#e2503f');
    }
  }
  line(g, 0, top + 4, WIDTH, top + 4, '#2c1f2a', 1.5);
  for (let x = 6, i = 0; x < WIDTH; x += 22, i++) {
    poly(g, [[x, top + 4], [x + 13, top + 4], [x + 6.5, top + 15]], ['#e8542f', '#ffc55a', '#4fb3a5'][i % 3]);
  }
  g.restore();
}

/** The strip you can rest on, and the one you start from. */
function verge(g: Ctx, place: Place, view: View, stand: Stand, top: number, h: number, rng: Rng): void {
  const p = place.palette;
  const snow = place.id === 'frost';
  if (place.id === 'lantern') return quay(g, view, top, h, rng);
  g.fillStyle = p.grass;
  g.fillRect(0, top, WIDTH, h);
  // A tall view spreads the same strip over more screen, so it is sown thicker.
  const sow = (n: number) => (view.tall ? Math.round(n * Math.min(4, Math.max(1, view.k * (h / 60)))) : n);
  for (let i = 0; i < sow(44); i++) {
    const x = rng() * WIDTH;
    const y = top + rng() * h;
    const rx = 8 + rng() * 22;
    const ry = 3 + rng() * 6;
    const color = rng() < 0.5 ? p.grassLight : p.bank;
    stand(x, y, () => ellipse(g, x, y, rx, ry, color));
  }
  for (let i = 0; i < sow(40); i++) {
    const x = rng() * WIDTH;
    const y = top + 8 + rng() * (h - 8);
    const color = rng() < 0.5 ? p.bankDark : p.grassLight;
    stand(x, y, () => tuft(g, x, y, color, rng));
  }
  for (let i = 0; i < sow(16); i++) {
    const x = rng() * WIDTH;
    const y = top + 6 + rng() * (h - 12);
    if (snow) stand(x, y, () => ellipse(g, x, y, 2, 2, '#ffffff'));
    else {
      const color = rng() < 0.6 ? p.flower : p.flowerAlt;
      stand(x, y, () => flower(g, x, y, 2.4, color));
    }
  }
  for (let i = 0; i < sow(5); i++) {
    const x = rng() * WIDTH;
    const y = top + 8 + rng() * (h - 16);
    const r = 5 + rng() * 5;
    stand(x, y, () => rock(g, x, y, r, snow));
  }
}

/** An inlet of the river under an earth lip, open to the water below it. */
function cove(g: Ctx, place: Place, x: number): void {
  const p = place.palette;
  const snow = place.id === 'frost';
  const inlet = (grow: number) => {
    g.beginPath();
    g.moveTo(x - 48 - grow, 112);
    g.bezierCurveTo(x - 40 - grow, 100, x - 46 - grow, 58 - grow, x, 56 - grow);
    g.bezierCurveTo(x + 46 + grow, 58 - grow, x + 40 + grow, 100, x + 48 + grow, 112);
    g.closePath();
  };
  inlet(6);
  g.fillStyle = snow ? '#eef6fd' : '#8a7046';
  g.fill();
  inlet(2);
  g.fillStyle = snow ? '#a9c3d8' : '#4e3b22';
  g.fill();
  inlet(-2);
  const depth = g.createLinearGradient(0, 58, 0, 112);
  depth.addColorStop(0, '#0d2b36');
  depth.addColorStop(0.45, p.water);
  depth.addColorStop(1, p.waterDeep);
  g.fillStyle = depth;
  g.fill();
  ellipse(g, x - 15, 70, 13, 2.5, 'rgba(225,250,255,0.28)');
  ellipse(g, x + 18, 98, 9, 2, 'rgba(225,250,255,0.2)');
}

/** Painted arrows show which way each lane runs. */
function laneArrows(g: Ctx, place: Place, stand: Stand): void {
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  place.road.forEach((lane, i) => {
    const dir = Math.sign(lane.speed);
    const y = ROAD_TOP + 22 + i * 44;
    for (let x = 90 + i * 37; x < WIDTH; x += 236) {
      stand(x, y, () => {
        g.beginPath();
        g.moveTo(x - dir * 8, y - 8);
        g.lineTo(x + dir * 5, y);
        g.lineTo(x - dir * 8, y + 8);
        g.stroke();
      });
    }
  });
}

function farBank(g: Ctx, place: Place, view: View, stand: Stand, rng: Rng): void {
  const p = place.palette;
  const snow = place.id === 'frost';
  g.fillStyle = p.bankDark;
  g.fillRect(0, 0, WIDTH, WATER_TOP);
  // Canopy behind the coves.
  for (let i = 0; i < 70; i++) {
    const x = rng() * WIDTH;
    const y = HUD_H + rng() * 18;
    const r = 13 + rng() * 10;
    stand(x, y, () => bush(g, x, y, r, p.bankDark, p.bank, rng));
  }
  // A bank wall with five coves cut into it.
  g.fillStyle = p.bank;
  g.fillRect(0, 58, WIDTH, WATER_TOP - 58);
  for (let i = 0; i < 90; i++) {
    ellipse(g, rng() * WIDTH, 60 + rng() * 14, 8 + rng() * 14, 4 + rng() * 5, rng() < 0.5 ? p.grass : p.bank);
  }
  // A tall view stretches the bank, which would draw the inlets out into
  // archways: they keep their own shape at its foot, under a second hedge.
  if (view.tall) {
    for (let x = 0; x <= WIDTH; x += 40) {
      const y = 64 + (x % 80 ? 5 : 0);
      stand(x, y, () => bush(g, x, y, 17, p.bankDark, p.bank, rng));
    }
  }
  for (const x of PAD_X) {
    g.save();
    if (view.tall) {
      g.translate(x, WATER_TOP + 4);
      g.scale(1.12, 1.4 / view.k);
      g.translate(-x, -(WATER_TOP + 4));
    }
    cove(g, place, x);
    g.restore();
  }
  for (const x of [0, 160, 320, 480, 640, 800]) {
    for (let i = 0; i < 5; i++) {
      const cx = x + (rng() - 0.5) * 44;
      const h = 22 + rng() * 24;
      stand(cx, 108, () => cattail(g, cx, 108, h, snow, rng));
    }
    const rx = x + (rng() - 0.5) * 30;
    const r = 8 + rng() * 6;
    stand(rx, 100, () => rock(g, rx, 100, r, snow));
    const lx = x === 0 ? 12 : x === 800 ? 788 : x;
    if (place.weather === 'lanterns' || place.night) stand(lx, 76, () => lantern(g, lx, 76));
    else if (!snow) stand(x + 14, 68, () => flower(g, x + 14, 68, 3.4, p.flower));
  }
}

function shore(g: Ctx, place: Place, y: number, down: boolean, rng: Rng): void {
  const p = place.palette;
  const dir = down ? 1 : -1;
  for (let x = -6; x < WIDTH; x += 17) {
    ellipse(g, x + rng() * 8, y, 13 + rng() * 6, 4 + rng() * 4, p.bank);
    ellipse(g, x + rng() * 8, y + dir * 6, 9, 2, 'rgba(225,250,245,0.35)');
  }
}

export function paintScenery(
  place: Place,
  view: View = WIDE_VIEW,
  scale = 2
): HTMLCanvasElement | null {
  return makeLayer(WIDTH, view.height, g => {
    const rng = createRng(place.id.length * 977 + place.id.charCodeAt(0));
    const stand = standOn(g, view);
    // Painted in field units; a tall view stretches the ground with its rows.
    if (view.tall) {
      g.translate(0, view.y(0));
      g.scale(1, view.k);
    }
    const foot = view.tall ? view.fieldY(view.height) : HEIGHT;
    water(g, place, rng);
    // Its own dice, so what was already planted stays where it was.
    const more = createRng(place.id.length * 389 + place.id.charCodeAt(1));
    shimmer(g, place, stand, more);
    farBank(g, place, view, stand, rng);
    verge(g, place, view, stand, WATER_BOTTOM, ROAD_TOP - WATER_BOTTOM, rng);
    if (place.id !== 'lantern') {
      bankDetail(g, place, stand, WATER_BOTTOM + 4, ROAD_TOP - WATER_BOTTOM - 8, more);
    }
    shore(g, place, WATER_BOTTOM + 2, false, rng);
    road(g, place, stand, rng);
    verge(g, place, view, stand, ROAD_BOTTOM, foot - ROAD_BOTTOM, rng);
    if (place.id !== 'lantern') {
      bankDetail(g, place, stand, ROAD_BOTTOM + 4, foot - ROAD_BOTTOM - 8, more);
      for (const x of [28, 118, 210, 596, 700, 776]) {
        stand(x, 590, () => bush(g, x, 590, 16, place.palette.bankDark, place.palette.bank, rng));
      }
      // The near bank runs on under the thumb, with a hedge along its foot.
      if (view.tall && foot > HEIGHT + 30) {
        for (let x = 10; x < WIDTH; x += 58) {
          const y = foot - 6 - rng() * 10;
          stand(x, y, () => bush(g, x, y, 17, place.palette.bankDark, place.palette.bank, rng));
        }
      }
    }
    // A worn start stone under the frog.
    stand(400, 578, () => {
      ellipse(g, 400, 582, 40, 15, 'rgba(0,0,0,0.22)');
      ellipse(g, 400, 577, 38, 16, place.id === 'frost' ? '#aab9c9' : '#a99d85');
      ellipse(g, 395, 573, 27, 10, place.id === 'frost' ? '#e8f1fa' : '#c6bba0');
    });
  }, scale);
}
