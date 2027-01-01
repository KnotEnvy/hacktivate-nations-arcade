// Puts one frame together: sky, road, then everything on it from far to near.

import { blink, dimScenery, idleTime, mark as outline } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { STAGES } from '../content/stages';
import type { Race } from '../sim/race';
import { segmentAt, type Segment } from '../sim/track';
import { RIVALS } from '../sim/tuning';
import type { Car, DriveInput, Hazard, Shot, Weapon } from '../sim/types';
import { Backdrop } from './backdrop';
import { Camera, DRAW, type Point, type Slice } from './camera';
import { disc, label, poly, stroke, WIDTH, type Ctx } from './canvas';
import { carSprite, stamp, type Model } from './cars';
import type { Effects } from './effects';
import { weaponIcon } from './hud';
import { chopperPosition, drawBomb, drawBridge, drawChopper, drawGate, drawHazard, drawShot, puff } from './items';
import { propSprite } from './props';
import { drawRoad } from './road';

const VAN_LOADS: Weapon[] = ['missile', 'oil', 'smoke'];
const FADE_FROM = 560;

type Item =
  | { z: number; car: Car }
  | { z: number; shot: Shot }
  | { z: number; hazard: Hazard };

export class Scene {
  private readonly camera = new Camera();
  private readonly backdrop = new Backdrop();
  private readonly point: Point = { x: 0, y: 0, scale: 0, z: 0, clip: 0 };
  private items: Item[] = [];
  private smokeIn = 0;

  reset(): void {
    this.backdrop.reset();
    this.smokeIn = 0;
  }

  /** Screen position of a spot on the road, for effects raised by the race. */
  locate(z: number, x: number, up = 0.7): { x: number; y: number; scale: number } {
    const at = this.camera.project(z, x, up);
    return at ? { x: at.x, y: at.y, scale: at.scale } : { x: WIDTH / 2 + x * 120, y: 470, scale: 40 };
  }

  update(dt: number, race: Race, input: DriveInput, fx: Effects): void {
    const p = race.player;
    const curve = segmentAt(race.track, p.z).curve;
    this.backdrop.update(dt, race.stageIndex, curve * p.speed * 14);
    if ((this.smokeIn -= dt) > 0) return;
    this.smokeIn = 0.035;
    const at = this.locate(p.z, p.x, 0);
    const water = race.stage.surface === 'water';
    if (race.phase === 'wreck') {
      fx.smoke(at.x + (Math.random() - 0.5) * 60, at.y - 50, 34);
      if (Math.random() < 0.3) fx.explode(at.x + (Math.random() - 0.5) * 90, at.y - 40, 0.5);
      return;
    }
    if (water && p.speed > 60) {
      for (const side of [-1, 1]) {
        fx.spray(at.x + side * 66, at.y - 6, side);
        fx.spray(at.x + side * 52, at.y - 2, side);
      }
    } else if (p.drifting || p.spin > 0 || (p.speed > 80 && input.brake)) {
      for (const side of [-1, 1]) fx.smoke(at.x + side * 56, at.y - 8, 16, -p.drifting * 90);
    } else if (Math.abs(p.x) > 1.04 && p.speed > 120) {
      for (const side of [-1, 1]) fx.smoke(at.x + side * 54, at.y - 4, 13);
    }
    if (p.hp === 1) fx.smoke(at.x + 20, at.y - 66, 14);
  }

  draw(g: Ctx, race: Race, fx: Effects, input: DriveInput, time: number): void {
    const p = race.player;
    this.camera.update(race.track, p.z, p.x);
    g.save();
    fx.shake.apply(g);
    if (getPlayerSettings().screenShake && (fx.shake.x || fx.shake.y)) {
      g.translate(400, 300);
      g.scale(1.035, 1.035);
      g.translate(-400, -300);
    }
    let crest = 600;
    for (let i = 0; i < DRAW; i++) crest = Math.min(crest, this.camera.slices[i].y);
    this.backdrop.settle(crest);
    this.backdrop.draw(g);
    const base = this.camera.first;
    const look = race.stage.look;
    drawRoad(g, this.camera, base, time, look.sun && look.rightGround ? 540 : null);
    // Sky and road drop back so the cars and what is on the road stand off them.
    dimScenery(g, -20, -20, WIDTH + 40, 640, 0.45);

    this.items = [];
    for (const car of race.cars) this.items.push({ z: car.z, car });
    for (const shot of race.shots) this.items.push({ z: shot.z, shot });
    for (const hazard of race.hazards) this.items.push({ z: hazard.z, hazard });
    this.items.sort((a, b) => b.z - a.z);

    let next = 0;
    for (let i = DRAW - 1; i >= 0; i--) {
      const slice = this.camera.slices[i];
      this.scenery(g, slice, this.camera.slices[i + 1], base + i);
      while (next < this.items.length && this.items[next].z >= p.z - 0.5 && this.camera.indexOf(this.items[next].z) >= i) {
        this.item(g, race, this.items[next++], time);
      }
    }
    for (const bomb of race.bombs) drawBomb(g, this.camera, p.z, bomb);
    this.player(g, race, input, time);
    // Anything closer to the camera than the player goes over the top.
    while (next < this.items.length) this.item(g, race, this.items[next++], time);
    this.behindWarning(g, race, time);

    if (race.chopper) {
      drawChopper(g, race.chopper, time, false);
      const at = chopperPosition(race.chopper, time);
      outline(g, 'danger', at.x, at.y, 80, 46);
    }
    fx.drawParticles(g);
    fx.speedLines(g, Math.min(1, (p.speed - 420) / 200));
    g.restore();
  }

  private scenery(g: Ctx, near: Slice, far: Slice, world: number): void {
    const segment: Segment = near.segment;
    if (near.z < 1.6) return;
    if (near.scale < 0.75) return;
    // Things thin out in the far haze, and again as they sweep past the camera,
    // so nothing beside the road ever blocks the view of it.
    const distant = near.z > FADE_FROM ? Math.max(0, 1 - (near.z - FADE_FROM) / 150) : 1;
    const fade = distant * Math.min(1, Math.max(0, (near.z - 6) / 5));
    if (fade <= 0) return;
    g.globalAlpha = fade;
    if (STAGES[segment.stage].surface === 'bridge') drawBridge(g, near, far, world);
    // The arch fades out on the approach, so its lettering never fills the screen.
    if (segment.gate && near.z > 16) {
      g.globalAlpha = fade * Math.min(1, (near.z - 16) / 14);
      drawGate(g, near);
      g.globalAlpha = fade;
    }
    if (getPlayerSettings().highContrast) g.globalAlpha = fade * 0.55;
    for (const prop of segment.props) {
      const sprite = propSprite(prop.kind, prop.variant);
      if (!sprite) continue;
      const s = near.scale;
      const x = near.x + prop.offset * near.w;
      const width = sprite.w * s;
      const height = sprite.h * s;
      if (x + width < 0 || x - width > WIDTH || near.y - height >= near.clip) continue;
      const clipped = near.y > near.clip + 1;
      // Lamps stand on their post and reach over the road from either side.
      const lamp = prop.kind === 'lamp';
      const mirrored = lamp && prop.offset > 0;
      const wrap = clipped || mirrored;
      if (wrap) g.save();
      if (clipped) {
        g.beginPath();
        g.rect(-20, -20, WIDTH + 40, near.clip + 20);
        g.clip();
      }
      if (mirrored) {
        g.translate(x, 0);
        g.scale(-1, 1);
        g.drawImage(sprite.image, -0.4 * s, near.y - height, width, height);
      } else {
        g.drawImage(sprite.image, x - (lamp ? 0.4 * s : width / 2), near.y - height, width, height);
      }
      if (wrap) g.restore();
    }
    g.globalAlpha = 1;
  }

  /** High contrast: what is on the road ahead, outlined by what it does. */
  private outlineItem(g: Ctx, race: Race, item: Item, at: Point): void {
    const s = at.scale;
    if ('car' in item) {
      const van = item.car.kind === 'van';
      outline(g, van ? 'pickup' : 'danger', at.x, at.y - 0.9 * s, Math.max(9, 1.35 * s), Math.max(8, 1.15 * s));
    } else if ('shot' in item) {
      if (item.shot.kind === 'enemy') outline(g, 'danger', at.x, at.y, Math.max(8, 0.8 * s));
    } else if (item.z > race.player.z) {
      outline(g, 'danger', at.x, at.y, Math.max(9, 1.9 * s), Math.max(7, 0.8 * s));
    }
  }

  private item(g: Ctx, race: Race, item: Item, time: number): void {
    const up = 'shot' in item ? 0.8 : 0;
    const x = 'car' in item ? item.car.x : 'shot' in item ? item.shot.x : item.hazard.x;
    const at = this.camera.project(item.z, x, up, this.point);
    if (!at) return;
    const foot = at.y + up * at.scale;
    const hidden = at.clip < 600 && foot > at.clip + 1;
    if (hidden && foot - 3 * at.scale >= at.clip) return;
    if (hidden) {
      g.save();
      g.beginPath();
      g.rect(-20, -20, WIDTH + 40, at.clip + 20);
      g.clip();
    }
    if ('car' in item) this.car(g, race, item.car, at, time);
    else if ('shot' in item) drawShot(g, this.camera, item.shot, at, time);
    else drawHazard(g, item.hazard, at, time);
    this.outlineItem(g, race, item, at);
    if (hidden) g.restore();
  }

  private car(g: Ctx, race: Race, car: Car, at: Point, time: number): void {
    const boat = race.stage.surface === 'water';
    const model: Model = car.kind === 'rival' ? car.rival! : car.kind;
    const sprite = carSprite(model, car.kind === 'civilian' ? car.paint : 0, boat);
    if (!sprite) return;
    const s = at.scale;
    const bob = boat ? Math.sin(idleTime(time) * 7 + car.id) * 0.07 * s : 0;
    const x = at.x;
    const y = at.y + bob;
    stamp(g, car.hurt > 0 && getPlayerSettings().flashes ? sprite.white : sprite.image, x, y, s);
    if (boat) {
      for (const side of [-1, 1]) poly(g, [x + side * 1.1 * s, y - 0.3 * s, x + side * 1.9 * s, y + 0.1 * s, x + side * 0.9 * s, y], 'rgba(230,250,255,0.75)');
    }
    this.mark(g, race, car, x, y, s, time);
  }

  /** Who is friend and who is about to hit you, told by shape as well as colour. */
  private mark(g: Ctx, race: Race, car: Car, x: number, y: number, s: number, time: number): void {
    const size = Math.max(6, Math.min(16, s * 0.34));
    if (car.kind === 'van') {
      const lift = y - Math.max(34, 3.9 * s);
      const pulse = 1 + Math.sin(idleTime(time) * 6) * 0.08;
      disc(g, x, lift, 19 * pulse, '#2bbd74');
      disc(g, x, lift, 16 * pulse, '#140a2c');
      weaponIcon(g, VAN_LOADS[car.paint % 3], x, lift, 10);
      if (car.z - race.player.z < 80) label(g, 'DOCK', x, lift - 29, 15, '#8fffc0', 'center');
      return;
    }
    if (car.kind === 'civilian') return;
    const top = y - (car.kind === 'armored' ? 2.7 : car.kind === 'rival' ? 2.7 : 2.3) * s - size;
    if (car.kind === 'rival') {
      label(g, RIVALS[car.rival!].name, x, top - 4, Math.max(13, Math.min(22, s * 0.5)), RIVALS[car.rival!].colour, 'center');
    } else {
      poly(g, [x - size, top - size, x + size, top - size, x, top + size * 0.6], '#140a2c');
      poly(g, [x - size * 0.68, top - size * 0.8, x + size * 0.68, top - size * 0.8, x, top + size * 0.25], '#ff4a5a');
    }
    if (car.windup <= 0) return;
    const lit = blink(Math.sin(time * 30) > -0.3 ? 1 : 0) === 1;
    if (car.kind === 'shooter' || (car.kind === 'rival' && car.rival === 'nox' && car.windup > 0 && !this.charging(car))) {
      if (lit) puff(g, 'fire', x, y - 1.6 * s, Math.max(10, 0.9 * s));
      if (car.kind === 'rival') this.volleyWarning(g, car, lit);
      return;
    }
    // A slam: chevrons pointing the way it is about to throw itself.
    const toward = race.player.x >= car.x ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const cx = x + toward * (1.5 * s + i * 0.55 * s);
      const cy = y - 0.8 * s;
      stroke(g, [cx, cy - 0.45 * s, cx + toward * 0.4 * s, cy, cx, cy + 0.45 * s], lit ? '#ffd23f' : '#fff6dc', Math.max(3, 0.13 * s));
    }
  }

  private charging(car: Car): boolean {
    return car.hp / car.maxHp < 0.34 && car.age % 6 > 3;
  }

  /** Lights up the lanes a volley is about to fill. */
  private volleyWarning(g: Ctx, car: Car, lit: boolean): void {
    if (!lit) return;
    const from = car.z - 30;
    for (const lane of [-0.72, -0.24, 0.24, 0.72]) {
      if (lane === car.targetX) continue;
      const a = this.camera.project(from, lane - 0.2);
      const b = this.camera.project(from, lane + 0.2);
      const c = this.camera.project(car.z - 3, lane + 0.2);
      const d = this.camera.project(car.z - 3, lane - 0.2);
      if (a && b && c && d) poly(g, [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y], 'rgba(255,60,90,0.42)');
    }
  }

  private player(g: Ctx, race: Race, input: DriveInput, time: number): void {
    const p = race.player;
    const at = this.camera.project(p.z, p.x, 0, this.point);
    if (!at) return;
    const s = at.scale;
    const boat = race.stage.surface === 'water';
    const wreck = race.phase === 'wreck';
    const lean = p.drifting ? p.drifting * 2 : Math.max(-2, Math.min(2, Math.round(p.vx * 1.15)));
    const sprite = carSprite('player', 0, boat, lean);
    if (!sprite) return;
    const calm = getPlayerSettings().reducedMotion;
    const t = idleTime(time);
    const bob = boat ? Math.sin(t * 8) * 3 : p.speed > 60 ? Math.sin(t * 46) * 0.7 : 0;
    g.save();
    g.translate(at.x, at.y + bob);
    if (wreck) g.rotate(calm ? 0.2 : Math.sin(race.phaseT * 9) * 0.22 * Math.max(0, 1 - race.phaseT));
    // A spin holds one tilt instead of wagging when motion is reduced.
    else if (p.spin > 0) g.rotate(calm ? 0.2 : Math.sin(p.spin * 16) * 0.2);
    else g.rotate(p.drifting * 0.05);
    const { flashes } = getPlayerSettings();
    const flicker = flashes && p.invuln > 0 && !wreck && Math.floor(time * 14) % 2 === 0;
    stamp(g, flicker ? sprite.white : sprite.image, 0, 0, s);
    if (!flashes && p.invuln > 0 && !wreck) {
      // Without the flicker, a broken ring says the car is still safe.
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 3;
      g.setLineDash([9, 9]);
      g.beginPath();
      g.ellipse(0, -0.8 * s, 1.7 * s, 1.35 * s, 0, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
    if (!wreck) {
      if (input.brake) {
        for (const side of [-1, 1]) {
          disc(g, side * 0.73 * s, -0.71 * s, 0.46 * s, 'rgba(255,40,80,0.3)', 0.26 * s);
          disc(g, side * 0.73 * s, -0.71 * s, 0.27 * s, '#ff2f55', 0.09 * s);
        }
      }
      const flame = p.boosting ? 1 : p.turbo > 0 ? 0.6 : 0;
      if (flame) {
        const len = (0.55 + (calm ? 0.18 : Math.random() * 0.35)) * s * flame;
        for (const side of [-1, 1]) {
          const x = side * 0.56 * s;
          poly(g, [x - 0.14 * s, -0.33 * s, x + 0.14 * s, -0.33 * s, x, -0.33 * s + len], p.boosting ? '#ff6fd0' : '#5ff0ff');
          poly(g, [x - 0.08 * s, -0.33 * s, x + 0.08 * s, -0.33 * s, x, -0.33 * s + len * 0.62], '#fff6dc');
          puff(g, 'fire', x, -0.33 * s, 0.26 * s);
        }
      }
      if (input.fire && blink(Math.floor(time * 30) % 2, 0) === 0) {
        // Muzzle flashes poke out past the flanks, from guns up front.
        for (const side of [-1, 1]) {
          const x = side * 1.2 * s;
          const y = -0.98 * s;
          poly(g, [x - 0.07 * s, y, x, y - 0.42 * s, x + 0.07 * s, y, x + 0.24 * s, y + 0.06 * s, x, y + 0.14 * s, x - 0.24 * s, y + 0.06 * s], '#ffd35c');
          disc(g, x, y + 0.02 * s, 0.09 * s, '#fff6dc');
        }
      }
    }
    g.restore();
    if (!wreck) outline(g, 'player', at.x, at.y - 0.8 * s, 1.5 * s, 1.15 * s);
  }

  /** An arrow at the foot of the screen for whatever is coming up from behind. */
  private behindWarning(g: Ctx, race: Race, time: number): void {
    for (const car of race.cars) {
      const dz = car.z - race.player.z;
      if (car.kind !== 'ram' || dz > -5 || dz < -40) continue;
      const x = WIDTH / 2 + car.x * 250;
      const y = 540 + Math.sin(idleTime(time) * 12) * 3;
      poly(g, [x - 24, y + 16, x, y - 14, x + 24, y + 16], '#140a2c');
      poly(g, [x - 16, y + 11, x, y - 7, x + 16, y + 11], '#ffd23f');
    }
  }
}
