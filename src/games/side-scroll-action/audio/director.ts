// Maps simulation events to sounds: pitch wobble on repeats, stereo placement
// and a floor on how often any one sound may restart.

import type { LoopOptions, LoopRecipe } from '@/services/sfxLoop';
import type { SfxOptions, SfxRecipe } from '@/services/sfxSynth';
import { createRng } from '@/games/shared/fx/juice';
import { VIEW_W } from '../core/constants';
import type { Player, SimEvent, WeaponId } from '../sim/types';
import { GLIDE, SFX, type SfxName } from './sfx';

export type PlaySfx = (recipe: SfxRecipe, options: SfxOptions) => void;
export type PlayLoop = (recipe: LoopRecipe, options: LoopOptions) => void;

const GAPS: Partial<Record<SfxName, number>> = {
  hit: 0.045,
  clank: 0.07,
  splinter: 0.07,
  enemyShot: 0.05,
  explode: 0.07,
  telegraph: 0.14,
  scrap: 0.06,
  slam: 0.08,
};

/** What a round that does no harm has hit; armour when nothing is said. */
const CLANKS: Record<string, SfxName | undefined> = { break: 'break', disc: 'bounce', spark: 'splinter' };

const WEAPON_VOLUME: Record<WeaponId, number> = { rivet: 0.5, scatter: 0.85, arc: 0.65, lance: 0.9, disc: 0.75 };

export class SoundDirector {
  private readonly rng = createRng(7);
  private readonly last = new Map<SfxName, number>();
  private clock = 0;
  private strides = 0;

  constructor(
    private readonly play: PlaySfx,
    private readonly loop?: PlayLoop
  ) {}

  tick(dt: number): void {
    this.clock += dt;
  }

  reset(): void {
    this.last.clear();
  }

  sound(name: SfxName, volume = 0.8, pan = 0, wobble = 0.06): void {
    const gap = GAPS[name];
    if (gap !== undefined) {
      if (this.clock - (this.last.get(name) ?? -1) < gap) return;
      this.last.set(name, this.clock);
    }
    this.play(SFX[name], { volume, pan, rate: 1 + (this.rng() - 0.5) * 2 * wobble });
  }

  private pan(x: number, camX: number): number {
    return Math.max(-0.8, Math.min(0.8, ((x - camX) / VIEW_W - 0.5) * 1.5));
  }

  /** What the runner's own body sounds like: boots, and steam while gliding. */
  body(p: Player, camX: number): void {
    if (p.dead) return;
    const strides = Math.floor(p.runPhase);
    if (strides !== this.strides && p.onGround) {
      this.sound('step', 0.44, this.pan(p.x, camX), 0.09);
    }
    this.strides = strides;
    if (p.hovering) this.loop?.(GLIDE, { volume: 0.44, pan: this.pan(p.x, camX) });
  }

  handle(e: SimEvent, camX: number): void {
    const pan = this.pan(e.x, camX);
    switch (e.type) {
      case 'shot':
        this.sound(e.tag as WeaponId, WEAPON_VOLUME[e.tag as WeaponId], pan, 0.1);
        break;
      case 'enemyShot':
        this.sound('enemyShot', 0.55, pan, 0.1);
        break;
      case 'hit':
        this.sound('hit', 0.62, pan, 0.14);
        break;
      case 'clank':
        this.sound(CLANKS[e.tag ?? ''] ?? 'clank', 0.7, pan, 0.08);
        break;
      case 'kill':
        this.sound('kill', 0.85, pan, 0.1);
        break;
      case 'explode':
        this.sound('explode', e.value > 0 ? 0.9 : 0.65, pan, 0.12);
        break;
      case 'hurt':
        this.sound('hurt', 1, pan, 0.03);
        break;
      case 'death':
        this.sound('death', 1, pan, 0);
        break;
      case 'jump':
        this.sound('jump', 0.65, pan);
        break;
      case 'airjump':
        this.sound('airjump', 0.55, pan);
        break;
      case 'land':
        if (e.value > 320) this.sound('land', Math.min(0.8, e.value / 900), pan, 0.1);
        break;
      case 'dash':
        this.sound('dash', 0.7, pan);
        break;
      case 'melee':
        this.sound('melee', 0.75, pan, 0.1);
        break;
      case 'reflect':
        this.sound('reflect', 0.9, pan, 0.04);
        break;
      case 'overheat':
        this.sound('overheat', 0.9, pan, 0);
        break;
      case 'vented':
        this.sound('vented', 0.6, pan);
        break;
      case 'swap':
        this.sound('swap', 0.6, pan);
        break;
      case 'pickup':
        this.sound(e.tag === 'health' ? 'health' : e.tag === 'weapon' ? 'weapon' : e.tag === 'tag' ? 'tag' : 'scrap', 0.75, pan, 0.03);
        break;
      case 'respawn':
        this.sound('respawn', 0.7, pan, 0);
        break;
      case 'checkpoint':
        this.sound('checkpoint', 0.8, pan, 0);
        break;
      case 'telegraph':
        this.sound(e.tag === 'horn' ? 'whistle' : 'telegraph', e.tag === 'horn' ? 0.7 : 0.55, pan, 0.02);
        break;
      case 'warning':
        this.sound('warning', 0.8, pan, 0);
        break;
      case 'bossStart':
        this.sound('whistle', 0.9, 0, 0);
        this.sound('bossPhase', 0.6, 0, 0);
        break;
      case 'bossPhase':
        this.sound('bossPhase', 0.9, 0, 0.03);
        break;
      case 'bossDown':
        this.sound('bossDown', 1, 0, 0);
        break;
      case 'clear':
        this.sound('clear', 0.9, 0, 0);
        break;
      case 'slam':
        this.sound('slam', e.tag === 'hop' ? 0.45 : 0.75, pan, 0.08);
        break;
      case 'crumble':
        this.sound('crumble', 0.6, pan, 0.1);
        break;
      default:
        break;
    }
  }
}
