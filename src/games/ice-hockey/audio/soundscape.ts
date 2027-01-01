// Turns what happens on the ice into sound, placed left and right.

import type { AudioManager } from '@/services/AudioManager';
import { CX } from '../sim/rink';
import type { Match, MatchEvent } from '../sim/types';
import { SFX, type SfxId } from './sfx';

export class Soundscape {
  private bed = 0;
  private strides = 0;
  /** Silent for the title screen's demonstration match. */
  muted = false;

  constructor(
    private readonly audio: AudioManager | undefined,
    private readonly rng: () => number = Math.random
  ) {}

  play(id: SfxId, volume = 1, x?: number, rate = 1): void {
    if (this.muted) return;
    this.audio?.playSfx?.(SFX[id], {
      volume,
      rate: rate * (0.95 + this.rng() * 0.1),
      pan: x === undefined ? 0 : Math.max(-0.7, Math.min(0.7, (x - CX) / CX)),
    });
  }

  event(e: MatchEvent, m: Match): void {
    switch (e.type) {
      case 'pass':
        this.play('pass', 0.7, e.x);
        break;
      case 'shot':
        this.play(
          e.power > 0.75 ? 'slapshot' : 'shot',
          0.55 + e.power * 0.45,
          e.x
        );
        break;
      case 'pickup':
        this.play('stick', 0.55, e.x);
        break;
      case 'board':
        this.play('boards', Math.min(1, e.speed / 420), e.x);
        break;
      case 'post':
        this.play('post', 0.9, e.x);
        this.play('groan', 0.7);
        break;
      case 'save':
        this.play(e.held ? 'glove' : 'pad', e.held ? 0.9 : 1, e.x);
        this.play('cheer', 0.55);
        break;
      case 'block':
      case 'tip':
        this.play('pad', 0.61, e.x, 1.25);
        break;
      case 'check':
        this.play('hit', 0.55 + e.power * 0.45, e.x);
        break;
      case 'poke':
        this.play('stick', e.won ? 0.9 : 0.6, e.x, e.won ? 1.2 : 0.9);
        break;
      case 'spray':
        this.play('stop', 0.55, e.x);
        break;
      case 'whistle':
        this.play('whistle', 0.75);
        break;
      case 'drop':
        this.play('drop', 0.7);
        break;
      case 'faceoff':
        this.play('tick', 0.55, e.x);
        break;
      case 'goal':
        this.play('horn', e.goal.side === 0 || !m.config.human ? 1 : 0.6);
        this.play(e.goal.side === 0 ? 'roar' : 'groan', 1);
        break;
      case 'periodEnd':
      case 'end':
        this.play('buzzer', 0.8);
        break;
      case 'penalty':
      case 'change':
        break;
    }
  }

  /** The crowd's murmur and your skater's blades. `buzz` runs 0 to 1. */
  update(dt: number, m: Match, buzz: number): void {
    this.bed -= dt;
    if (this.bed <= 0) {
      this.bed = 0.75;
      this.play('murmur', 0.3 + buzz * 0.55, m.puck.x, 0.9 + buzz * 0.3);
      if (buzz > 0.62) this.play('cheer', (buzz - 0.5) * 0.8, m.puck.x);
    }
    if (m.phase !== 'play') return;
    const s = m.skaters[m.controlled] ?? m.skaters[0];
    const speed = Math.hypot(s.vx, s.vy);
    this.strides -= dt * (speed / 62);
    if (this.strides <= 0 && speed > 45 && s.braking <= 0) {
      this.strides = 1;
      this.play(
        'stride',
        0.25 + Math.min(1, speed / 240) * 0.6,
        s.x,
        0.8 + speed / 600
      );
    }
  }
}
