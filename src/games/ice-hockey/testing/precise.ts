// A frame-perfect scripted player: carries into the slot, winds up for a third
// of a second, shoots away from the keeper, and pokes at everything. No person
// plays this well, which is the point: it finds what skill can get away with.

import { idleCommand, type Command, type Match } from '../sim/types';

export class PreciseBot {
  private tick = 0;
  private charge = 0;

  play(m: Match): Command {
    const c = idleCommand();
    const t = ++this.tick;
    const me = m.skaters[m.controlled];
    const p = m.puck;
    if (!me) return c;
    const go = (x: number, y: number) => {
      if (x - me.x > 12) c.mx = 1;
      if (me.x - x > 12) c.mx = -1;
      if (y - me.y > 12) c.my = 1;
      if (me.y - y > 12) c.my = -1;
    };
    if (m.phase === 'faceoff') {
      if (m.faceoff.in < 0.08 && t % 2) c.passPressed = true;
      return c;
    }
    if (m.phase !== 'play') return c;

    if (p.owner === me.id) {
      const goalie = m.goalies[1];
      if (me.x > 480 && Math.abs(me.y - 212) < 140) {
        this.charge++;
        if (this.charge < 20) c.shootHeld = true;
        if (this.charge === 1) c.shootPressed = true;
        c.my = goalie.y > 212 ? -1 : 1;
        c.mx = 1;
        if (this.charge > 28) this.charge = 0;
      } else {
        const near = m.skaters.some(
          o =>
            o.side === 1 &&
            o.active &&
            o.x > me.x &&
            Math.hypot(o.x - me.x, o.y - me.y) < 50
        );
        go(600, 212 + Math.sin(t / 45) * 80);
        if (near && t % 30 === 0) c.passPressed = true;
      }
      return c;
    }

    this.charge = 0;
    const owner = p.owner >= 0 ? m.skaters[p.owner] : null;
    if (p.passTo === me.id && me.x > 520) c.shootPressed = c.shootHeld = true;
    const tx = owner ? owner.x - 16 : p.x + p.vx * 0.2;
    const ty = owner ? owner.y : p.y + p.vy * 0.2;
    go(tx, ty);
    if (Math.hypot(tx - me.x, ty - me.y) > 80 && me.stamina > 35) {
      c.sprint = true;
    }
    if (owner && owner.side === 1) {
      const d = Math.hypot(owner.x - me.x, owner.y - me.y);
      if (d < 36 && t % 14 === 0) {
        if (t % 56 === 0) c.shootPressed = true;
        else c.pokePressed = true;
      }
    }
    return c;
  }
}
