// The rival's frame, bowled on the other lane of the pair: their ball, their
// line, the same pins and physics as yours. Quick to watch, and it can be
// skipped without changing what happens.

import type { Rival } from '../content/rivals';
import { rivalBowl, type Match } from '../logic/match';
import { ALL_PINS, type Hit } from '../logic/physics';
import { rivalThrow } from '../logic/rival';
import { Deck, SWEEP_TIME } from './deck';

/** How much faster than life their balls roll. */
const PACE = 2.6;
const SWEEP_PACE = 2.2;
/** Seconds they stand with the ball, and that a result stays up. */
const READY = 0.35;
const CALL = 0.55;
const LAST_CALL = 1.1;

export type RivalStep = 'ready' | 'rolling' | 'call' | 'sweep' | 'done';

export interface RivalEvents {
  release(stance: number): void;
  hit(hit: Hit): void;
  /** A ball came to rest. `first` is true for a ball at a full rack. */
  ball(felled: number, first: boolean, cleared: boolean): void;
}

export class RivalTurn {
  readonly deck: Deck;
  step: RivalStep = 'done';
  /** Pins felled by each ball of this turn. */
  balls: number[] = [];
  /** Which frame they are bowling, 0..9. */
  frame = 0;
  /** Where their next ball will leave from. */
  stance = 0;
  private rival: Rival | null = null;
  private time = 0;
  private over = false;
  private rerack = false;

  constructor(private readonly rng: () => number) {
    this.deck = new Deck(rng);
  }

  /** Their lane, freshly oiled for a new match. */
  open(rival: Rival): void {
    this.rival = rival;
    this.deck.oiled(rival.pattern);
    this.deck.setPins(ALL_PINS);
    this.step = 'done';
    this.balls = [];
  }

  begin(match: Match): void {
    this.frame = match.rivalState.frame;
    this.balls = [];
    this.over = false;
    // They move their feet as their lane breaks down; a fresh coat stands in
    // for that, so their favourite line stays true all night.
    if (this.rival) this.deck.oiled(this.rival.pattern);
    this.deck.setPins(ALL_PINS);
    this.enter('ready');
  }

  private standing(): number[] {
    return this.deck.pins.filter(p => p.status === 'standing').map(p => p.number);
  }

  private enter(step: RivalStep): void {
    this.step = step;
    this.time = 0;
    // A middling swing gives the spot they will stand on, without drawing luck.
    if (step === 'ready' && this.rival) this.stance = rivalThrow(this.rival.bowler, this.standing(), () => 0.5).stance;
  }

  update(dt: number, match: Match, events?: RivalEvents): void {
    this.time += dt;
    this.deck.updateSweep(dt * SWEEP_PACE);
    if (this.step === 'ready') {
      if (this.time >= READY) this.release(events);
    } else if (this.step === 'rolling') {
      this.roll(dt * PACE, match, events);
    } else if (this.step === 'call') {
      if (this.time < (this.over ? LAST_CALL : CALL)) return;
      if (this.over) {
        this.enter('done');
      } else {
        this.deck.startSweep(this.rerack ? ALL_PINS : null);
        this.enter('sweep');
      }
    } else if (this.step === 'sweep') {
      if (this.deck.sweep < 0 && this.time > SWEEP_TIME / SWEEP_PACE) this.enter('ready');
    }
  }

  private release(events?: RivalEvents): void {
    if (!this.rival) return;
    const t = rivalThrow(this.rival.bowler, this.standing(), this.rng);
    this.deck.throwBall(t, this.rival.bowler.ball);
    this.enter('rolling');
    events?.release(t.stance);
  }

  private roll(dt: number, match: Match, events?: RivalEvents): void {
    const hits: Hit[] = [];
    const result = this.deck.update(dt, hits);
    if (events) for (const hit of hits) events.hit(hit);
    if (!result) return;
    const first = match.rivalState.standing === 10 && match.rivalState.fresh;
    const outcome = rivalBowl(match, result.standing.length);
    const felled = match.rivalRolls[match.rivalRolls.length - 1];
    this.balls.push(felled);
    this.over = outcome.frameOver;
    this.rerack = outcome.rerack && !outcome.gameOver;
    this.enter('call');
    events?.ball(felled, first, result.standing.length === 0);
  }

  /** Bowls the rest of the frame at once, in silence. */
  finish(match: Match): void {
    for (let i = 0; i < 40 && this.step !== 'done'; i++) this.update(4, match);
  }
}
