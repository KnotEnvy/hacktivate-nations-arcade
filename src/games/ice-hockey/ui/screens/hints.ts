// Teach by doing: one line about the thing in front of you, gone once you have
// done it a few times.

import type { HintId, Profile } from '../../season/save';
import { inShootingZone } from '../../sim/actions';
import { dist, targetGoalX, CY } from '../../sim/rink';
import type { Match } from '../../sim/types';

const ENOUGH: Record<HintId, number> = {
  move: 1,
  pass: 2,
  shoot: 2,
  defend: 3,
  onetimer: 1,
  faceoff: 2,
  sprint: 1,
};

const KEYS: Record<HintId, string> = {
  move: 'Skate with the arrows or WASD',
  faceoff: 'Press X as the ring closes to win the draw',
  pass: 'X passes to the marked man',
  shoot: 'Hold SPACE to wind up, let go to shoot',
  defend: 'Z pokes the puck free. SPACE hits',
  onetimer: 'Hold SPACE now for a one-timer',
  sprint: 'Hold C to sprint. The ring is your legs',
};

const TOUCH: Record<HintId, string> = {
  move: 'Drag the stick to skate',
  faceoff: 'Tap Pass as the ring closes to win the draw',
  pass: 'Pass goes to the marked man',
  shoot: 'Hold Shoot to wind up, let go to fire',
  defend: 'Poke frees the puck. Shoot hits',
  onetimer: 'Hold Shoot now for a one-timer',
  sprint: 'Hold Sprint. The ring is your legs',
};

export const learned = (p: Profile, id: HintId): boolean =>
  (p.hints[id] ?? 0) >= ENOUGH[id];

export function learn(p: Profile, id: HintId): void {
  p.hints[id] = Math.min(99, (p.hints[id] ?? 0) + 1);
}

function wanted(m: Match): HintId | null {
  if (m.controlled < 0) return null;
  const s = m.skaters[m.controlled];
  if (m.phase === 'faceoff') return 'faceoff';
  if (m.phase !== 'play') return null;
  const { puck } = m;
  if (puck.passTo === s.id) return 'onetimer';
  if (puck.owner === s.id) {
    const near = Math.hypot(targetGoalX(0) - s.x, CY - s.y) < 230;
    return near && inShootingZone(s) ? 'shoot' : 'pass';
  }
  if (puck.owner >= 0 && m.skaters[puck.owner].side === 1) {
    return dist(s.x, s.y, puck.x, puck.y) < 90 ? 'defend' : 'sprint';
  }
  return puck.owner < 0 ? 'move' : null;
}

export function hintFor(m: Match, p: Profile, touch: boolean): string | null {
  const id = wanted(m);
  if (!id || learned(p, id)) return null;
  return (touch ? TOUCH : KEYS)[id];
}
