import { gameSaveKey } from '@/games/shared/save/GameSave';
import type { SfxOptions, SfxRecipe } from '@/services/sfxSynth';
import { definition } from '../definition';
import type { Progress } from '../state/progress';
import { GRADES } from '../systems/score';
import { chartOf, OUTPUT_LATENCY, Stage } from '../testing/stage';

const SAVE = gameSaveKey('rhythm-challenge', 'guest');
const saved = (): Progress => JSON.parse(localStorage.getItem(SAVE) ?? '{}');
const HABIT = 0.08;

/** A player who has calibrated, sitting down at the front door. */
function newStage(): Stage {
  localStorage.setItem(
    'hna-rhythm-device',
    JSON.stringify({ inputOffset: HABIT, calibrated: true })
  );
  return new Stage();
}

/** Title to the first song, and where its first beat sits on the audio clock. */
function startFirstSong(stage: Stage) {
  const chart = chartOf('paper-lantern', 'easy');
  stage.press('Enter');
  // Four ticks count the song in; the first is always queued by now.
  const origin = stage.clicks[0] + 4 * chart.beat;
  return { ...chart, origin };
}

const flawless = { accuracy: 100, grade: GRADES.indexOf('S+') };

describe('playing a set', () => {
  it('scores a strike made as the note is heard as perfect, to the end', () => {
    const stage = newStage();
    const { notes, timeline, origin } = startFirstSong(stage);
    stage.perform(notes, origin, HABIT);
    stage.run(timeline.end + 6, stage.jitter);

    expect(saved().records['paper-lantern:easy']).toMatchObject({
      ...flawless,
      fullCombo: true,
    });
    // What is judged is what was queued to sound.
    const missing = notes.filter(
      n => !stage.sounds.some(s => Math.abs(s - origin - n.t) < 1e-6)
    );
    expect(missing).toEqual([]);

    const result = stage.game.getScore() as unknown as Record<string, number>;
    expect(result.score).toBeGreaterThan(9500);
    const limit = definition.scoring as {
      scoreGrace: number;
      maxScorePerSecond: number;
    };
    expect(result.score).toBeLessThan(
      limit.scoreGrace + limit.maxScorePerSecond * (result.timePlayedMs / 1000)
    );
    expect(result).toMatchObject({ rc_full_combos: 1, rc_all_perfects: 1 });

    // The shell's "End run" pays for it.
    stage.game.finishRun();
    expect(result.coinsEarned).toBeGreaterThan(0);
    expect(stage.services.currency.addCoins).toHaveBeenCalledWith(
      result.coinsEarned,
      'game_rhythm-challenge'
    );
    stage.game.destroy();
  });

  it('taps out loud, and softly where a tap would be heard far behind', () => {
    const tapVolumes = (latency: number) => {
      localStorage.setItem(
        'hna-rhythm-device',
        JSON.stringify({ inputOffset: 0, calibrated: true })
      );
      const stage = new Stage();
      const heard = new Set<number | undefined>();
      Object.assign(stage.services.audio, {
        getOutputLatency: () => latency,
        playSfx: (recipe: SfxRecipe, options?: SfxOptions) => {
          if (options?.when !== undefined) stage.clicks.push(options.when);
          // The tap is the one with the paper click in it.
          if (recipe.layers[2]?.filter?.freq === 3800) {
            heard.add(options?.volume);
          }
        },
      });
      const { notes, origin } = startFirstSong(stage);
      stage.perform(notes, origin, latency - OUTPUT_LATENCY);
      stage.run(20);
      stage.game.destroy();
      return [...heard];
    };
    expect(tapVolumes(0.02)).toEqual([0.85]);
    expect(tapVolumes(0.15)).toEqual([0.3]);
  });

  it('keeps the beat through hitches, a frozen tab and a pause', () => {
    const stage = newStage();
    const { notes, timeline, beat, origin } = startFirstSong(stage);
    let count = 0;
    // Every so often a frame takes a third of a second or more.
    const hitching = () =>
      ++count % 40 === 0 ? 0.3 + (count % 3) * 0.1 : stage.jitter();

    /** The rewind clicks twice before `at`: find the song again by ear. */
    const resync = (at: number, heard: number) => {
      for (let i = 0; i < 100 && stage.clicks.length === heard; i++) stage.run(0.05);
      const next = stage.clicks[heard] + 2 * beat - at;
      stage.perform(notes, next, HABIT, at - 1.55);
      return next;
    };

    stage.perform(notes, origin, HABIT);
    stage.run(30 - stage.songTime(origin), hitching);

    // The shell pauses; the player lets go and wanders off.
    const paused = stage.songTime(origin);
    stage.game.pause();
    stage.stopPlaying();
    stage.perf += 7;
    let heard = stage.clicks.length;
    stage.game.resume();
    const second = resync(paused, heard);
    stage.run(55 - stage.songTime(second), hitching);

    // The browser stops giving frames without saying anything.
    const froze = stage.songTime(second);
    stage.stopPlaying();
    stage.perf += 2.5;
    heard = stage.clicks.length;
    stage.run(0.01);
    const third = resync(froze, heard);
    expect(third - second).toBeGreaterThan(2.5);
    stage.run(timeline.end + 6 - stage.songTime(third), hitching);

    expect(saved().records['paper-lantern:easy']).toMatchObject(flawless);
    stage.game.destroy();
  });

  it('empties the room on an absent player, then lets them retry at once', () => {
    localStorage.setItem(
      SAVE,
      JSON.stringify({
        records: { 'paper-lantern:easy': {}, 'tidewater:easy': {} },
        lastSong: 'paper-lantern',
        difficulty: 'hard',
      })
    );
    const stage = newStage();
    stage.press('Enter'); // PLAY
    stage.press('Enter'); // the record already picked out
    const counted = stage.clicks.length;
    stage.run(45);
    const queued = stage.sounds.length;
    stage.run(5);
    // The band has stopped and nothing went on the record.
    expect(stage.sounds.length).toBe(queued);
    expect(saved().records['paper-lantern:hard']).toBeUndefined();

    stage.press('Enter'); // TRY AGAIN
    expect(stage.clicks.length).toBeGreaterThan(counted);
    stage.run(8);
    expect(stage.sounds.length).toBeGreaterThan(queued);
    stage.game.destroy();
  });

  it('starts clean when the shell plays again, and leaves nothing behind', () => {
    const targets = [document, window];
    const added = targets.map(t => jest.spyOn(t, 'addEventListener'));
    const removed = targets.map(t => jest.spyOn(t, 'removeEventListener'));

    const stage = newStage();
    const { notes, origin } = startFirstSong(stage);
    stage.perform(notes, origin, HABIT);
    stage.run(20);
    expect(stage.game.getScore().score).toBeGreaterThan(0);

    stage.game.finishRun();
    stage.stopPlaying();
    stage.game.restart();
    stage.run(1);
    expect(stage.game.getScore()).toMatchObject({ score: 0 });
    expect(stage.game.isGameOver()).toBe(false);

    stage.game.destroy();
    added.forEach((spy, i) => {
      for (const [name, listener] of spy.mock.calls) {
        expect(removed[i]).toHaveBeenCalledWith(name, listener);
      }
    });
    jest.restoreAllMocks();
  });
});
