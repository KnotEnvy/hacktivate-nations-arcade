// The chain's balance, measured. Slow, so it runs on request:
// PROOF=1 npx jest --config jest.dev.config.js color-drop/__tests__/balance
import { playRun, summarise, type Skill } from '../testing/players';

const proof = process.env.PROOF === '1' ? it : it.skip;
const RUNS = 200;

const runs = (skill: Skill) =>
  Array.from({ length: RUNS }, (_, i) => playRun(i + 1, skill));
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[values.length >> 1];
const reaching = (results: { chain: number }[], chain: number) =>
  results.filter(r => r.chain >= chain).length;

proof(
  'peaks a casual run near x4-6 and keeps x10 a feat',
  () => {
    const casual = runs('casual');
    const builder = runs('builder');
    expect(median(casual.map(r => r.chain))).toBeGreaterThanOrEqual(4);
    expect(median(casual.map(r => r.chain))).toBeLessThanOrEqual(6);
    expect(reaching(casual, 10)).toBeLessThan(RUNS * 0.02);
    // Rare, but there for a player who stockpiles specials on purpose.
    expect(reaching(builder, 10)).toBeGreaterThan(0);
    expect(reaching(builder, 10)).toBeLessThan(RUNS * 0.1);
    const report = (['casual', 'keen', 'planner', 'builder'] as Skill[]).map(
      s => summarise(s, RUNS)
    );
    process.stdout.write(`${report.join('\n')}\n`);
  },
  600_000
);
