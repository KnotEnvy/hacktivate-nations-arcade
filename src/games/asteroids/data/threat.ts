// How hard a sector is. Every number that rises (or falls) as a run goes on is
// here, so the whole curve can be read and tuned in one place.
import { loopOf, type WaveKind } from './waves';

/** Something a later lap adds on top of a sector's own hazard. */
export type Extra = 'mines' | 'saucers' | 'meteors' | 'well';

export interface Threat {
  lap: number;
  rockPace: number;
  /** Added to a rock's base hit points; the opening sectors take one off. */
  rockHp: number;
  /** Shares of new rocks that are elite. */
  volatile: number;
  hunting: number;
  /** Visiting saucers: how many at once, when the first comes, then how often. */
  saucerRoom: number;
  saucerFirst: number;
  saucerGap: number;
  /** A hunter's aiming error in radians, and shots per volley. */
  aimError: number;
  burst: number;
  /** Multiplies every saucer's time between volleys. */
  reload: number;
  foeSpeed: number;
  /** Pull at the centre of a gravity well. */
  wellPull: number;
  warpCooldown: number;
  /** Deflector recharge at its first and second level. */
  deflector: [number, number];
  shieldSeconds: number;
  /** The sector is announced with nothing on screen for this long. */
  briefing: number;
  clearBeat: number;
  /** Invulnerability on a new ship. */
  safety: number;
  /** How long a ship may loiter before something comes for it. */
  campLimit: number;
}

const SURGE_FROM = 45;
/** Rock speed while the pilot is still learning the inertia. */
const OPENING_PACE = [0.56, 0.64, 0.72];

export function threatFor(wave: number): Threat {
  const lap = loopOf(wave);
  const opening = wave <= OPENING_PACE.length;
  // from here on nothing levels off: no pilot outlasts it
  const surge = Math.max(0, wave - SURGE_FROM) / 10;
  return {
    lap,
    rockPace: opening
      ? OPENING_PACE[wave - 1]
      : Math.min(4.2, Math.min(3.2, 2.3 + (wave - 4) * 0.037) + surge * 0.12),
    rockHp: opening ? -1 : Math.floor(lap / 2),
    volatile: [0, 0.3, 0.45][lap] ?? 0.55,
    hunting: [0, 0.25, 0.4][lap] ?? 0.5,
    saucerRoom:
      wave < 4
        ? 0
        : Math.min(1 + Math.ceil(lap * 1.5), 6) + Math.floor(surge / 2),
    saucerFirst: Math.max(1.2, 5 - lap * 2),
    saucerGap: Math.max(1.8, 10 - lap * 3.5),
    aimError: [0.2, 0.07, 0.02][lap] ?? 0,
    burst: Math.min(6, Math.min(3, 1 + lap) + Math.floor(surge / 2)),
    reload: Math.max(0.25, Math.max(0.4, 1 - lap * 0.2) - surge * 0.03),
    foeSpeed: Math.min(
      800,
      200 + Math.min(wave, 60) * 6.6 + Math.max(0, lap - 1) * 25 + surge * 45
    ),
    wellPull: Math.min(
      290,
      Math.min(250, 150 + lap * 35) + Math.max(0, lap - 1) * 15
    ),
    warpCooldown: 5 + lap * 2,
    deflector: [36 + lap * 14, 26 + lap * 14],
    shieldSeconds: Math.max(2.5, 7 - lap * 1.5),
    briefing: wave === 1 ? 4.5 : lap ? 1 : 1.4,
    clearBeat: Math.max(0.6, 1.5 - lap * 0.35),
    safety: opening ? 4 : Math.max(1.8, 3 - lap * 0.3),
    campLimit: Math.max(4, 9 - lap * 1.5),
  };
}

const MIXES: Record<WaveKind, [Extra, Extra]> = {
  field: ['mines', 'saucers'],
  shower: ['saucers', 'mines'],
  patrol: ['mines', 'meteors'],
  monolith: ['saucers', 'meteors'],
  crystal: ['well', 'saucers'],
  mines: ['meteors', 'saucers'],
  well: ['saucers', 'mines'],
  swarm: ['mines', 'saucers'],
  mothership: ['meteors', 'mines'],
};

/** The first lap is pure; the second mixes in one hazard, later ones two. */
export const mixFor = (kind: WaveKind, lap: number): Extra[] =>
  MIXES[kind].slice(0, Math.min(lap, 2));
