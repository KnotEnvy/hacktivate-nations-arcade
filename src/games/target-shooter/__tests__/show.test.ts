// The scenery, the contraptions and the band: that each of them runs through a
// whole fight, breaks as it should and goes quiet when it is beaten.

import { makeCanvas, makeCtx } from '@/games/shared/gameTestHarness';
import type { AudioManager } from '@/services/AudioManager';
import { Band, FAIR, type Tune } from '../audio/band';
import { ALL_DRILLS } from '../content/booths';
import { buildLoadout, noUpgrades } from '../content/rifles';
import { difficultyById } from '../content/rules';
import { DrillRun } from '../core/drill';
import { Crowd } from '../render/crowd';
import { Effects } from '../render/effects';
import { MACHINES } from '../render/machines';
import { MachineShow } from '../render/machines/wreck';
import { drawPlace, placeOf } from '../render/places';
import { drawRange } from '../render/range';
import { Bot, SKILLS } from '../testing/bots';

const DT = 1 / 60;

it('takes every machine apart, phase by phase, in its own booth', () => {
  const ctx = makeCtx(makeCanvas());
  const bosses = ALL_DRILLS.filter(d => d.boss);
  expect(bosses.map(d => d.booth)).toEqual([0, 1, 2, 3, 4]);

  for (const def of bosses) {
    const run = new DrillRun(def, {
      load: buildLoadout('penny', noUpgrades()),
      difficulty: difficultyById('standard'),
      seed: 5,
      assist: true,
    });
    const machine = new MachineShow(MACHINES[def.id], run);
    const effects = new Effects();
    const crowd = new Crowd();
    const bot = new Bot(SKILLS.expert, 'mouse', 5);
    const drawn = new Set<number>();
    let broke = 0;
    for (let i = 0; i < 60 * 200 && run.status === 'live'; i++) {
      run.step(DT, bot.act(run, DT));
      broke += machine.update(DT, effects);
      crowd.update(DT);
      if (i % 60 !== 0) continue;
      crowd.react('cheer', 1, 'Bravo!');
      drawPlace(ctx, def.booth, run.time);
      crowd.draw(ctx, placeOf(def.booth).crowd, run.time, false);
      drawRange(ctx, {
        run,
        time: run.time,
        highContrast: false,
        still: false,
        lamps: new Map(),
        machine,
      });
      machine.drawDebris(ctx);
      crowd.drawShout(ctx);
      drawn.add(run.phase);
      jest.clearAllMocks();
    }
    expect([def.id, run.status]).toEqual([def.id, 'won']);
    expect([def.id, drawn.size]).toEqual([def.id, def.phases.length]);
    expect(broke).toBeGreaterThan(3);
    expect(machine.state(false).ruin).toBe(1);
  }
});

it('plays on, thins out as the machine breaks and winds down when it dies', () => {
  let started = 0;
  const param = () => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
    cancelScheduledValues: () => {},
  });
  const node = () => ({
    type: '',
    buffer: null,
    gain: param(),
    frequency: param(),
    detune: param(),
    Q: param(),
    connect: () => {},
    disconnect: () => {},
    start: () => {
      started += 1;
    },
    stop: () => {},
  });
  const context = {
    state: 'running',
    currentTime: 0,
    sampleRate: 8000,
    createGain: node,
    createOscillator: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createBuffer: (_: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
  };
  const manager = {
    getOutput: () => ({ context, destination: {} }),
    getMusicVolume: () => 0.5,
    getCurrentTrackName: () => null,
  };
  const band = new Band(
    () => manager as unknown as AudioManager,
    'target-shooter'
  );
  const notes = (tune: Tune, seconds: number) => {
    const before = started;
    for (let i = 0; i < seconds * 30; i++) {
      context.currentTime += 1 / 30;
      band.update(tune);
    }
    return started - before;
  };
  const fight = (ruin: number): Tune => ({
    name: 'contraption',
    ruin,
    level: 0.8,
  });

  expect(notes(FAIR, 8)).toBeGreaterThan(20);
  const whole = notes(fight(0), 8);
  expect(notes(fight(0.85), 8)).toBeLessThan(whole / 2);
  // One sagging chord, then nothing.
  expect(notes(fight(1), 4)).toBe(4);
  band.destroy();
});
