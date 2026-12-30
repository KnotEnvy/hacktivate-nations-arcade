// The character sheet and the pack on an upright phone: what recordScreens
// writes side by side, stacked, with thumb tabs and buttons.

import { BOONS, BoonId } from '../data/boons';
import { CLASSES } from '../data/classes';
import { PALETTE } from '../data/constants';
import { CURSES } from '../data/curses';
import { ALL_GEAR_IDS, GEAR, GEAR_TUNING } from '../data/gear';
import { ALL_EQUIP_SLOTS, ITEM_TUNING, ITEMS, ItemId } from '../data/items';
import { LINEAGES } from '../data/lineages';
import { chaptersDone, SAGAS, visibleSagaIds } from '../data/sagas';
import { SPELLS, spellNoun } from '../data/spells';
import { ALL_STAT_IDS, STAT_FAVORED, statMod, STATS } from '../data/stats';
import { bar, frame, label, paragraph, wrap } from '../ui/draw';
import type { UiHits } from '../ui/hits';
import { drawIcon } from '../ui/icons';
import {
  FootButton,
  TALL_FOOTER,
  tallDetail,
  tallFooter,
  tallGrid,
  tallHeader,
  tallList,
  TARGET,
  TEXT,
} from '../ui/tallChoice';
import { heroFigure } from './figures/heroes';
import { stamp } from './figures/sprites';
import type { InventoryView, SheetView } from './recordScreens';

/** Where a page's words may run. */
interface Area {
  top: number;
  bottom: number;
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

function section(ctx: CanvasRenderingContext2D, title: string, x: number, y: number, w: number): void {
  label(ctx, title, x, y, { size: TEXT, bold: true, color: PALETTE.emberBright });
  ctx.fillStyle = 'rgba(255, 201, 77, 0.22)';
  ctx.fillRect(x, y + 10, w, 2);
}

function heroPage(ctx: CanvasRenderingContext2D, view: SheetView, { top, bottom }: Area): void {
  const { hero } = view;
  const classDef = CLASSES[hero.classId];
  ALL_STAT_IDS.forEach((id, i) => {
    const x = 28 + i * 125;
    const favored = STAT_FAVORED[hero.classId].includes(id);
    frame(ctx, x, top, 119, 116, favored ? classDef.color : '#5d4a34', '#1a130e');
    const score = hero.scores[id];
    const mod = statMod(score);
    label(ctx, STATS[id].abbr, x + 60, top + 34, {
      size: TEXT,
      bold: true,
      align: 'center',
      color: favored ? classDef.color : PALETTE.textDim,
    });
    label(ctx, `${score}`, x + 60, top + 74, { size: 40, bold: true, align: 'center' });
    label(ctx, mod >= 0 ? `+${mod}` : `${mod}`, x + 60, top + 104, { size: TEXT, align: 'center', color: PALETTE.textDim });
  });

  label(ctx, `HP ${view.hp}/${view.maxHp}`, 28, top + 150, { size: TEXT, bold: true, color: PALETTE.heart });
  label(ctx, `HIT DIE d${classDef.kit.hitDie}`, 230, top + 150, { size: TEXT, color: PALETTE.textDim });
  label(ctx, 'XP', 450, top + 150, { size: TEXT, bold: true });
  bar(ctx, 496, top + 131, 276, 20, view.xpFrac, classDef.color);

  const pitch = clamp((bottom - top - 240) / 5.4, 36, 56);
  const first = top + 198 + pitch;
  section(ctx, 'THE RECORD', 28, top + 196, 356);
  const record: Array<[string, string, string?]> = [
    ['Expeditions', `${hero.stats.expeditions}`],
    ['Victories', `${hero.stats.victories}`],
    ['Falls', `${hero.stats.deaths}`],
    ['Treasury', `${hero.gold}g`, PALETTE.gold],
  ];
  record.forEach(([name, value, color], i) => {
    const y = first + i * pitch;
    label(ctx, name, 28, y, { size: TEXT, color: PALETTE.textDim });
    label(ctx, value, 384, y, { size: TEXT, bold: true, align: 'right', color });
  });

  section(ctx, 'GEAR', 416, top + 196, 356);
  ALL_GEAR_IDS.forEach((id, i) => {
    const y = first + i * pitch;
    const tier = hero.gear[id] ?? 0;
    drawIcon(ctx, GEAR[id].icon, 428, y - 9, 24, tier > 0 ? GEAR[id].color : '#5d4a34');
    label(ctx, GEAR[id].name, 448, y, { size: TEXT, color: tier > 0 ? PALETTE.textWarm : PALETTE.textDim });
    for (let t = 0; t < GEAR_TUNING.MAX_TIER; t++) {
      ctx.fillStyle = t < tier ? GEAR[id].color : '#3a3226';
      ctx.fillRect(772 - (GEAR_TUNING.MAX_TIER - t) * 18, y - 16, 14, 14);
    }
  });

  let y = first + Math.max(record.length, ALL_GEAR_IDS.length) * pitch;
  const worn = ALL_EQUIP_SLOTS.map(slot => hero.equipment[slot]).filter((id): id is ItemId => !!id);
  if (y <= bottom) {
    label(ctx, 'WORN', 28, y, { size: TEXT, color: PALETTE.textDim });
    if (worn.length === 0) label(ctx, 'nothing found yet', 120, y, { size: TEXT, color: PALETTE.textDim });
    worn.forEach((id, i) => drawIcon(ctx, ITEMS[id].icon, 136 + i * 48, y - 9, 32, ITEMS[id].color));
  }
  y += 40;
  if (view.curse && y <= bottom) {
    const [line] = wrap(ctx, `${CURSES[view.curse].name}: the temple can lift it`, 744, TEXT, false, 1);
    label(ctx, line, 28, y, { size: TEXT, color: CURSES[view.curse].color });
  }
}

function trainingPage(ctx: CanvasRenderingContext2D, view: SheetView, { top, bottom }: Area): void {
  const trained = Object.entries(view.hero.boons).filter(([, count]) => (count ?? 0) > 0);
  const listEnd = view.tradeSkills ? bottom - 130 : bottom;
  section(ctx, 'TRAINING', 28, top + 28, 744);
  if (trained.length === 0) label(ctx, 'None yet. Level up to train.', 28, top + 80, { size: TEXT, color: PALETTE.textDim });
  const rows = Math.ceil(trained.length / 2);
  const pitch = rows > 0 ? clamp(Math.floor((listEnd - top - 60) / rows), 34, 60) : 60;
  trained.forEach(([id, count], i) => {
    const boon = BOONS[id as BoonId];
    const x = i < rows ? 28 : 416;
    const y = top + 80 + (i % rows) * pitch;
    drawIcon(ctx, boon.icon, x + 12, y - 9, 24, boon.color);
    const name = `${boon.name}${(count ?? 0) > 1 ? ` x${count}` : ''}`;
    const [line] = wrap(ctx, name, 320, TEXT, false, 1);
    label(ctx, line, x + 34, y, { size: TEXT });
  });
  if (view.tradeSkills) {
    section(ctx, 'TRADE-SKILLS', 28, bottom - 90, 744);
    label(ctx, `OPEN LOCKS ${view.tradeSkills.locks}%`, 28, bottom - 38, { size: TEXT, bold: true });
    label(ctx, `FIND TRAPS ${view.tradeSkills.traps}%`, 416, bottom - 38, { size: TEXT, bold: true });
  }
}

function sagaPage(ctx: CanvasRenderingContext2D, view: SheetView, { top, bottom }: Area): void {
  const { hero } = view;
  const martial = spellNoun(hero.classId) === 'TECHNIQUE';
  section(ctx, martial ? 'TECHNIQUES' : 'GRIMOIRE', 28, top + 28, 744);
  if (hero.spells.length === 0) {
    label(ctx, martial ? 'Level up to learn techniques.' : 'Level up to learn spells.', 28, top + 80, {
      size: TEXT,
      color: PALETTE.textDim,
    });
  }
  const spellRows = Math.max(1, Math.ceil(hero.spells.length / 2));
  hero.spells.forEach((id, i) => {
    const spell = SPELLS[id];
    const x = i % 2 === 0 ? 28 : 416;
    const y = top + 80 + Math.floor(i / 2) * 40;
    const readied = id === view.activeSpell;
    drawIcon(ctx, spell.icon, x + 14, y - 9, 28, spell.color);
    // The readied one is lit, as the wide sheet marks it READY.
    const [line] = wrap(ctx, spell.name, 310, TEXT, readied, 1);
    label(ctx, line, x + 38, y, { size: TEXT, bold: readied, color: readied ? PALETTE.gold : PALETTE.textWarm });
  });

  const sagasTop = top + 80 + spellRows * 40 + 8;
  section(ctx, 'SAGAS', 28, sagasTop, 744);
  // A locked arc stays off the sheet: no spoilers.
  const ids = visibleSagaIds(hero.sagas);
  const pitch = clamp(Math.floor((bottom - sagasTop - 20) / Math.max(1, ids.length)), 34, 76);
  ids.forEach((id, i) => {
    const y = sagasTop + 48 + i * pitch;
    if (y > bottom + 4) return;
    const done = chaptersDone(hero.sagas, id);
    const total = SAGAS[id].quests.length;
    const [line] = wrap(ctx, SAGAS[id].name, 610, TEXT, true, 1);
    label(ctx, line, 28, y, { size: TEXT, bold: true, color: done > 0 ? PALETTE.textWarm : PALETTE.textDim });
    label(ctx, done >= total ? 'TOLD' : `${done} of ${total}`, 772, y, {
      size: TEXT,
      align: 'right',
      color: done >= total ? PALETTE.gold : PALETTE.textDim,
    });
  });
}

export function tallSheet(ctx: CanvasRenderingContext2D, hits: UiHits, view: SheetView): void {
  const { hero } = view;
  const classDef = CLASSES[hero.classId];
  const under = tallHeader(
    ctx,
    hits,
    hero.name,
    `${LINEAGES[hero.lineage].name} ${classDef.name} · LEVEL ${hero.level}${hero.ascended ? ' · ASCENDED' : ''}`,
    undefined,
    classDef.color,
  );
  stamp(ctx, heroFigure(hero.classId, hero.lineage), 724, 102, { act: 'idle', f: 0, scale: 1.3 });

  const tabs = ['HERO', 'TRAINING', spellNoun(hero.classId) === 'TECHNIQUE' ? 'TECHNIQUES' : 'SPELLS'];
  const tabTop = under + 6;
  tabs.forEach((text, i) => {
    const x = 28 + i * 250;
    const on = i === view.page;
    ctx.fillStyle = on ? '#4a2a0e' : '#1b140e';
    ctx.fillRect(x, tabTop, 244, TARGET);
    ctx.fillStyle = on ? PALETTE.emberBright : '#4d4238';
    ctx.fillRect(x, tabTop + TARGET - 5, 244, 5);
    label(ctx, text, x + 122, tabTop + TARGET / 2 + 8, {
      size: TEXT,
      bold: on,
      align: 'center',
      color: on ? PALETTE.textWarm : PALETTE.textDim,
    });
    hits.add(x, tabTop, 244, TARGET, { kind: 'select', index: i });
  });

  const area = { top: tabTop + TARGET + 14, bottom: hits.height - TALL_FOOTER - 14 };
  [heroPage, trainingPage, sagaPage][view.page](ctx, view, area);

  const buttons: FootButton[] = [{ text: 'CLOSE', code: 'Tab' }];
  if (hero.spells.length > 1) buttons.push({ text: 'NEXT SPELL', code: 'KeyG' });
  buttons.push({ text: 'OPEN PACK', code: 'KeyI' });
  tallFooter(ctx, hits, buttons);
}

/** The three worn slots along the foot of the pack. */
function wornRow(ctx: CanvasRenderingContext2D, view: InventoryView, top: number, height: number): void {
  ALL_EQUIP_SLOTS.forEach((slot, i) => {
    const w = 744 / ALL_EQUIP_SLOTS.length;
    const x = 28 + i * w;
    frame(ctx, x, top, w - 6, height, '#5d4a34', '#1a130e');
    const id = view.equipped[slot];
    label(ctx, slot.toUpperCase(), x + 12, top + 32, { size: TEXT, color: PALETTE.textDim });
    const lines = wrap(ctx, id ? ITEMS[id].name : 'empty', w - 30, TEXT, false, 2);
    lines.forEach((line, n) =>
      label(ctx, line, x + 12, top + 66 + n * 30, { size: TEXT, color: id ? ITEMS[id].color : PALETTE.textDim }),
    );
  });
}

export function tallInventory(ctx: CanvasRenderingContext2D, hits: UiHits, view: InventoryView): void {
  const under = tallHeader(
    ctx,
    hits,
    'THE PACK',
    view.inTown
      ? `THE STASH ${view.list.length}/${ITEM_TUNING.STASH_MAX} · safe from death`
      : `THE SATCHEL ${view.satchelCount}/${ITEM_TUNING.SATCHEL_MAX} · lost if you die`,
  );
  const top = under + 8;
  const foot = hits.height - TALL_FOOTER;
  const wornTop = foot - 140;
  const index = Math.min(view.index, view.list.length - 1);
  const picked = view.list[index];

  if (view.list.length === 0) {
    paragraph(
      ctx,
      view.inTown ? 'Nothing banked yet. Finds are kept when a quest is won.' : 'Nothing found yet.',
      28,
      top + 44,
      744,
      { size: TEXT, color: PALETTE.textDim },
    );
  } else {
    const grid = tallGrid(view.list.length, wornTop - top, 190);
    const listEnd = tallList(
      ctx,
      hits,
      view.list.map(id => ({
        name: ITEMS[id].name,
        icon: ITEMS[id].icon,
        color: ITEMS[id].color,
        // Three to a line there is room for the slot; the rarity is written below.
        tag: grid.cols === 2 ? `${ITEMS[id].rarity} ${ITEMS[id].slot}` : ITEMS[id].slot,
      })),
      index,
      top,
      grid,
    );
    const def = ITEMS[picked];
    tallDetail(
      ctx,
      {
        icon: def.icon,
        color: def.color,
        heading: def.name,
        blocks: [{ text: `${def.rarity} ${def.slot}`, color: PALETTE.textDim }, { text: def.blurb }],
      },
      listEnd + 4,
      Math.min(wornTop - 8, listEnd + 300),
    );
  }
  wornRow(ctx, view, wornTop, 130);

  const buttons: FootButton[] = [{ text: 'CLOSE', code: 'KeyI' }];
  if (picked) buttons.push({ text: 'WEAR', code: 'Space', primary: true });
  tallFooter(ctx, hits, buttons);
}
