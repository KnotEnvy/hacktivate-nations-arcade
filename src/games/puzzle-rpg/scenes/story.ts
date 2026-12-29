// A scene of the story: whoever speaks stands in the lamplight, one line at a
// time. Tap to finish the line, tap again to go on.

import { SCENES, SPEAKER_NAME, type Speaker } from '../content/story';
import { finishScene } from '../progress/campaign';
import type { Place } from '../progress/save';
import { drawFigure, paperLantern, type Figure, type Mood } from '../render/heroes';
import { darkness, glow, INK, tag, text, wrap, still, type Ctx } from '../render/paint';
import { battleBackdrop, townBackdrop } from '../render/scenery';
import { Screen, type Button, type Host } from './common';
import { warmScene } from './warm';

const SCENE_REGION: Record<string, number> = {
  'r1-intro': 0, ilse: 0, 'heron-before': 0, 'heron-after': 0,
  'r2-intro': 1, orchard: 1, 'stag-before': 1, 'stag-after': 1,
  'r3-intro': 2, bells: 2, 'warden-before': 2, 'warden-after': 2,
  'r4-intro': 3, moths: 3, 'mother-before': 3, 'mother-after': 3,
  'r5-intro': 4, stair: 4, 'keeper-before': 4, ending: 4,
};

const moodFor = (speaker: Speaker, line: string): Mood => {
  if (speaker === 'ysolde') return 'hurt';
  if (/[?]$/.test(line)) return 'calm';
  if (/yes\b|warm|Come on/i.test(line)) return 'glad';
  if (/not|Then|Leave|cut|no /i.test(line)) return 'fierce';
  return 'calm';
};

export class StoryScreen extends Screen {
  private shown = 0;

  constructor(
    host: Host,
    private readonly id: string,
    private readonly then: Place
  ) {
    super(host);
    const s = host.save.story;
    if (!s || s.id !== id) host.save.story = { id, line: 0, then };
    host.save.place = 'story';
    host.persist();
    warmScene(
      SCENES[id].lines
        .slice(this.line)
        .flatMap(([speaker, words]) =>
          speaker === 'none' ? [] : [[speaker, moodFor(speaker, words)] as const]
        )
    );
  }

  private get line(): number {
    return this.host.save.story?.line ?? 0;
  }

  private get content(): readonly [Speaker, string] {
    return SCENES[this.id].lines[this.line];
  }

  buttons(): Button[] {
    return [
      { id: 'next', x: 0, y: 0, w: 800, h: 540, bare: true, run: () => this.advance() },
      { id: 'skip', x: 668, y: 548, w: 120, h: 44, label: 'Skip', run: () => this.finish() },
    ];
  }

  update(dt: number): void {
    this.age += dt;
    this.shown += dt * 55;
    const { input } = this.host;
    if (input.confirm()) {
      this.advance();
      return;
    }
    this.handleButtons(false, false);
  }

  private advance(): void {
    const [, words] = this.content;
    if (this.shown < words.length) {
      this.shown = words.length;
      return;
    }
    const story = this.host.save.story!;
    if (story.line + 1 >= SCENES[this.id].lines.length) {
      this.finish();
      return;
    }
    story.line++;
    this.shown = 0;
    this.host.sounds.play('lift', 0.6);
    this.host.persist();
  }

  private finish(): void {
    const { save } = this.host;
    const joined = finishScene(save, this.id);
    if (joined) this.host.sounds.play('flute');
    save.story = null;
    save.place = this.then === 'story' ? 'map' : this.then;
    this.host.persist();
    this.host.enter();
  }

  draw(ctx: Ctx): void {
    const scene = SCENES[this.id];
    const [speaker, words] = this.content;
    const region = SCENE_REGION[this.id];
    const atSummit = this.id === 'ending';
    // The dawn comes up through the last scene.
    const dawn = scene.dawn ? Math.min(1, this.line / (scene.lines.length - 2)) : 0;
    const who: Figure | null = speaker === 'none' ? null : speaker;
    const x = speaker === 'wren' ? 250 : speaker === 'ysolde' ? 540 : who ? 520 : 400;
    const flicker = Math.sin(this.host.clock * 7) * 4;
    still(ctx, `story:${this.id}:${dawn.toFixed(2)}:${x}:${who ? 1 : 0}`, g => {
      g.drawImage(region === undefined ? townBackdrop() : battleBackdrop(region), 0, 0, 800, 600);
      darkness(g, 0, 0, 800, 600, 0.66 * (1 - dawn), [
        { x, y: 270, r: who ? 270 : 190 },
        { x: 400, y: 480, r: 300 },
      ]);
      // Dawn warms the sky and hills; whoever stands before them stays in ink.
      if (dawn > 0) {
        const sky = g.createLinearGradient(0, 0, 0, 300);
        sky.addColorStop(0, `rgba(255,150,160,${0.14 * dawn})`);
        sky.addColorStop(0.8, `rgba(255,200,120,${0.36 * dawn})`);
        sky.addColorStop(1, 'rgba(255,200,120,0)');
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = sky;
        g.fillRect(0, 0, 800, 300);
        g.restore();
      }
      if (who) glow(g, x, 280, 190, INK.lamp, 0.3 * (1 - dawn * 0.6));
    });

    if (who) {
      drawFigure(ctx, who, x, 396, 2.05, moodFor(speaker, words), { breath: Math.sin(this.host.clock * 2) });
      const last = [...scene.lines.slice(0, this.line)]
        .reverse()
        .find(([s]) => s !== 'none' && s !== speaker)?.[0] as Figure | undefined;
      if (last) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        drawFigure(ctx, last, x < 400 ? 610 : 160, 396, 1.55);
        ctx.restore();
      }
    } else {
      const bob = Math.sin(this.host.clock * 1.6) * 6;
      const rise = atSummit ? this.line * 20 : 0;
      glow(ctx, 400, 230 + bob - rise, 190 + flicker * 3, INK.lamp, 0.55);
      paperLantern(ctx, 400, 224 + bob - rise, 38 - (atSummit ? this.line * 2 : 0));
    }

    tag(ctx, 60, 402, 680, 138, 'dark');
    if (speaker !== 'none') {
      tag(ctx, 84, 380, 210, 38, 'light');
      text(ctx, SPEAKER_NAME[speaker], 189, 407, {
        size: 22,
        color: INK.black,
        align: 'center',
        shadow: false,
      });
    }
    const lines = wrap(ctx, words, 616, 23, 500);
    let left = Math.floor(this.shown);
    lines.forEach((full, i) => {
      const part = full.slice(0, Math.max(0, left));
      left -= full.length + 1;
      text(ctx, part, 92, 452 + i * 32, {
        size: 23,
        weight: 500,
        italic: speaker === 'none',
        color: speaker === 'none' ? '#e3d7bd' : INK.paper,
      });
    });
    if (this.shown >= words.length) {
      glow(ctx, 712, 520, 14 + flicker, INK.lamp, 0.8);
      paperLantern(ctx, 712, 520, 5);
    }
    if (scene.joins && this.line === scene.lines.length - 1) {
      const name = SPEAKER_NAME[scene.joins];
      tag(ctx, 250, 22, 300, 44, 'lit');
      text(ctx, `${name} joins you`, 400, 52, { size: 23, align: 'center' });
    }
    this.drawButtons(ctx);
  }
}
