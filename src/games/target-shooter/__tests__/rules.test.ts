import { ALL_DRILLS, drillById } from '../content/booths';
import { buildLoadout, noUpgrades } from '../content/rifles';
import { BONUS_CAP, difficultyById } from '../content/rules';
import type { DrillDef } from '../content/streams';
import { DrillRun, idleInput } from '../core/drill';
import { Rifle } from '../core/rifle';
import type { DrillEvent, Vec } from '../core/types';
import { Bot, SKILLS } from '../testing/bots';

const DT = 1 / 60;
const PROOF = process.env.PROOF === '1';
const load = () => buildLoadout('penny', noUpgrades());

const bench = (def: DrillDef) =>
  new DrillRun(def, {
    load: load(),
    difficulty: difficultyById('standard'),
    seed: 3,
    assist: false,
  });

const range = (patch: Partial<DrillDef>): DrillDef => ({
  id: 'bench',
  name: 'Bench',
  blurb: '',
  booth: 0,
  goal: 9,
  par: 30,
  limit: 60,
  shells: 40,
  phases: [{ banner: '', streams: [] }],
  ...patch,
});

/** Aim at a spot, wait for the kick to settle, fire and let the round land. */
function shootAt(run: DrillRun, at: Vec): DrillEvent[] {
  const seen: DrillEvent[] = [];
  for (let i = 0; i < 40; i++) {
    seen.push(...run.step(DT, { ...idleInput(), point: at, breath: i > 10 }));
  }
  seen.push(
    ...run.step(DT, { ...idleInput(), point: at, fire: true, breath: true })
  );
  return seen;
}

describe('the rifle', () => {
  const reloading = () => {
    const rifle = new Rifle(load(), 40, () => 0.5);
    const events: DrillEvent[] = [];
    rifle.fire(events);
    rifle.pressReload(events);
    return { rifle, events };
  };
  const runTo = (rifle: Rifle, fraction: number, events: DrillEvent[]) => {
    while (rifle.reload && rifle.reload.t / rifle.reload.duration < fraction) {
      rifle.update(DT, false, 0, events);
    }
  };

  it('rewards a press in the brass window and jams on one outside it', () => {
    const good = reloading();
    runTo(good.rifle, good.rifle.reload!.from + 0.02, good.events);
    good.rifle.pressReload(good.events);
    expect(good.rifle.reload).toBeNull();
    expect(good.rifle.primed).toBeGreaterThan(0);

    const bad = reloading();
    runTo(bad.rifle, 0.3, bad.events);
    const before = bad.rifle.reload!.duration;
    bad.rifle.pressReload(bad.events);
    expect(bad.rifle.reload!.duration).toBeGreaterThan(before);
    expect(bad.events.some(e => e.type === 'jam')).toBe(true);
  });

  it('loads itself when empty', () => {
    const rifle = new Rifle(load(), 40, () => 0.5);
    const events: DrillEvent[] = [];
    for (let i = 0; i < 600; i++) {
      rifle.update(DT, false, 0, events);
      rifle.fire(events);
      if (rifle.shells === 30) break;
    }
    expect(rifle.shells).toBe(30);
  });
});

describe('a drill', () => {
  const spot = { x: 400, y: 300 };
  const fixed = (
    items: Extract<
      DrillDef['phases'][number]['streams'][number],
      { type: 'fixed' }
    >['items'],
    patch: Partial<DrillDef> = {}
  ) =>
    range({
      phases: [
        { banner: '', streams: [{ type: 'fixed', respawn: 0.2, items }] },
      ],
      ...patch,
    });

  it('charges a strike and score for a decoy, and ends on the third', () => {
    const run = bench(
      fixed([{ kind: 'disc', decoy: true, depth: 1, ...spot }])
    );
    for (let i = 0; i < 3; i++) shootAt(run, spot);
    expect(run.strikes).toBe(3);
    expect(run.status).toBe('lost');
    expect(run.reason).toBe('strikes');
    expect(run.summary().score).toBe(0);
  });

  it('pays stars and boss side targets only up to the cap', () => {
    for (const def of [
      fixed([{ kind: 'star', depth: 1, ...spot }]),
      // The key part is left standing so that the fight goes on.
      fixed(
        [
          { kind: 'bottle', depth: 1, ...spot },
          { kind: 'valve', depth: 1, key: true, x: 150, y: 200 },
        ],
        { boss: true, goal: 0 }
      ),
    ]) {
      const run = bench({ ...def, shells: 60 });
      for (let i = 0; i < 30; i++) shootAt(run, spot);
      expect(run.shots).toBeGreaterThan(20);
      expect(run.hitScore).toBe(BONUS_CAP);
    }
  });

  it('counts only banked hits in the trick booth, off an angle plate', () => {
    const run = bench(drillById('angle-irons')!);
    // The first plate of the drill throws the round left onto the marks.
    shootAt(run, { x: 410, y: 235 });
    for (let i = 0; i < 10; i++) run.step(DT, idleInput());
    expect(run.banks).toBe(1);
    expect(run.hits).toBe(1);
  });

  it('cannot be won by spraying', () => {
    // One open drill, one of decoys and one boss; PROOF=1 sprays all thirty,
    // by every way of aiming.
    const sample = ['warm-up', 'mind-the-lamps', 'mill-wheel'];
    const drills = PROOF ? ALL_DRILLS : sample.map(id => drillById(id)!);
    for (const kind of PROOF
      ? (['mouse', 'touch', 'keys'] as const)
      : ['mouse' as const]) {
      for (const def of drills) {
        const run = bench(def);
        const bot = new Bot(SKILLS.spray, kind, 11);
        for (let i = 0; i < 60 * 300 && run.status === 'live'; i++) {
          run.step(DT, bot.act(run, DT));
        }
        expect([def.id, kind, run.status]).toEqual([def.id, kind, 'lost']);
      }
    }
  });
});
