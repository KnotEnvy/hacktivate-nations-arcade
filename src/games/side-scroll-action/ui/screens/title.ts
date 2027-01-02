import { VIEW_H, VIEW_W } from '../../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { STAGE_ORDER } from '../../content';
import { rushOpen } from '../../meta/run';
import { BONE, INK, SODIUM } from '../../render/palette';
import type { Screen } from '../menu';
import type { UiModel } from '../model';
import { portrait, stageView } from '../portraits';
import { button, footer, scrapCount } from '../widgets';

type Ctx = CanvasRenderingContext2D;

/** Stencilled lettering: heavy ink edge and a cut through the middle. */
export function wordmark(ctx: Ctx, x: number, y: number): void {
  ctx.textAlign = 'left';
  ctx.font = displayFont(68, 900);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 14;
  ctx.strokeText('RUSTLINE', x, y);
  ctx.strokeStyle = '#c9461c';
  ctx.lineWidth = 5;
  ctx.strokeText('RUSTLINE', x, y);
  ctx.fillStyle = BONE;
  ctx.fillText('RUSTLINE', x, y);
  const w = ctx.measureText('RUSTLINE').width;
  // Heat-stained lower half, like a struck iron plate.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 8, y - 24, w + 16, 30);
  ctx.clip();
  ctx.fillStyle = SODIUM;
  ctx.fillText('RUSTLINE', x, y);
  ctx.restore();
  // A length of track under the name.
  ctx.fillStyle = INK;
  for (let at = x - 6; at < x + w + 6; at += 18) ctx.fillRect(at, y + 12, 8, 14);
  ctx.fillStyle = SODIUM;
  ctx.fillRect(x - 8, y + 14, w + 16, 2.5);
  ctx.fillRect(x - 8, y + 21, w + 16, 2.5);
}

export function titleScreen(m: UiModel): Screen {
  const rush = rushOpen(m.save);
  const beaten = STAGE_ORDER.filter(id => m.save.cleared.includes(id)).length;
  const x = 452;
  const w = 326;
  return {
    first: 'mode:campaign',
    items: [
      button('mode:campaign', x, 196, w, 72, 'RUN THE LINE', {
        sub: beaten === 0 ? '4 stages, 8 bosses' : `${beaten} of 4 cleared`,
      }),
      button('mode:score', x, 276, w, 72, 'SCORE ATTACK', {
        sub: beaten === 0 ? 'Clear a stage first' : 'One life, on the clock',
        disabled: beaten === 0,
        locked: beaten === 0,
      }),
      button('mode:rush', x, 356, w, 72, 'BOSS RUSH', {
        sub: rush ? 'All 8, back to back' : 'Clear all 4 first',
        disabled: !rush,
        locked: !rush,
      }),
      button('workshop', x, 436, w, 72, 'WORKSHOP', { sub: 'Plates and guns' }),
    ],
    paint(ctx) {
      stageView(ctx, 'yard', 0, 0, VIEW_W, VIEW_H, m.time);
      // Flatbed the pair are riding, filling the lower left.
      ctx.fillStyle = INK;
      ctx.fillRect(0, 506, VIEW_W, VIEW_H - 506);
      ctx.fillStyle = SODIUM;
      ctx.fillRect(0, 506, VIEW_W, 2);
      ctx.fillStyle = '#2a1512';
      for (let i = 0; i < VIEW_W; i += 44) ctx.fillRect(i + 6, 518, 30, 6);
      for (let i = 0; i < 6; i++) {
        const wx = 60 + i * 150;
        ctx.fillStyle = '#1b0e0d';
        ctx.beginPath();
        ctx.arc(wx, 556, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8a4a2e';
        ctx.lineWidth = 2;
        ctx.stroke();
        const a = m.time * 6 + i;
        ctx.beginPath();
        ctx.moveTo(wx - Math.cos(a) * 24, 556 - Math.sin(a) * 24);
        ctx.lineTo(wx + Math.cos(a) * 24, 556 + Math.sin(a) * 24);
        ctx.stroke();
      }
      portrait(ctx, 'holt', 126, 506, 3.4, m.time, { weapon: 'scatter' });
      portrait(ctx, 'juno', 286, 506, 3.4, m.time + 0.4);

      wordmark(ctx, 46, 112);
      ctx.textAlign = 'left';
      ctx.font = sansFont(22, 700);
      ctx.fillStyle = INK;
      ctx.fillRect(46, 150, 366, 34);
      ctx.fillStyle = BONE;
      ctx.fillText('Run down the last iron road.', 58, 175);

      scrapCount(ctx, VIEW_W - 24, 40, m.save.scrap);
      ctx.textAlign = 'right';
      ctx.font = monoFont(22, 800);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.strokeText('BANKED SCRAP', VIEW_W - 24, 68);
      ctx.fillStyle = BONE;
      ctx.fillText('BANKED SCRAP', VIEW_W - 24, 68);
      footer(ctx, m.touch ? 'Tap to choose' : 'Arrows choose, SPACE confirms');
    },
  };
}
