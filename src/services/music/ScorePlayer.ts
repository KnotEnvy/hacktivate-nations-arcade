// Plays a written score on the audio clock. Each part keeps one channel for the
// whole track, so a note is only its source and its envelope.

import { drum, ensemble, keyed, pluck, room, struck } from './dsp';
import { writeRound, type ChordSpan, type Layer, type PartSpec, type Round, type Score } from './notation';
import { DRUMS, VOICES, type DrumName, type OscillatorVoice, type Voice, type VoiceName } from './voices';

const LAYERS: Record<PartSpec['play'], Layer> = {
  line: 'melody',
  bass: 'bass',
  arp: 'arpeggio',
  comp: 'chords',
};
/** How tense a game must be before each layer joins, unless the score says. */
const JOINS: Record<Layer, number> = {
  bass: 0.05,
  chords: 0.1,
  drums: 0.2,
  melody: 0.3,
  arpeggio: 0.35,
  ambience: 0.3,
};
/** Recorded instruments are rendered this far apart and bent to the rest. */
const ZONE = 5;
const DRUM_LEVEL = 0.42;
const db = (value: number): number => Math.pow(10, value / 20);
const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

type Store = Map<string, AudioBuffer>;
const stores = new WeakMap<BaseAudioContext, Store>();
const waves = new WeakMap<BaseAudioContext, Map<VoiceName, { wave: PeriodicWave; gain: number }>>();

interface Channel {
  input: AudioNode;
  spec: PartSpec;
  layer: Layer;
  from: number;
  lfo?: { node: OscillatorNode; depth: GainNode; kind: string };
  /** For instruments that slide. */
  lastHz?: number;
}

export interface ScoreOutputs {
  /** Where the finished track goes. */
  out: AudioNode;
  /** Whether a layer is switched on and the game is tense enough for it. */
  plays: (layer: Layer, from: number) => boolean;
}

export class ScorePlayer {
  private readonly nodes: AudioNode[] = [];
  private readonly channels = new Map<string, Channel>();
  private readonly drums = new Map<DrumName, AudioNode>();
  private readonly mix: GainNode;
  private hall: AudioNode | null = null;
  private echo: AudioNode | null = null;
  private readonly kitLayerFrom: number;
  private round: Round;
  private roundIndex = 0;
  private note = 0;
  private hit = 0;
  /** Beat `anchorBeat` of this round falls at `anchorTime`. */
  private anchorBeat = 0;
  private anchorTime = 0;
  private started = false;
  private readonly wanted: Array<() => void> = [];
  private readonly keep = new Set<string>();
  private lookedAhead = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly score: Score,
    private readonly outputs: ScoreOutputs,
    private bpm: number
  ) {
    this.mix = this.gain(1);
    this.mix.connect(outputs.out);
    this.kitLayerFrom = score.kit?.from ?? JOINS.drums;
    this.buildSpace();
    this.round = writeRound(score, 0);
    this.queueSounds(this.round);
  }

  /** Makes instruments a few milliseconds at a time. True once the band is in. */
  prepare(budgetMs = 5): boolean {
    const started = performance.now();
    while (this.wanted.length > 0) {
      this.wanted.shift()!();
      if (performance.now() - started > budgetMs) break;
    }
    return this.wanted.length === 0;
  }

  start(at: number): void {
    this.anchorBeat = 0;
    this.anchorTime = at;
    this.started = true;
  }

  hasStarted(): boolean {
    return this.started;
  }

  /** Queues every note that falls before `until`. */
  pump(now: number, until: number): void {
    if (!this.started) return;
    for (;;) {
      const beat = 60 / this.bpm;
      // After a stall, pick the tune up from here instead of rushing to catch up.
      if (this.timeOf(this.nextBeat()) < now - 0.1) this.anchorTime += now - this.timeOf(this.nextBeat());
      const notes = this.round.notes;
      while (this.note < notes.length && this.timeOf(notes[this.note].at) < until) {
        const next = notes[this.note++];
        const channel = this.channel(next.part);
        if (!this.outputs.plays(channel.layer, channel.from)) continue;
        const wobble = ((this.note * 7919) % 13) / 13 - 0.5;
        const at = Math.max(now, this.timeOf(next.at) + wobble * 0.006);
        this.play(channel, next.voice, next.midi, at, next.beats * beat, next.velocity);
      }
      const hits = this.round.hits;
      while (this.hit < hits.length && this.timeOf(hits[this.hit].at) < until) {
        const next = hits[this.hit++];
        if (!this.outputs.plays('drums', this.kitLayerFrom)) continue;
        this.strike(next.drum, Math.max(now, this.timeOf(next.at)), next.velocity);
      }
      if (this.timeOf(this.round.beats) >= until) break;
      this.turnPage();
    }
    this.lookAhead(now);
  }

  setBpm(bpm: number, now: number): void {
    const beat = this.beatAt(now + 0.5);
    this.anchorTime = this.timeOf(beat);
    this.anchorBeat = beat;
    this.bpm = bpm;
  }

  /** Picks the tune up where it was left. */
  resume(at: number): void {
    const beat = this.nextBeat();
    this.anchorBeat = beat;
    this.anchorTime = at;
  }

  /** Whole beats played so far in this round. */
  beat(now: number): number {
    return this.started ? Math.max(0, Math.floor(this.beatAt(now))) : 0;
  }

  /** A short flourish in the key of the moment. */
  stinger(type: 'success' | 'danger' | 'transition', now: number): void {
    const chord = this.chordAt(this.beatAt(now));
    const root = 60 + ((chord.root + 5) % 12) - 5;
    const channel = this.channel('stinger');
    if (type === 'danger') {
      this.play(channel, 'lowStrings', root - 11, now, 0.5, 0.9);
      this.play(channel, 'lowStrings', root - 12, now, 0.7, 0.9);
      return;
    }
    const tones = type === 'success' ? [0, 1, 2, chord.tones.length] : [0, 2];
    tones.forEach((index, i) => {
      const size = chord.tones.length;
      const midi = root + 12 + chord.tones[index % size] + 12 * Math.floor(index / size);
      this.play(channel, 'celesta', midi, now + i * 0.07, 0.5, 0.85);
    });
  }

  stop(): void {
    for (const { lfo } of this.channels.values()) {
      try {
        lfo?.node.stop();
      } catch {
        // Already stopped.
      }
    }
    for (const node of this.nodes) node.disconnect();
    this.wanted.length = 0;
    this.started = false;
  }

  private timeOf(beat: number): number {
    return this.anchorTime + ((beat - this.anchorBeat) * 60) / this.bpm;
  }
  private beatAt(time: number): number {
    return this.anchorBeat + ((time - this.anchorTime) * this.bpm) / 60;
  }
  private nextBeat(): number {
    return Math.min(
      this.round.notes[this.note]?.at ?? this.round.beats,
      this.round.hits[this.hit]?.at ?? this.round.beats
    );
  }
  private chordAt(beat: number): ChordSpan {
    const spans = this.round.chords;
    return spans.find(span => beat < span.at + span.beats) ?? spans[spans.length - 1];
  }

  private turnPage(): void {
    this.anchorTime = this.timeOf(this.round.beats);
    this.anchorBeat = 0;
    this.roundIndex += 1;
    this.round = writeRound(this.score, this.roundIndex);
    this.queueSounds(this.round);
    this.note = 0;
    this.hit = 0;
  }

  /** In quiet moments, makes what later rounds will want. */
  private lookAhead(now: number): void {
    if (this.wanted.length > 0) {
      this.prepare(1);
    } else if (this.lookedAhead < 3 && this.beatAt(now) > 8) {
      this.lookedAhead += 1;
      this.queueSounds(writeRound(this.score, this.lookedAhead));
    }
  }

  // ---- the band

  private gain(value: number): GainNode {
    const node = this.ctx.createGain();
    node.gain.value = value;
    this.nodes.push(node);
    return node;
  }

  private buildSpace(): void {
    const space = this.score.space ?? { seconds: 1.1, dark: 0.5 };
    const store = this.store();
    const key = `room ${space.seconds} ${space.dark}`;
    let buffer = store.get(key);
    if (!buffer) {
      const rate = this.ctx.sampleRate;
      buffer = this.ctx.createBuffer(2, Math.floor(rate * space.seconds), rate);
      for (const side of [0, 1]) buffer.getChannelData(side).set(room(rate, space.seconds, space.dark, side));
      store.set(key, buffer);
    }
    this.keep.add(key);
    const hall = this.ctx.createConvolver();
    hall.normalize = false;
    hall.buffer = buffer;
    hall.connect(this.gainTo(space.level ?? 1, this.mix));
    this.nodes.push(hall);
    this.hall = hall;

    if (space.echoBeats) {
      const delay = this.ctx.createDelay(2);
      delay.delayTime.value = Math.min(1.9, (space.echoBeats * 60) / this.bpm);
      const again = this.gain(0.36);
      const soft = this.ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 2600;
      delay.connect(soft);
      soft.connect(again);
      again.connect(delay);
      soft.connect(this.gainTo(space.echoLevel ?? 0.5, this.mix));
      this.nodes.push(delay, soft);
      this.echo = delay;
    }
  }

  private gainTo(value: number, to: AudioNode): GainNode {
    const node = this.gain(value);
    node.connect(to);
    return node;
  }

  private channel(name: string): Channel {
    const known = this.channels.get(name);
    if (known) return known;
    const spec: PartSpec = this.score.parts[name] ?? { play: 'line', voice: 'celesta', gain: -2, room: 0.3 };
    const layer = spec.layer ?? LAYERS[spec.play];
    const out = this.gain(db(spec.gain ?? 0));
    let input: AudioNode = out;
    if (spec.drive) {
      // An amplifier and its cabinet, shared by every note of the part.
      const amp = this.ctx.createWaveShaper();
      const curve = new Float32Array(1025);
      const push = 2 + spec.drive * 22;
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i - 512) / 512) * push) * 0.5;
      amp.curve = curve;
      const cabinet = this.ctx.createBiquadFilter();
      cabinet.type = 'lowpass';
      cabinet.frequency.value = spec.tone ?? 3400;
      const rumble = this.ctx.createBiquadFilter();
      rumble.type = 'highpass';
      rumble.frequency.value = 90;
      amp.connect(cabinet);
      cabinet.connect(rumble);
      rumble.connect(out);
      this.nodes.push(amp, cabinet, rumble);
      input = amp;
    } else if (spec.tone) {
      const tone = this.ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = spec.tone;
      tone.connect(out);
      this.nodes.push(tone);
      input = tone;
    }
    this.place(out, spec.pan ?? 0);
    if (spec.room && this.hall) out.connect(this.gainTo(spec.room, this.hall));
    if (spec.echo && this.echo) out.connect(this.gainTo(spec.echo, this.echo));
    const channel: Channel = { input, spec, layer, from: spec.from ?? JOINS[layer] };
    this.channels.set(name, channel);
    return channel;
  }

  private place(node: AudioNode, pan: number): void {
    if (pan && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      node.connect(panner);
      panner.connect(this.mix);
      this.nodes.push(panner);
    } else {
      node.connect(this.mix);
    }
  }

  private strike(name: DrumName, at: number, velocity: number): void {
    let out = this.drums.get(name);
    if (!out) {
      const kit = this.score.kit ?? {};
      const node = this.gain(DRUM_LEVEL * db((kit.gain ?? 0) + (kit.mix?.[name] ?? 0)));
      const pan = /^(hat|shaker|tamb|ride)/.test(name) ? 0.22 : /^(conga|tomL|wood|clave|scrape)/.test(name) ? -0.24 : 0;
      this.place(node, pan);
      const wet = /^kick/.test(name) ? 0 : (kit.room ?? 0.08);
      if (wet && this.hall) node.connect(this.gainTo(wet, this.hall));
      this.drums.set(name, node);
      out = node;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.drumSound(name);
    const env = this.ctx.createGain();
    env.gain.value = velocity * velocity;
    source.connect(env);
    env.connect(out);
    source.onended = () => env.disconnect();
    source.start(at);
  }

  private play(channel: Channel, name: VoiceName, midi: number, at: number, seconds: number, velocity: number): void {
    const voice: Voice = VOICES[name];
    const loud = Math.pow(velocity, 1.5) * db(voice.trim ?? 0);
    const env = this.ctx.createGain();
    const until = at + Math.max(0.03, seconds);
    const end = until + voice.release * 1.6;
    env.connect(channel.input);

    if (voice.kind === 'osc') {
      this.playOscillator(channel, voice, name, midi, at, until, end, loud, env);
      return;
    }
    const zone = Math.round(midi / ZONE) * ZONE;
    const source = this.ctx.createBufferSource();
    source.buffer = this.tone(name, zone);
    const bend = Math.pow(2, (midi - zone) / 12);
    source.playbackRate.value = bend;
    let stop = end;
    if (voice.kind === 'ensemble') {
      source.loop = true;
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(loud, Math.min(until, at + voice.attack));
    } else {
      env.gain.setValueAtTime(loud, at);
      stop = Math.min(end, at + (source.buffer?.duration ?? 1) / bend);
    }
    if (until < stop) env.gain.setTargetAtTime(0, until, voice.release / 4);
    source.connect(env);
    const shake =
      voice.kind === 'ensemble' && voice.vibrato && seconds > 0.25
        ? this.vibrato(channel, name, voice.vibrato, source.playbackRate, 0.00058)
        : null;
    source.onended = () => {
      env.disconnect();
      shake?.();
    };
    source.start(at, voice.kind === 'ensemble' ? ((at * 7.3) % 1) * 1.2 : 0);
    source.stop(stop);
  }

  private playOscillator(
    channel: Channel,
    voice: OscillatorVoice,
    name: VoiceName,
    midi: number,
    at: number,
    until: number,
    end: number,
    loud: number,
    env: GainNode
  ): void {
    const { wave, gain } = this.wave(name, voice);
    const pitch = hz(midi);
    const peak = loud * gain;
    const osc = this.ctx.createOscillator();
    osc.setPeriodicWave(wave);
    if (voice.glide && channel.lastHz && Math.abs(Math.log2(pitch / channel.lastHz)) < 0.8) {
      osc.frequency.setValueAtTime(channel.lastHz, at);
      osc.frequency.exponentialRampToValueAtTime(pitch, at + voice.glide);
    } else if (voice.scoop) {
      const [semitones, arrives] = voice.scoop;
      osc.frequency.setValueAtTime(pitch * Math.pow(2, semitones / 12), at);
      osc.frequency.exponentialRampToValueAtTime(pitch, at + arrives);
    } else {
      osc.frequency.setValueAtTime(pitch, at);
    }
    channel.lastHz = pitch;
    const risen = Math.min(until, at + voice.attack);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak, risen);
    env.gain.setTargetAtTime(peak * voice.sustain, risen, voice.decay / 3);
    env.gain.setTargetAtTime(0, until, voice.release / 4);
    if (voice.filter) {
      const { open, from, settle = 0.1, q = 0.8 } = voice.filter;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = q;
      const rest = Math.min(9000, pitch * open);
      filter.frequency.setValueAtTime(Math.min(11000, pitch * (from ?? open)), at);
      if (from) filter.frequency.setTargetAtTime(rest, at, settle);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }
    const shake =
      voice.vibrato && until - at > 0.22 ? this.vibrato(channel, name, voice.vibrato, osc.detune, 1) : null;
    osc.onended = () => {
      env.disconnect();
      shake?.();
    };
    osc.start(at);
    osc.stop(end);
  }

  /** One slow wave per part, lent to each long note. Returns how to let go. */
  private vibrato(
    channel: Channel,
    voice: VoiceName,
    [rate, cents]: readonly [number, number],
    target: AudioParam,
    scale: number
  ): () => void {
    if (channel.lfo?.kind !== voice) {
      channel.lfo?.node.stop();
      const node = this.ctx.createOscillator();
      node.frequency.value = rate;
      const depth = this.gain(cents * scale);
      node.connect(depth);
      node.start();
      channel.lfo = { node, depth, kind: voice };
    }
    const { depth } = channel.lfo;
    depth.connect(target);
    return () => {
      try {
        depth.disconnect(target);
      } catch {
        // The track ended first.
      }
    };
  }

  // ---- its sounds

  private store(): Store {
    let store = stores.get(this.ctx);
    if (!store) {
      store = new Map();
      stores.set(this.ctx, store);
    }
    return store;
  }

  /** Frees instruments the last track used and this one does not. */
  tidy(): void {
    const store = this.store();
    for (const key of store.keys()) if (!this.keep.has(key)) store.delete(key);
  }

  private queueSounds(round: Round): void {
    const queue = (key: string, make: () => void): void => {
      if (this.keep.has(key)) return;
      this.keep.add(key);
      if (!this.store().has(key)) this.wanted.push(make);
    };
    for (const { drum: name } of round.hits) queue(`drum ${name}`, () => this.drumSound(name));
    for (const { voice, midi } of round.notes) {
      if (VOICES[voice].kind === 'osc') continue;
      const zone = Math.round(midi / ZONE) * ZONE;
      queue(`${voice} ${zone}`, () => this.tone(voice, zone));
    }
  }

  private sound(key: string, rate: number, make: () => Float32Array): AudioBuffer {
    const store = this.store();
    let buffer = store.get(key);
    if (!buffer) {
      const data = make();
      buffer = this.ctx.createBuffer(1, data.length, rate);
      buffer.getChannelData(0).set(data);
      store.set(key, buffer);
      this.keep.add(key);
    }
    return buffer;
  }

  private drumSound(name: DrumName): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const seed = Object.keys(DRUMS).indexOf(name) + 1;
    return this.sound(`drum ${name}`, rate, () => drum(rate, DRUMS[name], seed));
  }

  private tone(name: VoiceName, midi: number): AudioBuffer {
    const voice: Voice = VOICES[name];
    const rate = voice.kind === 'ensemble' ? 24000 : this.ctx.sampleRate;
    return this.sound(`${name} ${midi}`, rate, () => {
      const pitch = hz(midi);
      switch (voice.kind) {
        case 'pluck':
          return pluck(pitch, rate, voice.shape);
        case 'struck':
          return struck(pitch, rate, voice.shape);
        case 'keyed':
          return keyed(pitch, rate, voice.shape);
        case 'ensemble':
          return ensemble(pitch, rate, voice.shape);
        default:
          throw new Error(`${name} is not a recorded instrument`);
      }
    });
  }

  private wave(name: VoiceName, voice: OscillatorVoice): { wave: PeriodicWave; gain: number } {
    let known = waves.get(this.ctx);
    if (!known) {
      known = new Map();
      waves.set(this.ctx, known);
    }
    let made = known.get(name);
    if (!made) {
      const count = voice.harmonics.length + 1;
      const imag = new Float32Array(count);
      let power = 0;
      voice.harmonics.forEach((amp, i) => {
        imag[i + 1] = amp;
        power += (amp * amp) / 2;
      });
      const wave = this.ctx.createPeriodicWave(new Float32Array(count), imag, { disableNormalization: true });
      // The same loudness as a recorded instrument.
      made = { wave, gain: 0.2 / Math.sqrt(power) };
      known.set(name, made);
    }
    return made;
  }
}
