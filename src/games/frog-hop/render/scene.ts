// Draws one frame of the crossing, back to front.

import { GOAL_ROW, PAD_REACH, PAD_X, ROW_Y, START_ROW, WIDTH } from '../content/layout';
import { CROC_HEAD } from '../sim/lanes';
import type { Place } from '../content/places';
import { blink, dimScenery, idleTime, mark, markBox } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { Crossing, DEATH_TIME, GUARD, HERON } from '../sim/crossing';
import type { PowerUp } from '../sim/types';
import { box, ellipse, line, makeLayer, poly, star, type Ctx } from './draw';
import { CHEER_TIME, type Effects } from './effects';
import { drawFrog } from './frog';
import { drawPlatform } from './river';
import { paintScenery } from './scenery';
import { drawExpress, drawVehicle, VEHICLE_H } from './vehicles';
import { placed, WIDE_VIEW, type View } from './view';

export class Scene {
  private readonly backdrops = new Map<string, HTMLCanvasElement | null>();
  /** The size the cached ground was painted for; a turned phone drops it. */
  private painted = '';
  private beam: HTMLCanvasElement | null | undefined;
  private glow: HTMLCanvasElement | null | undefined;

  /** A soft light behind something worth going for. It swells a little. */
  private halo(g: Ctx, x: number, y: number, r: number, time: number): void {
    if (this.glow === undefined) {
      this.glow = makeLayer(64, 64, c => {
        const fade = c.createRadialGradient(32, 32, 6, 32, 32, 32);
        fade.addColorStop(0, 'rgba(255,252,214,0.95)');
        fade.addColorStop(0.55, 'rgba(255,232,120,0.55)');
        fade.addColorStop(1, 'rgba(255,232,120,0)');
        c.fillStyle = fade;
        c.fillRect(0, 0, 64, 64);
      });
    }
    if (!this.glow) return;
    const size = r + Math.sin(idleTime(time) * 3 + x * 0.05) * 1.8;
    g.drawImage(this.glow, x - size, y - size, size * 2, size * 2);
  }

  private backdrop(g: Ctx, place: Place, view: View): void {
    // A tall ground is painted at the screen's own resolution and copied 1:1.
    const scale = view.tall ? backingScale(g) : 2;
    const size = `${view.height}@${scale}`;
    if (size !== this.painted) {
      this.backdrops.clear();
      this.painted = size;
    }
    let layer = this.backdrops.get(place.id);
    if (layer === undefined) {
      layer = paintScenery(place, view, scale);
      this.backdrops.set(place.id, layer);
    }
    if (layer) g.drawImage(layer, 0, 0, WIDTH, view.height);
  }

  draw(g: Ctx, sim: Crossing, fx: Effects, time: number, view: View = WIDE_VIEW): void {
    const place = sim.place;
    g.save();
    fx.shake.apply(g, WIDTH / 2, view.height / 2);
    this.backdrop(g, place, view);
    this.water(g, sim, time, view);
    // Road and river drop back so logs, traffic and the frog stand off them.
    dimScenery(g, 0, 0, WIDTH, view.height, 0.45);
    for (const p of sim.platforms) {
      const y = ROW_Y[p.row];
      placed(g, view, p.x, y, 1, view.girth, () =>
        drawPlatform(g, p, y + fx.dipOf(p.id), idleTime(time), view.tall ? 1 + (view.girth - 1) * 0.45 : 1)
      );
    }
    this.coves(g, sim, fx, time, view);
    this.roadLife(g, sim, time, view);
    for (const p of sim.powers) this.power(g, sim, p, time, view);
    this.froglet(g, sim, time, view);
    fx.drawUnder(g, view);
    this.frog(g, sim, fx, time, view);
    fx.drawParticles(g, view);
    // The evening tint would dull the actors too, so high contrast leaves it off.
    if (!getPlayerSettings().highContrast) {
      g.fillStyle = place.palette.tint;
      g.fillRect(0, 0, WIDTH, view.height);
    }
    if (place.night) this.lamps(g, sim, view);
    fx.drawWeather(g, place.weather, time, view);
    this.heron(g, sim, time, view);
    this.warnings(g, sim, time, view);
    this.marks(g, sim, view);
    fx.drawPopups(g, view);
    g.restore();
  }

  private water(g: Ctx, sim: Crossing, time: number, view: View): void {
    const calm = getPlayerSettings().reducedMotion;
    const t = calm ? 0 : time;
    // Fish passing underneath.
    for (let i = 0; i < 3; i++) {
      const dir = i % 2 ? -1 : 1;
      const x = ((((i * 333 + t * (24 + i * 9) * dir) % 980) + 980) % 980) - 90;
      const y = 152 + i * 66 + Math.sin(t * 0.9 + i) * 8;
      const wag = Math.sin(t * 7 + i) * 4;
      placed(g, view, x, y, view.s, view.s, () => {
        ellipse(g, x, y, 17, 5.5, 'rgba(6,30,44,0.32)');
        poly(g, [[x - dir * 14, y], [x - dir * 27, y - 7 + wag], [x - dir * 27, y + 7 + wag]], 'rgba(6,30,44,0.32)');
      });
    }
    g.strokeStyle = sim.place.palette.ripple;
    g.lineWidth = 2;
    g.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const row = ROW_Y[i + 1];
      const speed = sim.place.river[i].speed * (sim.surge?.state === 'surge' ? 1.9 : 1);
      for (let n = 0; n < 6; n++) {
        const x = ((((n * 148 + i * 53 + t * speed * 0.8) % 888) + 888) % 888) - 44;
        const y = row + (n % 2 ? 17 : -17) + Math.sin(t * 2 + n) * 2;
        placed(g, view, x, y, 1, view.girth, () => {
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + 11, y - 4, x + 22, y);
          g.stroke();
        });
      }
    }
    if (sim.surge && sim.surge.state !== 'calm') {
      const strong = sim.surge.state === 'surge';
      g.strokeStyle = strong ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.3)';
      g.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const dir = Math.sign(sim.place.river[i].speed);
        for (let n = 0; n < 4; n++) {
          const x = ((((n * 220 + i * 70 + idleTime(time) * dir * (strong ? 340 : 90)) % 880) + 880) % 880) - 40;
          const y = ROW_Y[i + 1];
          placed(g, view, x, y, 1, view.girth, () => {
            g.beginPath();
            g.moveTo(x - dir * 8, y - 12);
            g.lineTo(x + dir * 6, y);
            g.lineTo(x - dir * 8, y + 12);
            g.stroke();
          });
        }
      }
    }
  }

  private coves(g: Ctx, sim: Crossing, fx: Effects, time: number, view: View): void {
    const size = view.tall ? view.s * 1.08 : 1;
    PAD_X.forEach((x, i) => {
      const y = ROW_Y[GOAL_ROW] + 6;
      placed(g, view, x, y, size, size, () => this.cove(g, sim, fx, time, i, x, y));
    });
  }

  private cove(g: Ctx, sim: Crossing, fx: Effects, time: number, i: number, x: number, y: number): void {
      const f = sim.frog;
      const c = sim.coves[i];
      ellipse(g, x, y + 3, 30, 16, '#1f5a34');
      ellipse(g, x, y + 1, 27, 14, '#4da65a');
      poly(g, [[x, y + 1], [x + 12, y + 16], [x - 2, y + 17]], sim.place.palette.water);
      for (let n = 0; n < 5; n++) {
        line(g, x, y + 1, x - 24 + n * 12, y - 9 + Math.abs(n - 2) * 3, '#8fd08a', 1.2);
      }
      if (c.filled) {
        // Two glad jumps on arriving, then a gentle bob.
        const age = fx.cheerAge(i);
        const joy = age < CHEER_TIME && !getPlayerSettings().reducedMotion
          ? Math.abs(Math.sin((age / CHEER_TIME) * Math.PI * 2)) * 16 * (1 - (age / CHEER_TIME) * 0.4)
          : 0;
        const hop = joy || Math.max(0, Math.sin(idleTime(time) * 4 + i)) * 3;
        drawFrog(g, x, y - 1 - hop, { facing: joy ? 'down' : 'up', stretch: joy / 24, squash: 0, time: frogClock(time) + i, lookX: 0, lookY: 0, happy: true }, 0.92);
        return;
      }
      if (c.guard >= 0) this.guard(g, x, y, c.guard, time);
      // Aim help: the cove a hop from here would reach.
      if (f.row === 1 && !f.hopping && sim.coveOpen(i) && Math.abs(f.x - x) <= PAD_REACH) {
        g.strokeStyle = '#fff6a8';
        g.lineWidth = 3;
        g.setLineDash([8, 6]);
        g.lineDashOffset = -idleTime(time) * 30;
        g.beginPath();
        g.ellipse(x, y, 37, 23, 0, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
      if (c.fly > 0 && (c.fly > 1.5 || blink(Math.floor(time * 10) % 2, 0) === 0)) {
        const bx = x + Math.sin(idleTime(time) * 5 + i) * 13;
        const by = y - 8 + Math.cos(idleTime(time) * 7 + i) * 7;
        this.halo(g, bx, by, 26, time);
        if (c.fly <= 1.5) leaving(g, bx, by, 19, c.fly / 1.5);
        mark(g, 'pickup', bx, by, 17);
        const wing = Math.sin(idleTime(time) * 50) * 0.35;
        ellipse(g, bx - 6, by - 4, 7, 4, 'rgba(235,248,255,0.9)', -0.6 + wing);
        ellipse(g, bx + 6, by - 4, 7, 4, 'rgba(235,248,255,0.9)', 0.6 - wing);
        ellipse(g, bx, by, 4.5, 6, '#2b2630');
        ellipse(g, bx - 2, by - 4, 2, 2, '#e2483a');
        ellipse(g, bx + 2, by - 4, 2, 2, '#e2483a');
      }
  }

  private guard(g: Ctx, x: number, y: number, t: number, time: number): void {
    const out = t >= GUARD.rise && t < GUARD.leave;
    if (!out) {
      for (let n = 0; n < 4; n++) {
        const p = (idleTime(time) * 1.4 + n * 0.25) % 1;
        ellipse(g, x - 18 + n * 12, y + 4 - p * 12, 3.5 - p * 2, 3.5 - p * 2, 'rgba(235,252,255,0.9)');
      }
      for (const s of [-10, 10]) ellipse(g, x + s, y - 2, 3.5, 3, '#ffe14a');
      return;
    }
    box(g, x - 17, y - 17, 34, 36, 15, '#2f5c2c');
    box(g, x - 11, y - 4, 22, 22, 9, '#4a8040');
    for (const s of [-10, 10]) {
      ellipse(g, x + s, y - 12, 8, 7.5, '#2f5c2c');
      ellipse(g, x + s, y - 12, 4.6, 4.6, '#ffe14a');
      box(g, x + s - 1, y - 15.5, 2, 7, 1, '#1b1a10');
      ellipse(g, x + s * 0.5, y + 13, 2, 2, '#1d3a1b');
    }
    for (let n = -2; n <= 2; n++) poly(g, [[x + n * 6 - 3, y + 17], [x + n * 6 + 3, y + 17], [x + n * 6, y + 23]], '#fffbe8');
  }

  private roadLife(g: Ctx, sim: Crossing, time: number, view: View): void {
    for (const v of sim.vehicles) {
      if (v.x > WIDTH || v.x + v.w < 0) continue;
      const y = ROW_Y[v.row];
      placed(g, view, v.x, y, 1, view.girth, () => drawVehicle(g, v.kind, v.paint, v.x, y, v.w, v.speed < 0));
    }
    const e = sim.express;
    if (e?.state === 'run') {
      const y = ROW_Y[e.row];
      placed(g, view, e.x, y, 1, view.girth, () => drawExpress(g, e.kind, e.x, y, e.w, e.dir < 0, time));
    }
    if (sim.place.weather === 'rain' && !getPlayerSettings().reducedMotion) {
      for (const v of sim.vehicles) {
        const tail = v.speed > 0 ? v.x - 6 : v.x + v.w + 6;
        for (let n = 0; n < 3; n++) {
          const k = (time * 6 + n * 0.33 + v.id) % 1;
          const x = tail - Math.sign(v.speed) * k * 24;
          const y = ROW_Y[v.row] + (n - 1) * 11;
          placed(g, view, x, y, 1, view.girth, () => ellipse(g, x, y, 2 + k * 4, 1.5 + k * 3, `rgba(215,232,250,${0.4 * (1 - k)})`));
        }
      }
    }
  }

  private lamps(g: Ctx, sim: Crossing, view: View): void {
    if (this.beam === undefined) {
      this.beam = makeLayer(130, 60, c => {
        const fade = c.createLinearGradient(0, 0, 130, 0);
        fade.addColorStop(0, 'rgba(255,236,160,0.5)');
        fade.addColorStop(1, 'rgba(255,236,160,0)');
        c.fillStyle = fade;
        c.beginPath();
        c.moveTo(0, 22);
        c.lineTo(130, 0);
        c.lineTo(130, 60);
        c.lineTo(0, 38);
        c.closePath();
        c.fill();
      });
    }
    if (!this.beam) return;
    g.globalCompositeOperation = 'lighter';
    for (const v of sim.vehicles) {
      g.save();
      g.translate(v.speed > 0 ? v.x + v.w - 2 : v.x + 2, view.y(ROW_Y[v.row]));
      g.scale(v.speed < 0 ? -1 : 1, view.girth);
      g.drawImage(this.beam, 0, -VEHICLE_H / 2 - 12, 130, 60);
      g.restore();
    }
    // The frog keeps a little light of its own so it is never lost.
    const at = sim.position();
    ellipse(g, at.x, view.y(at.y), 30 * view.s, 26 * view.s, 'rgba(120,190,110,0.16)');
    g.globalCompositeOperation = 'source-over';
  }

  private power(g: Ctx, sim: Crossing, p: PowerUp, time: number, view: View): void {
    if (p.life < 2.5 && blink(Math.floor(time * 8) % 2, 1) === 0) return;
    const x = p.platform === null ? p.x : sim.platforms[p.platform].x + p.offset;
    const row = ROW_Y[p.row];
    placed(g, view, x, row, view.s, view.s, () => this.pickup(g, p, x, row, time));
  }

  private pickup(g: Ctx, p: PowerUp, x: number, row: number, time: number): void {
    const y = row - 3 + Math.sin(idleTime(time) * 4 + x * 0.02) * 2.5;
    if (p.life < 2.5) leaving(g, x, y, 19, p.life / 2.5);
    this.halo(g, x, y, 29, time);
    ellipse(g, x, y + 16, 11, 4, 'rgba(0,0,0,0.25)');
    if (p.kind === 'coin') {
      const squeeze = 0.35 + Math.abs(Math.cos(idleTime(time) * 3)) * 0.65;
      ellipse(g, x, y, 14 * squeeze, 14, '#8a5a0c');
      ellipse(g, x, y, 11.5 * squeeze, 11.5, '#f0b429');
      ellipse(g, x, y, 6 * squeeze, 6, '#ffe089');
      return;
    }
    const tone = p.kind === 'time' ? '#eaf6d8' : p.kind === 'shield' ? '#d5ecff' : '#f0e0ff';
    ellipse(g, x, y, 16, 16, '#22332a');
    ellipse(g, x, y, 13.5, 13.5, tone);
    if (p.kind === 'time') {
      poly(g, [[x - 7, y - 8], [x + 7, y - 8], [x, y]], '#2f6b2a');
      poly(g, [[x - 7, y + 8], [x + 7, y + 8], [x, y]], '#2f6b2a');
    } else if (p.kind === 'shield') {
      poly(g, [[x, y - 9], [x + 8, y - 5], [x + 6, y + 4], [x, y + 9], [x - 6, y + 4], [x - 8, y - 5]], '#1d5f9e');
      line(g, x, y - 5, x, y + 4, '#d5ecff', 2.5);
    } else {
      poly(g, [[x + 2, y - 10], [x - 7, y + 2], [x - 1, y + 2], [x - 3, y + 10], [x + 7, y - 2], [x + 1, y - 2]], '#6a2fa8');
    }
  }

  private froglet(g: Ctx, sim: Crossing, time: number, view: View): void {
    const l = sim.froglet;
    if (!l) return;
    const host = sim.platforms[l.platform];
    const x = host.x + l.offset;
    placed(g, view, x, ROW_Y[host.row], view.s, view.s, () => this.waiting(g, sim, time, x));
  }

  private waiting(g: Ctx, sim: Crossing, time: number, x: number): void {
    const l = sim.froglet!;
    const host = sim.platforms[l.platform];
    if (l.life < 3 && blink(Math.floor(time * 8) % 2, 1) === 0) return;
    const hop = Math.max(0, Math.sin(idleTime(time) * 6)) * 4;
    if (l.life < 3) leaving(g, x, ROW_Y[host.row], 22, l.life / 3);
    drawFrog(g, x, ROW_Y[host.row] - hop, { facing: 'down', stretch: hop / 8, squash: 0, time: frogClock(time), lookX: 0, lookY: 0, bow: true }, 0.66);
    // A heart bubble: this one wants picking up.
    const by = ROW_Y[host.row] - 30 - hop;
    this.halo(g, x + 14, by, 24, time);
    ellipse(g, x + 14, by, 11, 10, '#ffffff');
    ellipse(g, x + 11, by - 2, 3.6, 3.6, '#e0457e');
    ellipse(g, x + 17, by - 2, 3.6, 3.6, '#e0457e');
    poly(g, [[x + 7.6, by - 1], [x + 20.4, by - 1], [x + 14, by + 7]], '#e0457e');
  }

  private frog(g: Ctx, sim: Crossing, fx: Effects, time: number, view: View): void {
    const at = sim.position();
    placed(g, view, at.x, at.y, view.s, view.s, () => this.hopper(g, sim, fx, time));
  }

  private hopper(g: Ctx, sim: Crossing, fx: Effects, time: number): void {
    const f = sim.frog;
    const at = sim.position();
    const fly = sim.coves.findIndex(c => c.fly > 0);
    const lookX = fly >= 0 ? Math.max(-1, Math.min(1, (PAD_X[fly] - at.x) / 160)) : Math.sin(idleTime(time) * 0.8);
    const lift = f.hopping ? Math.sin(f.t * Math.PI) : 0;
    const shake = f.bonk < 0.22 && getPlayerSettings().screenShake ? Math.sin(f.bonk * 70) * 3 : 0;
    const pose = {
      facing: f.facing,
      stretch: lift,
      squash: f.landed < 0.12 ? 1 - f.landed / 0.12 : 0,
      time: frogClock(time),
      lookX: f.facing === 'left' ? -lookX : lookX,
      lookY: -0.4,
      startled: fx.startled > 0,
      rim: true,
    };
    // On a raft the frog sinks and rises with it.
    const ride = !f.hopping && f.row >= 1 && f.row <= 5 ? sim.support(f.x, f.row) : null;
    const dip = ride ? fx.dipOf(ride.id) : 0;

    if (f.death) {
      const k = Math.min(1, sim.phaseT / DEATH_TIME);
      if (f.death === 'splash') {
        g.globalAlpha = Math.max(0, 1 - k * 1.8);
        drawFrog(g, at.x, at.y + k * 8, { ...pose, stretch: 1, dizzy: true }, 1 - k * 0.6);
        g.globalAlpha = 1;
      } else if (f.death === 'splat') {
        g.save();
        g.translate(at.x, at.y + 8);
        g.scale(1.45, 0.5);
        drawFrog(g, 0, 0, { ...pose, facing: 'up', stretch: 1, dizzy: true }, 1);
        g.restore();
      } else {
        drawFrog(g, at.x, at.y, { ...pose, dizzy: true }, f.death === 'eaten' ? Math.max(0.1, 1 - k * 2) : 1);
      }
      if (f.death !== 'splash' && f.death !== 'eaten') {
        for (let i = 0; i < 3; i++) {
          const a = idleTime(time) * 5 + (i * Math.PI * 2) / 3;
          star(g, at.x + Math.cos(a) * 20, at.y - 18 + Math.sin(a) * 6, 6, '#ffe45c');
        }
      }
      return;
    }

    const groundY = at.y + 12 + dip;
    ellipse(g, at.x + 2, groundY, 15 - lift * 4, 7 - lift * 2, 'rgba(0,0,0,0.28)');
    if (f.boost > 0 && f.hopping) {
      g.globalAlpha = 0.3;
      const back = { x: f.fromX + (at.x - f.fromX) * 0.45, y: ROW_Y[f.fromRow] + (at.y - ROW_Y[f.fromRow]) * 0.45 };
      drawFrog(g, back.x, back.y, { ...pose, rim: false }, 0.95);
      g.globalAlpha = 1;
    }
    const flashes = getPlayerSettings().flashes;
    if (f.invuln > 0 && blink(Math.floor(time * 12) % 2, 0) === 0) g.globalAlpha = flashes ? 0.55 : 0.7;
    drawFrog(g, at.x + shake, at.y - lift * 13 + dip, pose, 1.04 + lift * 0.2);
    g.globalAlpha = 1;
    if (fx.startled > 0 && !f.hopping) {
      // A bead of sweat, gone as quickly as the fright.
      const sx = at.x + 19;
      const sy = at.y - 16 - (0.5 - fx.startled) * 14;
      g.globalAlpha = Math.min(1, fx.startled * 4);
      poly(g, [[sx, sy - 7], [sx + 4, sy], [sx - 4, sy]], '#bfeaff');
      ellipse(g, sx, sy + 1, 4, 4, '#bfeaff');
      g.globalAlpha = 1;
    }
    if (f.invuln > 0 && !flashes) {
      // Without the flicker, a broken ring says the frog is still safe.
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 2;
      g.setLineDash([5, 7]);
      g.beginPath();
      g.arc(at.x, at.y - lift * 13, 23, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
    if (f.shield > 0) {
      const thin = f.shield < 2 && blink(Math.floor(time * 8) % 2, 1) === 0;
      g.strokeStyle = thin ? 'rgba(180,225,255,0.35)' : 'rgba(180,225,255,0.95)';
      g.lineWidth = 3;
      // A shield running out closes in when it cannot flicker.
      const left = f.shield < 2 && !flashes ? Math.max(0, f.shield / 2) : 1;
      g.beginPath();
      g.arc(at.x, at.y - lift * 13, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
      g.stroke();
      ellipse(g, at.x - 11, at.y - lift * 13 - 14, 6, 3, 'rgba(255,255,255,0.8)', -0.6);
    }
    // Before the first hop, a bouncing arrow shows the way.
    if (f.row === START_ROW && sim.round === 1 && sim.stats.frogsRescued === 0 && !f.hopping) {
      const y = at.y - 46 - Math.abs(Math.sin(idleTime(time) * 4)) * 8;
      poly(g, [[at.x, y - 14], [at.x + 14, y + 2], [at.x + 5, y + 2], [at.x + 5, y + 12], [at.x - 5, y + 12], [at.x - 5, y + 2], [at.x - 14, y + 2]], '#fff6a8');
    }
  }

  private heron(g: Ctx, sim: Crossing, time: number, view: View): void {
    const h = sim.heron;
    if (!h || h.state === 'wait') return;
    placed(g, view, h.x, h.y, view.s, view.s, () => this.bird(g, sim, time));
    if (h.state === 'lock') {
      // Drawn as large as it strikes: a tall view's rows stretch it downward.
      const k = h.t / HERON.lock;
      const r = 27 + k * 22;
      const y = view.y(h.y);
      g.strokeStyle = '#ff5c52';
      g.lineWidth = 3 * view.s;
      g.setLineDash([9, 6]);
      g.beginPath();
      g.ellipse(h.x, y, r, r * view.k, 0, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      line(g, h.x - 38, y, h.x - 24, y, '#ff5c52', 3 * view.s);
      line(g, h.x + 24, y, h.x + 38, y, '#ff5c52', 3 * view.s);
    }
  }

  private bird(g: Ctx, sim: Crossing, time: number): void {
    const h = sim.heron!;
    const grow =
      h.state === 'stalk' ? 0.6 + 0.3 * (1 - h.t / HERON.stalk) : h.state === 'leave' ? h.t / HERON.leave : 1;
    const flap = Math.sin(idleTime(time) * 7) * 0.22;
    const dark = 'rgba(6,8,22,0.42)';
    ellipse(g, h.x, h.y, 24 * grow, 13 * grow, dark);
    ellipse(g, h.x - 38 * grow, h.y - 6, 34 * grow, 8 * grow, dark, 0.28 + flap);
    ellipse(g, h.x + 38 * grow, h.y - 6, 34 * grow, 8 * grow, dark, -0.28 - flap);
    if (h.state === 'strike' || h.state === 'leave') {
      const drop = h.state === 'strike' ? Math.min(1, (HERON.strike - h.t) / 0.12) : h.t / HERON.leave;
      const tip = h.y - (1 - drop) * 170;
      g.strokeStyle = '#5a6684';
      g.lineCap = 'round';
      g.lineWidth = 17;
      g.beginPath();
      g.moveTo(h.x + 62, tip - 200);
      g.quadraticCurveTo(h.x + 70, tip - 90, h.x + 14, tip - 58);
      g.stroke();
      g.strokeStyle = '#8c9ab8';
      g.lineWidth = 11;
      g.stroke();
      ellipse(g, h.x + 12, tip - 56, 21, 17, '#aab7d2', -0.6);
      poly(g, [[h.x - 6, tip - 54], [h.x + 14, tip - 44], [h.x - 1, tip + 4]], '#f0a030');
      line(g, h.x + 3, tip - 45, h.x - 1, tip + 3, '#a85e10', 2);
      line(g, h.x + 10, tip - 66, h.x + 44, tip - 70, '#1c2038', 4);
      ellipse(g, h.x + 9, tip - 61, 5, 5, '#ffe14a');
      ellipse(g, h.x + 8, tip - 61, 2.2, 2.2, '#14121c');
    }
  }

  private warnings(g: Ctx, sim: Crossing, time: number, view: View): void {
    const e = sim.express;
    if (e?.state !== 'warn') return;
    const y = ROW_Y[e.row];
    const on = blink(Math.floor(time * 7) % 2, 0) === 0;
    g.fillStyle = on ? 'rgba(248,113,113,0.34)' : 'rgba(248,113,113,0.18)';
    g.fillRect(0, view.y(y - 21), WIDTH, 42 * view.k);
    const edge = e.dir > 0 ? 26 : WIDTH - 26;
    placed(g, view, edge, y, view.s, view.s, () => {
      poly(g, [[edge, y - 19], [edge + 20, y + 16], [edge - 20, y + 16]], on ? '#ffd23c' : '#f87171');
      box(g, edge - 2.5, y - 7, 5, 13, 2, '#2b1a0e');
      box(g, edge - 2.5, y + 9, 5, 5, 2, '#2b1a0e');
    });
    g.strokeStyle = '#ffffff';
    for (let n = 0; n < 5; n++) {
      const x = 120 + n * 140 + ((idleTime(time) * 160 * e.dir) % 40);
      placed(g, view, x, y, view.s, view.girth, () => {
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(x - e.dir * 7, y - 9);
        g.lineTo(x + e.dir * 6, y);
        g.lineTo(x - e.dir * 7, y + 9);
        g.stroke();
      });
    }
  }

  /** High contrast: rings the frog and boxes everything that can end its hop. */
  private marks(g: Ctx, sim: Crossing, view: View): void {
    if (!getPlayerSettings().highContrast) return;
    const s = view.s;
    const body = VEHICLE_H * view.girth;
    for (const v of sim.vehicles) {
      if (v.x > WIDTH || v.x + v.w < 0) continue;
      markBox(g, 'danger', v.x, view.y(ROW_Y[v.row]) - body / 2, v.w, body, 2);
    }
    const e = sim.express;
    if (e?.state === 'run') markBox(g, 'danger', e.x, view.y(ROW_Y[e.row]) - body / 2, e.w, body, 3);
    for (const p of sim.platforms) {
      if (p.kind !== 'croc') continue;
      const head = p.speed > 0 ? p.x + p.w - CROC_HEAD : p.x;
      if (p.state !== 'up') markBox(g, 'danger', head, view.y(ROW_Y[p.row]) - 17 * view.girth, CROC_HEAD, 34 * view.girth, 2);
    }
    sim.coves.forEach((c, i) => {
      if (!c.filled && c.guard >= 0) mark(g, 'danger', PAD_X[i], view.y(ROW_Y[GOAL_ROW] + 6), 22 * s);
    });
    const h = sim.heron;
    if (h && (h.state === 'lock' || h.state === 'strike')) mark(g, 'danger', h.x, view.y(h.y), 26 * s);
    for (const p of sim.powers) {
      const x = p.platform === null ? p.x : sim.platforms[p.platform].x + p.offset;
      mark(g, 'pickup', x, view.y(ROW_Y[p.row] - 3), 19 * s);
    }
    const l = sim.froglet;
    if (l) mark(g, 'pickup', sim.platforms[l.platform].x + l.offset, view.y(ROW_Y[sim.platforms[l.platform].row] - 4), 21 * s);
    if (!sim.frog.death) {
      const at = sim.position();
      const lift = sim.frog.hopping ? Math.sin(sim.frog.t * Math.PI) : 0;
      mark(g, 'player', at.x, view.y(at.y) - lift * 13 * s, 23 * s);
    }
  }
}

/** The clock for the frogs' blinking and breathing; held on open eyes. */
const frogClock = (time: number): number => (getPlayerSettings().reducedMotion ? 1 : time);

/** How much of a pickup's time is left, for when it cannot blink. */
function leaving(g: Ctx, x: number, y: number, r: number, left: number): void {
  if (getPlayerSettings().flashes) return;
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, left)));
  g.stroke();
}

/** Backing pixels per logical unit of the shared sharp surface. */
function backingScale(g: Ctx): number {
  try {
    const a = CanvasRenderingContext2D.prototype.getTransform.call(g).a;
    return a > 1 ? Math.min(2, Math.round(a * 4) / 4) : 1;
  } catch {
    return 1;
  }
}
