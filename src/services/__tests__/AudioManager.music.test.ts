import { AudioManager } from '@/services/AudioManager';
import { saveFavorites, saveGameMusicPrefs } from '@/services/musicPrefs';

const engine = {
  playing: null as string | null,
  setVolume: jest.fn(),
  startTrack: jest.fn((name: string) => {
    engine.playing = name;
  }),
  startCustomTrack: jest.fn((name: string) => {
    engine.playing = name;
  }),
  stopTrack: jest.fn(() => {
    engine.playing = null;
  }),
  getIsPlaying: () => engine.playing !== null,
  setSeed: jest.fn(),
  setBpmOverride: jest.fn(),
  setMusicIntensity: jest.fn(),
};

jest.mock('../ProceduralMusicEngine', () => ({
  ...jest.requireActual('../ProceduralMusicEngine'),
  ProceduralMusicEngine: jest.fn(() => engine),
}));

const param = () => ({
  value: 0,
  setTargetAtTime: jest.fn(),
  cancelScheduledValues: jest.fn(),
});
const context = {
  state: 'suspended' as AudioContextState,
  currentTime: 0,
  destination: {},
  // Resolves only after a gesture, so it must never be awaited.
  resume: jest.fn(() => new Promise<void>(() => {})),
  createGain: () => ({ connect: jest.fn(), gain: param() }),
};

Object.defineProperty(globalThis, 'AudioContext', {
  writable: true,
  value: jest.fn(() => context),
});

/** Let the short gap between stopping one track and starting the next pass. */
const settle = () => jest.advanceTimersByTime(400);

let audio: AudioManager;

beforeEach(async () => {
  jest.useFakeTimers();
  localStorage.clear();
  engine.playing = null;
  jest.clearAllMocks();
  audio = new AudioManager();
  await audio.init();
});
afterEach(() => {
  audio.stopHubMusicRotation();
  jest.useRealTimers();
});

it('initialises while audio is still locked and resumes on a gesture', () => {
  context.resume.mockClear();
  window.dispatchEvent(new Event('pointerdown'));
  expect(context.resume).toHaveBeenCalled();
});

it('starts the engine at the player’s music volume', async () => {
  localStorage.setItem('hacktivate-audio-music', '0.25');
  await new AudioManager().init();
  expect(engine.setVolume).toHaveBeenLastCalledWith(0.25);
});

it('brings the hub’s own music back after a game', () => {
  audio.startHubMusicRotation();
  settle();
  const hubTrack = engine.playing;
  audio.stopHubMusicRotation();
  audio.playGameMusic('snake');
  settle();
  expect(engine.playing).not.toBe(hubTrack);
  audio.startHubMusicRotation();
  settle();
  expect(audio.getCurrentTrackName()).toMatch(/^hub_/);
});

it('does not start a track that was stopped before it began', () => {
  audio.playMusic('hub_welcome');
  audio.stopMusic();
  settle();
  expect(engine.playing).toBeNull();
});

it('keeps playing silently while muted, so unmuting restores it', () => {
  audio.setMute(true);
  audio.playGameMusic('snake');
  settle();
  expect(engine.playing).not.toBeNull();
});

it('plays the player’s track for a game, even when the game asks for another', () => {
  saveGameMusicPrefs({
    runner: { gameId: 'runner', type: 'track', trackName: 'hub_ambient' },
  });
  audio.playGameMusic('runner');
  settle();
  expect(engine.playing).toBe('hub_ambient');
  audio.stopMusic();
  audio.playMusic('epic_tension');
  settle();
  expect(engine.playing).toBe('hub_ambient');
});

it('plays a saved favourite chosen for a game', () => {
  saveFavorites([
    {
      id: 'fav',
      name: 'Mine',
      seed: 7,
      bpm: 100,
      mood: 'chill',
      scale: 'minor',
      rootNote: 'A',
      intensity: 0.5,
      createdAt: 0,
    },
  ]);
  saveGameMusicPrefs({
    snake: { gameId: 'snake', type: 'favorite', favoriteId: 'fav' },
  });
  audio.playGameMusic('snake');
  settle();
  expect(engine.playing).toBe('lab_custom');
});

it('falls back to the game’s music when the pick no longer exists', () => {
  saveGameMusicPrefs({
    snake: { gameId: 'snake', type: 'favorite', favoriteId: 'gone' },
  });
  audio.playGameMusic('snake');
  settle();
  expect(engine.playing).not.toBeNull();
  expect(engine.playing).not.toBe('lab_custom');
});

it('plays a game’s own music for a scene, and keeps it going when asked again', () => {
  audio.playGameMusic('speed-racer');
  settle();
  expect(engine.playing).toBe('theme_speed_racer');
  engine.startTrack.mockClear();
  // The first stretch asks for a shared track by name, and means the theme.
  audio.playMusic('action_chase', 1);
  settle();
  expect(engine.startTrack).not.toHaveBeenCalled();
  audio.playMusic('casual_chill', 1);
  settle();
  expect(engine.playing).toBe('theme_racer_sea');
});

it('gives the shared track itself to a game without scenes of its own', () => {
  audio.playGameMusic('snake');
  settle();
  audio.playMusic('action_chase');
  settle();
  expect(engine.playing).toBe('action_chase');
});

it('does not carry one game’s tension and tempo into the next', () => {
  audio.playGameMusic('dungeon-crawl');
  audio.setMusicIntensity(0.45);
  expect(engine.setMusicIntensity).toHaveBeenLastCalledWith(0.45);
  audio.startHubMusicRotation();
  expect(engine.setMusicIntensity).toHaveBeenLastCalledWith(1);
  expect(engine.setBpmOverride).toHaveBeenLastCalledWith(null);
});

it('lists every track once for the player to choose from', () => {
  const listed = Object.values(audio.getTracksByCategory()).flat();
  expect([...listed].sort()).toEqual([...audio.getAvailableTracks()].sort());
  expect(new Set(listed).size).toBe(listed.length);
});
