// Draws one frame of the crossing, back to front.

import { GOAL_ROW, PAD_REACH, PAD_X, ROW_Y, START_ROW, WIDTH } from '../content/layout';
import { CROC_HEAD } from '../sim/lanes';
import type { Place } from '../content/places';
import { blink, dimScenery, idleTime, mark, markBox } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { Crossing, DEATH_TIME, GUARD, HERON } from '../sim/crossing';
import type { PowerUp } from '../sim/types';
import { box, ellipse, line, makeLayer, poly, star, type Ctx } from './draw';
import type { Effects } from './effects';
import { drawFrog } from './frog';
import { drawPlatform } from './river';
import { paintScenery } from './scenery';
import { drawExpress, drawVehicle, VEHICLE_H } from './vehicles';

export class Scene {
  private readonly backdrops = new Map<string, HTMLCanvasElement | null>();
  private beam: HTMLCanvasElement | null | undefined;

  private backdrop(g: Ctx, place: Place): void {
    let layer = this.backdrops.get(place.id);
    if (layer === undefined) {
      layer = paintScenery(place);
      this.backdrops.set(place.id, layer);
    }
    if (layer) g.drawImage(layer, 0, 0, WIDTH, 600);
  }

  draw(g: Ctx, sim: Crossing, fx: Effects, time: number): void {
    const place = sim.place;
    g.save();
    fx.shake.apply(g);
    this.backdrop(g, place);
    this.water(g, sim, time);
    // Road and river drop back so logs, traffic and the frog stand off them.
    dimScenery(g, 0, 0, WIDTH, 600, 0.45);
    for (const p of sim.platforms) drawPlatform(g, p, ROW_Y[p.row], idleTime(time));
    this.coves(g, sim, time);
    this.roadLife(g, sim, time);
    for (const p of sim.powers) this.power(g, sim, p, time);
    this.froglet(g, sim, time);
    this.frog(g, sim, time);
    fx.drawParticles(g);
    // The evening tint would dull the actors too, so high contrast leaves it off.
    if (!getPlayerSettings().highContrast) {
      g.fillStyle = place.palette.tint;
      g.fillRect(0, 0, WIDTH, 600);
    }
    if (place.night) this.lamps(g, sim);
    fx.drawWeather(g, place.weather, time);
    this.heron(g, sim, time);
    this.warnings(g, sim, time);
    this.marks(g, sim);
    fx.drawPopups(g);
    g.restore();
  }

  private water(g: Ctx, sim: Crossing, time: number): void {
    const calm = getPlayerSettings().reducedMotion;
    const t = calm ? 0 : time;
    // Fish passing underneath.
    for (let i = 0; i < 3; i++) {
      const dir = i % 2 ? -1 : 1;
      const x = ((((i * 333 + t * (24 + i * 9) * dir) % 980) + 980) % 980) - 90;
      const y = 152 + i * 66 + Math.sin(t * 0.9 + i) * 8;
      const wag = Math.sin(t * 7 + i) * 4;
      ellipse(g, x, y, 17, 5.5, 'rgba(6,30,44,0.32)');
      poly(g, [[x - dir * 14, y], [x - dir * 27, y - 7 + wag], [x - dir * 27, y + 7 + wag]], 'rgba(6,30,44,0.32)');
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
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 11, y - 4, x + 22, y);
        g.stroke();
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
          g.beginPath();
          g.moveTo(x - dir * 8, y - 12);
          g.lineTo(x + dir * 6, y);
          g.lineTo(x - dir * 8, y + 12);
          g.stroke();
        }
      }
    }
  }

  private coves(g: Ctx, sim: Crossing, time: number): void {
    const f = sim.frog;
    PAD_X.forEach((x, i) => {
      const c = sim.coves[i];
      const y = ROW_Y[GOAL_ROW] + 6;
      ellipse(g, x, y + 3, 30, 16, '#1f5a34');
      ellipse(g, x, y + 1, 27, 14, '#4da65a');
      poly(g, [[x, y + 1], [x + 12, y + 16], [x - 2, y + 17]], sim.place.palette.water);
      for (let n = 0; n < 5; n++) {
        line(g, x, y + 1, x - 24 + n * 12, y - 9 + Math.abs(n - 2) * 3, '#8fd08a', 1.2);
      }
      if (c.filled) {
        const hop = Math.max(0, Math.sin(idleTime(time) * 4 + i)) * 3;
        drawFrog(g, x, y - 1 - hop, { facing: 'up', stretch: 0, squash: 0, time: frogClock(time) + i, lookX: 0, lookY: 0, happy: true }, 0.92);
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
        const fx = x + Math.sin(idleTime(time) * 5 + i) * 13;
        const fy = y - 8 + Math.cos(idleTime(time) * 7 + i) * 7;
        ellipse(g, fx, fy, 15, 15, 'rgba(255,230,120,0.28)');
        if (c.fly <= 1.5) leaving(g, fx, fy, 19, c.fly / 1.5);
        mark(g, 'pickup', fx, fy, 17);
        const wing = Math.sin(idleTime(time) * 50) * 0.35;
        ellipse(g, fx - 6, fy - 4, 7, 4, 'rgba(235,248,255,0.9)', -0.6 + wing);
        ellipse(g, fx + 6, fy - 4, 7, 4, 'rgba(235,248,255,0.9)', 0.6 - wing);
        ellipse(g, fx, fy, 4.5, 6, '#2b2630');
        ellipse(g, fx - 2, fy - 4, 2, 2, '#e2483a');
        ellipse(g, fx + 2, fy - 4, 2, 2, '#e2483a');
      }
    });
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

  private roadLife(g: Ctx, sim: Crossing, time: number): void {
    for (const v of sim.vehicles) {
      if (v.x > WIDTH || v.x + v.w < 0) continue;
      drawVehicle(g, v.kind, v.paint, v.x, ROW_Y[v.row], v.w, v.speed < 0);
    }
    const e = sim.express;
    if (e?.state === 'run') drawExpress(g, e.kind, e.x, ROW_Y[e.row], e.w, e.dir < 0, time);
    if (sim.place.weather === 'rain' && !getPlayerSettings().reducedMotion) {
      for (const v of sim.vehicles) {
        const tail = v.speed > 0 ? v.x - 6 : v.x + v.w + 6;
        for (let n = 0; n < 3; n++) {
          const k = (time * 6 + n * 0.33 + v.id) % 1;
          ellipse(g, tail - Math.sign(v.speed) * k * 24, ROW_Y[v.row] + (n - 1) * 11, 2 + k * 4, 1.5 + k * 3, `rgba(215,232,250,${0.4 * (1 - k)})`);
        }
      }
    }
  }

  private lamps(g: Ctx, sim: Crossing): void {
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
      g.translate(v.speed > 0 ? v.x + v.w - 2 : v.x + 2, ROW_Y[v.row]);
      if (v.speed < 0) g.scale(-1, 1);
      g.drawImage(this.beam, 0, -VEHICLE_H / 2 - 12, 130, 60);
      g.restore();
    }
    // The frog keeps a little light of its own so it is never lost.
    const at = sim.position();
    ellipse(g, at.x, at.y, 30, 26, 'rgba(120,190,110,0.16)');
    g.globalCompositeOperation = 'source-over';
  }

  private power(g: Ctx, sim: Crossing, p: PowerUp, time: number): void {
    if (p.life < 2.5 && blink(Math.floor(time * 8) % 2, 1) === 0) return;
    const x = p.platform === null ? p.x : sim.platforms[p.platform].x + p.offset;
    const y = ROW_Y[p.row] - 3 + Math.sin(idleTime(time) * 4 + x * 0.02) * 2.5;
    if (p.life < 2.5) leaving(g, x, y, 19, p.life / 2.5);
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

  private froglet(g: Ctx, sim: Crossing, time: number): void {
    const l = sim.froglet;
    if (!l) return;
    const host = sim.platforms[l.platform];
    const x = host.x + l.offset;
    if (l.life < 3 && blink(Math.floor(time * 8) % 2, 1) === 0) return;
    const hop = Math.max(0, Math.sin(idleTime(time) * 6)) * 4;
    if (l.life < 3) leaving(g, x, ROW_Y[host.row], 22, l.life / 3);
    drawFrog(g, x, ROW_Y[host.row] - hop, { facing: 'down', stretch: hop / 8, squash: 0, time: frogClock(time), lookX: 0, lookY: 0, bow: true }, 0.66);
    // A heart bubble: this one wants picking up.
    const by = ROW_Y[host.row] - 30 - hop;
    ellipse(g, x + 14, by, 11, 10, '#ffffff');
    ellipse(g, x + 11, by - 2, 3.6, 3.6, '#e0457e');
    ellipse(g, x + 17, by - 2, 3.6, 3.6, '#e0457e');
    poly(g, [[x + 7.6, by - 1], [x + 20.4, by - 1], [x + 14, by + 7]], '#e0457e');
  }

  private frog(g: Ctx, sim: Crossing, time: number): void {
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
    };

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

    const groundY = at.y + 12;
    ellipse(g, at.x + 2, groundY, 15 - lift * 4, 7 - lift * 2, 'rgba(0,0,0,0.28)');
    if (f.boost > 0 && f.hopping) {
      g.globalAlpha = 0.3;
      const back = { x: f.fromX + (at.x - f.fromX) * 0.45, y: ROW_Y[f.fromRow] + (at.y - ROW_Y[f.fromRow]) * 0.45 };
      drawFrog(g, back.x, back.y, pose, 0.95);
      g.globalAlpha = 1;
    }
    const flashes = getPlayerSettings().flashes;
    if (f.invuln > 0 && blink(Math.floor(time * 12) % 2, 0) === 0) g.globalAlpha = flashes ? 0.55 : 0.7;
    drawFrog(g, at.x + shake, at.y - lift * 13, pose, 1.04 + lift * 0.2);
    g.globalAlpha = 1;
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

  private heron(g: Ctx, sim: Crossing, time: number): void {
    const h = sim.heron;
    if (!h || h.state === 'wait') return;
    const grow =
      h.state === 'stalk' ? 0.6 + 0.3 * (1 - h.t / HERON.stalk) : h.state === 'leave' ? h.t / HERON.leave : 1;
    const flap = Math.sin(idleTime(time) * 7) * 0.22;
    const dark = 'rgba(6,8,22,0.42)';
    ellipse(g, h.x, h.y, 24 * grow, 13 * grow, dark);
    ellipse(g, h.x - 38 * grow, h.y - 6, 34 * grow, 8 * grow, dark, 0.28 + flap);
    ellipse(g, h.x + 38 * grow, h.y - 6, 34 * grow, 8 * grow, dark, -0.28 - flap);
    if (h.state === 'lock') {
      const k = h.t / HERON.lock;
      g.strokeStyle = '#ff5c52';
      g.lineWidth = 3;
      g.setLineDash([9, 6]);
      g.beginPath();
      g.arc(h.x, h.y, 27 + k * 22, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      line(g, h.x - 38, h.y, h.x - 24, h.y, '#ff5c52', 3);
      line(g, h.x + 24, h.y, h.x + 38, h.y, '#ff5c52', 3);
    }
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

  private warnings(g: Ctx, sim: Crossing, time: number): void {
    const e = sim.express;
    if (e?.state !== 'warn') return;
    const y = ROW_Y[e.row];
    const on = blink(Math.floor(time * 7) % 2, 0) === 0;
    g.fillStyle = on ? 'rgba(248,113,113,0.34)' : 'rgba(248,113,113,0.18)';
    g.fillRect(0, y - 21, WIDTH, 42);
    const edge = e.dir > 0 ? 26 : WIDTH - 26;
    poly(g, [[edge, y - 19], [edge + 20, y + 16], [edge - 20, y + 16]], on ? '#ffd23c' : '#f87171');
    box(g, edge - 2.5, y - 7, 5, 13, 2, '#2b1a0e');
    box(g, edge - 2.5, y + 9, 5, 5, 2, '#2b1a0e');
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    for (let n = 0; n < 5; n++) {
      const x = 120 + n * 140 + ((idleTime(time) * 160 * e.dir) % 40);
      g.beginPath();
      g.moveTo(x - e.dir * 7, y - 9);
      g.lineTo(x + e.dir * 6, y);
      g.lineTo(x - e.dir * 7, y + 9);
      g.stroke();
    }
  }

  /** High contrast: rings the frog and boxes everything that can end its hop. */
  private marks(g: Ctx, sim: Crossing): void {
    if (!getPlayerSettings().highContrast) return;
    for (const v of sim.vehicles) {
      if (v.x > WIDTH || v.x + v.w < 0) continue;
      markBox(g, 'danger', v.x, ROW_Y[v.row] - VEHICLE_H / 2, v.w, VEHICLE_H, 2);
    }
    const e = sim.express;
    if (e?.state === 'run') markBox(g, 'danger', e.x, ROW_Y[e.row] - VEHICLE_H / 2, e.w, VEHICLE_H, 3);
    for (const p of sim.platforms) {
      if (p.kind !== 'croc') continue;
      const head = p.speed > 0 ? p.x + p.w - CROC_HEAD : p.x;
      if (p.state !== 'up') markBox(g, 'danger', head, ROW_Y[p.row] - 17, CROC_HEAD, 34, 2);
    }
    sim.coves.forEach((c, i) => {
      if (!c.filled && c.guard >= 0) mark(g, 'danger', PAD_X[i], ROW_Y[GOAL_ROW] + 6, 22);
    });
    const h = sim.heron;
    if (h && (h.state === 'lock' || h.state === 'strike')) mark(g, 'danger', h.x, h.y, 26);
    for (const p of sim.powers) {
      const x = p.platform === null ? p.x : sim.platforms[p.platform].x + p.offset;
      mark(g, 'pickup', x, ROW_Y[p.row] - 3, 19);
    }
    const l = sim.froglet;
    if (l) mark(g, 'pickup', sim.platforms[l.platform].x + l.offset, ROW_Y[sim.platforms[l.platform].row] - 4, 21);
    if (!sim.frog.death) {
      const at = sim.position();
      const lift = sim.frog.hopping ? Math.sin(sim.frog.t * Math.PI) : 0;
      mark(g, 'player', at.x, at.y - lift * 13, 23);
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
