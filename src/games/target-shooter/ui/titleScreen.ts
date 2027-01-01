// The shutter is up and there is one thing to do: ring the bell. It teaches the
// trigger before a word of rules.

import { drillById } from '../content/booths';
import { buildLoadout } from '../content/rifles';
import { AIM_BOUNDS } from '../core/drill';
import { Rifle } from '../core/rifle';
import type { DrillEvent, Vec } from '../core/types';
import { drawChain } from '../render/booth';
import { drawFlash, drawRifle, drawSights, muzzleAt } from '../render/gun';
import { drawHint } from '../render/hud';
import { counterY, stageFor, toBooth, type Stage } from '../render/layout';
import { drawTallBack, marquee } from '../render/tall';
import {
  board,
  BRASS_HI,
  CREAM,
  CREAM_DIM,
  medal,
  text,
  type Ctx,
} from '../render/kit';
import { sprite, SPRITE_BOX, SPRITE_R } from '../render/sprites';
import { medalCount } from '../state/progress';
import { BREATH_KEYS, FIRE_KEYS, type Frame } from './controls';
import type { Host, Screen } from './host';
import { TOUCH_LIFT } from './playScreen';
import { drawFront, drawSky, type Scene } from './scenery';

const BELL = { x: 400, y: 318, r: 46, hang: 118 };

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

export class TitleScreen implements Screen {
  readonly name = 'title' as const;
  private readonly rifle: Rifle;
  private readonly events: DrillEvent[] = [];
  aim: Vec = { x: 318, y: 404 };
  private recoil = 0;
  private flash = 0;
  private swing = 0;
  private rung = -1;
  private opened = false;
  private moveHeld = 0;
  private lifted: number | null = null;

  constructor(private readonly host: Host) {
    this.rifle = new Rifle(
      buildLoadout(host.save.equipped, host.save.upgrades),
      999,
      () => 0.5
    );
    host.effects.clear();
  }

  private bellAt(): Vec {
    const t = this.host.time;
    const amp =
      0.05 + (this.rung >= 0 ? 0.42 * Math.exp(-(t - this.rung) * 1.6) : 0);
    this.swing = this.host.still ? 0 : amp * Math.sin(t * 4);
    const top = BELL.y - BELL.hang;
    return {
      x: BELL.x + Math.sin(this.swing) * BELL.hang,
      y: top + Math.cos(this.swing) * BELL.hang,
    };
  }

  private fire(at: Vec, also: Vec | null): void {
    const { host } = this;
    if (!this.rifle.fire(this.events)) return;
    this.rifle.inMag = this.rifle.load.mag;
    this.rifle.shells = 999;
    this.recoil = 1;
    this.flash = 1;
    host.audio.report(this.rifle.load.id);
    const muzzle = muzzleAt(this.rifle.load.id, this.aim);
    host.effects.smoke(muzzle.x, muzzle.y - 8, 5, 8);
    host.effects.casing(414, 556);
    const bell = this.bellAt();
    const hits = (p: Vec) => Math.hypot(p.x - bell.x, p.y - bell.y) <= BELL.r;
    if (hits(at) || (also && hits(also))) {
      this.rung = host.time;
      host.audio.struck('bell', bell.x, 4, true);
      host.effects.burst('spark', bell.x, bell.y, 22, BRASS_HI, 340, 3);
    } else {
      host.audio.play('miss');
      host.effects.mark(at.x, at.y);
    }
  }

  update(dt: number, frame: Frame): void {
    const { host } = this;
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.flash = Math.max(0, this.flash - dt * 13);
    this.events.length = 0;
    this.rifle.update(
      dt,
      BREATH_KEYS.some(k => frame.down.has(k)),
      0,
      this.events
    );
    host.effects.update(dt);
    if (host.effects.takeLandings()) {
      host.audio.play('casing', { volume: 0.7 });
    }

    if (this.rung >= 0) {
      if (host.time - this.rung > 0.9 && !this.opened) this.open();
      return;
    }

    let fire = false;
    let direct: Vec | null = null;
    const stage = stageFor(host.height);
    if (host.kind === 'mouse') {
      this.aim = toBooth(stage, frame.mouse.x, frame.mouse.y);
      if (frame.leftPressed) fire = true;
    }
    const length = Math.hypot(frame.move.x, frame.move.y);
    this.moveHeld = length > 0 ? this.moveHeld + dt : 0;
    if (length > 0) {
      const speed = 210 + Math.min(1, this.moveHeld / 0.42) * 390;
      this.aim.x += (frame.move.x / length) * speed * dt;
      this.aim.y += (frame.move.y / length) * speed * dt;
    }
    for (const f of frame.fingers) {
      if (f.fresh) this.lifted = null;
      const at = toBooth(stage, f.x, f.y);
      this.aim = { x: at.x, y: at.y - TOUCH_LIFT };
      if (f.ended && this.lifted !== f.id) {
        this.lifted = f.id;
        fire = true;
        // Tapping the bell itself counts too: nobody has been told yet.
        direct = at;
      }
    }
    this.aim.x = clamp(this.aim.x, AIM_BOUNDS.left, AIM_BOUNDS.right);
    this.aim.y = clamp(this.aim.y, AIM_BOUNDS.top, AIM_BOUNDS.bottom);
    if (FIRE_KEYS.some(k => frame.pressed.has(k))) fire = true;
    if (fire) this.fire(this.reticle, direct);
  }

  private get reticle(): Vec {
    const sway = this.rifle.sway(0.6);
    return {
      x: this.aim.x + sway.x + this.rifle.kick.x,
      y: this.aim.y + sway.y + this.rifle.kick.y,
    };
  }

  private open(): void {
    this.opened = true;
    const { host } = this;
    const first = drillById('warm-up');
    const newcomer =
      host.save.life.drills === 0 && !host.save.drills['warm-up']?.plays;
    if (newcomer && first) host.play({ mode: 'drill', def: first });
    else host.toMap();
  }

  private get how(): string {
    const { kind } = this.host;
    return kind === 'touch'
      ? 'Ring the bell: tap it, or drag and lift'
      : kind === 'keys'
        ? 'Ring the bell: arrows aim, Space fires'
        : 'Ring the bell: aim and click';
  }

  /** The booth and what is in it, in the booth's own units. */
  private booth(ctx: Ctx, scene: Scene, tall: boolean): void {
    const { host } = this;
    drawSky(ctx, scene);
    host.effects.drawMarks(ctx);
    const bell = this.bellAt();
    drawChain(ctx, BELL.x, BELL.y - BELL.hang, bell.x, bell.y - BELL.r * 0.7);
    const layer = sprite('bell', false, 0);
    const k = BELL.r / SPRITE_R;
    ctx.save();
    ctx.translate(bell.x, bell.y);
    ctx.rotate(-this.swing);
    ctx.scale(k, k);
    ctx.drawImage(
      layer.canvas,
      -SPRITE_BOX / 2,
      -SPRITE_BOX / 2,
      SPRITE_BOX,
      SPRITE_BOX
    );
    ctx.restore();
    drawFront(ctx, scene, !tall);
  }

  private hands(ctx: Ctx, tall = false): void {
    const { host } = this;
    drawRifle(ctx, this.rifle.load.id, this.aim, this.recoil, 0, tall);
    drawFlash(ctx, this.rifle.load.id, this.aim, this.flash, host.time * 7);
    host.effects.draw(ctx);
  }

  private sights(ctx: Ctx): void {
    drawSights(ctx, {
      at: this.reticle,
      rifle: this.rifle,
      time: this.host.time,
      bloom: this.recoil,
      still: this.host.still,
    });
  }

  private renderTall(ctx: Ctx, scene: Scene, stage: Stage): void {
    const { host } = this;
    drawTallBack(ctx, 0, stage);
    scene.tall = true;
    ctx.save();
    ctx.translate(stage.ox, stage.oy);
    ctx.scale(stage.s, stage.s);
    this.booth(ctx, scene, true);
    this.hands(ctx, true);
    this.sights(ctx);
    ctx.restore();

    const h = Math.min(220, stage.oy - 100);
    marquee(ctx, 'LANTERN ROW', Math.round((stage.oy - h) / 2) + 14, h, {
      time: host.time,
      still: host.still,
      excite: scene.excite,
      line: 'shooting gallery',
      size: 76,
      w: 750,
    });
    if (this.rung < 0) {
      drawHint(ctx, this.how, 1, counterY(stage) + 40, true);
    }
    const earned = medalCount(host.save);
    if (earned) {
      medal(ctx, 250, stage.height - 104, 40, 3);
      text(ctx, `${earned} of 90 medals`, 312, stage.height - 102, {
        size: 44,
        display: true,
        align: 'left',
        outline: true,
        maxWidth: 440,
      });
    }
  }

  render(ctx: Ctx): void {
    const { host } = this;
    const scene: Scene = {
      booth: 0,
      time: host.time,
      still: host.still,
      excite: this.rung >= 0 ? 1 : 0,
    };
    const stage = stageFor(host.height);
    if (stage.tall) {
      this.renderTall(ctx, scene, stage);
      return;
    }
    this.booth(ctx, scene, false);

    board(ctx, 176, 82, 448, 112);
    text(ctx, 'LANTERN ROW', 400, 124, {
      size: 48,
      display: true,
      color: BRASS_HI,
      maxWidth: 420,
    });
    text(ctx, 'shooting gallery', 400, 170, { size: 25, color: CREAM });

    this.hands(ctx);

    const earned = medalCount(host.save);
    if (earned) {
      medal(ctx, 64, 530, 20, 3);
      text(ctx, `${earned} of 90`, 92, 531, {
        size: 24,
        display: true,
        align: 'left',
        outline: true,
      });
      text(ctx, 'medals won', 92, 558, {
        size: 21,
        align: 'left',
        color: CREAM_DIM,
        outline: true,
      });
    }

    this.sights(ctx);

    if (this.rung < 0) drawHint(ctx, this.how, 1);
  }
}
