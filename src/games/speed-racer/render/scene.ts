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
import { driftTierOf, weaponIcon } from './hud';
import { chopperHang, chopperPosition, drawBomb, drawBridge, drawChopper, drawGate, drawHazard, drawShot, puff } from './items';
import { propSprite, vergeSprite, type VergeKind } from './props';
import { driftSparks, KICK_TIME, kickScale, POP_TIME, wreckParts } from './juice';
import { drawRoad } from './road';
import { lineOf, type View } from './view';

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
  private pop = 0;
  private sinceBoost = KICK_TIME;
  private sinceHit = 10;

  /** The car has just been hit. */
  hit(): void {
    this.sinceHit = 0;
  }

  /** A drift has just stored another turbo charge. */
  tierUp(): void {
    this.pop = POP_TIME;
  }

  /** The nitro has just fired. */
  boost(): void {
    this.sinceBoost = 0;
  }

  get view(): View {
    return this.camera.view;
  }

  /** Called when the canvas changes shape, before anything is projected on it. */
  setView(view: View): void {
    this.camera.view = view;
  }

  reset(): void {
    this.backdrop.reset();
    this.smokeIn = 0;
    this.pop = 0;
    this.sinceBoost = KICK_TIME;
    this.sinceHit = 10;
  }

  /** Screen position of a spot on the road, for effects raised by the race. */
  locate(z: number, x: number, up = 0.7): { x: number; y: number; scale: number } {
    const at = this.camera.project(z, x, up);
    const { zoom } = this.view;
    return at ? { x: at.x, y: at.y, scale: at.scale } : { x: WIDTH / 2 + x * 120 * zoom, y: lineOf(this.view, 470), scale: 40 * zoom };
  }

  update(dt: number, race: Race, input: DriveInput, fx: Effects): void {
    const p = race.player;
    this.pop = Math.max(0, this.pop - dt);
    this.sinceBoost += dt;
    this.sinceHit += dt;
    const curve = segmentAt(race.track, p.z).curve;
    this.backdrop.update(dt, race.stageIndex, curve * p.speed * 14);
    if ((this.smokeIn -= dt) > 0) return;
    this.smokeIn = 0.035;
    const at = this.locate(p.z, p.x, 0);
    const k = this.view.zoom;
    const water = race.stage.surface === 'water';
    if (race.phase === 'wreck') {
      fx.smoke(at.x + (Math.random() - 0.5) * 60 * k, at.y - 50 * k, 34 * k);
      if (Math.random() < 0.3) fx.explode(at.x + (Math.random() - 0.5) * 90 * k, at.y - 40 * k, 0.5 * k);
      return;
    }
    if (water && p.speed > 60) {
      for (const side of [-1, 1]) {
        fx.spray(at.x + side * 66 * k, at.y - 6, side);
        fx.spray(at.x + side * 52 * k, at.y - 2, side);
      }
    } else if (p.drifting || p.spin > 0 || (p.speed > 80 && input.brake)) {
      for (const side of [-1, 1]) fx.smoke(at.x + side * 56 * k, at.y - 8, 16 * k, -p.drifting * 90);
    } else if (Math.abs(p.x) > 1.04 && p.speed > 120) {
      for (const side of [-1, 1]) fx.smoke(at.x + side * 54 * k, at.y - 4, 13 * k);
    }
    if (p.hp === 1) fx.smoke(at.x + 20 * k, at.y - 66 * k, 14 * k);
  }

  draw(g: Ctx, race: Race, fx: Effects, input: DriveInput, time: number): void {
    const p = race.player;
    const view = this.view;
    this.camera.update(race.track, p.z, p.x);
    g.save();
    fx.shake.apply(g);
    if (getPlayerSettings().screenShake && (fx.shake.x || fx.shake.y)) {
      g.translate(400, view.h / 2);
      g.scale(1.035, 1.035);
      g.translate(-400, -view.h / 2);
    }
    const kick = kickScale(this.sinceBoost);
    if (kick !== 1) {
      g.translate(400, view.horizon);
      g.scale(kick, kick);
      g.translate(-400, -view.horizon);
    }
    let crest = view.h;
    for (let i = 0; i < DRAW; i++) crest = Math.min(crest, this.camera.slices[i].y);
    this.backdrop.settle(crest, view);
    this.backdrop.draw(g, view);
    const base = this.camera.first;
    const look = race.stage.look;
    // The glitter on the water follows the sun, which grows with the sky.
    drawRoad(g, this.camera, base, time, look.sun && look.rightGround ? 400 + 140 * view.sky : null);
    // Sky and road drop back so the cars and what is on the road stand off them.
    dimScenery(g, -20, -20, WIDTH + 40, view.h + 40, 0.45);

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
      drawChopper(g, race.chopper, time, false, view);
      const at = chopperPosition(race.chopper, time, view);
      const { size } = chopperHang(view);
      outline(g, 'danger', at.x, at.y, 80 * size, 46 * size);
    }
    fx.drawParticles(g);
    fx.speedLines(g, Math.min(1, (p.speed - 420) / 200), view, p.boosting);
    g.restore();
  }

  private scenery(g: Ctx, near: Slice, far: Slice, world: number): void {
    const segment: Segment = near.segment;
    if (near.z < 1.6) return;
    // The same distance on every shape, however large it is drawn.
    if (near.scale < 0.75 * this.view.zoom) return;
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
    if (!this.view.tall) this.verge(g, near, segment.stage, world);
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

  /**
   * The wide picture has room for more by the road: marker posts on both
   * shoulders and clumps beyond them. The sea side is left to the sea.
   */
  private verge(g: Ctx, near: Slice, stage: number, world: number): void {
    const { surface, look } = STAGES[stage];
    if ((surface !== 'road' && surface !== 'ice') || near.y > near.clip + 1) return;
    const put = (kind: VergeKind, variant: number, offset: number) => {
      const sprite = vergeSprite(kind, variant);
      if (!sprite) return;
      const x = near.x + offset * near.w;
      const width = sprite.w * near.scale;
      const height = sprite.h * near.scale;
      if (x + width < 0 || x - width > WIDTH || near.y - height >= near.clip) return;
      g.drawImage(sprite.image, x - width / 2, near.y - height, width, height);
    };
    if (world % 6 === 0) {
      put('post', 0, -1.27);
      put('post', 0, 1.27);
    }
    // Downtown has no grass to speak of.
    if (world % 4 !== 2 || look.skyline === 'city') return;
    const kind = surface === 'ice' ? 'snow' : look.rightGround ? 'dune' : 'grass';
    const side = look.rightGround || world % 8 === 2 ? -1 : 1;
    put(kind, (world >> 2) % 4, side * (1.42 + ((world * 7) % 11) / 10));
    // A second, sparser row well back from the road.
    if (world % 8 === 2) put(kind, (world >> 3) % 4, side * (3.1 + ((world * 3) % 13) / 8));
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
    const hidden = at.clip < this.view.h && foot > at.clip + 1;
    if (hidden && foot - 3 * at.scale >= at.clip) return;
    if (hidden) {
      g.save();
      g.beginPath();
      g.rect(-20, -20, WIDTH + 40, at.clip + 20);
      g.clip();
    }
    if ('car' in item) this.car(g, race, item.car, at, time);
    else if ('shot' in item) drawShot(g, this.camera, item.shot, at, time);
    else drawHazard(g, item.hazard, at, time, this.view.stretch / this.view.zoom);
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
    // Words and badges on the road are read at a phone's scale when upright.
    const tall = this.view.tall;
    if (car.kind === 'van') {
      const grow = tall ? 1.4 : 1;
      const lift = y - Math.max(34 * grow, 3.9 * s);
      const pulse = (1 + Math.sin(idleTime(time) * 6) * 0.08) * grow;
      disc(g, x, lift, 19 * pulse, '#2bbd74');
      disc(g, x, lift, 16 * pulse, '#140a2c');
      weaponIcon(g, VAN_LOADS[car.paint % 3], x, lift, 10 * grow);
      if (car.z - race.player.z < 80) label(g, 'DOCK', x, lift - (tall ? 44 : 29), tall ? 30 : 15, '#8fffc0', 'center');
      return;
    }
    // Only what will hit or shoot is marked, and from the moment it appears: the
    // mark keeps a size that reads at the horizon. Civilians never carry one.
    if (car.kind === 'civilian') return;
    const mark = Math.max(tall ? 13 : 8, size);
    const top = y - (car.kind === 'armored' || car.kind === 'rival' ? 2.7 : 2.3) * s - mark;
    disc(g, x, top - mark * 0.3, mark * 1.5, 'rgba(255,50,80,0.3)');
    poly(g, [x - mark, top - mark, x + mark, top - mark, x, top + mark * 0.6], '#140a2c');
    poly(g, [x - mark * 0.68, top - mark * 0.8, x + mark * 0.68, top - mark * 0.8, x, top + mark * 0.25], '#ff4a5a');
    if (car.kind === 'rival') {
      const words = tall ? Math.max(28, Math.min(34, s * 0.5)) : Math.max(13, Math.min(22, s * 0.5));
      label(g, RIVALS[car.rival!].name, x, top - mark - words * 0.55 - 2, words, RIVALS[car.rival!].colour, 'center');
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
    // The last wreck stays as it came to rest in the frame a run ends on.
    const wreck = race.phase === 'wreck' || race.phase === 'over';
    const lean = p.drifting ? p.drifting * 2 : Math.max(-2, Math.min(2, Math.round(p.vx * 1.15)));
    const sprite = carSprite('player', 0, boat, lean);
    if (!sprite) return;
    const calm = getPlayerSettings().reducedMotion;
    const t = idleTime(time);
    const bob = boat ? Math.sin(t * 8) * 3 : p.speed > 60 ? Math.sin(t * 46) * 0.7 : 0;
    g.save();
    g.translate(at.x, at.y + bob);
    if (wreck) {
      // Up, once over, and down on its side. With motion reduced it just lists.
      const flight = calm || race.phase === 'over' ? 1 : Math.min(1, race.phaseT / 0.85);
      g.translate(0, -(0.7 + Math.sin(flight * Math.PI) * 1.7) * s);
      g.rotate(calm ? 0.2 : flight * (Math.PI * 2 + 0.3));
      g.translate(0, 0.7 * s);
    }
    // A spin holds one tilt instead of wagging when motion is reduced.
    else if (p.spin > 0) g.rotate(calm ? 0.2 : Math.sin(p.spin * 16) * 0.2);
    else g.rotate(p.drifting * 0.05);
    const { flashes } = getPlayerSettings();
    // A hit is a warm rim round the car: wide for a moment, then winking thinly
    // for as long as the car is safe. The car itself keeps its colours.
    const hot = this.sinceHit < 0.3;
    if (flashes && p.invuln > 0 && !wreck && sprite.warm && (hot || Math.floor(time * 7) % 2 === 0)) {
      const k = hot ? 1.17 : 1.08;
      stamp(g, sprite.warm, 0, 0.7 * s * (k - 1), s * k);
    }
    stamp(g, sprite.image, 0, 0, s);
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
      const flame = p.boosting ? 1.5 : p.turbo > 0 ? 0.75 : 0;
      if (p.boosting) disc(g, 0, -0.2 * s, 1.5 * s, 'rgba(255,111,208,0.28)', 0.42 * s);
      if (flame) {
        const len = (0.55 + (calm ? 0.18 : Math.random() * 0.35)) * s * flame;
        for (const side of [-1, 1]) {
          const x = side * 0.56 * s;
          // A nitro burn is a broad plume, not a longer needle.
          const wide = p.boosting ? 1.8 : 1;
          poly(g, [x - 0.14 * s * wide, -0.33 * s, x + 0.14 * s * wide, -0.33 * s, x, -0.33 * s + len], p.boosting ? '#ff6fd0' : '#5ff0ff');
          poly(g, [x - 0.08 * s * wide, -0.33 * s, x + 0.08 * s * wide, -0.33 * s, x, -0.33 * s + len * 0.62], '#fff6dc');
          puff(g, 'fire', x, -0.33 * s, 0.26 * s * (p.boosting ? 1.5 : 1));
        }
      }
      if (p.drifting) driftSparks(g, s, driftTierOf(p.charge), p.drifting, time, this.pop);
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
    if (race.phase === 'wreck') wreckParts(g, at.x, at.y, s, race.phaseT);
    if (!wreck) outline(g, 'player', at.x, at.y - 0.8 * s, 1.5 * s, 1.15 * s);
  }

  /** An arrow at the foot of the screen for whatever is coming up from behind. */
  private behindWarning(g: Ctx, race: Race, time: number): void {
    for (const car of race.cars) {
      const dz = car.z - race.player.z;
      if (car.kind !== 'ram' || dz > -5 || dz < -40) continue;
      const { tall, zoom, foot } = this.view;
      const x = WIDTH / 2 + car.x * 250 * zoom;
      const y = (tall ? foot - 34 : 540) + Math.sin(idleTime(time) * 12) * 3;
      const k = tall ? 1.5 : 1;
      poly(g, [x - 24 * k, y + 16 * k, x, y - 14 * k, x + 24 * k, y + 16 * k], '#140a2c');
      poly(g, [x - 16 * k, y + 11 * k, x, y - 7 * k, x + 16 * k, y + 11 * k], '#ffd23f');
    }
  }
}
