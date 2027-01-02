// The shoot-out: five attempts a side, then sudden death. You take yours and
// keep goal for theirs.

import type { DifficultyId } from '../../content/rules';
import type { Team } from '../../content/teams';
import { drawCrest } from '../../render/crests';
import {
  drawCall,
  drawHint,
  drawIceMarks,
  drawTallHint,
} from '../../render/hud';
import { drawGoalBanner, Impacts } from '../../render/moments';
import {
  displayFont,
  INK,
  sansFont,
  sign,
  text,
  type Ctx,
} from '../../render/kit';
import { Scene } from '../../render/scene';
import { applyView, TOP_BAND, unturn } from '../../render/view';
import {
  ATTEMPT_SECONDS,
  createAttempt,
  shootoutWinner,
  stepAttempt,
  type Attempt,
} from '../../sim/shootout';
import { CY, targetGoalX, type Side } from '../../sim/rink';
import { idleCommand, type Command } from '../../sim/types';
import type { App, Screen } from '../app';
import { turnCommand, type Intent } from '../input';
import { Menu, type Button } from '../menu';

const ROUNDS = 5;
const POINTS = 250;
const WIN = 1500;
const INTRO = 1.5;
const AFTER = 1.8;
/** How long into a live attempt the help line stays, if nothing is pressed. */
const HELP_FOR = 4;

export interface ShootoutSetup {
  home: Team;
  away: Team;
  difficulty: DifficultyId;
  multiplier: number;
}

export class ShootoutScreen implements Screen {
  private readonly scene: Scene;
  private readonly menu: Menu;
  private readonly seed: number;
  private attempt: Attempt;
  private readonly goals: [boolean[], boolean[]] = [[], []];
  private turn: Side = 0;
  private timer = 0;
  private live = false;
  private winner: Side | null = null;
  private overFor = 0;
  private done = false;
  private command: Command = idleCommand();
  private points = 0;
  private readonly buttons: Button[];
  private readonly impacts = new Impacts();
  /** Roles already played from: their help is not shown again. */
  private readonly helped = new Set<Side>();

  get won(): boolean | null {
    return this.winner === null ? null : this.winner === 0;
  }

  constructor(
    private readonly app: App,
    private readonly setup: ShootoutSetup
  ) {
    this.seed = app.seed();
    this.scene = new Scene(setup.home, setup.away);
    this.menu = new Menu(() => app.sound.play('menuPick', 0.6));
    this.attempt = this.next();
    this.buttons = [
      {
        id: 'continue',
        x: 280,
        y: 340,
        w: 240,
        h: 52,
        label: 'CONTINUE',
        primary: true,
        act: () => {
          if (this.done) return;
          this.done = true;
          app.finishRun();
        },
      },
    ];
  }

  private next(): Attempt {
    return createAttempt(
      {
        home: this.setup.home,
        away: this.setup.away,
        difficulty: this.setup.difficulty,
        assists: this.app.profile.settings.assists,
        seed: this.seed,
      },
      this.turn,
      this.goals[this.turn].length
    );
  }

  private pay(amount: number): void {
    const points = Math.round(amount * this.setup.multiplier);
    this.points += points;
    this.app.award(points);
  }

  private settle(): void {
    const attempt = this.attempt;
    const scored = attempt.result === 'goal';
    this.goals[attempt.side].push(scored);
    if (scored && attempt.side === 0) this.pay(POINTS);
    if (!scored && attempt.side === 1) this.pay(POINTS);
    if (!scored)
      this.app.sound.play(attempt.side === 1 ? 'cheer' : 'groan', 0.9);
    this.winner = shootoutWinner(this.goals, ROUNDS);
    if (this.winner === null) return;
    const { career } = this.app.profile;
    if (this.winner === 0) {
      this.pay(WIN);
      this.app.metrics.ih_shootout_wins = 1;
      career.shootoutWins++;
      this.app.sound.play('reward', 0.9);
    }
    this.app.save();
  }

  update(dt: number, intent: Intent): void {
    // The stick is the screen's; the attempt only hears rink directions.
    const command = this.app.tall
      ? turnCommand(intent.command)
      : intent.command;
    this.command = command;
    const { attempt, scene } = this;
    const m = attempt.match;
    this.app.sound.update(dt, m, scene.buzz);
    this.impacts.update(dt);
    // Your own keeper when defending. Upright, theirs too when attacking, so
    // a short phone holds the net out from under the score.
    const keeper =
      attempt.side === 1
        ? m.goalies[0]
        : this.app.tall
          ? m.goalies[1]
          : undefined;
    scene.update(dt, m, { ...this.app.framing, keep: keeper });

    if (this.winner !== null) {
      this.overFor += dt;
      this.place();
      if (this.overFor > AFTER) this.menu.update(intent, this.buttons);
      if (this.overFor > 20) this.buttons[0].act();
      return;
    }

    this.timer += dt;
    if (!this.live) {
      if (this.timer >= INTRO) {
        this.live = true;
        this.timer = 0;
        this.app.sound.play('whistle', 0.6);
      }
      return;
    }
    const settled = attempt.result !== null;
    if (
      command.mx ||
      command.my ||
      command.shootPressed ||
      command.pokePressed ||
      this.timer > HELP_FOR
    ) {
      this.helped.add(attempt.side);
    }
    stepAttempt(attempt, dt, command);
    for (const e of m.events) {
      if (e.type === 'save') this.impacts.add(e.x, e.y, 60, '#8fd8ff');
      if (e.type === 'goal') {
        const x = targetGoalX(e.goal.side);
        this.impacts.add(x, CY, 120, m.teams[e.goal.side].team.primary);
      }
      scene.react(e, m);
      this.app.sound.event(e, m);
    }
    m.events.length = 0;
    if (!settled && attempt.result) {
      this.timer = 0;
      this.settle();
    } else if (settled && this.timer >= AFTER && this.winner === null) {
      this.turn = this.turn === 0 ? 1 : 0;
      this.attempt = this.next();
      this.live = false;
      this.timer = 0;
    }
  }

  render(ctx: Ctx): void {
    const { attempt, scene } = this;
    const m = attempt.match;
    const { tall, height } = this.app;
    scene.draw(ctx, m, { marker: attempt.side === 0 && !attempt.result });
    const view = scene.view;
    ctx.save();
    applyView(ctx, view);
    if (this.winner === null && !attempt.result) {
      if (attempt.side === 0) {
        drawIceMarks(ctx, m, this.command, scene.clock, unturn(view));
      } else this.keeperMark(ctx);
    }
    this.impacts.draw(ctx);
    ctx.restore();
    scene.effects.drawFlash(ctx, height);
    if (tall) this.tallBoard(ctx);
    else this.board(ctx);

    const ours = attempt.side === 0;
    const touch = this.app.touch;
    if (this.winner !== null) {
      this.drawEnd(ctx);
      return;
    }
    const at = tall ? { y: height * 0.24, scale: 1.5 } : undefined;
    if (!this.live) {
      const s = m.skaters[attempt.shooter];
      drawCall(
        ctx,
        ours ? 'YOUR SHOT' : 'IN GOAL',
        ours
          ? `#${s.profile.number} ${s.profile.name} takes it`
          : `${s.profile.name} is coming at you`,
        this.timer,
        ours ? INK.you : INK.bad,
        false,
        at
      );
    } else if (attempt.result === 'goal') {
      const s = m.skaters[attempt.shooter];
      drawGoalBanner(
        ctx,
        { y: tall ? height * 0.44 : 168, tall },
        this.timer,
        m.teams[s.side].team,
        `#${s.profile.number} ${s.profile.name}`
      );
    } else if (attempt.result) {
      drawCall(
        ctx,
        attempt.result === 'save' ? 'SAVED!' : 'NO GOAL',
        '',
        this.timer,
        ours ? INK.bad : INK.you,
        true,
        at ?? { y: 146, scale: 1 }
      );
    }
    if (this.helped.has(attempt.side)) return;
    const help = ours
      ? touch
        ? 'Skate in. Hold Shoot, let go. Poke to deke'
        : 'Skate in. Hold Space, let go. Z to deke'
      : touch
        ? 'Stick moves you. Shoot throws the pads'
        : 'Arrows move and step out. Space dives';
    if (tall) drawTallHint(ctx, help, height);
    else drawHint(ctx, help, this.app.small);
  }

  /** Where the end card and its button sit on this picture. */
  private place(): void {
    const button = this.buttons[0];
    const { tall } = this.app;
    Object.assign(
      button,
      tall
        ? { x: 180, y: this.endTop() + 530, w: 440, h: 120, size: 44 }
        : { x: 280, y: 340, w: 240, h: 52, size: undefined }
    );
  }

  private endTop(): number {
    return Math.max(TOP_BAND + 80, (this.app.height - 680) / 2);
  }

  private tallBoard(ctx: Ctx): void {
    sign(ctx, 6, 4, 788, 128, { r: 14 });
    const teams = [this.setup.home, this.setup.away];
    for (const side of [0, 1] as const) {
      const at = (d: number) => (side === 0 ? 6 + d : 794 - d);
      drawCrest(ctx, teams[side], at(44), 44, 30);
      text(ctx, teams[side].short, at(136), 42, {
        font: displayFont(36, 800),
      });
      const list = this.goals[side];
      const first = Math.max(
        0,
        list.length -
          ROUNDS +
          (list.length >= ROUNDS && this.winner === null ? 1 : 0)
      );
      for (let i = 0; i < ROUNDS; i++) {
        const slot = side === 0 ? i : ROUNDS - 1 - i;
        this.pip(ctx, at(36 + slot * 50), 100, 17, list[first + i]);
      }
    }
    const score = this.goals.map(list => list.filter(Boolean).length);
    text(ctx, `${score[0]} - ${score[1]}`, 400, 50, {
      font: displayFont(58, 800),
    });
    text(ctx, this.status(), 400, 102, {
      font: sansFont(28, 800),
      color: INK.creamDim,
      max: 230,
    });
  }

  /** The clock of a live attempt, or which round it is. */
  private status(): string {
    const left = Math.max(0, ATTEMPT_SECONDS - this.attempt.age);
    return this.live && !this.attempt.result
      ? `${left.toFixed(1)}s`
      : this.goals[0].length >= ROUNDS
        ? 'SUDDEN DEATH'
        : `ROUND ${Math.min(ROUNDS, this.goals[this.turn].length + 1)}`;
  }

  private pip(
    ctx: Ctx,
    x: number,
    y: number,
    r: number,
    shot: boolean | undefined
  ): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = shot === true ? INK.you : 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    ctx.strokeStyle = INK.cream;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (shot === false) {
      const k = r * 0.62;
      ctx.beginPath();
      ctx.moveTo(x - k, y - k);
      ctx.lineTo(x + k, y + k);
      ctx.moveTo(x + k, y - k);
      ctx.lineTo(x - k, y + k);
      ctx.lineWidth = r * 0.3;
      ctx.stroke();
    }
  }

  private keeperMark(ctx: Ctx): void {
    const g = this.attempt.match.goalies[0];
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK.outline;
    ctx.beginPath();
    ctx.arc(g.x, g.y, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK.you;
    ctx.stroke();
  }

  private board(ctx: Ctx): void {
    sign(ctx, 130, 3, 540, 70, { r: 12 });
    const teams = [this.setup.home, this.setup.away];
    for (const side of [0, 1] as const) {
      const at = (d: number) => (side === 0 ? 130 + d : 670 - d);
      drawCrest(ctx, teams[side], at(32), 38, 24);
      text(ctx, teams[side].short, at(90), 24, { font: displayFont(22, 700) });
      const list = this.goals[side];
      const first = Math.max(
        0,
        list.length -
          ROUNDS +
          (list.length >= ROUNDS && this.winner === null ? 1 : 0)
      );
      for (let i = 0; i < ROUNDS; i++) {
        this.pip(ctx, at(72 + i * 24), 53, 8, list[first + i]);
      }
    }
    const score = this.goals.map(list => list.filter(Boolean).length);
    text(ctx, `${score[0]} - ${score[1]}`, 400, 32, {
      font: displayFont(30, 800),
    });
    text(ctx, this.status(), 400, 58, {
      font: sansFont(20, 800),
      color: INK.creamDim,
    });
  }

  private drawEnd(ctx: Ctx): void {
    this.place();
    const { tall, height } = this.app;
    const grow = Math.min(1, this.overFor * 3);
    const under = tall ? 132 : 76;
    ctx.fillStyle = `rgba(5, 10, 22, ${0.65 * grow})`;
    ctx.fillRect(0, under, 800, height - under);
    const won = this.winner === 0;
    const team = won ? this.setup.home : this.setup.away;
    const title = won ? 'SHOOT-OUT WON' : 'SHOOT-OUT LOST';
    const color = won ? INK.you : INK.cream;
    const points = `${this.points.toLocaleString()} points`;
    if (tall) {
      const top = this.endTop();
      sign(ctx, 20, top, 760, 680, { r: 22 });
      drawCrest(ctx, team, 400, top + 160, 110);
      text(ctx, title, 400, top + 350, {
        font: displayFont(68, 800),
        color,
        max: 720,
      });
      text(ctx, points, 400, top + 444, { font: displayFont(54, 800) });
    } else {
      sign(ctx, 150, 110, 500, 300, { r: 18 });
      drawCrest(ctx, team, 400, 196, 52);
      text(ctx, title, 400, 278, { font: displayFont(32, 800), color });
      text(ctx, points, 400, 316, { font: displayFont(20, 700) });
    }
    if (this.overFor > AFTER && !this.done && !this.app.over) {
      this.menu.draw(ctx, this.buttons);
    }
  }
}
