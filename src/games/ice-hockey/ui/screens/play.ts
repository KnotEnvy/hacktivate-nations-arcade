// A match on screen: stepping the simulation, calling the big moments,
// replaying goals and paying for them.

import { getPlayerSettings } from '@/lib/playerSettings';
import { HitStop } from '@/games/shared/fx/juice';
import {
  DIFFICULTIES,
  PERIOD_SECONDS,
  tacticsForStyle,
} from '../../content/rules';
import {
  displayFont,
  INK,
  sansFont,
  sign,
  text,
  type Ctx,
} from '../../render/kit';
import {
  drawCall,
  drawHint,
  drawIceMarks,
  drawOffscreen,
  drawPlayerCard,
  drawScoreboard,
  drawTallFoot,
  drawTallScoreboard,
  periodName,
} from '../../render/hud';
import {
  drawGoalBanner,
  drawHornBanner,
  Impacts,
  starburst,
} from '../../render/moments';
import { Scene } from '../../render/scene';
import { applyView, BOTTOM_BAND, TOP_BAND, unturn } from '../../render/view';
import { goalPoints } from '../../season/payout';
import { PULLED_AFTER } from '../../sim/goalie';
import { createMatch, isDecided, stepMatch } from '../../sim/match';
import { CY, other, targetGoalX } from '../../sim/rink';
import { restoreSnapshot, takeSnapshot } from '../../sim/snapshot';
import {
  idleCommand,
  type Command,
  type Match,
  type MatchEvent,
} from '../../sim/types';
import type { App, Screen } from '../app';
import { turnCommand, type Intent } from '../input';
import { hintFor, learn } from './hints';
import { Replay, REPLAY_RATE } from './replay';
import { ResultScreen } from './result';
import { settle, trackMetrics, type MatchSetup, type Summary } from './settle';

interface Call {
  title: string;
  sub: string;
  accent: string;
  big: boolean;
  age: number;
  life: number;
  /** The two calls with banners of their own. */
  kind?: 'goal' | 'horn';
}

interface Popup {
  text: string;
  x: number;
  y: number;
  age: number;
  /** The colour of the burst behind a big one. */
  burst?: string;
}

const POPUP_LIFE = 0.9;

const REPLAY_AFTER = 1.4;
const REPLAY_SPEED = 0.55;

export class PlayScreen implements Screen {
  readonly match: Match;
  private readonly scene: Scene;
  private readonly hitStop = new HitStop();
  private readonly replay = new Replay();
  private readonly popups: Popup[] = [];
  private readonly impacts = new Impacts();
  private call: Call | null = null;
  /** Calls held back until the goal and its replay are over. */
  private readonly queue: Call[] = [];
  /** Frame index while the clip plays; -1 when live. */
  private replayAt = -1;
  private replayed = false;
  private replayAge = 0;
  private command: Command = idleCommand();
  /** Presses made while a hit froze the play, for the next step to see. */
  private frozen = {
    shootPressed: false,
    passPressed: false,
    pokePressed: false,
  };
  private paidGoals: number;
  private summary: Summary | null = null;
  private overFor = 0;

  get won(): boolean | null {
    if (!this.summary || this.match.phase !== 'over') return null;
    return this.summary.score[0] > this.summary.score[1];
  }
  private lastSecond = -1;

  constructor(
    private readonly app: App,
    private readonly setup: MatchSetup
  ) {
    const { profile } = app;
    const season = setup.occasion === 'exhibition' ? null : profile.season;
    const difficulty = DIFFICULTIES[setup.difficulty];
    this.match = createMatch({
      home: setup.home,
      away: setup.away,
      difficulty,
      assists: { ...profile.settings.assists },
      periodSeconds: PERIOD_SECONDS[setup.length],
      suddenDeath: setup.occasion === 'semi' || setup.occasion === 'final',
      tactics: [
        season ? { ...season.tactics } : tacticsForStyle(setup.home.style),
        tacticsForStyle(setup.away.style),
      ],
      training: season ? { ...season.training } : null,
      human: true,
      seed: setup.resume?.seed ?? app.seed(),
    });
    if (setup.resume) restoreSnapshot(this.match, setup.resume);
    else this.match.faceoff.in = 2.6;
    if (!setup.resume) {
      // Open on the centre draw.
      this.match.events.push({ type: 'faceoff', x: 370, y: 212 });
      this.kickOff();
    }
    this.paidGoals = this.match.score[0];
    this.scene = new Scene(setup.home, setup.away);
    this.show(
      `${setup.home.short}  v  ${setup.away.short}`,
      setup.resume
        ? `Picking up in the ${periodName(this.match.period)}`
        : `Three periods. ${difficulty.name} difficulty`,
      INK.you,
      false,
      2.3
    );
    trackMetrics(app, this.match);
  }

  /** Stand the skaters at centre ice before the first draw. */
  private kickOff(): void {
    const m = this.match;
    for (const s of m.skaters) {
      const dir = s.side === 0 ? 1 : -1;
      s.x = 370 - dir * (s.slot === 0 ? 22 : 44);
      s.y = 212 + (s.slot === 0 ? 0 : s.slot === 1 ? 88 : -88);
    }
    m.controlled = 0;
  }

  private show(
    title: string,
    sub: string,
    accent: string,
    big: boolean,
    life: number,
    kind?: Call['kind']
  ): void {
    this.call = { title, sub, accent, big, age: 0, life, kind };
  }

  /** A puck taken off a stick. Ours is a steal worth shouting about. */
  private stolen(x: number, y: number): void {
    let near = 60;
    let ours = false;
    for (const s of this.match.skaters) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (s.poking > 0 && d < near) {
        near = d;
        ours = s.side === 0;
      }
    }
    this.impacts.add(x, y, 28, ours ? INK.you : '#ffffff');
    this.popup(ours ? 'STEAL!' : 'POKED', x, y, ours ? '#2f7a1e' : undefined);
  }

  private popup(value: string, x: number, y: number, burst?: string): void {
    this.popups.push({ text: value, x, y, age: 0, burst });
    if (this.popups.length > 5) this.popups.shift();
  }

  private handle(e: MatchEvent): void {
    const { match: m, app } = this;
    const { profile } = app;
    this.scene.react(e, m);
    app.sound.event(e, m);
    switch (e.type) {
      case 'pass':
        if (e.side === 0) learn(profile, 'pass');
        break;
      case 'shot':
        if (e.side === 0) {
          learn(profile, 'shoot');
          if (e.oneTimer) {
            learn(profile, 'onetimer');
            this.popup('ONE-TIMER!', e.x, e.y, INK.navy);
          }
        }
        break;
      case 'poke':
        if (e.won) this.stolen(e.x, e.y);
        break;
      case 'check':
        this.impacts.add(e.x, e.y, 20 + e.power * 34, '#ffffff');
        if (e.power > 0.65) {
          this.popup(
            e.power > 1 ? 'CRUNCH!' : 'HIT!',
            e.x,
            e.y,
            e.power > 1 ? '#c8243c' : INK.navy
          );
          this.hitStop.trigger(0.07);
        }
        if (m.skaters[e.hitter].side === 0) learn(profile, 'defend');
        break;
      case 'save':
        this.impacts.add(e.x, e.y, 52, '#8fd8ff');
        this.popup(e.held ? 'HELD!' : 'SAVE!', e.x, e.y, '#1d5fa8');
        break;
      case 'post':
        this.popup('OFF THE POST', e.x, e.y - 28);
        break;
      case 'tip':
        this.popup('TIPPED', e.x, e.y - 24);
        break;
      case 'block':
        this.popup('BLOCKED', e.x, e.y - 24);
        break;
      case 'drop':
        if (e.clean) {
          learn(profile, 'faceoff');
          this.popup('CLEAN DRAW', 370, 170);
        }
        break;
      case 'change':
        if (e.side === 0) this.popup('LINE CHANGE', 370, 400);
        break;
      case 'penalty': {
        const s = m.skaters[e.skater];
        const theirs = s.side === 1;
        this.show(
          theirs ? 'POWER PLAY' : 'PENALTY',
          `${e.reason}: #${s.profile.number} ${s.profile.name}`,
          theirs ? INK.you : INK.bad,
          false,
          2.2
        );
        break;
      }
      case 'goal':
        this.scored(e);
        break;
      case 'roused':
        this.queue.push({
          title: 'THEY WAKE UP',
          sub: `${m.teams[1].team.short} find another gear`,
          accent: m.teams[1].team.primary,
          big: false,
          age: 0,
          life: 2.2,
        });
        break;
      case 'periodEnd':
        this.scene.effects.horn();
        this.show(
          e.period >= 3 && m.score[0] === m.score[1]
            ? 'ALL SQUARE'
            : isDecided(m)
              ? 'FINAL HORN'
              : `END OF THE ${periodName(e.period)}`,
          e.period >= 3 && m.score[0] === m.score[1]
            ? 'Overtime: next goal wins'
            : `${this.setup.home.short} ${m.score[0]} - ${m.score[1]} ${this.setup.away.short}`,
          INK.cream,
          false,
          2.2,
          'horn'
        );
        break;
      case 'end':
        this.finish();
        break;
      default:
        break;
    }
    if (e.type === 'goal' || e.type === 'save' || e.type === 'check') {
      trackMetrics(app, m);
    }
    // Banked as it happens, so shutting the tab cannot take a goal back.
    if (e.type === 'goal' || e.type === 'periodEnd' || e.type === 'penalty') {
      this.suspend();
    }
  }

  private scored(e: Extract<MatchEvent, { type: 'goal' }>): void {
    const { goal } = e;
    const m = this.match;
    const team = m.teams[goal.side].team;
    this.hitStop.trigger(0.12);
    this.replayed = false;
    const tags = [
      goal.powerPlay ? 'Power play' : '',
      goal.oneTimer ? 'One-timer' : '',
      goal.assistName ? `from ${goal.assistName.split(' ').slice(-1)[0]}` : '',
    ].filter(Boolean);
    this.show(
      'GOAL!',
      `#${goal.number} ${goal.scorerName}${tags.length ? `  -  ${tags.join(', ')}` : ''}`,
      team.primary,
      true,
      2.6,
      'goal'
    );
    this.impacts.add(
      goal.side === 0 ? targetGoalX(0) : targetGoalX(1),
      CY,
      120,
      team.primary
    );
    if (m.score[goal.side] === PULLED_AFTER) {
      this.queue.push({
        title: 'NEW KEEPER',
        sub: `${m.teams[other(goal.side)].team.short} send in a sharp backup`,
        accent: INK.cream,
        big: false,
        age: 0,
        life: 2.2,
      });
    }
    if (goal.side === 0) {
      this.paidGoals++;
      const points = goalPoints(this.setup.multiplier, this.paidGoals);
      this.app.award(points);
      // Below the banner, where the scorer is celebrating.
      if (points) {
        const hero = m.skaters[goal.scorer];
        this.popup(`+${points.toLocaleString()}`, hero.x, hero.y);
      }
    }
  }

  private finish(): void {
    if (this.summary) return;
    this.summary = settle(this.app, this.match, this.setup, this.paidGoals);
  }

  update(dt: number, intent: Intent): void {
    // The stick is the screen's; the match only hears rink directions.
    const command = this.app.tall
      ? turnCommand(intent.command)
      : intent.command;
    this.command = command;
    this.tickCalls(dt);
    const m = this.match;

    if (this.replayAt >= 0) {
      this.replayAge += dt;
      this.replayAt += dt * REPLAY_RATE * REPLAY_SPEED;
      const skip =
        this.replayAge > 0.35 &&
        (intent.confirm || intent.command.passPressed || !!intent.tap);
      if (skip || this.replayAt >= this.replay.length + 6) this.replayAt = -1;
      this.scene.update(dt * REPLAY_SPEED, this.replay.at(m, this.replayAt), {
        ...this.app.framing,
        replay: true,
      });
      return;
    }

    if (this.summary && m.phase === 'over') {
      this.overFor += dt;
      this.scene.update(dt, m, this.app.framing);
      if (this.overFor > 2.2) {
        this.app.go(new ResultScreen(this.app, this.summary, this.scene, m));
      }
      return;
    }

    const step = this.hitStop.filter(dt);
    const { frozen } = this;
    frozen.shootPressed ||= command.shootPressed;
    frozen.passPressed ||= command.passPressed;
    frozen.pokePressed ||= command.pokePressed;
    if (step > 0) {
      stepMatch(m, step, { ...command, ...frozen });
      frozen.shootPressed = frozen.passPressed = frozen.pokePressed = false;
      if (m.phase === 'play' || (m.phase === 'goal' && m.phaseTime < 0.4)) {
        this.replay.record(m, step);
      }
    }
    if (m.phase === 'play') this.trackControls(command);
    for (const e of m.events) this.handle(e);
    m.events.length = 0;

    if (
      m.phase === 'goal' &&
      !this.replayed &&
      m.phaseTime >= REPLAY_AFTER &&
      this.replay.length > 20
    ) {
      this.replayed = true;
      this.replayAt = 0;
      this.replayAge = 0;
      this.call = null;
    }
    if (m.phase === 'faceoff') this.replay.clear();

    // The last seconds of a period tick down out loud.
    const second = Math.ceil(m.clock);
    if (m.phase === 'play' && second <= 3 && second !== this.lastSecond) {
      this.lastSecond = second;
      this.app.sound.play('tick', 0.8);
    }

    this.scene.update(dt, m, this.app.framing);
    this.app.sound.update(dt, m, this.scene.buzz);
  }

  private trackControls(cmd: Command): void {
    const { profile } = this.app;
    if ((cmd.mx || cmd.my) && this.match.time > 4) learn(profile, 'move');
    if (cmd.sprint && (cmd.mx || cmd.my)) learn(profile, 'sprint');
  }

  private tickCalls(dt: number): void {
    if (this.call) {
      this.call.age += dt;
      if (this.call.age > this.call.life) this.call = null;
    }
    if (!this.call && this.replayAt < 0 && this.match.phase !== 'goal') {
      this.call = this.queue.shift() ?? null;
    }
    this.impacts.update(dt);
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      if (this.popups[i].age > POPUP_LIFE) this.popups.splice(i, 1);
    }
  }

  suspend(): void {
    if (this.summary) return;
    if (isDecided(this.match)) {
      this.finish();
      return;
    }
    const season = this.app.profile.season;
    if (this.setup.occasion === 'exhibition' || !season) return;
    season.suspended = takeSnapshot(this.match);
    this.app.save();
  }

  render(ctx: Ctx): void {
    const m = this.match;
    const { tall, height } = this.app;
    const replaying = this.replayAt >= 0;
    const shown = replaying ? this.replay.at(m, this.replayAt) : m;
    const { scene } = this;
    scene.draw(ctx, shown, { marker: !replaying && m.phase !== 'goal' });
    const view = scene.view;

    ctx.save();
    scene.effects.shake.apply(ctx);
    applyView(ctx, view);
    if (!replaying) {
      drawIceMarks(ctx, m, this.command, scene.clock, unturn(view));
      if (m.phase === 'faceoff') this.drawDraw(ctx);
      this.impacts.draw(ctx);
    }
    this.drawPopups(ctx, view.zoom, unturn(view));
    ctx.restore();

    scene.effects.drawFlash(ctx, height);
    if (!replaying) drawOffscreen(ctx, shown, view);
    const compact = this.app.small;
    // The number that has just gone up jumps, then settles.
    const pulse = getPlayerSettings().reducedMotion
      ? 1
      : 1 + Math.max(0, 1 - m.phaseTime / 0.7) * 0.5;
    if (tall) drawTallScoreboard(ctx, m, pulse);
    else {
      drawScoreboard(ctx, m, compact, pulse);
      if (!compact && !replaying) drawPlayerCard(ctx, m);
    }

    if (replaying) {
      this.drawReplayFrame(ctx);
    } else {
      const hint =
        this.call?.big || this.app.over
          ? null
          : hintFor(m, this.app.profile, this.app.touch);
      if (tall) drawTallFoot(ctx, m, height, hint);
      else if (hint) {
        const carded = !compact && !replaying;
        drawHint(ctx, hint, compact, m.penalties.length > 0, carded);
      }
    }
    if (this.call) this.drawBanner(ctx, this.call);
  }

  private drawBanner(ctx: Ctx, c: Call): void {
    const { tall, height } = this.app;
    const m = this.match;
    const goal = m.goals[m.goals.length - 1];
    if (c.kind === 'goal' && goal) {
      // Upright the middle of the sheet: the net and the scorer stay in view.
      const at = { y: tall ? height * 0.44 : 168, tall };
      drawGoalBanner(ctx, at, c.age, m.teams[goal.side].team, c.sub);
    } else if (c.kind === 'horn') {
      const at = { y: tall ? height * 0.3 : 206, tall };
      drawHornBanner(ctx, at, c.age, c.title, c.sub);
    } else {
      drawCall(
        ctx,
        c.title,
        c.sub,
        c.age,
        c.accent,
        c.big,
        tall ? { y: height * 0.22, scale: 1.4 } : undefined
      );
    }
  }

  /** The same size on screen whatever the camera is doing, and upright. */
  private drawPopups(ctx: Ctx, zoom: number, turn: number): void {
    const { tall, small } = this.app;
    const calm = getPlayerSettings().reducedMotion;
    for (const p of this.popups) {
      const big = !!p.burst;
      const size = (tall ? 32 : small ? 22 : 18) + (big ? (tall ? 12 : 10) : 0);
      const pop = calm ? 1 : 1 + Math.max(0, 1 - p.age / 0.14) * 0.6;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (POPUP_LIFE - p.age) * 4);
      ctx.translate(p.x, p.y);
      ctx.rotate(turn);
      ctx.scale(pop / zoom, pop / zoom);
      // Over the head of whoever it happened to.
      ctx.translate(0, -(big ? 62 : 46) - (calm ? 0 : p.age * 30));
      ctx.font = displayFont(size, 800);
      if (p.burst) {
        const wide = ctx.measureText(p.text).width;
        starburst(ctx, wide * 0.5 + size * 1.1, size * 1.15, p.burst);
      }
      text(ctx, p.text, 0, 1, { font: displayFont(size, 800), halo: 5 });
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** The closing ring that times the draw. */
  private drawDraw(ctx: Ctx): void {
    const f = this.match.faceoff;
    const left = Math.max(0, f.in);
    const r = 16 + Math.min(1.2, left) * 52;
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK.outline;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = left < 0.14 ? '#ffffff' : INK.you;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(8, 17, 34, 0.6)';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  private drawReplayFrame(ctx: Ctx): void {
    const { tall, height } = this.app;
    const foot = tall ? BOTTOM_BAND : 44;
    ctx.fillStyle = '#04080f';
    ctx.fillRect(0, 0, 800, 6);
    ctx.fillRect(0, height - foot, 800, foot);
    const top = tall ? TOP_BAND + 12 : 84;
    const k = tall ? 1.7 : 1;
    sign(ctx, 14, top, 134 * k, 38 * k, { r: 8 });
    ctx.fillStyle = INK.bad;
    ctx.beginPath();
    ctx.arc(14 + 18 * k, top + 19 * k, 6 * k, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'REPLAY', 14 + 76 * k, top + 20 * k, {
      font: displayFont(20 * k, 800),
    });
    text(
      ctx,
      this.app.touch ? 'Tap to skip' : 'Space to skip',
      400,
      height - foot / 2,
      { font: sansFont(tall ? 32 : 20, 800), color: INK.creamDim }
    );
  }
}
