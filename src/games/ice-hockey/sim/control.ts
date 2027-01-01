// Which skater the person drives, and what their buttons do.
//
// Control follows the puck: your carrier, then the man your pass is meant for.
// Without it, it only moves when a team-mate is clearly better placed, never
// while you are on top of the puck and not straight after you chose.

import { chargePower, pass, shoot, startCheck, startPoke } from './actions';
import { interceptTime } from './ai';
import { attackDir, dist, ownGoalX } from './rink';
import type { Command, Match, Skater } from './types';

/** The longest a shot can be held before it goes by itself. */
const MAX_HOLD = 1.5;
/** A release this soon after taking a pass still counts as a one-timer. */
const ONE_TIMER_WINDOW = 0.2;

export function setControl(m: Match, id: number): void {
  if (m.controlled === id) return;
  const old = m.skaters[m.controlled];
  if (old) old.charge = -1;
  m.controlled = id;
  m.sinceSwitch = 0;
}

/** Lower is better placed to get the puck back. */
export function defendScore(m: Match, s: Skater): number {
  let score = interceptTime(m, s);
  const owner = m.puck.owner >= 0 ? m.skaters[m.puck.owner] : null;
  if (owner && owner.side !== s.side) {
    // Someone between the carrier and our net is worth more than a chaser.
    const behind = (s.x - owner.x) * attackDir(s.side) > 10;
    if (behind) score += 0.45;
    const goal = ownGoalX(s.side);
    if (Math.abs(s.x - goal) < Math.abs(owner.x - goal)) score -= 0.1;
  }
  return score;
}

const candidates = (m: Match): Skater[] =>
  m.skaters
    .filter(s => s.side === 0 && s.active)
    .sort((a, b) => defendScore(m, a) - defendScore(m, b));

export function autoSwitch(m: Match): void {
  if (m.controlled < 0) return;
  const { puck } = m;
  const current = m.skaters[m.controlled];
  if (puck.owner >= 0 && m.skaters[puck.owner].side === 0) {
    setControl(m, puck.owner);
    return;
  }
  if (puck.passTo >= 0 && m.skaters[puck.passTo].side === 0) {
    setControl(m, puck.passTo);
    return;
  }
  const best = candidates(m)[0];
  if (!best) return;
  if (!current.active) {
    setControl(m, best.id);
    return;
  }
  if (best === current || m.sinceManual < 1.6 || m.sinceSwitch < 0.6) return;
  if (current.stun <= 0.3) {
    if (current.checking > 0 || current.poking > 0) return;
    if (dist(current.x, current.y, puck.x, puck.y) < 72) return;
    if (defendScore(m, current) < defendScore(m, best) + 0.4) return;
  }
  setControl(m, best.id);
}

export function manualSwitch(m: Match): void {
  const next = candidates(m).find(s => s.id !== m.controlled);
  if (!next) return;
  setControl(m, next.id);
  m.sinceManual = 0;
}

/** A pass or a loose puck of ours that is about to reach this skater. */
export function puckArriving(m: Match, s: Skater): boolean {
  const { puck } = m;
  if (puck.owner >= 0 || puck.keeper >= 0) return false;
  if (puck.passTo === s.id) return true;
  if (puck.lastSide !== s.side) return dist(s.x, s.y, puck.x, puck.y) < 34;
  return interceptTime(m, s) <= 0.4;
}

export function driveHuman(m: Match, s: Skater, cmd: Command): void {
  const carrying = m.puck.owner === s.id;
  if (carrying) {
    if (cmd.passPressed) {
      s.charge = -1;
      pass(m, s, cmd.mx, cmd.my);
      return;
    }
    if (cmd.pokePressed && s.deking <= -0.3) s.deking = 0.34;
    if (cmd.shootPressed && s.charge < 0) s.charge = 0;
    if (s.charge >= 0 && (!cmd.shootHeld || s.charge >= MAX_HOLD)) {
      const snap = m.sincePassCatch <= ONE_TIMER_WINDOW + s.charge;
      shoot(
        m,
        s,
        snap
          ? Math.max(0.85, chargePower(m, s, s.charge))
          : chargePower(m, s, s.charge),
        cmd.mx,
        cmd.my,
        snap && s.charge < ONE_TIMER_WINDOW
      );
    }
    return;
  }

  s.charge = -1;
  if (cmd.shootPressed) {
    if (puckArriving(m, s)) m.oneTimerBuffer = 0.55;
    else startCheck(s, cmd);
  }
  // Holding the button through the pass keeps the one-timer armed.
  if (cmd.shootHeld && m.oneTimerBuffer > 0) {
    m.oneTimerBuffer = Math.max(m.oneTimerBuffer, 0.2);
  }
  if (cmd.pokePressed) startPoke(s, cmd);
  if (cmd.passPressed) manualSwitch(m);
}
