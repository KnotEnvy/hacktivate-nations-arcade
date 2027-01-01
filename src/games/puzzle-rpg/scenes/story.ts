// A scene of the story: whoever speaks stands in the lamplight, one line at a
// time. Tap to finish the line, tap again to go on.

import { SCENES, SPEAKER_NAME, type Speaker } from '../content/story';
import { finishScene } from '../progress/campaign';
import type { Place } from '../progress/save';
import { drawFigure, paperLantern, type Figure } from '../render/heroes';
import { darkness, glow, INK, paintSoon, paper, tag, text, wrap, still, type Ctx } from '../render/paint';
import { battleBackdrop, SCHEMES, townBackdrop } from '../render/scenery';
import { Screen, type Button, type Host } from './common';
import { melt } from './tall';
import { moodFor, roadJobs, SCENE_REGION, sceneJobs } from './warm';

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
    paintSoon([
      ...sceneJobs(id, this.line),
      ...(then === 'map' ? roadJobs(host.save, host.save.region) : []),
    ]);
  }

  private get line(): number {
    return this.host.save.story?.line ?? 0;
  }

  private get content(): readonly [Speaker, string] {
    return SCENES[this.id].lines[this.line];
  }

  buttons(): Button[] {
    const { tall } = this.host;
    const skip = tall ? { x: 610, y: tall - 120, w: 180, h: 112 } : { x: 668, y: 548, w: 120, h: 44 };
    return [
      { id: 'next', x: 0, y: 0, w: 800, h: tall ? tall - 130 : 540, bare: true, run: () => this.advance() },
      { id: 'skip', ...skip, label: 'Skip', run: () => this.finish() },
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
    const { tall } = this.host;
    const height = tall ?? 600;
    // Upright, the painting is set lower so the speaker stands over the words.
    const dy = tall ? tall - 846 : 0;
    const sheetColor = region === undefined ? '#141422' : SCHEMES[region].sky;
    still(ctx, `story:${this.id}:${dawn.toFixed(2)}:${x}:${who ? 1 : 0}`, g => {
      if (tall) g.drawImage(paper(`story-tall${region ?? ''}`, sheetColor, 19, tall), 0, 0, 800, tall);
      g.drawImage(region === undefined ? townBackdrop() : battleBackdrop(region), 0, dy, 800, 600);
      if (tall) {
        melt(g, sheetColor, dy, 90);
        melt(g, sheetColor, dy + 600, -60);
      }
      darkness(g, 0, 0, 800, height, 0.66 * (1 - dawn), [
        { x, y: 270 + dy, r: who ? 270 : 190 },
        { x: 400, y: tall ? tall - 280 : 480, r: tall ? 440 : 300 },
      ]);
      // Dawn warms the sky and hills; whoever stands before them stays in ink.
      if (dawn > 0) {
        const sky = g.createLinearGradient(0, 0, 0, 300 + dy);
        sky.addColorStop(0, `rgba(255,150,160,${0.14 * dawn})`);
        sky.addColorStop(0.8, `rgba(255,200,120,${0.36 * dawn})`);
        sky.addColorStop(1, 'rgba(255,200,120,0)');
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = sky;
        g.fillRect(0, 0, 800, 300 + dy);
        g.restore();
      }
      if (who) glow(g, x, 280 + dy, 190, INK.lamp, 0.3 * (1 - dawn * 0.6));
    }, height);

    if (who) {
      drawFigure(ctx, who, x, 396 + dy, 2.05, moodFor(speaker, words), { breath: Math.sin(this.host.clock * 2) });
      const last = [...scene.lines.slice(0, this.line)]
        .reverse()
        .find(([s]) => s !== 'none' && s !== speaker)?.[0] as Figure | undefined;
      if (last) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        drawFigure(ctx, last, x < 400 ? 610 : 160, 396 + dy, 1.55);
        ctx.restore();
      }
    } else {
      const bob = Math.sin(this.host.clock * 1.6) * 6;
      const rise = atSummit ? this.line * 20 : 0;
      glow(ctx, 400, 230 + dy + bob - rise, 190 + flicker * 3, INK.lamp, 0.55);
      paperLantern(ctx, 400, 224 + dy + bob - rise, 38 - (atSummit ? this.line * 2 : 0));
    }

    // The slip of words: across the foot of the painting, or of the phone.
    const slip = tall
      ? { x: 20, y: tall - 420, w: 760, h: 290, size: 32, leading: 44, left: 48, first: tall - 352, lamp: [736, tall - 160] as const }
      : { x: 60, y: 402, w: 680, h: 138, size: 23, leading: 32, left: 92, first: 452, lamp: [712, 520] as const };
    tag(ctx, slip.x, slip.y, slip.w, slip.h, 'dark');
    if (speaker !== 'none') {
      const name = tall ? { x: 44, y: slip.y - 30, w: 300, h: 56, size: 32 } : { x: 84, y: 380, w: 210, h: 38, size: 22 };
      tag(ctx, name.x, name.y, name.w, name.h, 'light');
      text(ctx, SPEAKER_NAME[speaker], name.x + name.w / 2, tall ? name.y + 40 : 407, {
        size: name.size,
        color: INK.black,
        align: 'center',
        shadow: false,
      });
    }
    const lines = wrap(ctx, words, slip.w - 64, slip.size, 500);
    let left = Math.floor(this.shown);
    lines.forEach((full, i) => {
      const part = full.slice(0, Math.max(0, left));
      left -= full.length + 1;
      text(ctx, part, slip.left, slip.first + i * slip.leading, {
        size: slip.size,
        weight: 500,
        italic: speaker === 'none',
        color: speaker === 'none' ? '#e3d7bd' : INK.paper,
      });
    });
    if (this.shown >= words.length) {
      glow(ctx, slip.lamp[0], slip.lamp[1], 14 + flicker, INK.lamp, 0.8);
      paperLantern(ctx, slip.lamp[0], slip.lamp[1], 5);
    }
    if (scene.joins && this.line === scene.lines.length - 1) {
      const name = SPEAKER_NAME[scene.joins];
      if (tall) tag(ctx, 160, 40, 480, 72, 'lit');
      else tag(ctx, 250, 22, 300, 44, 'lit');
      text(ctx, `${name} joins you`, 400, tall ? 88 : 52, { size: tall ? 34 : 23, align: 'center' });
    }
    this.drawButtons(ctx);
  }
}
