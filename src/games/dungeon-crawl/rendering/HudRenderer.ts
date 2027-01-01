// Screen-space chrome during play: the hero panel, action slots, boss bar, the
// floor plaque and the walk-up prompts. Pure rendering.

import { blink } from '@/games/shared/fx/comfort';
import { CLASSES, ClassId } from '../data/classes';
import { COMBAT, JUICE, OVERLAY, PALETTE, PICKUPS, PLAYER, PotionBuff, VIEW } from '../data/constants';
import { RELICS, RelicId } from '../data/relics';
import { SCROLLS, ScrollId } from '../data/scrolls';
import { SPELLS, SpellId } from '../data/spells';
import type { ShopProduct } from '../dungeon/DungeonGenerator';
import { bar, frame, label, measure, wrap, font } from '../ui/draw';
import type { UiHits } from '../ui/hits';
import { drawIcon } from '../ui/icons';
import { drawThreats, somethingUnder, WorldView } from './sightlines';
import { renderTallBand, renderTallPrompt, renderTallSlots } from './tallHud';

export interface HudState {
  score: number;
  goldBalance: number;
  floor: number;
  inTown: boolean;
  hp: number;
  maxHp: number;
  daggers: number;
  keys: number;
  combo: number;
  comboTimer: number;
  /** Dash cooldown remaining, 0 = ready. */
  dashFrac: number;
  classId: ClassId | null;
  abilityFrac: number;
  scrollId: ScrollId | null;
  spellId: SpellId | null;
  spellFrac: number;
  spellCount: number;
  heroLevel: number | null;
  heroXpFrac: number;
  buffs: ReadonlyMap<PotionBuff, number>;
  relics: ReadonlyMap<RelicId, number>;
  /** Shrine finds whose name is hidden; the tally masks them. */
  veiledRelics: readonly RelicId[];
  itemCount: number;
  hurtFlash: number;
  gameTime: number;
  /** Comfort setting: no strobing. */
  steady: boolean;
  /** What the camera shows, so the chrome can stay out of its way. */
  world: WorldView;
}

export interface Slot {
  code: string;
  key: string;
  icon: string;
  color: string;
  /** Cooldown remaining, 0 = ready. */
  frac: number;
  badge?: string;
}

const PANEL = { x: 8, y: 8, w: 264, h: 116 } as const;
const SLOT = { size: 54, gap: 6, y: 538, covered: 0.35 } as const;
export const BUFF_COLORS: Record<PotionBuff, string> = {
  haste: PALETTE.potion,
  strength: PALETTE.ember,
  stoneskin: '#9aa5b5',
};

/**
 * Dark backing for words that would otherwise lie straight on lit stone. Like
 * the panel, it thins when something stands under it.
 */
export function plate(ctx: CanvasRenderingContext2D, world: WorldView, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = `rgba(10, 7, 5, ${somethingUnder(world, x, y, w, h) ? 0.36 : 0.72})`;
  ctx.fillRect(x, y, w, h);
}

/** Messages are written with key names; a finger gets the button to tap. */
function forTouch(text: string): string {
  return text
    .replace(/press E/g, 'tap USE')
    .replace(/press F/g, 'tap the scroll slot')
    .replace('V TO CAST', 'TAP SPELL')
    .replace('THE QUEST BOARD AWAITS', 'TAP THE QUEST BOARD')
    .replace('I TO EQUIP', 'TAP THE BAG');
}

/** The things the hero can do, in the order their slots stand. */
export function slotList(s: HudState): Slot[] {
  const slots: Slot[] = [];
  if (!s.inTown) {
    // Shift and C both dash; the title and the tips say Shift, so the slot does too.
    slots.push({ code: 'KeyC', key: 'SHIFT', icon: 'boot', color: '#b39bff', frac: s.dashFrac });
    if (s.classId) {
      const def = CLASSES[s.classId];
      slots.push({ code: 'KeyQ', key: 'Q', icon: def.icon, color: def.color, frac: s.abilityFrac });
    }
    if (s.spellId) {
      const spell = SPELLS[s.spellId];
      slots.push({ code: 'KeyV', key: 'V', icon: spell.icon, color: spell.color, frac: s.spellFrac });
      if (s.spellCount > 1) slots.push({ code: 'KeyG', key: 'G', icon: 'cycle', color: PALETTE.textDim, frac: 0 });
    }
    if (s.scrollId) {
      const scroll = SCROLLS[s.scrollId];
      slots.push({ code: 'KeyF', key: 'F', icon: 'scroll', color: scroll.color, frac: 0 });
    }
  }
  if (s.classId) {
    slots.push({
      code: 'KeyI',
      key: 'I',
      icon: 'satchel',
      color: '#d9b27a',
      frac: 0,
      badge: s.itemCount > 0 ? `${s.itemCount}` : undefined,
    });
    slots.push({ code: 'Tab', key: 'TAB', icon: 'book', color: PALETTE.textWarm, frac: 0 });
  }
  return slots;
}

export class HudRenderer {
  renderHud(ctx: CanvasRenderingContext2D, hits: UiHits, s: HudState): void {
    this.vignette(ctx, s, hits.height);
    if (hits.tall) {
      renderTallBand(ctx, s, s.world.top ?? 0, s.world.boss !== null && s.world.boss.alive !== false);
      renderTallSlots(ctx, hits, s);
      drawThreats(ctx, s.world);
      return;
    }
    const classDef = s.classId ? CLASSES[s.classId] : null;
    // Only the backing thins: hit points stay as readable as ever.
    const covered = somethingUnder(s.world, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    frame(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, PALETTE.hudBorder, `rgba(10, 7, 5, ${covered ? 0.4 : 0.84})`);

    const bloodied = s.hp > 0 && s.hp <= s.maxHp * PLAYER.LOW_HP_FRAC;
    const beat = bloodied && !s.steady ? 0.65 + 0.35 * Math.sin(s.gameTime * 6) : 1;
    ctx.globalAlpha = beat;
    drawIcon(ctx, 'heart', 28, 30, bloodied ? 26 : 22, bloodied ? '#ff3344' : PALETTE.heart);
    ctx.globalAlpha = 1;
    bar(ctx, 46, 22, 128, 16, s.hp / s.maxHp, bloodied ? PALETTE.blood : PALETTE.heart);
    label(ctx, `${s.hp}/${s.maxHp}`, 262, 37, {
      bold: true,
      align: 'right',
      color: bloodied ? '#ff8a8a' : PALETTE.textWarm,
    });

    if (s.heroLevel !== null) {
      label(ctx, `LV ${s.heroLevel}`, 20, 62, { bold: true });
      bar(ctx, 84, 50, 176, 10, s.heroXpFrac, classDef?.color ?? PALETTE.emberBright);
    }

    drawIcon(ctx, 'coin', 28, 81, 20, PALETTE.gold);
    label(ctx, `${s.goldBalance}`, 42, 88, { bold: true, color: PALETTE.gold });
    drawIcon(ctx, 'dagger', 130, 81, 22, PALETTE.dagger);
    label(ctx, `${s.daggers}`, 142, 88, { bold: true, color: PALETTE.dagger });
    drawIcon(ctx, 'key', 206, 81, 22, PALETTE.keyGold);
    label(ctx, `${s.keys}`, 220, 88, { bold: true, color: PALETTE.keyGold });

    label(ctx, s.inTown ? 'LASTLIGHT' : `FLOOR ${s.floor}`, 20, 114, { color: PALETTE.textDim });
    label(ctx, `${s.score}`, 262, 114, { bold: true, align: 'right' });

    this.statusStrip(ctx, s);
    this.slots(ctx, hits, s);
    drawThreats(ctx, s.world);
  }

  private vignette(ctx: CanvasRenderingContext2D, s: HudState, height: number): void {
    const hurt = Math.min(1, s.hurtFlash / 0.4);
    const low =
      s.hp > 0 && s.hp <= s.maxHp * PLAYER.LOW_HP_FRAC
        ? s.steady
          ? 0.7
          : 0.6 + 0.4 * Math.sin(s.gameTime * 3)
        : 0;
    const edge = Math.max(hurt * JUICE.VIGNETTE_HURT_ALPHA, low * JUICE.VIGNETTE_LOW_HP_ALPHA);
    if (edge <= 0) return;
    if (s.steady) {
      // Flashes off: a red frame says it, and no band of the screen lights up.
      ctx.strokeStyle = '#ff4a4a';
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, VIEW.WIDTH - 5, height - 5);
      ctx.lineWidth = 1;
      return;
    }
    ctx.fillStyle = `rgba(214, 61, 61, ${edge.toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW.WIDTH, 26);
    ctx.fillRect(0, height - 26, VIEW.WIDTH, 26);
    ctx.fillRect(0, 26, 26, height - 52);
    ctx.fillRect(VIEW.WIDTH - 26, 26, 26, height - 52);
  }

  /** Buffs, the relic tally and the combo, stacked under the panel. */
  private statusStrip(ctx: CanvasRenderingContext2D, s: HudState): void {
    let y = PANEL.y + PANEL.h + 8;
    if (s.buffs.size > 0) {
      let x = 14;
      for (const [buff, remaining] of s.buffs) {
        const name = buff.toUpperCase();
        ctx.font = font(20);
        const wide = Math.max(48, measure(ctx, name, 20));
        plate(ctx, s.world, x - 6, y - 5, wide + 12, 36);
        bar(ctx, x, y, 48, 9, remaining / PICKUPS.POTION_DURATION, BUFF_COLORS[buff]);
        label(ctx, name, x, y + 25, { size: 20, color: BUFF_COLORS[buff] });
        x += Math.max(96, wide + 20);
      }
      y += 38;
    }
    if (s.relics.size > 0 || s.veiledRelics.length > 0) {
      let x = 22;
      for (const [id, count] of s.relics) {
        const known = count - s.veiledRelics.filter(v => v === id).length;
        if (known <= 0) continue;
        drawIcon(ctx, RELICS[id].icon, x, y + 9, 18, RELICS[id].color);
        if (known > 1) label(ctx, `${known}`, x + 9, y + 16, { size: 20, bold: true });
        x += known > 1 ? 36 : 25;
        if (x > 260) {
          x = 22;
          y += 24;
        }
      }
      for (let i = 0; i < s.veiledRelics.length; i++) {
        label(ctx, '?', x, y + 16, { size: 20, bold: true, align: 'center', color: '#a594c4' });
        x += 20;
      }
      y += 30;
    }
    if (s.combo > 1) {
      const pop = Math.max(0, Math.min(1, (s.comboTimer - (COMBAT.COMBO_WINDOW - 0.25)) / 0.25));
      const hot = s.combo >= COMBAT.MAX_COMBO && (s.steady || Math.floor(s.gameTime * 4) % 2 === 0);
      ctx.font = font(27, true);
      plate(ctx, s.world, 8, y - 4, Math.max(112, measure(ctx, `x${s.combo} COMBO`, 27)) + 12, 42);
      label(ctx, `x${s.combo} COMBO`, 14, y + 20, {
        size: 22 + Math.round(5 * pop),
        bold: true,
        color: hot ? '#fff6e8' : PALETTE.emberBright,
      });
      ctx.fillStyle = PALETTE.ember;
      ctx.fillRect(14, y + 28, 112 * Math.max(0, s.comboTimer / COMBAT.COMBO_WINDOW), 5);
    }
  }

  /** The things the hero can do, each with its cooldown, each tappable. */
  private slots(ctx: CanvasRenderingContext2D, hits: UiHits, s: HudState): void {
    const slots = slotList(s);
    const wide = slots.length * (SLOT.size + SLOT.gap);
    const covered = somethingUnder(s.world, 10, SLOT.y, wide, SLOT.size);
    ctx.globalAlpha = covered ? SLOT.covered : 1;
    let x = 10;
    for (const slot of slots) {
      const { size, y } = SLOT;
      ctx.fillStyle = 'rgba(10, 7, 5, 0.84)';
      ctx.fillRect(x, y, size, size);
      const cooling = Math.max(0, Math.min(1, slot.frac));
      drawIcon(ctx, slot.icon, x + size / 2, y + size / 2 - (hits.touch ? 0 : 5), 30, slot.color);
      if (cooling > 0) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.66)';
        ctx.fillRect(x, y, size, size * cooling);
        ctx.fillStyle = slot.color;
        ctx.fillRect(x, y + size * cooling - 2, size, 2);
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = cooling > 0 ? '#4d4238' : slot.color;
      ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
      ctx.lineWidth = 1;
      if (!hits.touch) {
        label(ctx, slot.key, x + size / 2, y + size - 5, { size: 14, bold: true, align: 'center' });
      }
      if (slot.badge) label(ctx, slot.badge, x + size - 5, y + 17, { size: 20, bold: true, align: 'right' });
      hits.add(x, y - 6, size, size + 14, { kind: 'key', code: slot.code });
      x += size + SLOT.gap;
    }
    ctx.globalAlpha = 1;
  }

  renderBossBar(
    ctx: CanvasRenderingContext2D,
    name: string,
    hp: number,
    maxHp: number,
    enraged: boolean,
    flash = 0,
    enrageFlash = 0,
  ): void {
    const x = 282;
    const w = 324;
    frame(ctx, x, 8, w, 56, enraged ? PALETTE.blood : PALETTE.hudBorder, 'rgba(10, 7, 5, 0.86)');
    if (enrageFlash > 0) {
      ctx.strokeStyle = `rgba(255, 240, 232, ${(0.9 * enrageFlash).toFixed(3)})`;
      ctx.lineWidth = 1 + 2 * enrageFlash;
      ctx.strokeRect(x - 3, 5, w + 6, 62);
      ctx.lineWidth = 1;
    }
    ctx.font = font(20, true);
    const size = measure(ctx, name, 20) > w - 20 ? 16 : 20;
    label(ctx, name, x + w / 2, 31, { size, bold: true, align: 'center' });
    bar(ctx, x + 12, 40, w - 24, 14, hp / maxHp, flash > 0 ? '#fff2e4' : enraged ? '#e0362f' : PALETTE.ember);
    if (enraged) label(ctx, 'ENRAGED', x + w / 2, 80, { size: 20, bold: true, align: 'center', color: '#ff7a6a' });
  }

  /**
   * The floor plaque: a small hanging sign between the hero panel and the map,
   * so arriving never hides the room you arrived in. Over an open dialog it
   * hangs above the buttons instead (`bottom`), clear of the title.
   */
  renderBanner(
    ctx: CanvasRenderingContext2D,
    text: string,
    sub: string,
    timer: number,
    underBossBar: boolean,
    still: boolean,
    touch = false,
    bottom?: number,
    /** Upright: where the world starts. The plaque is set larger and hangs under it. */
    tallTop?: number,
  ): void {
    const total = OVERLAY.BANNER_FADE_IN + OVERLAY.BANNER_HOLD + OVERLAY.BANNER_FADE_OUT;
    const elapsed = total - timer;
    let alpha = 1;
    if (elapsed < OVERLAY.BANNER_FADE_IN) alpha = elapsed / OVERLAY.BANNER_FADE_IN;
    else if (timer < OVERLAY.BANNER_FADE_OUT) alpha = timer / OVERLAY.BANNER_FADE_OUT;

    const tall = tallTop !== undefined;
    const size = tall ? { max: 640, title: 32, body: 28, titleLine: 38, line: 34 } : { max: 330, title: 22, body: 20, titleLine: 26, line: 24 };
    const titles = wrap(ctx, text, size.max - 28, size.title, true, 2);
    const lines = sub ? wrap(ctx, touch ? forTouch(sub) : sub, size.max - 24, size.body, false, 3) : [];
    ctx.font = font(size.title, true);
    let width = Math.max(...titles.map(t => measure(ctx, t, size.title)));
    ctx.font = font(size.body);
    width = Math.max(width, ...lines.map(t => measure(ctx, t, size.body)));
    const w = Math.min(size.max, Math.max(200, width + 40));
    const h = 16 + titles.length * size.titleLine + lines.length * size.line + (lines.length ? 8 : 0);
    const x = (bottom === undefined && !tall ? 444 : VIEW.WIDTH / 2) - w / 2;
    const rise = still ? 0 : Math.round((1 - Math.min(1, elapsed / OVERLAY.BANNER_FADE_IN)) * 12);
    const under = tall ? tallTop + (underBossBar ? 44 : 8) : underBossBar ? 92 : 12;
    const y = (bottom === undefined ? under : bottom - h) - rise;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    frame(ctx, x, y, w, h, PALETTE.hudBorder, 'rgba(10, 6, 4, 0.9)');
    let cursor = y + size.title + 7;
    for (const line of titles) {
      label(ctx, line, x + w / 2, cursor, { size: size.title, bold: true, align: 'center', color: PALETTE.emberBright });
      cursor += size.titleLine;
    }
    cursor += 4;
    for (const line of lines) {
      label(ctx, line, x + w / 2, cursor, { size: size.body, align: 'center', color: '#dcc7a6' });
      cursor += size.line;
    }
    ctx.restore();
  }

  /** The walk-up prompt: a shop pedestal, a chest, a trap, the campfire. */
  renderShopPrompt(
    ctx: CanvasRenderingContext2D,
    hits: UiHits,
    text: string,
    canAfford: boolean,
    deniedFlash: number,
    deniedText = 'NOT ENOUGH GOLD',
  ): void {
    const denied = deniedFlash > 0 && blink(Math.floor(deniedFlash * 8) % 2 === 0 ? 1 : 0) === 1;
    const worded = hits.touch ? forTouch(text) : text;
    const message = denied ? deniedText : worded;
    if (hits.tall) {
      renderTallPrompt(
        ctx,
        hits,
        message,
        canAfford && !denied ? PALETTE.hudBorder : PALETTE.blood,
        denied ? '#ff8a8a' : canAfford ? PALETTE.textWarm : PALETTE.textDim,
      );
      return;
    }
    ctx.font = font(20, true);
    const lines = wrap(ctx, message, 560, 20, true, 2);
    const w = Math.max(...lines.map(l => measure(ctx, l, 20))) + 44;
    const h = 18 + lines.length * 26;
    const x = VIEW.WIDTH / 2 - w / 2;
    const y = 526 - h;
    frame(ctx, x, y, w, h, canAfford && !denied ? PALETTE.hudBorder : PALETTE.blood, 'rgba(10, 7, 5, 0.9)');
    lines.forEach((line, i) =>
      label(ctx, line, VIEW.WIDTH / 2, y + 27 + i * 26, {
        bold: true,
        align: 'center',
        color: denied ? '#ff8a8a' : canAfford ? PALETTE.textWarm : PALETTE.textDim,
      }),
    );
    hits.add(x, y, w, h, { kind: 'key', code: 'KeyE' });
  }

  renderShopItemPrompt(
    ctx: CanvasRenderingContext2D,
    hits: UiHits,
    product: ShopProduct,
    price: number,
    canAfford: boolean,
    deniedFlash: number,
  ): void {
    const names: Record<ShopProduct, string> = {
      heart: 'HEART',
      daggers: 'DAGGER BUNDLE',
      potion: 'MYSTERY POTION',
      relic: 'MYSTERY RELIC',
      scroll: 'MYSTERY SCROLL',
    };
    this.renderShopPrompt(ctx, hits, `${names[product]} — ${price}g · press E`, canAfford, deniedFlash);
  }
}
