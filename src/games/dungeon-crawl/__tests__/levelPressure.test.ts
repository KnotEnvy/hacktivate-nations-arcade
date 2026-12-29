import { CLASSES, ALL_CLASS_IDS, ClassId } from '../data/classes';
import { BOON_TUNING } from '../data/boons';
import { ENEMY_CONFIGS, spawnWeightsForFloor } from '../data/enemies';
import { LEVEL_CAP, PROGRESSION } from '../data/progression';
import { Rng } from '../dungeon/rng';
import { CharacterStore } from '../persistence/CharacterStore';
import { DraftPick, ProgressionController } from '../progression/ProgressionController';

const WANT = ['str', 'weapon-specialization', 'death-blow', 'toughness', 'hardiness'];
const rank = (pick: DraftPick): number => {
  const at = WANT.indexOf(pick.id);
  return at === -1 ? WANT.length : at;
};

/** Pressure is what levelPressure() would say for a hero of this level. */
function pressureAt(level: number): number {
  const store = new ProgressionController();
  store.load();
  const hero = store.create('fighter', new Rng(1));
  hero.level = level;
  return store.levelPressure();
}

/** Swings to fell the average foe of a deep floor, and the hero's pool. */
function measure(classId: ClassId, level: number, heroes = 60) {
  let swings = 0;
  let pool = 0;
  let damage = 0;
  const pressure = pressureAt(level);
  const rows = spawnWeightsForFloor(9, 'bone').filter(r => r.weight > 0);
  const weight = rows.reduce((sum, r) => sum + r.weight, 0);
  for (let seed = 1; seed <= heroes; seed++) {
    localStorage.clear();
    const rng = new Rng(seed * 7919);
    const progression = new ProgressionController();
    progression.load();
    const hero = progression.create(classId, rng);
    const kit = CLASSES[classId].kit;
    while (hero.level < level) {
      const cards = progression.draftChoices(rng).sort((a, b) => rank(a) - rank(b));
      progression.confirmLevelUp(cards[0] ?? null, rng.int(1, kit.hitDie));
    }
    const mods = progression.statDeltas();
    const swing =
      1 +
      kit.meleeDamageBonus +
      mods.str +
      (hero.boons['weapon-specialization'] ?? 0) * BOON_TUNING.WEAPON_SPEC_DAMAGE;
    damage += swing;
    pool +=
      kit.maxHp +
      hero.hpRolls.reduce((sum, roll) => sum + roll, 0) +
      mods.con * level +
      (hero.boons.toughness ?? 0) * BOON_TUNING.TOUGHNESS_HP;
    for (const row of rows) {
      const hp = Math.max(1, Math.round(ENEMY_CONFIGS[row.type].hp * pressure));
      swings += (row.weight / weight) * Math.ceil(hp / Math.max(1, swing));
    }
  }
  return { pressure, damage: damage / heroes, swings: swings / heroes, pool: pool / heroes };
}

it('never lets enemy pressure fall as the hero climbs', () => {
  for (let level = 2; level <= LEVEL_CAP; level++) {
    expect(pressureAt(level)).toBeGreaterThanOrEqual(pressureAt(level - 1));
  }
  expect(pressureAt(10)).toBeCloseTo(1.45, 5);
  expect(pressureAt(LEVEL_CAP)).toBe(PROGRESSION.PRESSURE_HP_CAP);
});

(process.env.PROOF ? it : it.skip)('prints hero against floor, level by level', () => {
  const lines: string[] = [];
  for (const classId of ALL_CLASS_IDS) {
    for (const level of [1, 6, 10, 12, 14, 16, 18, 20]) {
      const m = measure(classId, level);
      lines.push(
        `${classId.padEnd(8)} L${String(level).padStart(2)} x${m.pressure.toFixed(2)} dmg ${m.damage.toFixed(2)} ` +
          `swings/foe ${m.swings.toFixed(2)} pool ${m.pool.toFixed(0)} pool/swings ${(m.pool / m.swings).toFixed(1)}`,
      );
    }
  }
  process.stdout.write(`${lines.join('\n')}\n`);
});
