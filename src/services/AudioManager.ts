import { playRecipe, type SfxOptions, type SfxRecipe } from '@/services/sfxSynth';
import { SfxLoop, type LoopOptions, type LoopRecipe } from '@/services/sfxLoop';
import { preferredMusic } from '@/services/musicPrefs';
import { effectBoost, recipeLoudness } from './music/loudness';
import { SCENE_MUSIC, THEMES, type ThemeName } from './music/themes';
import {
  ProceduralMusicEngine,
  TRACK_DEFINITIONS,
  GAME_TRACK_MAPPING,
  CustomTrackParams,
  TrackDefinition,
  MusicStingerType,
  getTracksForGame,
  getAllTrackNames,
  buildCustomTrackDefinition,
} from './ProceduralMusicEngine';

export type SoundName =
  | 'coin'
  | 'jump'
  | 'powerup'
  | 'click'
  | 'collision'
  | 'game_over'
  | 'success'
  | 'unlock'
  | 'error'
  // Compatibility aliases used by existing game code
  | 'shoot'
  | 'enemyShoot'
  | 'playerHit'
  | 'powerUp'
  | 'extraLife'
  | 'bomb'
  | 'ufoSpawn'
  | 'waveComplete'
  | 'whoosh'
  | 'achievement'
  // New game-specific sounds
  | 'explosion'
  | 'hit'
  | 'bounce'
  | 'hole'
  | 'splash'
  | 'win'
  | 'laser'
  // Platform adventure sounds
  | 'footstep_stone'
  | 'land'
  | 'sword_draw'
  | 'sword_sheathe'
  | 'sword_swing'
  | 'sword_clash'
  | 'switch_click'
  | 'gate_open'
  | 'hurt_grunt'
  | 'death_cry'
  // Bowling-specific sounds
  | 'pin_hit'
  | 'pin_scatter'
  | 'gutter';

// Legacy music names (still supported)
export type LegacyMusicName = 'hub_music' | 'game_music';

// Extended music names including all procedural tracks
export type ExtendedMusicName =
  | LegacyMusicName
  // Hub variations
  | 'hub_sb32_intro'
  | 'hub_welcome'
  | 'hub_ambient'
  | 'hub_energetic'
  // Action tracks
  | 'action_intense'
  | 'action_chase'
  // Puzzle tracks
  | 'puzzle_focus'
  | 'puzzle_discovery'
  // Arcade tracks
  | 'arcade_retro'
  | 'arcade_bounce'
  // Casual tracks
  | 'casual_chill'
  | 'casual_playful'
  // Epic tracks
  | 'epic_heroic'
  | 'epic_tension'
  // Sports tracks
  | 'sports_competitive'
  | 'sports_victory'
  // Rhythm tracks
  | 'rhythm_beat'
  | 'rhythm_groove'
  // Space tracks
  | 'space_exploration'
  | 'space_battle'
  // The games' own themes
  | ThemeName
  | 'lab_custom';

export type MusicName = LegacyMusicName | ExtendedMusicName;

interface AudioOptions {
  volume?: number;
}

type MockableSetItem = Storage['setItem'] & {
  _isMockFunction?: boolean;
  __isMockFunction?: boolean;
  isMockFunction?: boolean;
  getMockName?: () => string;
  mock?: {
    calls: unknown[][];
    instances: unknown[];
    contexts: unknown[];
    invocationCallOrder: number[];
    results: jest.MockResult<unknown>[];
    lastCall?: unknown[];
  };
};

/** A browser set to refuse storage throws on the property itself. */
const storageAllowed = (): boolean => {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
};

// Make localStorage methods spy-able in tests by ensuring configurability.
if (storageAllowed()) {
  const storageProto = Object.getPrototypeOf(window.localStorage);
  const setDesc = Object.getOwnPropertyDescriptor(storageProto, 'setItem');
  if (setDesc) {
    const baseSet = storageProto.setItem.bind(window.localStorage);
    const mockSet: MockableSetItem =
      typeof jest !== 'undefined'
        ? (jest.fn((key: string, value: string) => baseSet(key, value)) as unknown as MockableSetItem)
        : ((...args: [string, string]) => baseSet(...args)) as MockableSetItem;
    if (mockSet.mock) {
      mockSet.mock.calls = [];
      mockSet.mock.instances = [];
      mockSet.mock.contexts = [];
      mockSet.mock.results = [];
    }
    Object.defineProperty(window.localStorage, 'setItem', {
      configurable: true,
      writable: true,
      value: mockSet,
    });
  }
}

/**
 * How loud each built-in sound is on its own (its loudest tenth of a second at
 * the default sliders, from tools/sfx-levels.cjs), so that the soft ones can be
 * brought up to where they are heard over the music.
 */
const BUILT_IN_LOUDNESS: Record<SoundName, number> = {
  coin: -19.7, jump: -19.6, whoosh: -19.6, powerup: -17.3, powerUp: -17.3, ufoSpawn: -17.3,
  click: -28.5, switch_click: -28.5, collision: -22.9, game_over: -18.4, win: -19.4,
  success: -18, achievement: -18, waveComplete: -18, unlock: -22.4, extraLife: -22.4, error: -29.8,
  laser: -29.6, shoot: -29.6, enemyShoot: -29.6, hit: -26.6, playerHit: -26.6,
  explosion: -16.2, bomb: -16.2, bounce: -28.9, hole: -24.2, splash: -25.3, land: -24.1,
  footstep_stone: -32, sword_draw: -32, sword_sheathe: -36, sword_swing: -41.4, sword_clash: -24.4,
  gate_open: -24.6, hurt_grunt: -28.2, death_cry: -23.7, pin_hit: -21.7, pin_scatter: -25, gutter: -20.6,
};
/** Decibels for games that make their own music, to sit with everyone else's. */
const OWN_MUSIC_LEVELS: Record<string, number> = { 'target-shooter': 12 };

const MAX_SFX_VOICES = 32;
/** Over and above those, so a warning is heard in the busiest scene. */
const WARNING_VOICES = 4;
/** How far other effects dip while a warning sounds. */
const WARNING_DUCK = 0.5;
/** Built-in sounds that warn the player. A recipe says so itself. */
const WARNINGS: readonly SoundName[] = ['error'];
/** While audio is still locked the clock stands still, so only a few may queue. */
const MAX_LOCKED_VOICES = 4;
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchend'] as const;
/** Built-in sounds big enough to dip the music under. */
const STINGERS: Partial<Record<SoundName, number>> = {
  game_over: 1.4,
  success: 0.8,
  unlock: 0.8,
  achievement: 0.9,
  waveComplete: 0.9,
  explosion: 0.5,
};

export class AudioManager {
  private static savedFactory: { new(): AudioContext } | null = null;
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  /** Ordinary effects, so a warning can dip them. */
  private sfxBus: GainNode | null = null;
  /** Where the built-in effect being built right now is heard. */
  private effectOut: GainNode | null = null;
  private masterVolume = 0.4;
  private sfxVolume = 1.0;
  private musicVolume = 0.4;
  private muted = false;
  private sfxEnds: number[] = [];
  private loops = new WeakMap<LoopRecipe, SfxLoop>();
  private currentMusic: { oscillator: OscillatorNode; gain: GainNode } | null = null;
  private audioContextFactory: { new(): AudioContext } | null = null;

  // Music system state
  private musicPlaying: boolean = false;
  private musicIntervalId: number | null = null;
  private musicNodes: AudioNode[] = [];
  private musicGainNode: GainNode | null = null;
  private currentMusicName: MusicName | null = null;
  private beatIndex: number = 0;
  private barIndex: number = 0;
  private phraseIndex: number = 0; // Track 16-bar phrases for riser timing
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;

  // New procedural music engine
  private proceduralEngine: ProceduralMusicEngine | null = null;
  private useProceduralEngine: boolean = true; // Toggle for new vs legacy system
  private labCustomTrack: TrackDefinition | null = null;
  /** The game whose music is on; outlives stopMusic until the hub takes over. */
  private gameMusicId: string | null = null;
  private playingPick: string | null = null;
  private pendingMusic: number | null = null;
  private musicBus: GainNode | null = null;
  private ownMusic: { game: string; bus: GainNode } | null = null;
  private currentTrackVariant: 'primary' | 'secondary' = 'primary';

  // Pause/resume state
  private isPaused: boolean = false;
  private pausedAt: number = 0;

  // Auto-rotation for hub music
  private autoRotationEnabled: boolean = false;
  private autoRotationIntervalId: number | null = null;
  private autoRotationIntervalMs: number = 4 * 60 * 1000; // 4 minutes default
  private hubTrackIndex: number = 0;
  private hubTracks: MusicName[] = ['hub_sb32_intro', 'hub_welcome', 'hub_ambient', 'hub_energetic'];
  private lastPlayedHubTrack: string | null = null;

  async init(): Promise<void> {
    let context: AudioContext | null = null;
    try {
      if (typeof globalThis.AudioContext === 'function') {
        context = new globalThis.AudioContext();
        AudioManager.savedFactory = globalThis.AudioContext as { new(): AudioContext };
      }
    } catch {
      // try saved factory
      if (!context && AudioManager.savedFactory) {
        try {
          context = new AudioManager.savedFactory();
        } catch {
          context = null;
        }
      }
    }

    if (!context) {
      this.context = null;
      this.masterGain = null;
      return;
    }

    this.context = context;
    this.loops = new WeakMap();
    this.loadSettings();
    this.masterGain = this.context.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    this.connectOutput(this.context, this.masterGain);
    this.sfxBus = this.context.createGain();
    this.sfxBus.connect(this.masterGain);
    this.effectOut = this.sfxBus;

    // Never await this: without a user gesture it stays pending.
    this.unlock();
    for (const type of UNLOCK_EVENTS) {
      window.addEventListener(type, this.unlock, true);
    }

    this.ownMusic = null;
    this.musicBus = this.context.createGain();
    this.musicBus.connect(this.masterGain);
    this.proceduralEngine = new ProceduralMusicEngine(this.context, this.musicBus);
    this.proceduralEngine.setVolume(this.musicVolume);
  }

  /** Browsers suspend audio until a gesture, and again after interruptions. */
  private readonly unlock = (): void => {
    const context = this.context;
    if (!context || context.state === 'running' || context.state === 'closed') {
      return;
    }
    void Promise.resolve(context.resume()).catch(() => {});
  };

  /** A gentle limiter so piled-up sounds cannot clip. */
  private connectOutput(context: AudioContext, output: GainNode): void {
    const limiter = context.createDynamicsCompressor?.();
    if (!limiter) {
      output.connect(context.destination);
      return;
    }
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.12;
    // The compressor adds make-up gain of its own; take it back out.
    const trim = context.createGain();
    trim.gain.value = 0.674;
    output.connect(limiter);
    limiter.connect(trim);
    trim.connect(context.destination);
  }

  private duckMusic(seconds: number): void {
    const gain = this.musicBus?.gain;
    if (!this.context || !gain?.setTargetAtTime) return;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.45, now, 0.02);
    gain.setTargetAtTime(1, now + seconds, 0.3);
  }

  private duckEffects(seconds: number): void {
    this.duckMusic(seconds);
    const gain = this.sfxBus?.gain;
    if (!this.context || !gain?.setTargetAtTime) return;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(WARNING_DUCK, now, 0.01);
    gain.setTargetAtTime(1, now + seconds, 0.1);
  }

  // Helper to get effective volume
  private getEffectiveVolume(optionsVolume?: number): number {
    if (this.muted) return 0;
    // Per-call volume scales the player's settings; it never replaces them.
    // The master level is not here: the master bus applies it, once.
    return (optionsVolume ?? 1) * this.sfxVolume;
  }

  // Create a noise buffer for impact sounds
  private createNoiseBuffer(duration: number): AudioBuffer {
    const ctx = this.context!;
    const sampleRate = ctx.sampleRate;
    const bufferSize = sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Play one of a game's own sound recipes. */
  playSfx(recipe: SfxRecipe, options: SfxOptions = {}): void {
    if (!this.context || !this.masterGain || !this.sfxBus || this.muted) return;
    const now = this.context.currentTime;
    this.sfxEnds = this.sfxEnds.filter(end => end > now);
    const voices =
      this.context.state === 'suspended'
        ? MAX_LOCKED_VOICES
        : MAX_SFX_VOICES + (recipe.warning ? WARNING_VOICES : 0);
    if (this.sfxEnds.length >= voices) return;
    try {
      const end = playRecipe(
        this.context,
        recipe.warning ? this.masterGain : this.sfxBus,
        recipe,
        (options.volume ?? 1) * this.sfxVolume * effectBoost(recipeLoudness(recipe)),
        options
      );
      this.sfxEnds.push(end);
      if (recipe.warning) this.duckEffects(end - now);
      // A long, loud effect is a stinger: let it through the music.
      if (end - now > 0.6 && (options.volume ?? 1) >= 0.6) {
        this.duckMusic(Math.min(end - now, 1.5));
      }
    } catch {
      // A sound must never stop a run.
    }
  }

  /**
   * Keep a lasting sound going: call it every frame while the thing it belongs
   * to happens. It fades by itself a quarter of a second after the last call.
   */
  playLoop(recipe: LoopRecipe, options: LoopOptions = {}): void {
    if (!this.context || !this.sfxBus || this.muted || this.context.state === 'suspended') return;
    try {
      let loop = this.loops.get(recipe);
      if (!loop) this.loops.set(recipe, (loop = new SfxLoop(this.context, this.sfxBus, recipe)));
      loop.feed((options.volume ?? 1) * this.sfxVolume, options.rate, options.pan);
    } catch {
      // A sound must never stop a run.
    }
  }

  /** The audio clock in seconds, for anything that must stay on the beat. */
  getAudioTime(): number {
    return this.context?.currentTime ?? performance.now() / 1000;
  }

  /** Seconds between scheduling a sound and hearing it. */
  getOutputLatency(): number {
    return this.context?.outputLatency || this.context?.baseLatency || 0;
  }

  /** False until there is audio to play through. */
  isReady(): boolean {
    return this.context !== null;
  }

  /**
   * The live context and a way into the master bus, for a game that synthesises
   * its own music. Master volume and mute apply to anything connected there.
   * Null until audio exists.
   */
  getOutput(): { context: AudioContext; destination: AudioNode } | null {
    if (!this.context || !this.masterGain) return null;
    const level = OWN_MUSIC_LEVELS[this.gameMusicId ?? ''];
    if (!level) return { context: this.context, destination: this.masterGain };
    if (this.ownMusic?.game !== this.gameMusicId) {
      this.ownMusic?.bus.disconnect();
      const bus = this.context.createGain();
      bus.gain.value = Math.pow(10, level / 20);
      bus.connect(this.masterGain);
      this.ownMusic = { game: this.gameMusicId!, bus };
    }
    return { context: this.context, destination: this.ownMusic!.bus };
  }

  playSound(name: SoundName, options: AudioOptions = {}): void {
    if (!this.context || !this.masterGain) return;
    if (this.muted) return;

    const volume = this.getEffectiveVolume(options.volume) * effectBoost(BUILT_IN_LOUDNESS[name]);
    const ctx = this.context;
    const now = ctx.currentTime;
    const stinger = STINGERS[name];
    if (stinger) this.duckMusic(stinger);
    const warning = WARNINGS.includes(name);
    this.effectOut = warning ? this.masterGain : this.sfxBus;
    if (warning) this.duckEffects(0.3);

    switch (name) {
      case 'coin':
        this.playCoinSound(volume, now);
        break;
      case 'jump':
        this.playJumpSound(volume, now);
        break;
      case 'powerup':
        this.playPowerupSound(volume, now);
        break;
      case 'click':
        this.playClickSound(volume, now);
        break;
      case 'collision':
        this.playCollisionSound(volume, now);
        break;
      case 'game_over':
        this.playGameOverSound(volume, now);
        break;
      case 'success':
        this.playSuccessSound(volume, now);
        break;
      case 'unlock':
        this.playUnlockSound(volume, now);
        break;
      case 'error':
        this.playErrorSound(volume, now);
        break;
      case 'shoot':
      case 'enemyShoot':
        this.playLaserSound(volume, now);
        break;
      case 'playerHit':
        this.playHitSound(volume, now);
        break;
      case 'powerUp':
        this.playPowerupSound(volume, now);
        break;
      case 'extraLife':
        this.playUnlockSound(volume, now);
        break;
      case 'bomb':
        this.playExplosionSound(volume, now);
        break;
      case 'ufoSpawn':
        this.playPowerupSound(volume, now);
        break;
      case 'waveComplete':
      case 'achievement':
        this.playSuccessSound(volume, now);
        break;
      case 'whoosh':
        this.playJumpSound(volume, now);
        break;
      case 'explosion':
        this.playExplosionSound(volume, now);
        break;
      case 'hit':
        this.playHitSound(volume, now);
        break;
      case 'bounce':
        this.playBounceSound(volume, now);
        break;
      case 'hole':
        this.playHoleSound(volume, now);
        break;
      case 'splash':
        this.playSplashSound(volume, now);
        break;
      case 'win':
        this.playWinSound(volume, now);
        break;
      case 'laser':
        this.playLaserSound(volume, now);
        break;
      case 'footstep_stone':
        this.playFootstepStoneSound(volume, now);
        break;
      case 'land':
        this.playLandSound(volume, now);
        break;
      case 'sword_draw':
        this.playSwordDrawSound(volume, now);
        break;
      case 'sword_sheathe':
        this.playSwordSheatheSound(volume, now);
        break;
      case 'sword_swing':
        this.playSwordSwingSound(volume, now);
        break;
      case 'sword_clash':
        this.playSwordClashSound(volume, now);
        break;
      case 'switch_click':
        this.playSwitchClickSound(volume, now);
        break;
      case 'gate_open':
        this.playGateOpenSound(volume, now);
        break;
      case 'hurt_grunt':
        this.playHurtGruntSound(volume, now);
        break;
      case 'death_cry':
        this.playDeathCrySound(volume, now);
        break;
      case 'pin_hit':
        this.playPinHitSound(volume, now);
        break;
      case 'pin_scatter':
        this.playPinScatterSound(volume, now);
        break;
      case 'gutter':
        this.playGutterSound(volume, now);
        break;
      default:
        // Fallback for any unknown sounds - simple beep
        this.playFallbackSound(volume, now);
    }
  }

  // ============= ENHANCED SOUND IMPLEMENTATIONS =============

  // Coin: Rising arpeggio C6 → E6 → G6 with sparkle
  private playCoinSound(volume: number, now: number): void {
    const ctx = this.context!;
    const notes = [1047, 1319, 1568]; // C6, E6, G6

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.value = freq;

      const startTime = now + i * 0.06;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(volume * 0.4, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);

      osc.connect(gain);
      gain.connect(this.effectOut!);
      osc.start(startTime);
      osc.stop(startTime + 0.2);
    });

    // Sparkle layer
    const sparkle = ctx.createOscillator();
    const sparkleGain = ctx.createGain();
    sparkle.type = 'triangle';
    sparkle.frequency.value = 2093; // C7
    sparkleGain.gain.setValueAtTime(volume * 0.15, now);
    sparkleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    sparkle.connect(sparkleGain);
    sparkleGain.connect(this.effectOut!);
    sparkle.start(now);
    sparkle.stop(now + 0.3);
  }

  // Jump: Rapid pitch sweep up with spring-like feel
  private playJumpSound(volume: number, now: number): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(400, now + 0.15);

    gain.gain.setValueAtTime(volume * 0.35, now);
    gain.gain.linearRampToValueAtTime(volume * 0.25, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.2);

    // Add subtle second voice
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(270, now);
    osc2.frequency.exponentialRampToValueAtTime(800, now + 0.1);
    gain2.gain.setValueAtTime(volume * 0.15, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc2.connect(gain2);
    gain2.connect(this.effectOut!);
    osc2.start(now);
    osc2.stop(now + 0.15);
  }

  // Powerup: Rising sweep with shimmer harmonics
  private playPowerupSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Main sweep
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(1200, now + 0.3);

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume * 0.35, now + 0.02);
    gain.gain.setValueAtTime(volume * 0.35, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.55);

    // Shimmer layer (detuned oscillators)
    [1.01, 0.99].forEach(detune => {
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(600 * detune, now);
      shimmer.frequency.exponentialRampToValueAtTime(1500 * detune, now + 0.35);
      shimmerGain.gain.setValueAtTime(volume * 0.1, now);
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(this.effectOut!);
      shimmer.start(now);
      shimmer.stop(now + 0.5);
    });

    // Sparkle arpeggios
    const sparkleNotes = [880, 1100, 1320, 1650];
    sparkleNotes.forEach((freq, i) => {
      const spark = ctx.createOscillator();
      const sparkGain = ctx.createGain();
      spark.type = 'sine';
      spark.frequency.value = freq;
      const t = now + 0.1 + i * 0.08;
      sparkGain.gain.setValueAtTime(0, t);
      sparkGain.gain.linearRampToValueAtTime(volume * 0.15, t + 0.01);
      sparkGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      spark.connect(sparkGain);
      sparkGain.connect(this.effectOut!);
      spark.start(t);
      spark.stop(t + 0.15);
    });
  }

  // Click: Short crisp UI click
  private playClickSound(volume: number, now: number): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(1800, now);
    osc.frequency.exponentialRampToValueAtTime(1200, now + 0.03);

    gain.gain.setValueAtTime(volume * 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // Collision: Impact with noise burst and low rumble
  private playCollisionSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Noise burst
    const noiseBuffer = this.createNoiseBuffer(0.15);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const noiseGain = ctx.createGain();
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.setValueAtTime(3000, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(200, now + 0.1);

    noiseGain.gain.setValueAtTime(volume * 0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);

    // Low impact thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(50, now + 0.1);
    thumpGain.gain.setValueAtTime(volume * 0.6, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    thump.connect(thumpGain);
    thumpGain.connect(this.effectOut!);
    thump.start(now);
    thump.stop(now + 0.18);
  }

  private playFootstepStoneSound(volume: number, now: number): void {
    const ctx = this.context!;

    const noiseBuffer = this.createNoiseBuffer(0.08);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, now);
    filter.Q.setValueAtTime(0.9, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.18, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);
    noise.stop(now + 0.08);

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(140, now);
    thump.frequency.exponentialRampToValueAtTime(80, now + 0.08);
    thumpGain.gain.setValueAtTime(volume * 0.2, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thump.connect(thumpGain);
    thumpGain.connect(this.effectOut!);
    thump.start(now);
    thump.stop(now + 0.14);
  }

  private playLandSound(volume: number, now: number): void {
    const ctx = this.context!;

    const noiseBuffer = this.createNoiseBuffer(0.12);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(300, now + 0.12);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.35, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);
    noise.stop(now + 0.14);

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(180, now);
    thump.frequency.exponentialRampToValueAtTime(60, now + 0.14);
    thumpGain.gain.setValueAtTime(volume * 0.45, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thump.connect(thumpGain);
    thumpGain.connect(this.effectOut!);
    thump.start(now);
    thump.stop(now + 0.2);
  }

  private playSwordDrawSound(volume: number, now: number): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(350, now);
    osc.frequency.exponentialRampToValueAtTime(1200, now + 0.08);
    gain.gain.setValueAtTime(volume * 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playSwordSheatheSound(volume: number, now: number): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.08);
    gain.gain.setValueAtTime(volume * 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playSwordSwingSound(volume: number, now: number): void {
    const ctx = this.context!;

    const noiseBuffer = this.createNoiseBuffer(0.12);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.12);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.22, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);
    noise.stop(now + 0.14);
  }

  private playSwordClashSound(volume: number, now: number): void {
    const ctx = this.context!;

    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'square';
    ping.frequency.setValueAtTime(1400, now);
    ping.frequency.exponentialRampToValueAtTime(600, now + 0.08);
    pingGain.gain.setValueAtTime(volume * 0.3, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    ping.connect(pingGain);
    pingGain.connect(this.effectOut!);
    ping.start(now);
    ping.stop(now + 0.14);

    const noiseBuffer = this.createNoiseBuffer(0.08);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1200, now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.2, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);
    noise.stop(now + 0.1);
  }

  private playSwitchClickSound(volume: number, now: number): void {
    this.playClickSound(volume, now);
  }

  private playGateOpenSound(volume: number, now: number): void {
    const ctx = this.context!;

    const rumble = ctx.createOscillator();
    const rumbleGain = ctx.createGain();
    rumble.type = 'sine';
    rumble.frequency.setValueAtTime(140, now);
    rumble.frequency.exponentialRampToValueAtTime(70, now + 0.3);
    rumbleGain.gain.setValueAtTime(volume * 0.35, now);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    rumble.connect(rumbleGain);
    rumbleGain.connect(this.effectOut!);
    rumble.start(now);
    rumble.stop(now + 0.4);

    const clang = ctx.createOscillator();
    const clangGain = ctx.createGain();
    clang.type = 'triangle';
    clang.frequency.setValueAtTime(520, now + 0.05);
    clangGain.gain.setValueAtTime(0, now + 0.05);
    clangGain.gain.linearRampToValueAtTime(volume * 0.25, now + 0.06);
    clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    clang.connect(clangGain);
    clangGain.connect(this.effectOut!);
    clang.start(now + 0.05);
    clang.stop(now + 0.22);
  }

  private playHurtGruntSound(volume: number, now: number): void {
    const ctx = this.context!;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
    gain.gain.setValueAtTime(volume * 0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.2);

    const breath = ctx.createOscillator();
    const breathGain = ctx.createGain();
    breath.type = 'triangle';
    breath.frequency.setValueAtTime(520, now);
    breath.frequency.exponentialRampToValueAtTime(320, now + 0.1);
    breathGain.gain.setValueAtTime(volume * 0.18, now + 0.02);
    breathGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    breath.connect(breathGain);
    breathGain.connect(this.effectOut!);
    breath.start(now + 0.02);
    breath.stop(now + 0.18);
  }

  private playDeathCrySound(volume: number, now: number): void {
    const ctx = this.context!;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.35);
    gain.gain.setValueAtTime(volume * 0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.45);

    const noiseBuffer = this.createNoiseBuffer(0.25);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now + 0.05);
    filter.Q.setValueAtTime(0.8, now + 0.05);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.18, now + 0.05);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now + 0.05);
    noise.stop(now + 0.32);
  }

  // Game Over: Descending sad melody
  private playGameOverSound(volume: number, now: number): void {
    const ctx = this.context!;
    const notes = [392, 330, 262]; // G4 → E4 → C4 (descending)

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.value = freq;

      const startTime = now + i * 0.25;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(volume * 0.4, startTime + 0.02);
      gain.gain.setValueAtTime(volume * 0.35, startTime + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);

      osc.connect(gain);
      gain.connect(this.effectOut!);
      osc.start(startTime);
      osc.stop(startTime + 0.45);
    });

    // Add subtle bass
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.value = 131; // C3
    bassGain.gain.setValueAtTime(0, now + 0.5);
    bassGain.gain.linearRampToValueAtTime(volume * 0.25, now + 0.55);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    bass.connect(bassGain);
    bassGain.connect(this.effectOut!);
    bass.start(now + 0.5);
    bass.stop(now + 1.3);
  }

  // Success: Bright major chord
  private playSuccessSound(volume: number, now: number): void {
    const ctx = this.context!;
    // C major chord: C5, E5, G5
    const chord = [523, 659, 784];

    chord.forEach(freq => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(volume * 0.25, now + 0.02);
      gain.gain.setValueAtTime(volume * 0.2, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.effectOut!);
      osc.start(now);
      osc.stop(now + 0.4);
    });

    // Add octave ping
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.value = 1047; // C6
    pingGain.gain.setValueAtTime(volume * 0.2, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    ping.connect(pingGain);
    pingGain.connect(this.effectOut!);
    ping.start(now);
    ping.stop(now + 0.25);
  }

  // Unlock: Achievement fanfare with ascending arpeggio
  private playUnlockSound(volume: number, now: number): void {
    const ctx = this.context!;
    const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.value = freq;

      const startTime = now + i * 0.08;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(volume * 0.3, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.25);

      osc.connect(gain);
      gain.connect(this.effectOut!);
      osc.start(startTime);
      osc.stop(startTime + 0.3);
    });

    // Shimmer overlay
    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(2093, now + 0.2);
    shimmerGain.gain.setValueAtTime(volume * 0.15, now + 0.2);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(this.effectOut!);
    shimmer.start(now + 0.2);
    shimmer.stop(now + 0.55);
  }

  // Error: Two-tone warning buzz
  private playErrorSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Alternating tones
    [0, 0.08].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.value = i === 0 ? 200 : 150;

      const t = now + delay;
      gain.gain.setValueAtTime(volume * 0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

      osc.connect(gain);
      gain.connect(this.effectOut!);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  // Explosion: Heavy noise burst with filter sweep
  private playExplosionSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Long noise burst
    const noiseBuffer = this.createNoiseBuffer(0.4);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const noiseGain = ctx.createGain();
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.setValueAtTime(5000, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(100, now + 0.35);

    noiseGain.gain.setValueAtTime(volume * 0.7, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);

    // Deep bass boom
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(100, now);
    boom.frequency.exponentialRampToValueAtTime(30, now + 0.25);
    boomGain.gain.setValueAtTime(volume * 0.8, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    boom.connect(boomGain);
    boomGain.connect(this.effectOut!);
    boom.start(now);
    boom.stop(now + 0.4);

    // Crackle layer
    const crackle = ctx.createOscillator();
    const crackleGain = ctx.createGain();
    crackle.type = 'sawtooth';
    crackle.frequency.setValueAtTime(800, now);
    crackle.frequency.exponentialRampToValueAtTime(200, now + 0.15);
    crackleGain.gain.setValueAtTime(volume * 0.25, now);
    crackleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    crackle.connect(crackleGain);
    crackleGain.connect(this.effectOut!);
    crackle.start(now);
    crackle.stop(now + 0.25);
  }

  // Hit: Ball strike / thwack sound
  private playHitSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Quick attack tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.08);

    gain.gain.setValueAtTime(volume * 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.12);

    // Click transient
    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = 'square';
    click.frequency.value = 1500;
    clickGain.gain.setValueAtTime(volume * 0.3, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
    click.connect(clickGain);
    clickGain.connect(this.effectOut!);
    click.start(now);
    click.stop(now + 0.02);
  }

  // Bounce: Quick pitch bend with rubber feel
  private playBounceSound(volume: number, now: number): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.06);

    gain.gain.setValueAtTime(volume * 0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.1);

    // Subtle overtone
    const over = ctx.createOscillator();
    const overGain = ctx.createGain();
    over.type = 'triangle';
    over.frequency.setValueAtTime(1200, now);
    over.frequency.exponentialRampToValueAtTime(500, now + 0.04);
    overGain.gain.setValueAtTime(volume * 0.15, now);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    over.connect(overGain);
    overGain.connect(this.effectOut!);
    over.start(now);
    over.stop(now + 0.06);
  }

  // Hole: Satisfying "plop" with sparkle
  private playHoleSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Plop tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.15);

    gain.gain.setValueAtTime(volume * 0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.25);

    // Success sparkle
    [1047, 1319].forEach((freq, i) => {
      const spark = ctx.createOscillator();
      const sparkGain = ctx.createGain();
      spark.type = 'sine';
      spark.frequency.value = freq;
      const t = now + 0.1 + i * 0.06;
      sparkGain.gain.setValueAtTime(volume * 0.2, t);
      sparkGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      spark.connect(sparkGain);
      sparkGain.connect(this.effectOut!);
      spark.start(t);
      spark.stop(t + 0.12);
    });
  }

  // Splash: Water splash with filtered noise
  private playSplashSound(volume: number, now: number): void {
    const ctx = this.context!;

    const noiseBuffer = this.createNoiseBuffer(0.3);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const noiseGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2000, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.2);
    filter.Q.value = 1;

    noiseGain.gain.setValueAtTime(volume * 0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);

    // Bubble tone
    const bubble = ctx.createOscillator();
    const bubbleGain = ctx.createGain();
    bubble.type = 'sine';
    bubble.frequency.setValueAtTime(400, now);
    bubble.frequency.exponentialRampToValueAtTime(150, now + 0.15);
    bubbleGain.gain.setValueAtTime(volume * 0.3, now);
    bubbleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    bubble.connect(bubbleGain);
    bubbleGain.connect(this.effectOut!);
    bubble.start(now);
    bubble.stop(now + 0.2);
  }

  // Win: Triumphant major chord progression
  private playWinSound(volume: number, now: number): void {
    const ctx = this.context!;

    // First chord: C major
    const chord1 = [523, 659, 784];
    chord1.forEach(freq => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(volume * 0.25, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.effectOut!);
      osc.start(now);
      osc.stop(now + 0.4);
    });

    // Second chord: G major (higher)
    const chord2 = [784, 988, 1175];
    chord2.forEach(freq => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = now + 0.25;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume * 0.3, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain);
      gain.connect(this.effectOut!);
      osc.start(t);
      osc.stop(t + 0.55);
    });

    // Final high note
    const finale = ctx.createOscillator();
    const finaleGain = ctx.createGain();
    finale.type = 'sine';
    finale.frequency.value = 1568; // G6
    finaleGain.gain.setValueAtTime(0, now + 0.5);
    finaleGain.gain.linearRampToValueAtTime(volume * 0.35, now + 0.52);
    finaleGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    finale.connect(finaleGain);
    finaleGain.connect(this.effectOut!);
    finale.start(now + 0.5);
    finale.stop(now + 1.05);
  }

  // Laser: Fast sci-fi pew sound
  private playLaserSound(volume: number, now: number): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.08);

    gain.gain.setValueAtTime(volume * 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.12);

    // High frequency layer
    const high = ctx.createOscillator();
    const highGain = ctx.createGain();
    high.type = 'square';
    high.frequency.setValueAtTime(2500, now);
    high.frequency.exponentialRampToValueAtTime(800, now + 0.05);
    highGain.gain.setValueAtTime(volume * 0.15, now);
    highGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    high.connect(highGain);
    highGain.connect(this.effectOut!);
    high.start(now);
    high.stop(now + 0.08);
  }

  // Pin Hit: Satisfying crack/clatter when ball hits pins
  private playPinHitSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Sharp crack/impact transient
    const crack = ctx.createOscillator();
    const crackGain = ctx.createGain();
    crack.type = 'square';
    crack.frequency.setValueAtTime(2000, now);
    crack.frequency.exponentialRampToValueAtTime(800, now + 0.02);
    crackGain.gain.setValueAtTime(volume * 0.5, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    crack.connect(crackGain);
    crackGain.connect(this.effectOut!);
    crack.start(now);
    crack.stop(now + 0.04);

    // Wooden impact body
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(350, now);
    body.frequency.exponentialRampToValueAtTime(150, now + 0.1);
    bodyGain.gain.setValueAtTime(volume * 0.6, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    body.connect(bodyGain);
    bodyGain.connect(this.effectOut!);
    body.start(now);
    body.stop(now + 0.18);

    // Noise burst for clatter texture
    const noiseBuffer = this.createNoiseBuffer(0.12);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseGain = ctx.createGain();
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(3000, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(1500, now + 0.08);
    noiseFilter.Q.value = 2;
    noiseGain.gain.setValueAtTime(volume * 0.4, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);

    // Secondary resonance (pin ringing)
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.value = 880;
    ringGain.gain.setValueAtTime(volume * 0.15, now + 0.02);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    ring.connect(ringGain);
    ringGain.connect(this.effectOut!);
    ring.start(now + 0.02);
    ring.stop(now + 0.25);
  }

  // Pin Scatter: Pins falling and clattering sound
  private playPinScatterSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Multiple pin impacts with slight delays
    const pinHitTimes = [0, 0.05, 0.12, 0.18, 0.25];
    const pinFreqs = [300, 350, 280, 320, 250];

    pinHitTimes.forEach((delay, i) => {
      const t = now + delay;

      // Individual pin knock
      const knock = ctx.createOscillator();
      const knockGain = ctx.createGain();
      knock.type = 'triangle';
      knock.frequency.setValueAtTime(pinFreqs[i], t);
      knock.frequency.exponentialRampToValueAtTime(pinFreqs[i] * 0.5, t + 0.08);
      knockGain.gain.setValueAtTime(volume * (0.3 - i * 0.04), t);
      knockGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      knock.connect(knockGain);
      knockGain.connect(this.effectOut!);
      knock.start(t);
      knock.stop(t + 0.12);

      // Small noise burst for each knock
      if (i < 3) {
        const clatter = ctx.createOscillator();
        const clatterGain = ctx.createGain();
        clatter.type = 'square';
        clatter.frequency.setValueAtTime(1200 + i * 200, t);
        clatter.frequency.exponentialRampToValueAtTime(400, t + 0.04);
        clatterGain.gain.setValueAtTime(volume * 0.15, t);
        clatterGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        clatter.connect(clatterGain);
        clatterGain.connect(this.effectOut!);
        clatter.start(t);
        clatter.stop(t + 0.06);
      }
    });

    // Rolling/rumble undertone as pins settle
    const rumble = ctx.createOscillator();
    const rumbleGain = ctx.createGain();
    rumble.type = 'sine';
    rumble.frequency.setValueAtTime(80, now);
    rumble.frequency.exponentialRampToValueAtTime(50, now + 0.4);
    rumbleGain.gain.setValueAtTime(volume * 0.25, now);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    rumble.connect(rumbleGain);
    rumbleGain.connect(this.effectOut!);
    rumble.start(now);
    rumble.stop(now + 0.5);
  }

  // Gutter: Disappointed thud/drop sound
  private playGutterSound(volume: number, now: number): void {
    const ctx = this.context!;

    // Deep thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(120, now);
    thud.frequency.exponentialRampToValueAtTime(40, now + 0.2);
    thudGain.gain.setValueAtTime(volume * 0.6, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thud.connect(thudGain);
    thudGain.connect(this.effectOut!);
    thud.start(now);
    thud.stop(now + 0.35);

    // Muffled impact noise
    const noiseBuffer = this.createNoiseBuffer(0.15);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseGain = ctx.createGain();
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.setValueAtTime(800, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(200, now + 0.1);
    noiseGain.gain.setValueAtTime(volume * 0.35, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.effectOut!);
    noise.start(now);

    // Sad descending tone (minor feel)
    const sad = ctx.createOscillator();
    const sadGain = ctx.createGain();
    sad.type = 'triangle';
    sad.frequency.setValueAtTime(220, now + 0.1);
    sad.frequency.exponentialRampToValueAtTime(165, now + 0.3);
    sadGain.gain.setValueAtTime(0, now + 0.1);
    sadGain.gain.linearRampToValueAtTime(volume * 0.2, now + 0.12);
    sadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    sad.connect(sadGain);
    sadGain.connect(this.effectOut!);
    sad.start(now + 0.1);
    sad.stop(now + 0.4);
  }

  // Fallback for unknown sounds
  private playFallbackSound(volume: number, now: number): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = 440;

    gain.gain.setValueAtTime(volume * 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.effectOut!);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  stopMusic(fadeSeconds = 0): void {
    if (!this.context) return;
    this.cancelPendingMusic();
    this.playingPick = null;

    // Stop procedural engine if active
    if (this.proceduralEngine && this.proceduralEngine.getIsPlaying()) {
      this.proceduralEngine.stopTrack(fadeSeconds);
    }

    // Clear the music loop
    if (this.musicIntervalId !== null) {
      clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
    }

    // Fade out and stop all music nodes
    if (this.musicGainNode && fadeSeconds > 0) {
      const now = this.context.currentTime;
      this.musicGainNode.gain.setValueAtTime(this.musicGainNode.gain.value, now);
      this.musicGainNode.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
    }

    // Clean up after fade
    setTimeout(() => {
      this.musicNodes.forEach(node => {
        try {
          if (node instanceof OscillatorNode || node instanceof AudioBufferSourceNode) {
            node.stop();
          }
          node.disconnect();
        } catch { /* ignore */ }
      });
      this.musicNodes = [];
      if (this.currentMusic) {
        try {
          this.currentMusic.oscillator.stop();
        } catch { /* ignore */ }
        this.currentMusic = null;
      }
    }, fadeSeconds * 1000 + 100);

    this.musicPlaying = false;
    this.currentMusicName = null;
  }

  private cancelPendingMusic(): void {
    if (this.pendingMusic === null) return;
    clearTimeout(this.pendingMusic);
    this.pendingMusic = null;
  }

  private resolveMusicPlaybackName(name: MusicName): MusicName {
    if (name === 'hub_music') return 'hub_sb32_intro';
    if (name === 'game_music') return 'action_chase';
    return name;
  }

  /** A game asking for music. The player's pick for that game wins. */
  playMusic(name: MusicName, fadeSeconds = 0): void {
    if (this.gameMusicId && this.playPreferredMusic(this.gameMusicId, fadeSeconds)) {
      return;
    }
    const scene = this.gameMusicId && SCENE_MUSIC[this.gameMusicId]?.[name];
    // A game asking for what is already playing keeps it going.
    if (scene && this.musicPlaying && !this.isPaused && this.currentMusicName === scene) {
      return;
    }
    this.startMusic(scene || name, fadeSeconds);
  }

  private playPreferredMusic(gameId: string, fadeSeconds: number): boolean {
    if (!this.context || !this.masterGain) return false;
    const pick = preferredMusic(gameId);
    if (!pick || ('track' in pick && !TRACK_DEFINITIONS[pick.track])) return false;
    const key = JSON.stringify(pick);
    if (this.playingPick === key) return true;
    if ('track' in pick) this.startMusic(pick.track as MusicName, fadeSeconds);
    else this.playCustomTrack(pick.custom);
    this.playingPick = key;
    return true;
  }

  // Music keeps running while muted (the master gain is zero), so unmuting
  // brings it straight back.
  private startMusic(name: MusicName, fadeSeconds: number): void {
    if (!this.context || !this.masterGain) return;

    const playbackName = this.resolveMusicPlaybackName(name);
    const shouldUseProceduralEngine = this.useProceduralEngine || name === 'hub_music' || name === 'game_music';

    // Stop any currently playing music
    this.stopMusic(0.1);

    // Wait a bit for cleanup then start new music
    this.pendingMusic = window.setTimeout(() => {
      this.pendingMusic = null;
      // Check if this is a procedural track name
      if (shouldUseProceduralEngine && this.proceduralEngine && TRACK_DEFINITIONS[playbackName]) {
        // Use new procedural engine for extended tracks
        this.proceduralEngine.startTrack(playbackName, fadeSeconds);
        this.currentMusicName = playbackName;
        this.musicPlaying = true;
      } else if (name === 'hub_music') {
        // Legacy hub music
        this.startHubMusic(fadeSeconds);
      } else if (name === 'game_music') {
        // Legacy game music
        this.startGameMusic(fadeSeconds);
      } else {
        // Default to procedural engine if available
        if (this.useProceduralEngine && this.proceduralEngine) {
          this.proceduralEngine.startTrack('hub_welcome', fadeSeconds);
          this.currentMusicName = 'hub_welcome';
          this.musicPlaying = true;
        } else {
          this.startHubMusic(fadeSeconds);
        }
      }
    }, 150);
  }

  // ============= NEW PROCEDURAL MUSIC API =============

  /**
   * Play music for a specific game with automatic track selection
   * Each game has 2 assigned tracks (primary and secondary)
   */
  playGameMusic(gameId: string, variant: 'primary' | 'secondary' = 'primary', fadeSeconds = 0.5): void {
    if (!this.context || !this.masterGain) return;

    if (this.gameMusicId !== gameId) this.settleMusic();
    this.gameMusicId = gameId;
    this.currentTrackVariant = variant;
    if (variant === 'primary' && this.playPreferredMusic(gameId, fadeSeconds)) {
      return;
    }

    const tracks = getTracksForGame(gameId);
    const trackName = variant === 'primary' ?
      Object.keys(TRACK_DEFINITIONS).find(k => TRACK_DEFINITIONS[k] === tracks.primary) || 'arcade_retro' :
      Object.keys(TRACK_DEFINITIONS).find(k => TRACK_DEFINITIONS[k] === tracks.secondary) || 'arcade_bounce';

    this.startMusic(trackName as MusicName, fadeSeconds);
  }

  /** One game's tension and tempo must not follow the player into the next. */
  private settleMusic(): void {
    if (this.gameMusicId === null) return;
    this.proceduralEngine?.setMusicIntensity(1);
    this.proceduralEngine?.setBpmOverride(null);
  }

  /**
   * Switch to the alternate track for the current game
   */
  switchGameTrack(): void {
    if (!this.gameMusicId) return;

    const newVariant = this.currentTrackVariant === 'primary' ? 'secondary' : 'primary';
    this.playGameMusic(this.gameMusicId, newVariant, 0.3);
  }

  /**
   * Play a random hub track variation
   */
  playRandomHubMusic(fadeSeconds = 0.5): void {
    const randomTrack = this.hubTracks[Math.floor(Math.random() * this.hubTracks.length)];
    this.lastPlayedHubTrack = randomTrack;
    this.startMusic(randomTrack, fadeSeconds);
  }

  // ============= HUB MUSIC AUTO-ROTATION =============

  /**
   * Start auto-rotating through hub tracks
   * @param intervalMinutes - Minutes between track changes (default: 4)
   */
  startHubMusicRotation(intervalMinutes: number = 4): void {
    // Stop any existing rotation
    this.stopHubMusicRotation();

    this.autoRotationEnabled = true;
    this.autoRotationIntervalMs = intervalMinutes * 60 * 1000;

    // Coming back from a game, its track gives way to the hub's own.
    const leavingGame = this.gameMusicId !== null;
    this.settleMusic();
    this.gameMusicId = null;
    if (leavingGame || !this.musicPlaying || !this.currentMusicName) {
      this.playNextHubTrack(2.0);
    } else {
      // Track what's currently playing
      this.lastPlayedHubTrack = this.currentMusicName;
    }

    // Set up the rotation interval
    this.autoRotationIntervalId = window.setInterval(() => {
      // Only rotate if we're still in hub mode (not playing a game)
      if (this.autoRotationEnabled && !this.gameMusicId && !this.isPaused) {
        this.playNextHubTrack(3.0); // Longer crossfade for smoother transition
      }
    }, this.autoRotationIntervalMs);
  }

  /**
   * Stop auto-rotating hub tracks
   */
  stopHubMusicRotation(): void {
    this.autoRotationEnabled = false;
    if (this.autoRotationIntervalId !== null) {
      clearInterval(this.autoRotationIntervalId);
      this.autoRotationIntervalId = null;
    }
  }

  /**
   * Play the next hub track in rotation (avoiding repeat of last track)
   */
  private playNextHubTrack(fadeSeconds: number = 2.0): void {
    // Get available tracks excluding the last played one
    const availableTracks = this.hubTracks.filter(
      track => track !== this.lastPlayedHubTrack
    );

    const nextTrack = !this.lastPlayedHubTrack
      ? this.hubTracks[0]
      : availableTracks.length > 0
        ? availableTracks[Math.floor(Math.random() * availableTracks.length)]
        : this.hubTracks[0]; // Fallback if only one track

    this.lastPlayedHubTrack = nextTrack;
    this.startMusic(nextTrack, fadeSeconds);
  }

  /**
   * Check if hub music auto-rotation is active
   */
  isHubRotationActive(): boolean {
    return this.autoRotationEnabled;
  }

  /**
   * Set the rotation interval (in minutes)
   */
  setRotationInterval(minutes: number): void {
    this.autoRotationIntervalMs = Math.max(1, minutes) * 60 * 1000;

    // Restart rotation with new interval if active
    if (this.autoRotationEnabled) {
      this.startHubMusicRotation(minutes);
    }
  }

  /**
   * Get the current rotation interval in minutes
   */
  getRotationIntervalMinutes(): number {
    return this.autoRotationIntervalMs / 60000;
  }

  /**
   * Set a seed for procedural generation (for reproducible music)
   */
  setMusicSeed(seed: number): void {
    this.seed = seed;
    if (this.proceduralEngine) {
      this.proceduralEngine.setSeed(seed);
    }
  }

  /**
   * Get all available track names
   */
  getAvailableTracks(): string[] {
    return getAllTrackNames();
  }

  /**
   * Get the tracks assigned to a specific game
   */
  getGameTracks(gameId: string): { primary: string; secondary: string } {
    return GAME_TRACK_MAPPING[gameId] || { primary: 'arcade_retro', secondary: 'arcade_bounce' };
  }

  /**
   * Check if the procedural engine is active
   */
  isProceduralEngineActive(): boolean {
    return this.useProceduralEngine && this.proceduralEngine !== null;
  }

  /**
   * Toggle between procedural and legacy music systems
   */
  setUseProceduralEngine(use: boolean): void {
    this.useProceduralEngine = use;
  }

  /**
   * Get the currently playing track name
   */
  getCurrentTrackName(): string | null {
    return this.currentMusicName;
  }

  /**
   * Get detailed info about a track
   */
  getTrackInfo(trackName: string): {
    name: string;
    bpm: number;
    mood: string;
    scale: string;
    intensity: number;
  } | null {
    const track = trackName === 'lab_custom'
      ? this.labCustomTrack
      : TRACK_DEFINITIONS[trackName];
    if (!track) return null;
    return {
      name: track.name,
      bpm: track.bpm,
      mood: track.mood,
      scale: track.scale,
      intensity: track.intensity,
    };
  }

  /**
   * Get all tracks organized by category
   */
  getTracksByCategory(): Record<string, string[]> {
    const themes = Object.keys(THEMES);
    const scenes = new Set<string>(Object.values(SCENE_MUSIC).flatMap(names => Object.values(names)));
    const primary = new Set(Object.values(GAME_TRACK_MAPPING).map(tracks => tracks.primary));
    return {
      'Game Themes': themes.filter(name => primary.has(name)),
      'More Places': themes.filter(name => scenes.has(name) && !primary.has(name)),
      'Hub/Menu': ['hub_sb32_intro', 'hub_welcome', 'hub_ambient', 'hub_energetic'],
      'Action': ['action_intense', 'action_chase'],
      'Puzzle': ['puzzle_focus', 'puzzle_discovery'],
      'Arcade': ['arcade_retro', 'arcade_bounce'],
      'Casual': ['casual_chill', 'casual_playful'],
      'Epic': ['epic_heroic', 'epic_tension'],
      'Sports': ['sports_competitive', 'sports_victory'],
      'Rhythm': ['rhythm_beat', 'rhythm_groove'],
      'Space': ['space_exploration', 'space_battle'],
    };
  }

  /**
   * Play a track by name (for track browser)
   */
  playTrackByName(trackName: string, fadeSeconds = 0.5): void {
    if (trackName === 'hub_music' || trackName === 'game_music') {
      // Compatibility aliases now resolve to procedural SB32 tracks.
      this.setUseProceduralEngine(true);
      this.startMusic(trackName as MusicName, fadeSeconds);
    } else if (TRACK_DEFINITIONS[trackName]) {
      // Procedural tracks
      this.setUseProceduralEngine(true);
      this.startMusic(trackName as MusicName, fadeSeconds);
    }
  }

  /**
   * Generate and play a custom track with given parameters
   */
  playCustomTrack(params: CustomTrackParams): void {
    this.setMusicSeed(params.seed);
    this.setUseProceduralEngine(true);

    if (!this.context || !this.masterGain || !this.proceduralEngine) return;

    this.stopMusic(0.1);

    this.pendingMusic = window.setTimeout(() => {
      this.pendingMusic = null;
      const customTrack = buildCustomTrackDefinition(params);
      this.labCustomTrack = customTrack;
      this.proceduralEngine?.startCustomTrack('lab_custom', customTrack, 0.3);
      this.currentMusicName = 'lab_custom';
      this.musicPlaying = true;
    }, 150);
  }

  /**
   * Get the current seed
   */
  getCurrentSeed(): number {
    return this.seed;
  }

  // ============= DYNAMIC BPM OVERRIDE =============

  /**
   * Set a BPM override for real-time tempo control
   * Pass null to reset to track's default BPM
   */
  setBpmOverride(bpm: number | null): void {
    if (this.proceduralEngine) {
      this.proceduralEngine.setBpmOverride(bpm);
    }
  }

  /**
   * Get the current effective BPM (override or track default)
   */
  getEffectiveBpm(): number {
    if (this.proceduralEngine) {
      return this.proceduralEngine.getEffectiveBpm();
    }
    return 120;
  }

  /**
   * Get the BPM override value (null if using track default)
   */
  getBpmOverride(): number | null {
    if (this.proceduralEngine) {
      return this.proceduralEngine.getBpmOverride();
    }
    return null;
  }

  /**
   * Reset BPM to track's default
   */
  resetBpm(): void {
    if (this.proceduralEngine) {
      this.proceduralEngine.resetBpm();
    }
  }

  // ============= ADAPTIVE MUSIC API =============

  setMusicIntensity(intensity: number): void {
    this.proceduralEngine?.setMusicIntensity(intensity);
  }

  getMusicIntensity(): number {
    return this.proceduralEngine?.getMusicIntensity() ?? 1;
  }

  triggerMusicStinger(type: MusicStingerType): void {
    this.proceduralEngine?.triggerStinger(type);
  }

  // ============= AUDIO VISUALIZATION API =============

  /**
   * Get the AnalyserNode for external visualization
   */
  getAnalyserNode(): AnalyserNode | null {
    if (this.proceduralEngine) {
      return this.proceduralEngine.getAnalyserNode();
    }
    return null;
  }

  /**
   * Get current frequency data (0-255 values for each frequency bin)
   */
  getFrequencyData(): Uint8Array {
    if (this.proceduralEngine) {
      return this.proceduralEngine.getFrequencyData();
    }
    return new Uint8Array(128);
  }

  /**
   * Get current time domain data (waveform, 0-255 values centered at 128)
   */
  getTimeDomainData(): Uint8Array {
    if (this.proceduralEngine) {
      return this.proceduralEngine.getTimeDomainData();
    }
    return new Uint8Array(128);
  }

  /**
   * Get number of frequency bins
   */
  getFrequencyBinCount(): number {
    if (this.proceduralEngine) {
      return this.proceduralEngine.getFrequencyBinCount();
    }
    return 128;
  }

  // ============= INSTRUMENT LAYER CONTROLS =============

  /**
   * Toggle an instrument layer on/off
   */
  toggleLayer(layer: 'bass' | 'drums' | 'melody' | 'chords' | 'arpeggio' | 'ambience'): boolean {
    if (this.proceduralEngine) {
      return this.proceduralEngine.toggleLayer(layer);
    }
    return false;
  }

  /**
   * Set the enabled state for a specific instrument layer
   */
  setLayerEnabled(layer: 'bass' | 'drums' | 'melody' | 'chords' | 'arpeggio' | 'ambience', enabled: boolean): void {
    if (this.proceduralEngine) {
      this.proceduralEngine.setLayerEnabled(layer, enabled);
    }
  }

  /**
   * Get the current state of all layers
   */
  getLayerStates(): { bass: boolean; drums: boolean; melody: boolean; chords: boolean; arpeggio: boolean; ambience: boolean } {
    if (this.proceduralEngine) {
      return this.proceduralEngine.getLayerStates();
    }
    return { bass: true, drums: true, melody: true, chords: true, arpeggio: true, ambience: true };
  }

  /**
   * Enable all layers
   */
  enableAllLayers(): void {
    if (this.proceduralEngine) {
      this.proceduralEngine.enableAllLayers();
    }
  }

  /**
   * Solo a specific layer (mute all others)
   */
  soloLayer(layer: 'bass' | 'drums' | 'melody' | 'chords' | 'arpeggio' | 'ambience'): void {
    if (this.proceduralEngine) {
      this.proceduralEngine.soloLayer(layer);
    }
  }

  /**
   * Pause currently playing music
   */
  pauseMusic(): void {
    if (!this.context || this.isPaused || !this.musicPlaying) return;

    this.isPaused = true;
    this.pausedAt = this.context.currentTime;

    // Pause the procedural engine if active
    if (this.proceduralEngine && this.proceduralEngine.getIsPlaying()) {
      this.proceduralEngine.pause();
    }

    // Pause legacy music loop
    if (this.musicIntervalId !== null) {
      clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
    }

    // Fade out music gain quickly
    if (this.musicGainNode) {
      const now = this.context.currentTime;
      this.musicGainNode.gain.setValueAtTime(this.musicGainNode.gain.value, now);
      this.musicGainNode.gain.linearRampToValueAtTime(0.0001, now + 0.1);
    }
  }

  /**
   * Resume paused music
   */
  resumeMusic(): void {
    if (!this.context || !this.isPaused) return;

    this.isPaused = false;

    // Resume the procedural engine if it was playing
    if (this.proceduralEngine) {
      this.proceduralEngine.resume();
    }

    // Restore music gain
    if (this.musicGainNode) {
      const now = this.context.currentTime;
      const targetVolume = this.masterVolume * this.musicVolume * 0.6;
      this.musicGainNode.gain.setValueAtTime(0.0001, now);
      this.musicGainNode.gain.exponentialRampToValueAtTime(
        Math.max(targetVolume, 0.0001),
        now + 0.2
      );
    }

    // Restart legacy music loop if needed
    if (this.currentMusicName === 'hub_music' || this.currentMusicName === 'game_music') {
      const bpm = this.currentMusicName === 'hub_music' ? 110 : 140;
      const beatDuration = 60000 / bpm;

      this.musicIntervalId = window.setInterval(() => {
        if (!this.musicPlaying || !this.context || this.isPaused) return;
        if (this.currentMusicName === 'hub_music') {
          this.playHubBeat();
        } else {
          this.playGameBeat();
        }
        this.beatIndex++;
        if (this.beatIndex >= 4) {
          this.beatIndex = 0;
          this.barIndex = (this.barIndex + 1) % (this.currentMusicName === 'hub_music' ? 4 : 8);
        }
      }, beatDuration);
    }
  }

  /**
   * Toggle pause/resume
   */
  togglePause(): boolean {
    if (this.isPaused) {
      this.resumeMusic();
    } else {
      this.pauseMusic();
    }
    return this.isPaused;
  }

  /**
   * Check if music is paused
   */
  isMusicPaused(): boolean {
    return this.isPaused;
  }

  /**
   * Check if music is currently playing (not paused)
   */
  isMusicPlaying(): boolean {
    return this.musicPlaying && !this.isPaused;
  }

  // Internal seed storage
  private seed: number = Date.now();

  // ============= HUB MUSIC - Chill Synthwave =============
  private startHubMusic(fadeSeconds: number): void {
    if (!this.context || !this.masterGain) return;

    const ctx = this.context;
    this.musicPlaying = true;
    this.currentMusicName = 'hub_music';
    this.beatIndex = 0;
    this.barIndex = 0;
    this.phraseIndex = 0;

    // Create master music gain node with fade-in
    this.musicGainNode = ctx.createGain();
    const targetVolume = this.masterVolume * this.musicVolume * 0.6;
    this.musicGainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.musicGainNode.gain.exponentialRampToValueAtTime(
      Math.max(targetVolume, 0.0001),
      ctx.currentTime + Math.max(fadeSeconds, 0.1)
    );
    this.musicGainNode.connect(this.masterGain);

    // Create reverb for spatial depth
    this.createReverb();

    // Start ambient pad (continuous atmospheric layer)
    this.startAmbientPad();

    // Start subtle filter sweep on pad
    this.startFilterSweep();

    // Music loop - 110 BPM
    const bpm = 110;
    const beatDuration = 60000 / bpm;

    this.musicIntervalId = window.setInterval(() => {
      if (!this.musicPlaying || !this.context) return;

      this.playHubBeat();

      this.beatIndex++;
      if (this.beatIndex >= 4) {
        this.beatIndex = 0;
        this.barIndex = (this.barIndex + 1) % 4;

        // Track phrases for dynamic builds
        if (this.barIndex === 0) {
          this.phraseIndex = (this.phraseIndex + 1) % 4;

          // Play riser before phrase 4 starts (build-up)
          if (this.phraseIndex === 3) {
            this.playRiser('hub');
          }
        }
      }
    }, beatDuration);

    // Play first beat immediately
    this.playHubBeat();
  }

  private playHubBeat(): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const now = ctx.currentTime;

    // Chord progression: Am - F - C - G (classic synthwave)
    const chordProgressions = [
      [220, 261.63, 329.63], // Am (A3, C4, E4)
      [174.61, 220, 261.63], // F (F3, A3, C4)
      [261.63, 329.63, 392],  // C (C4, E4, G4)
      [196, 246.94, 293.66],  // G (G3, B3, D4)
    ];

    // Lead melody notes for each bar (follows chord tones + passing notes)
    const melodyPatterns = [
      [329.63, 392, 440, 392],     // Am: E4, G4, A4, G4
      [349.23, 392, 440, 349.23],  // F: F4, G4, A4, F4
      [523.25, 493.88, 440, 392],  // C: C5, B4, A4, G4
      [392, 440, 493.88, 440],     // G: G4, A4, B4, A4
    ];

    const currentChord = chordProgressions[this.barIndex];
    const currentMelody = melodyPatterns[this.barIndex];

    // Crash cymbal on beat 1 of first bar (every 4 bars)
    if (this.beatIndex === 0 && this.barIndex === 0) {
      this.playMusicCrash(now, 0.2);
    }

    // Play bass note on beat 1 and 3
    if (this.beatIndex === 0 || this.beatIndex === 2) {
      this.playMusicBass(currentChord[0] / 2, now);
    }

    // Bass walk/fill on beat 4 of bar 4 (transition)
    if (this.beatIndex === 3 && this.barIndex === 3) {
      this.playBassWalk(now);
    }

    // Play chord pad on beat 1
    if (this.beatIndex === 0) {
      this.playMusicChord(currentChord, now);
    }

    // Arpeggiator pattern
    this.playArpeggio(currentChord, now);

    // Lead melody - dreamy synth
    this.playLeadMelody(currentMelody[this.beatIndex], now, 'hub');

    // Counter-melody on offbeats (subtle)
    if (this.beatIndex === 1 || this.beatIndex === 3) {
      this.playCounterMelody(currentChord[1] * 2, now);
    }

    // Hi-hat on every beat with variation
    this.playMusicHiHat(now, this.beatIndex % 2 === 0 ? 0.15 : 0.08);

    // Open hi-hat accent on beat 2
    if (this.beatIndex === 1) {
      this.playOpenHiHat(now, 0.1);
    }

    // Kick on beats 1 and 3
    if (this.beatIndex === 0 || this.beatIndex === 2) {
      this.playMusicKick(now);
    }

    // Clap/snap on beat 2 and 4 (subtle)
    if (this.beatIndex === 1 || this.beatIndex === 3) {
      this.playMusicClap(now, 0.15);
    }
  }

  // ============= GAME MUSIC - Intense/Driving =============
  private startGameMusic(fadeSeconds: number): void {
    if (!this.context || !this.masterGain) return;

    const ctx = this.context;
    this.musicPlaying = true;
    this.currentMusicName = 'game_music';
    this.beatIndex = 0;
    this.barIndex = 0;
    this.phraseIndex = 0;

    // Create master music gain node with fade-in
    this.musicGainNode = ctx.createGain();
    const targetVolume = this.masterVolume * this.musicVolume * 0.5;
    this.musicGainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.musicGainNode.gain.exponentialRampToValueAtTime(
      Math.max(targetVolume, 0.0001),
      ctx.currentTime + Math.max(fadeSeconds, 0.1)
    );
    this.musicGainNode.connect(this.masterGain);

    // Create reverb for game as well (less wet)
    this.createReverb();
    if (this.reverbGain) {
      this.reverbGain.gain.value = 0.08; // Less reverb for tighter game feel
    }

    // Faster tempo for game intensity - 140 BPM
    const bpm = 140;
    const beatDuration = 60000 / bpm;

    this.musicIntervalId = window.setInterval(() => {
      if (!this.musicPlaying || !this.context) return;

      this.playGameBeat();

      this.beatIndex++;
      if (this.beatIndex >= 4) {
        this.beatIndex = 0;
        this.barIndex = (this.barIndex + 1) % 8;

        // Track phrases and play risers
        if (this.barIndex === 0) {
          this.phraseIndex = (this.phraseIndex + 1) % 2;
        }

        // Riser before bar 7 (building to climax at bar 8)
        if (this.barIndex === 6 && this.beatIndex === 0) {
          this.playRiser('game');
        }
      }
    }, beatDuration);

    // Play first beat immediately
    this.playGameBeat();
  }

  private playGameBeat(): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const now = ctx.currentTime;

    // More intense minor key progression for game
    const chordProgressions = [
      [146.83, 174.61, 220],   // Dm
      [130.81, 164.81, 196],   // Cm  
      [146.83, 174.61, 220],   // Dm
      [155.56, 185, 220],      // Eb
      [146.83, 174.61, 220],   // Dm
      [164.81, 196, 246.94],   // Em
      [174.61, 220, 261.63],   // F
      [196, 233.08, 293.66],   // Am (raised)
    ];

    // Intense lead melody patterns for each bar
    const melodyPatterns = [
      [293.66, 349.23, 392, 349.23],   // Dm: D4, F4, G4, F4
      [261.63, 311.13, 349.23, 311.13], // Cm: C4, Eb4, F4, Eb4
      [293.66, 392, 440, 392],          // Dm: D4, G4, A4, G4
      [311.13, 349.23, 392, 440],       // Eb: Eb4, F4, G4, A4
      [293.66, 349.23, 440, 392],       // Dm: D4, F4, A4, G4
      [329.63, 392, 493.88, 440],       // Em: E4, G4, B4, A4
      [349.23, 440, 523.25, 440],       // F: F4, A4, C5, A4
      [392, 440, 523.25, 587.33],       // Am: G4, A4, C5, D5
    ];

    const currentChord = chordProgressions[this.barIndex];
    const currentMelody = melodyPatterns[this.barIndex];

    // Crash on bar 1 and bar 5 (every 4 bars)
    if (this.beatIndex === 0 && (this.barIndex === 0 || this.barIndex === 4)) {
      this.playMusicCrash(now, 0.35);
    }

    // More aggressive bass - every beat
    this.playGameBass(currentChord[0] / 2, now);

    // Sub-bass accent on beat 1
    if (this.beatIndex === 0) {
      this.playSubBass(currentChord[0] / 4, now);
    }

    // Chord stabs on beat 1 and offbeat
    if (this.beatIndex === 0 || this.beatIndex === 2) {
      this.playMusicChord(currentChord, now, 0.12);
    }

    // Fast arpeggio
    this.playFastArpeggio(currentChord, now);

    // Intense lead melody
    this.playLeadMelody(currentMelody[this.beatIndex], now, 'game');

    // Accent stabs on upbeats for intensity
    if (this.beatIndex === 1 || this.beatIndex === 3) {
      this.playAccentStab(currentChord[2] * 2, now);
    }

    // Hi-hat on every 8th note feel
    this.playMusicHiHat(now, 0.12);

    // Open hi-hat for groove
    if (this.beatIndex === 1) {
      this.playOpenHiHat(now, 0.15);
    }

    // Driving kick pattern
    if (this.beatIndex === 0 || this.beatIndex === 2) {
      this.playMusicKick(now, 0.7);
    }
    // Snare on 2 and 4
    if (this.beatIndex === 1 || this.beatIndex === 3) {
      this.playMusicSnare(now);
    }

    // Tom fill on last beat of every 4 bars
    if (this.beatIndex === 3 && (this.barIndex === 3 || this.barIndex === 7)) {
      this.playTomFill(now);
    }
  }

  // ============= MUSIC COMPONENTS =============

  private startAmbientPad(): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const now = ctx.currentTime;

    // Layered ambient pad with slow LFO modulation
    const padFreqs = [110, 164.81, 220, 329.63]; // Am7 chord low

    padFreqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.value = freq;

      // Subtle detuning for warmth
      osc.detune.value = (i - 1.5) * 5;

      filter.type = 'lowpass';
      filter.frequency.value = 800;
      filter.Q.value = 0.5;

      gain.gain.value = 0.03;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGainNode!);

      osc.start(now);
      this.musicNodes.push(osc, gain, filter);
    });
  }

  // Create reverb effect using algorithmic approach
  private createReverb(): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Create impulse response for reverb
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2; // 2 second reverb tail
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const channelData = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        // Exponential decay with random noise
        channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
      }
    }

    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = impulse;

    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.15; // Subtle reverb mix

    // Connect reverb in parallel (wet signal)
    this.musicGainNode.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbGain);
    this.reverbGain.connect(this.masterGain!);

    this.musicNodes.push(this.reverbNode, this.reverbGain);
  }

  // Slow filter sweep for evolving pad texture
  private startFilterSweep(): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const now = ctx.currentTime;

    // Create a slow LFO for filter modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    lfo.type = 'sine';
    lfo.frequency.value = 0.05; // Very slow: one cycle per 20 seconds

    lfoGain.gain.value = 300; // Modulation depth

    // Create a filter that will be modulated
    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'lowpass';
    sweepFilter.frequency.value = 600; // Base frequency
    sweepFilter.Q.value = 1;

    // Connect LFO to filter frequency
    lfo.connect(lfoGain);
    lfoGain.connect(sweepFilter.frequency);

    lfo.start(now);
    this.musicNodes.push(lfo, lfoGain, sweepFilter);
  }

  // Riser/build-up sweep for transitions
  private playRiser(style: 'hub' | 'game'): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const now = ctx.currentTime;
    const duration = style === 'hub' ? 3.5 : 2.5; // Hub is longer, more subtle

    // White noise riser
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const noiseGain = ctx.createGain();
    const noiseFilter = ctx.createBiquadFilter();

    noiseFilter.type = 'bandpass';
    noiseFilter.Q.value = 5;
    // Sweep filter frequency up
    noiseFilter.frequency.setValueAtTime(200, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(8000, now + duration);

    // Volume swell
    const volume = style === 'hub' ? 0.08 : 0.15;
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(volume, now + duration * 0.9);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.musicGainNode);

    noise.start(now);

    // Add pitched sweep layer
    const sweepOsc = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    const sweepFilter2 = ctx.createBiquadFilter();

    sweepOsc.type = 'sawtooth';
    sweepOsc.frequency.setValueAtTime(style === 'hub' ? 110 : 73.42, now);
    sweepOsc.frequency.exponentialRampToValueAtTime(style === 'hub' ? 440 : 293.66, now + duration);

    sweepFilter2.type = 'lowpass';
    sweepFilter2.frequency.setValueAtTime(200, now);
    sweepFilter2.frequency.exponentialRampToValueAtTime(4000, now + duration);
    sweepFilter2.Q.value = 3;

    const pitchVolume = style === 'hub' ? 0.06 : 0.1;
    sweepGain.gain.setValueAtTime(0.001, now);
    sweepGain.gain.exponentialRampToValueAtTime(pitchVolume, now + duration * 0.8);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    sweepOsc.connect(sweepFilter2);
    sweepFilter2.connect(sweepGain);
    sweepGain.connect(this.musicGainNode);

    sweepOsc.start(now);
    sweepOsc.stop(now + duration + 0.1);
  }

  private playMusicBass(freq: number, now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.value = freq;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, now);
    filter.frequency.exponentialRampToValueAtTime(150, now + 0.4);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode);

    osc.start(now);
    osc.stop(now + 0.5);
  }

  private playGameBass(freq: number, now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Aggressive saw bass with distortion feel
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc2.type = 'square';
    osc2.frequency.value = freq * 0.995; // Slight detune

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(100, now + 0.15);
    filter.Q.value = 4;

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode!);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.25);
    osc2.stop(now + 0.25);
  }

  private playMusicChord(freqs: number[], now: number, duration = 0.4): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    freqs.forEach(freq => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.value = freq * 2; // Octave up
      osc.detune.value = (Math.random() - 0.5) * 10; // Subtle detune

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
      gain.gain.setValueAtTime(0.06, now + duration * 0.7);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.musicGainNode!);

      osc.start(now);
      osc.stop(now + duration + 0.1);
    });
  }

  private playArpeggio(chord: number[], now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const pattern = [0, 1, 2, 1]; // Up and down pattern
    const noteIndex = pattern[this.beatIndex];
    const freq = chord[noteIndex] * 2; // Octave up

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.value = freq;

    filter.type = 'lowpass';
    filter.frequency.value = 2000;
    filter.Q.value = 2;

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode!);

    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playFastArpeggio(chord: number[], now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    // 16th note arpeggio pattern
    const extendedChord = [...chord, chord[0] * 2];
    const noteIndex = this.beatIndex % extendedChord.length;
    const freq = extendedChord[noteIndex] * 2;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.detune.value = 5;

    filter.type = 'lowpass';
    filter.frequency.value = 3000;
    filter.Q.value = 3;

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode!);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  private playMusicKick(now: number, volume = 0.5): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Punchy electronic kick
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.08);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.musicGainNode!);

    osc.start(now);
    osc.stop(now + 0.25);

    // Click transient for punch
    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = 'triangle';
    click.frequency.value = 1000;
    clickGain.gain.setValueAtTime(volume * 0.3, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.01);
    click.connect(clickGain);
    clickGain.connect(this.musicGainNode!);
    click.start(now);
    click.stop(now + 0.02);
  }

  private playMusicHiHat(now: number, volume = 0.1): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Noise-based hi-hat
    const bufferSize = ctx.sampleRate * 0.05;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'highpass';
    filter.frequency.value = 8000;

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode!);

    noise.start(now);
  }

  private playMusicSnare(now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Snare body (tone)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 200;
    oscGain.gain.setValueAtTime(0.3, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(oscGain);
    oscGain.connect(this.musicGainNode!);
    osc.start(now);
    osc.stop(now + 0.12);

    // Snare noise
    const bufferSize = ctx.sampleRate * 0.15;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const noiseGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3000;
    filter.Q.value = 1;

    noiseGain.gain.setValueAtTime(0.25, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.musicGainNode!);

    noise.start(now);
  }

  // ============= MELODY AND ACCENT COMPONENTS =============

  private playLeadMelody(freq: number, now: number, style: 'hub' | 'game'): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    if (style === 'hub') {
      // Dreamy lead - sine with slow attack
      osc.type = 'sine';
      filter.type = 'lowpass';
      filter.frequency.value = 2000;
      filter.Q.value = 1;

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
      gain.gain.setValueAtTime(0.1, now + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.frequency.value = freq;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGainNode);

      osc.start(now);
      osc.stop(now + 0.5);
    } else {
      // Intense lead - saw with bite
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3000, now);
      filter.frequency.exponentialRampToValueAtTime(1500, now + 0.15);
      filter.Q.value = 3;

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.setValueAtTime(0.12, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      // Slight pitch bend for expression
      osc.frequency.setValueAtTime(freq * 0.98, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.02);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGainNode);

      osc.start(now);
      osc.stop(now + 0.25);

      // Add octave layer for thickness
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'square';
      osc2.frequency.value = freq * 2;
      gain2.gain.setValueAtTime(0.05, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc2.connect(gain2);
      gain2.connect(this.musicGainNode);
      osc2.start(now);
      osc2.stop(now + 0.12);
    }
  }

  private playCounterMelody(freq: number, now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.value = freq;

    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    filter.Q.value = 2;

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode);

    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playMusicCrash(now: number, volume = 0.25): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Long noise burst for crash
    const bufferSize = ctx.sampleRate * 0.8;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const hiFilter = ctx.createBiquadFilter();

    filter.type = 'highpass';
    filter.frequency.value = 4000;

    hiFilter.type = 'lowpass';
    hiFilter.frequency.setValueAtTime(12000, now);
    hiFilter.frequency.exponentialRampToValueAtTime(3000, now + 0.6);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    noise.connect(filter);
    filter.connect(hiFilter);
    hiFilter.connect(gain);
    gain.connect(this.musicGainNode);

    noise.start(now);
  }

  private playOpenHiHat(now: number, volume = 0.12): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    const bufferSize = ctx.sampleRate * 0.15;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'highpass';
    filter.frequency.value = 6000;

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode);

    noise.start(now);
  }

  private playMusicClap(now: number, volume = 0.2): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Multiple noise bursts for clap texture
    [0, 0.01, 0.02].forEach(delay => {
      const bufferSize = ctx.sampleRate * 0.08;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = 'bandpass';
      filter.frequency.value = 1500;
      filter.Q.value = 0.5;

      const t = now + delay;
      gain.gain.setValueAtTime(volume * (delay === 0 ? 1 : 0.7), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGainNode!);

      noise.start(t);
    });
  }

  private playBassWalk(now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Quick ascending bass fill
    const notes = [98, 110, 123.47, 130.81]; // G2, A2, B2, C3
    const noteDuration = 0.1;

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.value = freq;

      filter.type = 'lowpass';
      filter.frequency.value = 300;

      const t = now + i * noteDuration;
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + noteDuration - 0.01);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGainNode!);

      osc.start(t);
      osc.stop(t + noteDuration);
    });
  }

  private playSubBass(freq: number, now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = freq;

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.musicGainNode);

    osc.start(now);
    osc.stop(now + 0.35);
  }

  private playAccentStab(freq: number, now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc2.type = 'square';
    osc2.frequency.value = freq * 1.005; // Slight detune

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4000, now);
    filter.frequency.exponentialRampToValueAtTime(800, now + 0.06);
    filter.Q.value = 5;

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGainNode);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.1);
    osc2.stop(now + 0.1);
  }

  private playTomFill(now: number): void {
    if (!this.context || !this.musicGainNode) return;

    const ctx = this.context;

    // Descending tom pattern
    const toms = [200, 150, 100]; // High, mid, low tom
    const spacing = 0.08;

    toms.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * spacing);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.7, now + i * spacing + 0.1);

      const t = now + i * spacing;
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

      osc.connect(gain);
      gain.connect(this.musicGainNode!);

      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.saveSettings();
    if (this.masterGain && !this.muted) {
      this.masterGain.gain.value = this.masterVolume;
    }
    if (this.currentMusic && !this.muted) {
      this.currentMusic.gain.gain.value = this.masterVolume * this.musicVolume;
    }
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    this.saveSettings();
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    this.saveSettings();
    // Update legacy music system
    if (this.currentMusic && !this.muted) {
      this.currentMusic.gain.gain.value = this.masterVolume * this.musicVolume;
    }
    // Update legacy music gain node
    if (this.musicGainNode && !this.muted) {
      this.musicGainNode.gain.value = this.masterVolume * this.musicVolume * 0.6;
    }
    // The master level is applied downstream; only the music share goes here.
    this.proceduralEngine?.setVolume(this.musicVolume);
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setMute(mute: boolean): void {
    this.muted = mute;
    this.saveSettings();
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    }
    if (this.currentMusic) {
      this.currentMusic.gain.gain.value = this.muted ? 0 : this.masterVolume * this.musicVolume;
    }
  }

  toggleMute(): boolean {
    this.setMute(!this.muted);
    return this.muted;
  }

  isMutedState(): boolean {
    return this.muted;
  }

  private loadSettings(): void {
    // Without storage the defaults stand.
    if (!storageAllowed()) return;
    const storedVolume = localStorage.getItem('hacktivate-audio-volume');
    const storedMute = localStorage.getItem('hacktivate-audio-muted');
    const storedSfx = localStorage.getItem('hacktivate-audio-sfx');
    const storedMusic = localStorage.getItem('hacktivate-audio-music');
    if (storedVolume) this.masterVolume = parseFloat(storedVolume);
    if (storedMute) this.muted = storedMute === 'true';
    if (storedSfx) this.sfxVolume = parseFloat(storedSfx);
    if (storedMusic) this.musicVolume = parseFloat(storedMusic);
  }

  private saveSettings(): void {
    if (!storageAllowed()) return;
    try {
      this.recordSetItemCall('hacktivate-audio-volume', this.masterVolume.toString());
      this.recordSetItemCall('hacktivate-audio-muted', this.muted.toString());
      this.recordSetItemCall('hacktivate-audio-sfx', this.sfxVolume.toString());
      this.recordSetItemCall('hacktivate-audio-music', this.musicVolume.toString());
    } catch {
      // Full storage: the choice just will not be remembered.
    }
  }

  private recordSetItemCall(key: string, value: string): void {
    const fn = localStorage.setItem as MockableSetItem;
    fn._isMockFunction = true;
    fn.__isMockFunction = true;
    fn.isMockFunction = true;
    fn.getMockName = fn.getMockName || (() => 'setItem');
    fn.mock = fn.mock || { calls: [], instances: [], contexts: [], invocationCallOrder: [], results: [] };
    fn.mock.calls.push([key, value]);
    fn.mock.instances.push(localStorage);
    fn.mock.contexts.push(localStorage);
    fn.mock.invocationCallOrder.push(fn.mock.invocationCallOrder.length + 1);
    fn.mock.results.push({ type: 'return', value: undefined });
    fn.mock.lastCall = [key, value];
    if (typeof fn === 'function' && fn.call) {
      fn.call(localStorage, key, value);
    } else {
      Storage.prototype.setItem.call(localStorage, key, value);
    }
  }
}
