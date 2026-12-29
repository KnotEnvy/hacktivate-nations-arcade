// What happens during a bout beyond the blows themselves: gates opening,
// champions changing phase, tag partners raging, the crowd's demands, the
// relic, and a trial's count. Run it straight after stepWorld, while that
// step's events are still on the world.

import { BOSSES } from '../content/bosses';
import { trialById, type Trial } from '../content/trials';
import { alive, setState } from './fighter';
import { gainFavour, setFavour, award } from './favour';
import {
  boutLost,
  boutWon,
  enterGate,
  reinforce,
  spawnRival,
  standing,
  type BoutPlan,
  type Run,
} from './run';
import type { DemandId, Fighter, SimEvent, World } from './types';

export interface Director {
  plan: BoutPlan;
  run: Run;
  finalCalled: boolean;
  demandClock: number;
  relicClock: number;
  /** Rivals in the bout, counting those still behind the gates. */
  total: number;
  trial: TrialState | null;
}

export interface TrialState {
  spec: Trial;
  have: number;
  done: boolean;
  /** Seconds until the next drill partner walks in. */
  gate: number;
  turn: number;
  hits: number;
  tempo: number;
  /** A parry is waiting to be answered. */
  owed: boolean;
  burst: Map<number, Set<number>>;
}

export const DEMANDS: Record<DemandId, { text: string; need: number }> = {
  parry: { text: 'PARRY ONE', need: 1 },
  heavy: { text: 'THREE HEAVIES', need: 3 },
  perfect: { text: 'DODGE LATE', need: 1 },
  taunt: { text: 'SHOW OFF', need: 1 },
  slam: { text: 'WALL OR TRAP', need: 1 },
};
const DEMAND_IDS = Object.keys(DEMANDS) as DemandId[];
const DEMAND_TIME = 22;
const GATE_CALLS = ['SECOND GATE', 'LAST GATE'];

export function newDirector(run: Run, plan: BoutPlan): Director {
  const spec = run.trial ? trialById(run.trial) : undefined;
  return {
    plan,
    run,
    finalCalled: false,
    demandClock: 9,
    relicClock: 7,
    total:
      plan.rivals.length +
      plan.reserve.length +
      plan.waves.reduce((n, wave) => n + wave.rivals.length, 0),
    trial: spec
      ? {
          spec,
          have: 0,
          done: false,
          gate: 0,
          turn: 0,
          hits: 0,
          tempo: 0,
          owed: false,
          burst: new Map(),
        }
      : null,
  };
}

const banner = (
  w: World,
  text: string,
  tone: Extract<SimEvent, { t: 'banner' }>['tone'] = 'cream'
): void => {
  w.events.push({ t: 'banner', text, tone });
};

/** A gourd thrown from the stands: mends a share of the player's health. */
function mend(w: World, share: number): void {
  const me = w.fighters.find(f => f.isPlayer);
  if (!me || !alive(me) || me.hp >= me.maxHp) return;
  me.hp = Math.min(me.maxHp, me.hp + me.maxHp * share);
  w.events.push({ t: 'gift', x: me.x, y: me.y, kind: 'gourd', taken: true });
}

function openGates(d: Director, w: World): void {
  const next = d.plan.waves[0];
  if (!next || standing(w) > next.when) return;
  d.plan.waves.shift();
  for (const rival of next.rivals) enterGate(w, rival);
  banner(w, GATE_CALLS[d.plan.waves.length ? 0 : 1], 'cream');
  mend(w, 0.14);
}

/** The bout narrows: when only a couple are left the sand closes in. */
function finalThree(d: Director, w: World): void {
  if (d.finalCalled || d.total < 4 || d.plan.champion || d.trial) return;
  if (d.plan.waves.length || d.plan.reserve.length || standing(w) !== 2) return;
  d.finalCalled = true;
  w.ringDelay = Math.min(w.ringDelay, w.time + 1.5);
  banner(w, 'FINAL THREE', 'rose');
}

function raiseImages(w: World, boss: Fighter): void {
  const have = w.fighters.filter(f => f.image && alive(f)).length;
  for (let i = have; i < 2; i++) {
    const a = w.rng() * Math.PI * 2;
    const f = spawnRival(
      w,
      {
        entrant: {
          name: boss.name,
          kind: boss.kind,
          persona: 'opportunist',
          variant: 5,
        },
        hpScale: 1,
      },
      boss.x + Math.cos(a) * 110,
      boss.y + Math.sin(a) * 110
    );
    f.boss = boss.boss;
    f.image = true;
    f.scale = boss.scale;
    f.radius = boss.radius;
    f.maxHp = f.hp = 1;
    f.power = 0.4;
    f.team = 9;
    boss.team = 9;
  }
}

function champions(w: World): void {
  for (const boss of w.fighters) {
    if (!boss.boss || boss.image) continue;
    if (!alive(boss)) {
      for (const f of w.fighters) {
        if (f.image && alive(f)) setState(f, 'ko');
      }
      continue;
    }
    const share = boss.hp / boss.maxHp;
    const phase = share > 0.66 ? 0 : share > 0.33 ? 1 : 2;
    if (phase <= boss.phase) continue;
    boss.phase = phase;
    boss.beat = 0;
    setState(boss, 'free');
    boss.invuln = 1.2;
    boss.poise = boss.stats.poise;
    if (boss.ai) boss.ai.moodTime = 1.5;
    // The roar clears a space, so the change can be seen.
    for (const f of w.fighters) {
      if (f === boss || !alive(f)) continue;
      const dx = f.x - boss.x;
      const dy = f.y - boss.y;
      const gap = Math.hypot(dx, dy) || 1;
      if (gap > 180) continue;
      f.kx += (dx / gap) * 520;
      f.ky += (dy / gap) * 520;
    }
    const spec = BOSSES[boss.boss];
    w.events.push({ t: 'phase', x: boss.x, y: boss.y, id: boss.id });
    w.events.push({ t: 'strike', x: boss.x, y: boss.y, r: 150, player: false });
    banner(w, spec.phases[phase].call, 'red');
    mend(w, 0.2);
    if (spec.mirrors) raiseImages(w, boss);
  }
}

function partners(w: World, events: SimEvent[]): void {
  for (const e of events) {
    if (e.t !== 'ko') continue;
    const fallen = w.fighters.find(f => f.id === e.id);
    if (!fallen?.team || fallen.image || fallen.boss) continue;
    for (const f of w.fighters) {
      if (f.team !== fallen.team || !alive(f) || f.enraged) continue;
      f.enraged = true;
      f.power *= 1.2;
      f.stats = { ...f.stats, speed: f.stats.speed * 1.15 };
      f.tell *= 0.85;
      if (f.ai) {
        f.ai.emote = 'angry';
        f.ai.emoteTime = 2;
      }
      banner(w, `${f.name.toUpperCase()} RAGES`, 'red');
    }
  }
}

/** What the player did this step, as far as the stands and drills care. */
function deeds(w: World, events: SimEvent[]) {
  const me = w.fighters.find(f => f.isPlayer)!;
  const out = {
    parry: 0,
    heavy: 0,
    perfect: 0,
    taunt: 0,
    wall: 0,
    trap: 0,
    riposte: 0,
    back: 0,
    sweet: 0,
    broke: 0,
    hurt: 0,
    champion: 0,
  };
  for (const e of events) {
    if (e.t === 'parry' && e.by === me.id) out.parry += 1;
    else if (e.t === 'perfect' && e.player) out.perfect += 1;
    else if (e.t === 'taunt' && e.player) out.taunt += 1;
    else if (e.t === 'break' && e.id !== me.id && e.player) out.broke += 1;
    else if (e.t === 'trapped') out.trap += 1;
    else if (e.t === 'wall') {
      const f = w.fighters.find(o => o.id === e.id);
      if (f && !f.isPlayer && f.lastHitBy === me.id) out.wall += 1;
    } else if (e.t === 'ko') {
      const f = w.fighters.find(o => o.id === e.id);
      if (f?.boss && !f.image) out.champion += 1;
      if (e.byPlayer && (e.cause === 'hazard' || e.cause === 'wall')) {
        out.trap += 1;
      }
    } else if (e.t === 'hit') {
      if (e.to === me.id) out.hurt += 1;
      if (e.by !== me.id) continue;
      if (e.heavy && !e.script) out.heavy += 1;
      if (e.riposte) out.riposte += 1;
      if (e.back && !e.script) out.back += 1;
      if (e.sweet) out.sweet += 1;
    }
  }
  return out;
}

function demands(d: Director, w: World, events: SimEvent[], dt: number): void {
  if (d.plan.twist !== 'demand') return;
  const demand = w.demand;
  if (!demand) {
    d.demandClock -= dt;
    if (d.demandClock > 0) return;
    const id = DEMAND_IDS[Math.floor(w.rng() * DEMAND_IDS.length)];
    w.demand = { id, have: 0, need: DEMANDS[id].need, left: DEMAND_TIME };
    banner(w, `THE CROWD WANTS: ${DEMANDS[id].text}`, 'teal');
    return;
  }
  const did = deeds(w, events);
  demand.have += demand.id === 'slam' ? did.wall + did.trap : did[demand.id];
  demand.left -= dt;
  const me = w.fighters.find(f => f.isPlayer)!;
  if (demand.have >= demand.need) {
    banner(w, 'THE CROWD PAYS', 'teal');
    gainFavour(w, 30);
    award(w, 500);
    mend(w, 0.18);
    me.sig = 100;
  } else if (demand.left <= 0) {
    banner(w, 'THE CROWD BOOS', 'red');
    setFavour(w, w.favour - 15);
  } else return;
  w.demand = null;
  d.demandClock = 12;
}

function relic(d: Director, w: World, dt: number): void {
  if (d.plan.twist !== 'relic') return;
  const prize = w.relic;
  if (!prize) {
    d.relicClock -= dt;
    if (d.relicClock > 0) return;
    const a = w.rng() * Math.PI * 2;
    const r = 60 + w.rng() * 60;
    w.relic = { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 52, hold: 0 };
    banner(w, 'A RELIC! HOLD ITS CIRCLE', 'teal');
    return;
  }
  const inside = (f: Fighter) =>
    alive(f) && Math.hypot(f.x - prize.x, f.y - prize.y) < prize.r;
  const me = w.fighters.find(f => f.isPlayer)!;
  const mine = inside(me);
  const theirs = w.fighters.filter(f => !f.isPlayer && inside(f));
  if (mine && !theirs.length) prize.hold += dt / 2.2;
  else if (!mine && theirs.length) prize.hold -= dt / 3.5;
  else if (!mine) prize.hold -= Math.sign(prize.hold) * Math.min(dt / 6, 1);
  if (prize.hold >= 1) {
    me.empowered = 12;
    me.sig = 100;
    mend(w, 0.16);
    gainFavour(w, 20);
    award(w, 400);
    banner(w, 'RELIC TAKEN: POWER', 'teal');
  } else if (prize.hold <= -1) {
    for (const f of theirs) {
      f.empowered = 12;
      f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.25);
    }
    banner(w, 'THEY HOLD THE RELIC', 'red');
  } else return;
  w.relic = null;
  d.relicClock = 16;
}

function drill(d: Director, w: World, events: SimEvent[], dt: number): void {
  const t = d.trial;
  if (!t || t.done) return;
  const me = w.fighters.find(f => f.isPlayer)!;
  if (!alive(me)) return;
  const did = deeds(w, events);
  switch (t.spec.goal) {
    case 'parry':
      t.have += did.parry;
      break;
    case 'riposte':
      if (did.parry) t.owed = true;
      if (t.owed && did.riposte) {
        t.owed = false;
        t.have += 1;
      }
      break;
    case 'break':
      t.have += did.broke;
      break;
    case 'wall':
      t.have += did.wall;
      break;
    case 'perfect':
      t.have += did.perfect;
      break;
    case 'back':
      t.have += did.back;
      break;
    case 'sweet':
      t.have += did.sweet;
      break;
    case 'trap':
      t.have += did.trap;
      break;
    case 'champion':
      t.have += did.champion;
      break;
    case 'hold':
      t.hits += did.hurt;
      if (t.hits >= 3) {
        t.hits = 0;
        t.have = 0;
        banner(w, 'THREE HITS: AGAIN', 'red');
      }
      t.have += dt;
      break;
    case 'tempo':
      if (me.tempo >= 5 && t.tempo < 5) t.have += 1;
      t.tempo = me.tempo;
      break;
    case 'burst':
      for (const e of events) {
        if (e.t !== 'hit' || e.by !== me.id || !e.script) continue;
        const seen = t.burst.get(e.swing) ?? new Set<number>();
        t.burst.set(e.swing, seen.add(e.to));
        t.have = Math.max(t.have, seen.size);
      }
      // Meter for the next attempt comes quickly.
      me.sig = Math.min(100, me.sig + dt * 18);
      break;
  }
  if (t.have >= t.spec.need) {
    t.done = true;
    banner(w, 'TRIAL PASSED', 'teal');
    return;
  }
  // Partners are mended or replaced for as long as the lesson needs them.
  if (t.spec.champion) return;
  for (const f of w.fighters) {
    if (!f.isPlayer && alive(f) && f.hp < f.maxHp * 0.3) {
      if (t.spec.goal !== 'burst' && t.spec.goal !== 'wall') f.hp = f.maxHp;
    }
  }
  if (standing(w) >= t.spec.foes.length) return;
  t.gate += dt;
  if (t.gate < 1.2) return;
  t.gate = 0;
  const foe = t.spec.foes[t.turn++ % t.spec.foes.length];
  enterGate(w, {
    entrant: {
      name: 'Drill',
      kind: foe.kind,
      persona: foe.persona,
      variant: 1 + (t.turn % 4),
    },
    hpScale: t.spec.goal === 'burst' ? 0.9 : 1.2,
    turtle: foe.turtle,
  });
}

export function stepDirector(d: Director, w: World, dt: number): void {
  const events = w.events.slice();
  reinforce(w, d.plan);
  champions(w);
  openGates(d, w);
  partners(w, events);
  demands(d, w, events, dt);
  relic(d, w, dt);
  drill(d, w, events, dt);
  finalThree(d, w);
}

/** True once the bout is won, false once it is lost, null while it runs. */
export function outcome(d: Director, w: World): boolean | null {
  if (boutLost(w)) return false;
  if (d.trial) return d.trial.done ? true : null;
  return boutWon(w, d.plan) ? true : null;
}
