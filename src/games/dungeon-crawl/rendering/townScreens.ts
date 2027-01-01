// Lastlight's counters. Pure views: each is handed exactly what to show.

import { PALETTE } from '../data/constants';
import { CurseId, CURSES } from '../data/curses';
import { GEAR, GEAR_TUNING, GearId, masterworkSealed, PROVISIONS, ProvisionId } from '../data/gear';
import { NPCS, NpcId } from '../data/npcs';
import { planeFor } from '../data/planes';
import { QuestDef, QuestId, QUESTS } from '../data/quests';
import { chaptersDone, currentChapter, SagaId, SAGAS } from '../data/sagas';
import { drawChoiceScreen, TextBlock } from '../ui/choiceScreen';
import type { UiHits } from '../ui/hits';
import { PATRONS, VENDORS } from './figures/folk';

const PACKED = '#7ae0a8';
const BOARD_TABS = ['CONTRACTS', 'SAGAS'] as const;
const STEP_AWAY = { text: 'CLOSE', code: 'KeyE' };

const priceColor = (gold: number, price: number): string => (gold >= price ? PALETTE.gold : '#ff6b6b');

/** What a quest asks and pays, in the order a delver weighs it. */
function questFacts(quest: QuestDef, heroLevel: number): TextBlock[] {
  const under = heroLevel < quest.minLevel;
  const facts: TextBlock[] = [
    { text: quest.floors > 0 ? `${quest.floors} FLOORS` : 'NO END', bold: true, gap: 14 },
    {
      text: under ? `LEVEL ${quest.minLevel}+ ADVISED` : `LEVEL ${quest.minLevel}+`,
      color: under ? '#ff6b6b' : PALETTE.textDim,
      bold: under,
    },
  ];
  facts.push(
    quest.floors > 0
      ? { text: `REWARD ${quest.rewardGold}g · ${quest.rewardXp} XP`, color: PALETTE.gold, bold: true }
      : { text: 'GLORY ONLY', color: PALETTE.textDim },
  );
  return facts;
}

export function renderQuestBoard(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly QuestId[],
  selected: number,
  heroLevel: number,
): void {
  const quest = QUESTS[ids[selected]];
  drawChoiceScreen(ctx, hits, {
    title: 'THE QUEST BOARD',
    keys: 'UP/DOWN choose · LEFT/RIGHT sagas · E close',
    touch: 'Tap a contract, then DEPART',
    tabs: { labels: BOARD_TABS, active: 0, code: 'ArrowRight' },
    rows: ids.map(id => ({
      name: QUESTS[id].name,
      icon: QUESTS[id].floors > 0 ? 'scroll' : 'skull',
      color: PALETTE.emberBright,
      tag: `LEVEL ${QUESTS[id].minLevel}+`,
      tagColor: heroLevel < QUESTS[id].minLevel ? '#ff6b6b' : PALETTE.textDim,
    })),
    selected,
    detail: {
      color: PALETTE.emberBright,
      heading: quest.name,
      blocks: [{ text: quest.blurb }, ...questFacts(quest, heroLevel)],
    },
    confirm: 'DEPART',
    close: STEP_AWAY,
  });
}

export function renderSagaBoard(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly SagaId[],
  progress: Partial<Record<SagaId, number>>,
  selected: number,
  heroLevel: number,
): void {
  const saga = SAGAS[ids[selected]];
  const done = chaptersDone(progress, saga.id);
  const total = saga.quests.length;
  const next = currentChapter(progress, saga.id);
  const quest = QUESTS[next ?? saga.quests[total - 1]];
  drawChoiceScreen(ctx, hits, {
    title: 'THE SAGA BOARD',
    keys: 'UP/DOWN choose · LEFT/RIGHT contracts · E close',
    touch: 'Tap a saga, then DEPART',
    tabs: { labels: BOARD_TABS, active: 1, code: 'ArrowLeft' },
    rows: ids.map(id => {
      const told = chaptersDone(progress, id);
      const all = SAGAS[id].quests.length;
      return {
        name: SAGAS[id].name,
        icon: 'book',
        color: told >= all ? PALETTE.gold : PALETTE.emberBright,
        tag: told >= all ? 'TOLD' : `CHAPTER ${told + 1} OF ${all}`,
      };
    }),
    selected,
    detail: {
      color: PALETTE.emberBright,
      heading: saga.name,
      blocks: [
        { text: saga.blurb, color: PALETTE.textDim },
        {
          text: next === null ? 'SAGA COMPLETE — relive the finale:' : `NEXT, CHAPTER ${done + 1} OF ${total}:`,
          gap: 12,
          color: PALETTE.gold,
        },
        { text: quest.name, bold: true },
        ...questFacts(quest, heroLevel),
      ],
    },
    confirm: 'DEPART',
    close: STEP_AWAY,
  });
}

export function renderWaydoor(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly QuestId[],
  selected: number,
  road: { done: number; total: number },
): void {
  const quest = QUESTS[ids[selected]];
  const plane = quest.biomeId ? planeFor(quest.biomeId) : null;
  drawChoiceScreen(ctx, hits, {
    title: 'THE WAYDOOR',
    keys: `UP/DOWN choose · E close · THE ROAD ${road.done}/${road.total}`,
    touch: `Tap a way, then STEP THROUGH · THE ROAD ${road.done}/${road.total}`,
    accent: '#cfe3ff',
    rows: ids.map(id => {
      const q = QUESTS[id];
      return {
        name: q.name,
        icon: q.saga ? 'star4' : 'eye',
        color: (q.biomeId ? planeFor(q.biomeId)?.color : null) ?? PALETTE.textWarm,
        tag: q.saga ? 'THE ROAD' : `${q.rewardGold}g`,
        tagColor: q.saga ? '#cfe3ff' : PALETTE.gold,
      };
    }),
    selected,
    detail: {
      color: plane?.color ?? PALETTE.textWarm,
      heading: quest.name,
      blocks: [
        { text: plane?.name ?? '', color: PALETTE.textDim },
        { text: plane?.lawLine ?? '', color: plane?.accent, bold: true, gap: 8 },
        { text: quest.blurb, gap: 8 },
        ...questFacts(quest, Number.POSITIVE_INFINITY).slice(0, 1),
      ],
    },
    confirm: 'STEP THROUGH',
    close: STEP_AWAY,
  });
}

export function renderSmith(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly GearId[],
  selected: number,
  tierOf: (id: GearId) => number,
  gold: number,
  level: number,
): void {
  const state = (id: GearId) => {
    const tier = tierOf(id);
    if (tier >= GEAR_TUNING.MAX_TIER) return { tier, text: 'FULLY FORGED', color: PALETTE.textDim };
    if (masterworkSealed(tier, level)) {
      return { tier, text: `SEALED · LEVEL ${GEAR_TUNING.MASTERWORK_LEVEL}`, color: PALETTE.textDim };
    }
    const price = GEAR[id].prices[tier];
    return { tier, text: `${price}g`, color: priceColor(gold, price) };
  };
  const gear = GEAR[ids[selected]];
  const current = state(gear.id);
  drawChoiceScreen(ctx, hits, {
    title: 'THE BLACKSMITH',
    keeper: VENDORS.smith,
    gold,
    keys: 'UP/DOWN choose · SPACE forge · E close',
    touch: 'Tap a piece, then FORGE',
    rows: ids.map(id => ({
      name: GEAR[id].name,
      icon: GEAR[id].icon,
      color: GEAR[id].color,
      tag: `TIER ${tierOf(id)} OF ${GEAR_TUNING.MAX_TIER}`,
    })),
    selected,
    detail: {
      icon: gear.icon,
      color: gear.color,
      heading: gear.name,
      blocks: [
        { text: gear.blurb },
        {
          text:
            current.tier >= GEAR_TUNING.MAX_TIER
              ? 'Nothing more to add.'
              : `Forged ${current.tier} of ${GEAR_TUNING.MAX_TIER}. Worn from your next expedition.`,
          color: PALETTE.textDim,
          gap: 16,
        },
      ],
      status: { text: current.text, color: current.color },
    },
    confirm: 'FORGE',
    close: STEP_AWAY,
  });
}

function provisionRow(id: ProvisionId, packed: boolean, gold: number) {
  const provision = PROVISIONS[id];
  return {
    name: provision.name,
    icon: provision.icon,
    color: provision.color,
    tag: packed ? 'PACKED' : `${provision.price}g`,
    tagColor: packed ? PACKED : priceColor(gold, provision.price),
  };
}

function provisionDetail(id: ProvisionId, packed: boolean, gold: number) {
  const provision = PROVISIONS[id];
  return {
    icon: provision.icon,
    color: provision.color,
    heading: provision.name,
    blocks: [
      { text: provision.blurb },
      { text: 'Lasts one expedition.', color: PALETTE.textDim, gap: 16 },
    ],
    status: packed
      ? { text: 'PACKED', color: PACKED }
      : { text: `${provision.price}g`, color: priceColor(gold, provision.price) },
  };
}

export function renderAlchemist(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly ProvisionId[],
  selected: number,
  packed: (id: ProvisionId) => boolean,
  gold: number,
): void {
  drawChoiceScreen(ctx, hits, {
    title: 'THE ALCHEMIST',
    keeper: VENDORS.alchemist,
    gold,
    keys: 'UP/DOWN choose · SPACE pack · E close',
    touch: 'Tap a flask, then PACK',
    rows: ids.map(id => provisionRow(id, packed(id), gold)),
    selected,
    detail: provisionDetail(ids[selected], packed(ids[selected]), gold),
    confirm: 'PACK',
    close: STEP_AWAY,
  });
}

export function renderTemple(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  curse: CurseId | null,
  liftPrice: number,
  provisionIds: readonly ProvisionId[],
  selected: number,
  packed: (id: ProvisionId) => boolean,
  gold: number,
  ascension: { price: number; done: boolean } | null,
): void {
  const curseColor = curse ? CURSES[curse].color : '#a8a8a8';
  const lift = {
    row: {
      name: 'THE RITE OF LIFTING',
      icon: curse ? CURSES[curse].icon : '✧',
      color: curseColor,
      tag: curse ? `${liftPrice}g` : 'UNBURDENED',
      tagColor: curse ? priceColor(gold, liftPrice) : PALETTE.textDim,
    },
    detail: {
      icon: curse ? CURSES[curse].icon : '✧',
      color: curseColor,
      heading: 'THE RITE OF LIFTING',
      blocks: [
        {
          text: curse
            ? `${CURSES[curse].name} lies on you — the flame can take it.`
            : 'No curse lies on you — go in peace.',
        },
        ...(curse ? [{ text: CURSES[curse].blurb, color: PALETTE.textDim, gap: 16 }] : []),
      ],
      status: curse
        ? { text: `${liftPrice}g`, color: priceColor(gold, liftPrice) }
        : { text: 'UNBURDENED', color: PALETTE.textDim },
    },
  };
  const entries = [lift];
  if (ascension) {
    const color = ascension.done ? '#a8a8a8' : '#cfe3ff';
    const status = ascension.done
      ? { text: 'ASCENDED', color: PALETTE.textDim }
      : { text: `${ascension.price}g`, color: priceColor(gold, ascension.price) };
    entries.push({
      row: { name: 'THE RITE OF ASCENSION', icon: '✦', color, tag: status.text, tagColor: status.color },
      detail: {
        icon: '✦',
        color,
        heading: 'THE RITE OF ASCENSION',
        blocks: [
          {
            text: ascension.done
              ? 'The ways stand open to you already.'
              : 'Offer up the worth of your whole life and the ways will open.',
          },
        ],
        status,
      },
    });
  }
  for (const id of provisionIds) {
    entries.push({
      row: provisionRow(id, packed(id), gold),
      detail: provisionDetail(id, packed(id), gold),
    });
  }
  drawChoiceScreen(ctx, hits, {
    title: 'THE TEMPLE',
    keeper: VENDORS.temple,
    gold,
    keys: 'UP/DOWN choose · SPACE accept · E close',
    touch: 'Tap a rite, then ACCEPT',
    rows: entries.map(e => e.row),
    selected,
    detail: entries[selected].detail,
    confirm: 'ACCEPT',
    close: STEP_AWAY,
  });
}

export function renderInn(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  ids: readonly NpcId[],
  selected: number,
  rumor: string,
): void {
  const speaker = NPCS[ids[selected]];
  drawChoiceScreen(ctx, hits, {
    title: 'THE LAST LANTERN',
    keys: 'UP/DOWN patrons · SPACE another word · E close',
    touch: 'Tap a patron to hear them',
    rows: ids.map(id => ({ name: NPCS[id].name, icon: NPCS[id].icon, color: NPCS[id].color })),
    selected,
    detail: {
      portrait: PATRONS[speaker.id],
      color: speaker.color,
      heading: speaker.name,
      blocks: [
        { text: speaker.title, color: PALETTE.textDim },
        ...(rumor ? [{ text: `“${rumor}”`, gap: 16 }] : []),
      ],
    },
    confirm: 'ANOTHER WORD',
    close: STEP_AWAY,
  });
}
