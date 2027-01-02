// One bout as it is played: fixed steps of the rules, what they sound and
// look like, and the moment it is decided.

import type { HitStop } from '@/games/shared/fx/juice';
import type { Sound } from '../audio/sound';
import type { Controls } from '../input/controls';
import type { Scene } from '../render/scene';
import { SQUASH, sx, sy } from '../render/view';
import {
  newDirector,
  outcome,
  stepDirector,
  type Director,
} from '../sim/director';
import { alive, setState } from '../sim/fighter';
import { buildWorld, type BoutPlan, type Run } from '../sim/run';
import { STEP } from '../sim/tuning';
import {
  emptyIntent,
  type Intent,
  type SimEvent,
  type World,
} from '../sim/types';
import { stepWorld } from '../sim/world';
import type { Coach } from './coach';

const FELL_TO = {
  hazard: 'A trap finished you',
  ring: 'The closing ring wore you down',
  wall: 'Thrown into the wall',
  burn: 'You burned out',
};

export interface FightDeps {
  scene: Scene;
  sound: Sound;
  hitStop: HitStop;
  coach: Coach | null;
}

export interface FightOptions {
  seed: number;
  lockOn: boolean;
  damageAssist: boolean;
  softness: number;
  /** A patient first opponent while the controls are new. */
  gentle: boolean;
}

export class Fight {
  readonly world: World;
  readonly director: Director;
  /** Null until the bout is decided. */
  decided: boolean | null = null;
  /** What ended the fighter, in words, for the fall card. */
  fellTo = '';
  private decidedFor = 0;
  private acc = 0;
  private slow = 0;
  private arrived = 0;
  /** Presses are latched so that none is lost while the action is frozen. */
  private readonly pending = emptyIntent();

  constructor(
    run: Run,
    readonly plan: BoutPlan,
    options: FightOptions
  ) {
    if (options.gentle) {
      for (const r of plan.rivals) r.entrant.persona = 'bully';
    }
    this.world = buildWorld(run, plan, options);
    this.director = newDirector(run, plan);
    if (options.gentle) {
      for (const f of this.world.fighters) {
        if (!f.ai) continue;
        f.ai.tokenRest = 3.5;
        f.windup = Math.max(f.windup, 1.8);
        f.tell = 0.8;
        f.power *= 0.7;
      }
    }
    this.arrived = this.world.fighters.length;
  }

  read(controls: Controls, scene: Scene): void {
    const p = this.pending;
    const mouse = !controls.touch;
    p.attack ||= controls.pressed('attack') || (mouse && controls.clicked);
    p.heavy ||= controls.pressed('heavy') || (mouse && controls.rightClicked);
    p.dodge ||= controls.pressed('dodge');
    p.parry ||= controls.pressed('parry');
    p.sig ||= controls.pressed('sig');
    const axis = controls.axis();
    p.mx = axis.x;
    p.my = axis.y;
    p.heavyHeld = controls.held('heavy') || (mouse && controls.rightHeld);
    p.aim = null;
    const me = this.world.fighters.find(f => f.isPlayer);
    if (me && controls.aiming) {
      const at = controls.pointer;
      const view = scene.camera;
      p.aim = Math.atan2(
        (view.viewY(at.y) - (sy(me.y) - 24)) / SQUASH,
        view.viewX(at.x) - sx(me.x)
      );
    }
  }

  cycleLock(): void {
    const w = this.world;
    const me = w.fighters.find(f => f.isPlayer);
    if (!me) return;
    const near = w.fighters
      .filter(f => !f.isPlayer && alive(f))
      .sort(
        (a, b) =>
          Math.hypot(a.x - me.x, a.y - me.y) -
          Math.hypot(b.x - me.x, b.y - me.y)
      );
    const i = near.findIndex(f => f.id === w.lockedId);
    w.lockedId = near[i + 1]?.id ?? 0;
  }

  private hear(e: SimEvent, deps: FightDeps): void {
    const w = this.world;
    deps.scene.react(e, w);
    deps.sound.react(e, w);
    deps.coach?.see(e);
    if (e.t === 'ko' && e.player) {
      const by = w.fighters.find(f => f.id === e.by);
      this.fellTo =
        e.cause === 'blow'
          ? by
            ? `${by.name} landed the last blow`
            : ''
          : FELL_TO[e.cause];
    }
    if ((e.t === 'parry' || e.t === 'break') && e.player) {
      deps.hitStop.trigger(0.09);
    }
    if (e.t === 'ko' && (e.byPlayer || e.player)) deps.hitStop.trigger(0.11);
    if (e.t === 'hit' && e.player && e.heavy) deps.hitStop.trigger(0.05);
  }

  /** Advances the bout; returns the result once it has had its moment. */
  update(dt: number, deps: FightDeps): boolean | null {
    const w = this.world;
    const intent: Intent = this.pending;
    let real = deps.hitStop.filter(dt);
    if (this.slow > 0) {
      this.slow -= dt;
      real *= 0.3;
    }
    this.acc += real;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      deps.coach?.watch(intent);
      stepWorld(w, intent, STEP);
      stepDirector(this.director, w, STEP);
      intent.attack = intent.heavy = intent.dodge = false;
      intent.parry = intent.sig = false;
      for (const e of w.events) this.hear(e, deps);
      w.events.length = 0;
      if (
        w.lockedId &&
        !w.fighters.some(f => f.id === w.lockedId && alive(f))
      ) {
        w.lockedId = 0;
      }
    }
    // Dust at the gate for whoever has just come through it.
    for (; this.arrived < w.fighters.length; this.arrived++) {
      const f = w.fighters[this.arrived];
      deps.scene.fx.dust(sx(f.x), sy(f.y), 14, 2);
    }
    deps.scene.update(this.slow > 0 ? dt * 0.4 : dt, w);
    deps.sound.drums(w.favour, false);
    deps.sound.feet(w, dt);

    if (this.decided === null) {
      this.decided = outcome(this.director, w);
      if (this.decided !== null) {
        this.slow = 0.8;
        deps.scene.finish();
      }
      return null;
    }
    this.decidedFor += dt;
    return this.decidedFor > 1.1 ? this.decided : null;
  }

  /** Winners raise their arms. */
  celebrate(won: boolean): void {
    for (const f of this.world.fighters) {
      if (alive(f) && f.isPlayer === won) setState(f, 'victory');
    }
  }
}
