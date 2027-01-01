// The shoot-out: five attempts a side, then sudden death. You take yours and
// keep goal for theirs.

import type { DifficultyId } from '../../content/rules';
import type { Team } from '../../content/teams';
import { drawCrest } from '../../render/crests';
import { drawCall, drawHint, drawIceMarks } from '../../render/hud';
import {
  displayFont,
  INK,
  sansFont,
  sign,
  text,
  type Ctx,
} from '../../render/kit';
import { Scene } from '../../render/scene';
import {
  ATTEMPT_SECONDS,
  createAttempt,
  shootoutWinner,
  stepAttempt,
  type Attempt,
} from '../../sim/shootout';
import type { Side } from '../../sim/rink';
import { idleCommand, type Command } from '../../sim/types';
import type { App, Screen } from '../app';
import type { Intent } from '../input';
import { Menu, type Button } from '../menu';

const ROUNDS = 5;
const POINTS = 250;
const WIN = 1500;
const INTRO = 1.5;
const AFTER = 1.8;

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
    this.command = intent.command;
    const { attempt, scene } = this;
    const m = attempt.match;
    this.app.sound.update(dt, m, scene.buzz);
    scene.update(dt, m, {
      zoom: this.app.zoom,
      keep: attempt.side === 1 ? m.goalies[0] : undefined,
    });

    if (this.winner !== null) {
      this.overFor += dt;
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
    stepAttempt(attempt, dt, intent.command);
    for (const e of m.events) {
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
    scene.draw(ctx, m, { marker: attempt.side === 0 && !attempt.result });
    const view = scene.view;
    ctx.save();
    ctx.translate(view.tx, view.ty);
    ctx.scale(view.zoom, view.zoom);
    if (this.winner === null && !attempt.result) {
      if (attempt.side === 0) drawIceMarks(ctx, m, this.command, scene.clock);
      else this.keeperMark(ctx);
    }
    ctx.restore();
    scene.effects.drawFlash(ctx);
    this.board(ctx);

    const ours = attempt.side === 0;
    const touch = this.app.touch;
    if (this.winner !== null) {
      this.drawEnd(ctx);
      return;
    }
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
        false
      );
    } else if (attempt.result) {
      const good = (attempt.result === 'goal') === ours;
      drawCall(
        ctx,
        attempt.result === 'goal'
          ? 'GOAL!'
          : attempt.result === 'save'
            ? 'SAVED!'
            : 'NO GOAL',
        '',
        this.timer,
        good ? INK.you : INK.bad,
        false
      );
    }
    drawHint(
      ctx,
      ours
        ? touch
          ? 'Skate in. Hold Shoot, let go. Poke to deke'
          : 'Skate in. Hold Space, let go. Z to deke'
        : touch
          ? 'Stick moves you. Shoot throws the pads'
          : 'Arrows move and step out. Space dives',
      this.app.small
    );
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
        const x = at(72 + i * 24);
        const y = 53;
        const shot = list[first + i];
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = shot === true ? INK.you : 'rgba(255, 255, 255, 0.1)';
        ctx.fill();
        ctx.strokeStyle = INK.cream;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (shot === false) {
          ctx.beginPath();
          ctx.moveTo(x - 5, y - 5);
          ctx.lineTo(x + 5, y + 5);
          ctx.moveTo(x + 5, y - 5);
          ctx.lineTo(x - 5, y + 5);
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
    }
    const score = this.goals.map(list => list.filter(Boolean).length);
    text(ctx, `${score[0]} - ${score[1]}`, 400, 32, {
      font: displayFont(30, 800),
    });
    const left = Math.max(0, ATTEMPT_SECONDS - this.attempt.age);
    text(
      ctx,
      this.live && !this.attempt.result
        ? `${left.toFixed(1)}s`
        : this.goals[0].length >= ROUNDS
          ? 'SUDDEN DEATH'
          : `ROUND ${Math.min(ROUNDS, this.goals[this.turn].length + 1)}`,
      400,
      58,
      { font: sansFont(20, 800), color: INK.creamDim }
    );
  }

  private drawEnd(ctx: Ctx): void {
    const grow = Math.min(1, this.overFor * 3);
    ctx.fillStyle = `rgba(5, 10, 22, ${0.65 * grow})`;
    ctx.fillRect(0, 76, 800, 524);
    sign(ctx, 150, 110, 500, 300, { r: 18 });
    const won = this.winner === 0;
    const team = won ? this.setup.home : this.setup.away;
    drawCrest(ctx, team, 400, 196, 52);
    text(ctx, won ? 'SHOOT-OUT WON' : 'SHOOT-OUT LOST', 400, 278, {
      font: displayFont(32, 800),
      color: won ? INK.you : INK.cream,
    });
    text(ctx, `${this.points.toLocaleString()} points`, 400, 316, {
      font: displayFont(20, 700),
    });
    if (this.overFor > AFTER && !this.done) this.menu.draw(ctx, this.buttons);
  }
}
