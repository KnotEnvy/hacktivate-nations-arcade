import { Synth } from '../audio/synth';
import { Judge, type Verdict } from '../systems/judge';
import { chartOf, Stage } from '../testing/stage';

const HABIT = 0.08;
/** The longest a sound may already be queued when the shell pauses. */
const QUEUED = 0.31;

/** Title into the first song, a few frames into its count-in. */
function startFirstSong() {
  localStorage.clear();
  localStorage.setItem(
    'hna-rhythm-device',
    JSON.stringify({ inputOffset: HABIT, calibrated: true })
  );
  const stage = new Stage();
  stage.press('Enter');
  const chart = chartOf('paper-lantern', 'easy');
  // Four ticks count the song in; the first is always queued by now.
  const origin = stage.clicks[0] + 4 * chart.beat;
  return { stage, ...chart, origin, audioNow: () => stage.songTime(0) };
}

/** Run until the metronome is asked for another tick. */
function nextClick(stage: Stage, after: number): number {
  for (let i = 0; i < 100 && stage.clicks.length === after; i++) stage.run(0.05);
  return stage.clicks[after];
}

afterEach(() => jest.restoreAllMocks());

describe('the metronome and the shell pause', () => {
  it('has nothing left to sound once paused', () => {
    const { stage, audioNow } = startFirstSong();
    const pausedAt = audioNow();
    stage.game.pause();
    stage.run(5);
    expect(stage.clicks.filter(t => t > pausedAt + QUEUED)).toEqual([]);
    stage.game.destroy();
  });

  it('counts the song in again, on the beat, after a pause in the count-in', () => {
    const { stage, beat, audioNow } = startFirstSong();
    stage.run(0.4);
    stage.game.pause();
    stage.run(0.15);
    const queued = stage.sounds.length;
    const resumedAt = audioNow();
    stage.game.resume();
    stage.run(5);
    // The band's first note is the song's first beat, wherever it now falls.
    const origin = Math.min(...stage.sounds.slice(queued));
    const ticks = stage.clicks
      .filter(t => t >= resumedAt)
      .map(t => +((t - origin) / beat).toFixed(3))
      .sort((a, b) => a - b);
    expect(ticks).toEqual([-4, -3, -2, -1]);
    stage.game.destroy();
  });
});

describe('a note held while the run stops', () => {
  const HOLD_AT = 4.39;

  /** Play into a long hold, stop the run, come back, and finish the phrase. */
  function through(stop: (stage: Stage) => void) {
    const verdicts: Verdict[] = [];
    const press = Judge.prototype.press;
    const update = Judge.prototype.update;
    jest.spyOn(Judge.prototype, 'press').mockImplementation(function (this: Judge, ...args) {
      const out = press.apply(this, args);
      verdicts.push(...out.verdicts);
      return out;
    });
    jest.spyOn(Judge.prototype, 'update').mockImplementation(function (this: Judge, ...args) {
      const out = update.apply(this, args);
      verdicts.push(...out);
      return out;
    });

    const { stage, notes, beat, origin } = startFirstSong();
    const hold = notes.find(n => n.kind === 'hold' && Math.abs(n.t - HOLD_AT) < 0.05)!;
    stage.perform(notes, origin, HABIT);
    stage.run(hold.t + 0.6 - stage.songTime(origin));
    const at = stage.songTime(origin);

    stage.stopPlaying();
    const heard = stage.clicks.length;
    stop(stage);
    // The rewind ticks twice before the spot, so the player can find it again.
    const next = nextClick(stage, heard) + 2 * beat - at;
    expect(next).toBeGreaterThan(origin + 2);
    stage.perform(notes, next, HABIT, at - 1.3);
    stage.run(9 - stage.songTime(next));

    const mine = verdicts.filter(v => Math.abs(v.note.t - hold.t) < 1e-6);
    expect(mine.map(v => [v.part, v.judgement === 'miss'])).toEqual([
      ['head', false],
      ['tail', false],
    ]);
    expect(verdicts.filter(v => v.judgement === 'miss')).toEqual([]);
    stage.game.destroy();
  }

  it('is judged once across the shell pause, with the band stopped for it', () => {
    through(stage => {
      const close = jest.spyOn(Synth.prototype, 'close');
      stage.game.pause();
      expect(close).toHaveBeenCalledTimes(1);
      const queued = stage.sounds.length;
      stage.run(6);
      expect(stage.sounds.length).toBe(queued);
      stage.game.resume();
    });
  });

  it('is judged once when frames simply stop in a background tab', () => {
    through(stage => {
      stage.perf += 4;
      stage.run(0.01);
    });
  });
});
