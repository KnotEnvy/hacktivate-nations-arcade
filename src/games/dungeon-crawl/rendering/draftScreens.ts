// The forge's two picks and the two drafts.

import { BOONS, BoonId } from '../data/boons';
import { CLASSES, ClassId } from '../data/classes';
import { PALETTE } from '../data/constants';
import { LINEAGES, LineageId } from '../data/lineages';
import { RELICS, RelicId } from '../data/relics';
import { SPELLS, spellNoun } from '../data/spells';
import { STATS } from '../data/stats';
import type { DraftPick } from '../progression/ProgressionController';
import { drawChoiceScreen } from '../ui/choiceScreen';
import type { UiHits } from '../ui/hits';
import { heroFigure } from './figures/heroes';

export interface RosterLine {
  name: string;
  level: number;
  lineage?: string;
  /** The bloodline's id, for the likeness. */
  line?: LineageId;
}

const PICK_KEYS = 'UP/DOWN choose · SPACE takes it · 1-4';

export function renderClassSelect(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly ClassId[],
  selected: number,
  heroInfo: (id: ClassId) => RosterLine | null,
): void {
  const def = CLASSES[ids[selected]];
  const hero = heroInfo(def.id);
  drawChoiceScreen(ctx, hits, {
    title: 'CHOOSE YOUR HERO',
    keys: `${PICK_KEYS} · heroes persist`,
    touch: 'Tap a calling, then CHOOSE',
    rows: ids.map(id => {
      const known = heroInfo(id);
      return {
        name: CLASSES[id].name,
        icon: CLASSES[id].icon,
        color: CLASSES[id].color,
        tag: known ? `${known.name} · LV ${known.level}` : 'UNPROVEN',
        tagColor: known ? PALETTE.textWarm : PALETTE.textDim,
      };
    }),
    selected,
    detail: {
      portrait: heroFigure(def.id, hero?.line ?? 'human'),
      color: def.color,
      heading: def.name,
      blocks: [
        { text: def.blurb },
        { text: `HIT DIE d${def.kit.hitDie}`, color: PALETTE.heart, bold: true, gap: 12 },
        { text: def.abilityName, color: def.color, bold: true, gap: 12 },
        { text: def.abilityBlurb, color: PALETTE.textDim },
        ...(hero?.lineage ? [{ text: `${hero.name} of the ${hero.lineage}`, gap: 12 }] : []),
      ],
    },
    confirm: hero ? 'ENTER' : 'CHOOSE',
  });
}

export function renderLineageSelect(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly LineageId[],
  selected: number,
  className: string,
  classId: ClassId,
): void {
  const def = LINEAGES[ids[selected]];
  const nudge = (id: LineageId): string => {
    const nudges = Object.entries(LINEAGES[id].statNudge) as [keyof typeof STATS, number][];
    return nudges.length > 0
      ? nudges.map(([stat, amount]) => `+${amount} ${STATS[stat].abbr}`).join(' · ')
      : 'A WIDER ROLL';
  };
  drawChoiceScreen(ctx, hits, {
    title: 'CHOOSE YOUR BLOODLINE',
    keys: `UP/DOWN choose · SPACE forges your ${className} · 1-4`,
    touch: `A ${className} is about to be forged`,
    rows: ids.map(id => ({
      name: LINEAGES[id].name,
      icon: LINEAGES[id].icon,
      color: LINEAGES[id].color,
      tag: nudge(id),
    })),
    selected,
    detail: {
      portrait: heroFigure(classId, def.id),
      color: def.color,
      heading: def.name,
      blocks: [
        { text: def.epithet, color: PALETTE.textDim },
        { text: def.blurb, gap: 12 },
        { text: def.passiveName, color: def.color, bold: true, gap: 16 },
        { text: def.passiveBlurb },
      ],
      status: { text: nudge(def.id), color: PALETTE.textWarm },
    },
    confirm: 'FORGE',
  });
}

function pickDef(pick: DraftPick) {
  return pick.kind === 'boon' ? BOONS[pick.id] : pick.kind === 'spell' ? SPELLS[pick.id] : STATS[pick.id];
}

export function renderBoonDraft(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  choices: readonly DraftPick[],
  selected: number,
  ownedCount: (id: BoonId) => number,
  newLevel: number,
): void {
  const note = (pick: DraftPick): string => {
    if (pick.kind === 'spell') return `NEW ${spellNoun(SPELLS[pick.id].classId)}`;
    if (pick.kind !== 'boon') return `+1 ${STATS[pick.id].abbr}`;
    const owned = ownedCount(pick.id);
    return owned > 0 ? `TRAINED ${owned} OF ${BOONS[pick.id].maxStacks}` : 'TRAINING';
  };
  const chosen = choices[selected];
  const def = pickDef(chosen);
  drawChoiceScreen(ctx, hits, {
    title: `LEVEL ${newLevel}!`,
    keys: 'Choose your training · UP/DOWN · SPACE',
    touch: 'Choose your training, then TRAIN',
    rows: choices.map(pick => ({
      name: pickDef(pick).name,
      icon: pickDef(pick).icon,
      color: pickDef(pick).color,
      tag: note(pick),
    })),
    selected,
    detail: {
      icon: def.icon,
      color: def.color,
      heading: def.name,
      blocks: [
        { text: def.blurb },
        ...(chosen.kind === 'spell'
          ? [{ text: hits.touch ? 'Cast it with SPELL.' : 'Cast it with V.', color: PALETTE.textDim, gap: 16 }]
          : []),
      ],
      status: { text: note(chosen), color: PALETTE.textWarm },
    },
    confirm: 'TRAIN',
  });
}

export function renderRelicDraft(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  choices: readonly RelicId[],
  selected: number,
  ownedCount: (id: RelicId) => number,
): void {
  const relic = RELICS[choices[selected]];
  const owned = ownedCount(relic.id);
  drawChoiceScreen(ctx, hits, {
    title: 'CHOOSE A RELIC',
    keys: 'Claim one, then descend · UP/DOWN · SPACE',
    touch: 'Claim one, then descend',
    rows: choices.map(id => ({ name: RELICS[id].name, icon: RELICS[id].icon, color: RELICS[id].color })),
    selected,
    detail: {
      icon: relic.icon,
      color: relic.color,
      heading: relic.name,
      blocks: [
        { text: relic.blurb },
        ...(owned > 0 ? [{ text: `You carry ${owned} already.`, color: PALETTE.textDim, gap: 16 }] : []),
      ],
    },
    confirm: 'CLAIM',
  });
}
