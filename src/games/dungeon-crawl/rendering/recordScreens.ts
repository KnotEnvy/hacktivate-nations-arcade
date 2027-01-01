// The hero's own pages: the character sheet and the pack, on the same iron
// frame as every counter in town.

import { BOONS, BoonId } from '../data/boons';
import { CLASSES } from '../data/classes';
import { PALETTE } from '../data/constants';
import { CURSES, CurseId } from '../data/curses';
import { ALL_GEAR_IDS, GEAR, GEAR_TUNING } from '../data/gear';
import { ALL_EQUIP_SLOTS, EquipSlot, ITEM_TUNING, ITEMS, ItemId } from '../data/items';
import { LINEAGES } from '../data/lineages';
import { chaptersDone, SAGAS, visibleSagaIds } from '../data/sagas';
import { SPELLS, SpellId, spellNoun } from '../data/spells';
import { ALL_STAT_IDS, STAT_FAVORED, statMod, STATS } from '../data/stats';
import type { SavedHero } from '../persistence/CharacterStore';
import { drawDetail, drawList, footer, header, portrait, tabStrip } from '../ui/choiceScreen';
import { bar, button, frame, label, paragraph, scrim, wrap } from '../ui/draw';
import type { UiHits } from '../ui/hits';
import { drawIcon } from '../ui/icons';
import { heroFigure } from './figures/heroes';
import { tallInventory, tallSheet } from './tallRecords';

export const SHEET_PAGES = 3;

export interface SheetView {
  hero: SavedHero;
  page: number;
  activeSpell: SpellId | null;
  xpFrac: number;
  hp: number;
  maxHp: number;
  /** The thief's trade-skills, live percentages; null off-class. */
  tradeSkills: { locks: number; traps: number } | null;
  curse: CurseId | null;
}

function section(ctx: CanvasRenderingContext2D, title: string, x: number, y: number, w: number): void {
  label(ctx, title, x, y, { bold: true, color: PALETTE.emberBright });
  ctx.fillStyle = 'rgba(255, 201, 77, 0.22)';
  ctx.fillRect(x, y + 8, w, 1);
}

function heroPage(ctx: CanvasRenderingContext2D, view: SheetView): void {
  const { hero } = view;
  const classDef = CLASSES[hero.classId];
  ALL_STAT_IDS.forEach((id, i) => {
    const x = 32 + i * 125;
    const favored = STAT_FAVORED[hero.classId].includes(id);
    frame(ctx, x, 150, 112, 92, favored ? classDef.color : '#5d4a34', '#1a130e');
    const score = hero.scores[id];
    const mod = statMod(score);
    label(ctx, STATS[id].abbr, x + 56, 178, { bold: true, align: 'center', color: favored ? classDef.color : PALETTE.textDim });
    label(ctx, `${score}`, x + 56, 210, { size: 30, bold: true, align: 'center' });
    label(ctx, mod >= 0 ? `+${mod}` : `${mod}`, x + 56, 233, { size: 20, align: 'center', color: PALETTE.textDim });
  });

  label(ctx, `HP ${view.hp}/${view.maxHp}`, 32, 276, { bold: true, color: PALETTE.heart });
  label(ctx, `HIT DIE d${classDef.kit.hitDie}`, 208, 276, { color: PALETTE.textDim });
  label(ctx, 'XP', 392, 276, { bold: true });
  bar(ctx, 428, 263, 340, 14, view.xpFrac, classDef.color);

  section(ctx, 'THE RECORD', 32, 320, 330);
  const record: Array<[string, string, string?]> = [
    ['Expeditions', `${hero.stats.expeditions}`],
    ['Victories', `${hero.stats.victories}`],
    ['Falls', `${hero.stats.deaths}`],
    ['Treasury', `${hero.gold}g`, PALETTE.gold],
  ];
  record.forEach(([name, value, color], i) => {
    const y = 354 + i * 27;
    label(ctx, name, 32, y, { color: PALETTE.textDim });
    label(ctx, value, 362, y, { bold: true, align: 'right', color });
  });
  if (view.curse) {
    paragraph(ctx, `${CURSES[view.curse].name}: the temple can lift it`, 32, 464, 330, {
      size: 20,
      color: CURSES[view.curse].color,
      maxLines: 2,
    });
  }

  section(ctx, 'GEAR', 412, 320, 356);
  ALL_GEAR_IDS.forEach((id, i) => {
    const y = 354 + i * 27;
    const tier = hero.gear[id] ?? 0;
    drawIcon(ctx, GEAR[id].icon, 422, y - 6, 18, tier > 0 ? GEAR[id].color : '#5d4a34');
    label(ctx, GEAR[id].name, 440, y, { size: 20, color: tier > 0 ? PALETTE.textWarm : PALETTE.textDim });
    for (let t = 0; t < GEAR_TUNING.MAX_TIER; t++) {
      ctx.fillStyle = t < tier ? GEAR[id].color : '#3a3226';
      ctx.fillRect(768 - (GEAR_TUNING.MAX_TIER - t) * 16, y - 12, 11, 11);
    }
  });
  const worn = ALL_EQUIP_SLOTS.map(slot => hero.equipment[slot]).filter((id): id is ItemId => !!id);
  label(ctx, 'WORN', 412, 476, { size: 20, color: PALETTE.textDim });
  if (worn.length === 0) label(ctx, 'nothing found yet', 476, 476, { size: 20, color: PALETTE.textDim });
  worn.forEach((id, i) => drawIcon(ctx, ITEMS[id].icon, 488 + i * 38, 470, 26, ITEMS[id].color));
}

function trainingPage(ctx: CanvasRenderingContext2D, view: SheetView): void {
  const trained = Object.entries(view.hero.boons).filter(([, count]) => (count ?? 0) > 0);
  const bottom = view.tradeSkills ? 420 : 500;
  section(ctx, 'TRAINING', 32, 176, 736);
  if (trained.length === 0) label(ctx, 'None yet. Level up to train.', 32, 212, { color: PALETTE.textDim });
  const rows = Math.ceil(trained.length / 2);
  const pitch = rows > 0 ? Math.min(34, Math.floor((bottom - 196) / rows)) : 34;
  trained.forEach(([id, count], i) => {
    const boon = BOONS[id as BoonId];
    const x = i < rows ? 32 : 412;
    const y = 212 + (i % rows) * pitch;
    drawIcon(ctx, boon.icon, x + 10, y - 6, 18, boon.color);
    label(ctx, `${boon.name}${(count ?? 0) > 1 ? ` x${count}` : ''}`, x + 28, y, { size: 20 });
  });
  if (view.tradeSkills) {
    section(ctx, 'TRADE-SKILLS', 32, 452, 736);
    label(ctx, `OPEN LOCKS ${view.tradeSkills.locks}%`, 32, 488, { bold: true });
    label(ctx, `FIND TRAPS ${view.tradeSkills.traps}%`, 412, 488, { bold: true });
  }
}

function sagaPage(ctx: CanvasRenderingContext2D, view: SheetView): void {
  const { hero } = view;
  const martial = spellNoun(hero.classId) === 'TECHNIQUE';
  section(ctx, martial ? 'TECHNIQUES' : 'GRIMOIRE', 32, 176, 330);
  if (hero.spells.length === 0) {
    paragraph(ctx, martial ? 'Level up to learn techniques.' : 'Level up to learn spells.', 32, 212, 330, {
      color: PALETTE.textDim,
    });
  }
  hero.spells.forEach((id, i) => {
    const spell = SPELLS[id];
    const y = 212 + i * 40;
    const readied = id === view.activeSpell;
    drawIcon(ctx, spell.icon, 44, y - 6, 22, spell.color);
    label(ctx, spell.name, 66, y, { bold: readied });
    if (readied) label(ctx, 'READY', 362, y, { size: 20, bold: true, align: 'right', color: PALETTE.gold });
  });

  section(ctx, 'SAGAS', 412, 176, 356);
  // A locked arc stays off the sheet: no spoilers.
  let y = 212;
  for (const id of visibleSagaIds(hero.sagas)) {
    const done = chaptersDone(hero.sagas, id);
    const total = SAGAS[id].quests.length;
    for (const line of wrap(ctx, SAGAS[id].name, 290, 20, true)) {
      label(ctx, line, 412, y, { size: 20, bold: true, color: done > 0 ? PALETTE.textWarm : PALETTE.textDim });
      y += 22;
    }
    label(ctx, done >= total ? 'TOLD' : `${done} of ${total} chapters`, 412, y, {
      size: 20,
      color: done >= total ? PALETTE.gold : PALETTE.textDim,
    });
    y += 30;
  }
}

export function renderCharacterSheet(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  view: SheetView,
): void {
  if (hits.tall) return tallSheet(ctx, hits, view);
  const { hero } = view;
  const classDef = CLASSES[hero.classId];
  scrim(ctx, 0.9);
  frame(ctx, 12, 12, 776, 576);
  header(
    ctx,
    hero.name,
    `${LINEAGES[hero.lineage].name} ${classDef.name} · LEVEL ${hero.level}${hero.ascended ? ' · ASCENDED' : ''}`,
    undefined,
    classDef.color,
  );
  portrait(ctx, heroFigure(hero.classId, hero.lineage), 726, 92, 1.3);
  const tabs = ['HERO', 'TRAINING', spellNoun(hero.classId) === 'TECHNIQUE' ? 'TECHNIQUES' : 'SPELLS'];
  tabStrip(ctx, hits, tabs, view.page, 'ArrowRight');
  // With three tabs a tap names its page rather than stepping.
  tabs.forEach((_, i) => hits.add(28 + i * 240, 98, 232, 40, { kind: 'select', index: i }));
  [heroPage, trainingPage, sagaPage][view.page](ctx, view);
  footer(ctx, hits, undefined, { text: 'CLOSE', code: 'Tab' });
  button(ctx, hits, 536, 514, 236, 60, 'OPEN PACK', { kind: 'key', code: 'KeyI' });
  if (hero.spells.length > 1) {
    button(ctx, hits, 282, 514, 236, 60, 'NEXT SPELL', { kind: 'key', code: 'KeyG' });
  }
}

export interface InventoryView {
  equipped: Partial<Record<EquipSlot, ItemId>>;
  list: readonly ItemId[];
  index: number;
  inTown: boolean;
  satchelCount: number;
}

export function renderInventory(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  view: InventoryView,
): void {
  if (hits.tall) return tallInventory(ctx, hits, view);
  scrim(ctx, 0.9);
  frame(ctx, 12, 12, 776, 576);
  header(
    ctx,
    'THE PACK',
    view.inTown
      ? `THE STASH ${view.list.length}/${ITEM_TUNING.STASH_MAX} · safe from death`
      : `THE SATCHEL ${view.satchelCount}/${ITEM_TUNING.SATCHEL_MAX} · lost if you die`,
  );

  const index = Math.min(view.index, view.list.length - 1);
  const picked = view.list[index];
  if (view.list.length === 0) {
    paragraph(
      ctx,
      view.inTown ? 'Nothing banked yet. Finds are kept when a quest is won.' : 'Nothing found yet.',
      32,
      140,
      290,
      { color: PALETTE.textDim },
    );
  }
  drawList(
    ctx,
    hits,
    view.list.map(id => ({
      name: ITEMS[id].name,
      icon: ITEMS[id].icon,
      color: ITEMS[id].color,
      tag: `${ITEMS[id].rarity} ${ITEMS[id].slot}`,
    })),
    index,
    104,
    502,
  );

  if (picked) {
    const def = ITEMS[picked];
    drawDetail(
      ctx,
      {
        icon: def.icon,
        color: def.color,
        heading: def.name,
        blocks: [{ text: `${def.rarity} ${def.slot}`, color: PALETTE.textDim }, { text: def.blurb, gap: 10 }],
      },
      104,
      318,
    );
  }
  const wornTop = picked ? 326 : 104;
  frame(ctx, 344, wornTop, 428, 176, '#5d4a34', '#1a130e');
  section(ctx, 'WORN NOW', 362, wornTop + 32, 392);
  ALL_EQUIP_SLOTS.forEach((slot, i) => {
    const y = wornTop + 68 + i * 40;
    const id = view.equipped[slot];
    label(ctx, slot.toUpperCase(), 362, y, { size: 20, color: PALETTE.textDim });
    if (id) {
      drawIcon(ctx, ITEMS[id].icon, 462, y - 6, 20, ITEMS[id].color);
      label(ctx, ITEMS[id].name, 480, y, { size: 20 });
    } else {
      label(ctx, 'empty', 480, y, { size: 20, color: PALETTE.textDim });
    }
  });

  footer(ctx, hits, picked ? 'WEAR' : undefined, { text: 'CLOSE', code: 'KeyI' });
}
