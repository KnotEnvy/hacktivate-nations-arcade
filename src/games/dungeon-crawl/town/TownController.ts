// ===== src/games/dungeon-crawl/town/TownController.ts =====
// v4 Wave B — LASTLIGHT, the last safe light above the depths. Builds the
// hand-authored town map (a synthetic FloorPlan the game loads like any
// floor), and owns everything that happens there: walking, the proximity
// prompts, and the three overlays (quest board / blacksmith / alchemist).
// All purchases spend the hero's BANKED gold and save through the host.
// Reaches the game only through the narrow TownCtx.

import { SoundName } from '@/services/AudioManager';
import { ascensionPrice, planesOpen } from '../data/planes';
import { LEVEL_CAP } from '../data/progression';
import { BiomePalette, mixHex, TOWN_BUILDINGS } from '../data/constants';
import { CURSE_TUNING, CURSES } from '../data/curses';
import {
  ALCHEMIST_PROVISION_IDS,
  ALL_GEAR_IDS,
  GEAR,
  GEAR_TUNING,
  masterworkSealed,
  PROVISIONS,
  ProvisionId,
  TEMPLE_PROVISION_IDS,
} from '../data/gear';
import { ALL_NPC_IDS, NPCS, storyStage } from '../data/npcs';
import { boardQuestIds, PLANAR_CONTRACT_IDS, QUESTS, QuestDef, QuestId } from '../data/quests';
import {
  chaptersDone,
  currentChapter,
  PLANAR_SAGA_IDS,
  SagaDef,
  SAGAS,
  visibleSagaIds,
} from '../data/sagas';
import { FloorPlan } from '../dungeon/DungeonGenerator';
import { Tile, TileMap } from '../dungeon/TileMap';
import { Player } from '../entities/Player';
import { SavedHero } from '../persistence/CharacterStore';
import {
  renderAlchemist,
  renderInn,
  renderQuestBoard,
  renderSagaBoard,
  renderSmith,
  renderTemple,
  renderWaydoor,
} from '../rendering/townScreens';
import type { UiHits } from '../ui/hits';

/**
 * Wave P — how far Lastlight leans into a live arc. The town must stay warm and
 * readable: the torches carry most of the colour, the stone barely any. All
 * view-only — nothing here is ever read by gameplay.
 */
export const TOWN_DRESSING = {
  FLAME_MIX: 0.5, // torch flame toward the arc's colour
  FLAME_INNER_MIX: 0.45, // its heart toward the trim
  WALL_MIX: 0.16,
  FLOOR_MIX: 0.08,
  BANNER_SWAY: 2.2, // radians/s of the hanging cloth's drift
} as const;

/** Warm lamplit palette — the town is night-dark but never hostile. */
export const TOWN_PALETTE: BiomePalette = {
  id: 'town',
  floorA: '#6a5440',
  floorB: '#5f4b39',
  floorCrack: '#33271d',
  wallTop: '#9a7c5c',
  wallFace: '#735a40',
  wallEdge: '#241a10',
  flameOuter: '#ffb84d',
  flameInner: '#ffe8b0',
  hazardStyle: 'vent',
  // Blue dusk between the lamps.
  shade: '10, 14, 40',
  // Night, not the depths: home is lit enough to read at a glance.
  darkness: 0.4,
};

export type TownOverlay =
  | 'none'
  | 'quests'
  | 'smith'
  | 'alchemist'
  | 'inn'
  | 'temple'
  // Wave Q2 — THE WAYDOOR: the sixth station. Present in the square only for
  // a hero who has performed the rite; before that the arch is a blank stone.
  | 'waydoor';
type TownStation = Exclude<TownOverlay, 'none'> | 'gate';

export interface TownInput {
  isKeyPressed(code: string): boolean;
  isLeftPressed(): boolean;
  isRightPressed(): boolean;
  isUpPressed(): boolean;
  isDownPressed(): boolean;
}

export interface TownCtx {
  dt: number;
  input: TownInput | undefined;
  edges: {
    interactWas: boolean;
    confirmWas: boolean;
    navLeftWas: boolean;
    navRightWas: boolean;
    navUpWas: boolean;
    navDownWas: boolean;
  };
  player: Player;
  hero: SavedHero | null;
  save(): void;
  playSound(name: SoundName, volume: number): void;
  showBanner(text: string, sub: string): void;
  depart(quest: QuestDef): void;
  /** v5 Wave G — one line of bar talk from a pool (the game's live rng). */
  pickRumor(pool: readonly string[]): string;
  /** Wave O — the temple lifted a curse (the game keeps the counter). */
  onCurseLifted(): void;
  /** Wave Q2 — the rite was performed (metric hook). */
  onAscended(): void;
}

const INTERACT_RADIUS = 34;
/** A tap may land on the doorstep or on the front of the building above it. */
const TAP_RADIUS = 48;
const TAP_LIFT = 16;

export class TownController {
  readonly plan: FloorPlan;
  readonly spots: Record<TownStation, { x: number; y: number }>;
  /** Wave P — where the arc's cloth hangs when a tale is live (view only). */
  readonly banners: ReadonlyArray<{ x: number; y: number }>;
  overlay: TownOverlay = 'none';
  selection = 0;
  /** v4 Wave C — the board carries two pages: contracts and sagas. */
  boardPage: 'quests' | 'sagas' = 'quests';
  /** v5 Wave G — the line currently being told across the bar. */
  innRumor = '';
  private nearStation: TownStation | null = null;

  constructor() {
    const built = buildTown();
    this.plan = built.plan;
    this.spots = built.spots;
    this.banners = built.banners;
  }

  /** Fresh arrival (session start / return from an expedition). */
  reset(): void {
    this.overlay = 'none';
    this.selection = 0;
    this.boardPage = 'quests';
    this.innRumor = '';
    this.nearStation = null;
  }

  /** Whether this hero has performed the rite, so the Waydoor is there at all. */
  waysOpen(hero: SavedHero | null): boolean {
    return planesOpen(hero, LEVEL_CAP);
  }

  /** The proximity prompt, or null when nothing is in reach. */
  promptText(): string | null {
    if (this.overlay !== 'none') return null;
    switch (this.nearStation) {
      case 'quests':
        return 'QUEST BOARD — press E';
      case 'smith':
        return 'BLACKSMITH — press E';
      case 'alchemist':
        return 'ALCHEMIST — press E';
      case 'inn':
        return 'THE LAST LANTERN — press E';
      case 'temple':
        return 'THE TEMPLE — press E';
      case 'waydoor':
        return 'THE WAYDOOR — press E';
      case 'gate':
        return 'THE DEPTHS GATE — press E to choose a quest';
      default:
        return null;
    }
  }

  update(ctx: TownCtx): void {
    if (this.overlay === 'none') {
      this.updateWalking(ctx);
    } else if (this.overlay === 'quests') {
      this.updateQuestBoard(ctx);
    } else if (this.overlay === 'inn') {
      this.updateInn(ctx);
    } else if (this.overlay === 'temple') {
      this.updateTemple(ctx);
    } else if (this.overlay === 'waydoor') {
      this.updateWaydoor(ctx);
    } else {
      this.updateShop(ctx, this.overlay);
    }
  }

  // ---------------------------------------------------------------- walking

  private updateWalking(ctx: TownCtx): void {
    const { input, player } = ctx;
    let moveX = 0;
    let moveY = 0;
    if (input) {
      if (input.isLeftPressed()) moveX -= 1;
      if (input.isRightPressed()) moveX += 1;
      if (input.isUpPressed()) moveY -= 1;
      if (input.isDownPressed()) moveY += 1;
    }
    player.update(ctx.dt, moveX, moveY, this.plan.map);

    this.nearStation = this.stationNear(player.x, player.y, INTERACT_RADIUS, ctx.hero);

    const interactDown = input?.isKeyPressed('KeyE') ?? false;
    if (!interactDown || ctx.edges.interactWas || !this.nearStation) return;
    this.enter(this.nearStation, ctx);
  }

  /** A tap on a building in the world opens it, so nobody has to walk there. */
  tapAt(x: number, y: number, ctx: Pick<TownCtx, 'hero' | 'pickRumor' | 'playSound'>): void {
    if (this.overlay !== 'none') return;
    const station = this.stationNear(x, y + TAP_LIFT, TAP_RADIUS, ctx.hero);
    if (station) this.enter(station, ctx);
  }

  private stationNear(x: number, y: number, reach: number, hero: TownCtx['hero']): TownStation | null {
    let nearest: TownStation | null = null;
    let best = reach;
    // Wave Q2 — the Waydoor is simply not there for a hero who has not
    // performed the rite: it never becomes the nearest station, so it has no
    // prompt and neither E nor a tap opens it. One gate, read from the save.
    const waysOpen = planesOpen(hero, LEVEL_CAP);
    for (const station of Object.keys(this.spots) as TownStation[]) {
      if (station === 'waydoor' && !waysOpen) continue;
      const spot = this.spots[station];
      const dist = Math.hypot(spot.x - x, spot.y - y);
      if (dist < best) {
        best = dist;
        nearest = station;
      }
    }
    return nearest;
  }

  private enter(station: TownStation, ctx: Pick<TownCtx, 'hero' | 'pickRumor' | 'playSound'>): void {
    this.selection = 0;
    this.boardPage = 'quests';
    ctx.playSound('click', 0.4);
    // The gate and the board both open the quest list — confirming departs.
    this.overlay = station === 'gate' ? 'quests' : station;
    if (this.overlay === 'inn') this.rollRumor(ctx);
  }

  // ---------------------------------------------------------------- the inn

  /** v5 Wave G — bar talk: ←→ picks a patron, SPACE asks for another word. */
  private updateInn(ctx: TownCtx): void {
    const { input } = ctx;
    if (!input) return;
    const before = this.selection;
    this.navigate(ctx, ALL_NPC_IDS.length);
    if (this.selection !== before) this.rollRumor(ctx);

    if (this.closeRequested(ctx)) return;

    const confirm =
      input.isKeyPressed('Space') || input.isKeyPressed('Enter') || input.isKeyPressed('KeyJ');
    if (confirm && !ctx.edges.confirmWas) {
      this.rollRumor(ctx);
      ctx.playSound('click', 0.4);
    }
  }

  /** A fresh line from the selected patron's pool for the hero's story stage. */
  private rollRumor(ctx: Pick<TownCtx, 'hero' | 'pickRumor'>): void {
    const npc = NPCS[ALL_NPC_IDS[this.selection]];
    const pool = npc.rumors[storyStage(ctx.hero)];
    const line = ctx.pickRumor(pool);
    // Another word should be another one, not the line already on the table.
    this.innRumor =
      line === this.innRumor ? pool[(pool.indexOf(line) + 1) % pool.length] : line;
  }

  // ---------------------------------------------------------------- quest board

  private updateQuestBoard(ctx: TownCtx): void {
    const { input } = ctx;
    if (!input) return;

    // v4 Wave C — the tabs sit side by side, so Left/Right turns the page and
    // Up/Down walks the list.
    const flip =
      (input.isLeftPressed() && !ctx.edges.navLeftWas) ||
      (input.isRightPressed() && !ctx.edges.navRightWas);
    if (flip) {
      this.boardPage = this.boardPage === 'quests' ? 'sagas' : 'quests';
      this.selection = 0;
      ctx.playSound('click', 0.35);
      return;
    }
    if (this.boardPage === 'sagas') {
      this.updateSagaBoard(ctx);
      return;
    }

    // Wave R — the board posts for the hero standing in front of it: five
    // cards always, veteran contracts once they are earned.
    const posted = boardQuestIds(ctx.hero?.level ?? 1);
    this.navigate(ctx, posted.length);

    if (this.closeRequested(ctx)) return;

    const confirm =
      input.isKeyPressed('Space') || input.isKeyPressed('Enter') || input.isKeyPressed('KeyJ');
    if (confirm && !ctx.edges.confirmWas) {
      const quest = QUESTS[posted[this.selection]];
      this.departWithWarning(ctx, quest);
    }
  }

  /** v4 Wave C — sagas: confirm departs on the hero's CURRENT chapter. */
  private updateSagaBoard(ctx: TownCtx): void {
    const { input } = ctx;
    if (!input) return;
    // v5 Wave G — locked meta arcs stay off the board until earned.
    const visible = visibleSagaIds(ctx.hero?.sagas);
    this.navigate(ctx, visible.length);

    if (this.closeRequested(ctx)) return;

    const confirm =
      input.isKeyPressed('Space') || input.isKeyPressed('Enter') || input.isKeyPressed('KeyJ');
    if (!confirm || ctx.edges.confirmWas) return;
    const saga = SAGAS[visible[this.selection]];
    // A told saga's finale may be relived; progress never rewinds.
    const chapterId =
      currentChapter(ctx.hero?.sagas, saga.id) ?? saga.quests[saga.quests.length - 1];
    this.departWithWarning(ctx, QUESTS[chapterId]);
  }

  private departWithWarning(ctx: TownCtx, quest: QuestDef): void {
    const hero = ctx.hero;
    if (hero && quest.minLevel > hero.level) {
      ctx.showBanner('THE BOARD WARNS', `RECOMMENDED LEVEL ${quest.minLevel} — COURAGE OR FOLLY?`);
    }
    ctx.playSound('gate_open', 0.55);
    this.overlay = 'none';
    ctx.depart(quest);
  }

  // ---------------------------------------------------------------- shops

  private updateShop(ctx: TownCtx, which: 'smith' | 'alchemist'): void {
    const { input } = ctx;
    if (!input) return;
    // Wave O — the alchemist lists only its own wares (the temple has the rest).
    const count = which === 'smith' ? ALL_GEAR_IDS.length : ALCHEMIST_PROVISION_IDS.length;
    this.navigate(ctx, count);

    if (this.closeRequested(ctx)) return;

    const confirm =
      input.isKeyPressed('Space') || input.isKeyPressed('Enter') || input.isKeyPressed('KeyJ');
    if (!confirm || ctx.edges.confirmWas) return;
    const hero = ctx.hero;
    if (!hero) return;

    if (which === 'smith') {
      const gear = GEAR[ALL_GEAR_IDS[this.selection]];
      const tier = hero.gear[gear.id] ?? 0;
      if (tier >= GEAR_TUNING.MAX_TIER) {
        ctx.playSound('error', 0.35);
        ctx.showBanner(gear.name, 'FULLY FORGED — NOTHING MORE TO ADD');
        return;
      }
      // Wave S — the smith's second refusal, in the same shape as the first:
      // masterwork work is not begun for a hand below the fifteenth level, and
      // nothing is spent when he turns it down.
      if (masterworkSealed(tier, hero.level)) {
        ctx.playSound('error', 0.35);
        ctx.showBanner(
          gear.name,
          `MASTERWORK — NO HAND BELOW LEVEL ${GEAR_TUNING.MASTERWORK_LEVEL} MAY CARRY IT`,
        );
        return;
      }
      const price = gear.prices[tier];
      if (hero.gold < price) {
        ctx.playSound('error', 0.4);
        ctx.showBanner(gear.name, 'NOT ENOUGH GOLD');
        return;
      }
      hero.gold -= price;
      hero.gear[gear.id] = tier + 1;
      ctx.save();
      ctx.playSound('success', 0.5);
      const forged = tier + 1 === GEAR_TUNING.MAX_TIER ? 'MASTERWORK' : `TIER ${tier + 1}`;
      ctx.showBanner(gear.name, `${forged} — WORN FROM THE NEXT EXPEDITION ON`);
    } else {
      this.buyProvision(ctx, hero, ALCHEMIST_PROVISION_IDS[this.selection]);
    }
  }

  /** Wave O — shared provision purchase (alchemist counter + temple counter). */
  private buyProvision(ctx: TownCtx, hero: SavedHero, id: ProvisionId): void {
    const provision = PROVISIONS[id];
    if (hero.provisions.includes(provision.id)) {
      ctx.playSound('error', 0.35);
      ctx.showBanner(provision.name, 'ALREADY PACKED FOR THE ROAD');
      return;
    }
    if (hero.gold < provision.price) {
      ctx.playSound('error', 0.4);
      ctx.showBanner(provision.name, 'NOT ENOUGH GOLD');
      return;
    }
    hero.gold -= provision.price;
    hero.provisions.push(provision.id);
    ctx.save();
    ctx.playSound('success', 0.5);
    ctx.showBanner(provision.name, 'PACKED — APPLIED AT THE GATE');
  }

  /**
   * Wave O — THE TEMPLE: card 0 is the rite that lifts a clinging curse (a
   * banked-gold SERVICE, priced by the hero's level), then the two provision
   * wares (augury, chrism) on the shared purchase path.
   */
  private updateTemple(ctx: TownCtx): void {
    const { input } = ctx;
    if (!input) return;
    // Wave Q2 — card 1 is THE RITE OF ASCENSION, and it only exists for a
    // hero who has reached the cap: below it the temple has nothing to say
    // about the planes, so the card is not there to be selected at all.
    const riteOffered = TownController.ascensionOffered(ctx.hero);
    this.navigate(ctx, 1 + (riteOffered ? 1 : 0) + TEMPLE_PROVISION_IDS.length);

    if (this.closeRequested(ctx)) return;

    const confirm =
      input.isKeyPressed('Space') || input.isKeyPressed('Enter') || input.isKeyPressed('KeyJ');
    if (!confirm || ctx.edges.confirmWas) return;
    const hero = ctx.hero;
    if (!hero) return;

    if (this.selection === 0) {
      if (!hero.curse) {
        ctx.playSound('error', 0.35);
        ctx.showBanner('THE RITE OF LIFTING', 'NO CURSE LIES ON YOU — GO IN PEACE');
        return;
      }
      const price = TownController.liftPrice(hero.level);
      if (hero.gold < price) {
        ctx.playSound('error', 0.4);
        ctx.showBanner('THE RITE OF LIFTING', 'NOT ENOUGH GOLD');
        return;
      }
      const lifted = CURSES[hero.curse];
      hero.gold -= price;
      hero.curse = null;
      ctx.player.applyCurse(null); // the armed body sheds it at once
      ctx.save();
      ctx.onCurseLifted();
      ctx.playSound('success', 0.5);
      ctx.showBanner('THE CURSE LIFTS', `${lifted.name} BURNS AWAY IN THE TEMPLE FLAME`);
      return;
    }
    if (riteOffered && this.selection === 1) {
      if (hero.ascended) {
        ctx.playSound('error', 0.35);
        ctx.showBanner('THE RITE OF ASCENSION', 'THE WAYS ALREADY STAND OPEN TO YOU');
        return;
      }
      const price = ascensionPrice(hero.xp);
      if (hero.gold < price) {
        ctx.playSound('error', 0.4);
        ctx.showBanner('THE OFFERING IS SHORT', `THE RITE ASKS ${price} GOLD OF A LIFE LIKE YOURS`);
        return;
      }
      hero.gold -= price;
      hero.ascended = true;
      ctx.save();
      ctx.onAscended();
      ctx.playSound('powerup', 0.6);
      ctx.showBanner('THE WAYS OPEN', 'THE WAYDOOR STANDS IN THE SQUARE — GO AND SEE');
      return;
    }
    const wareIndex = this.selection - 1 - (riteOffered ? 1 : 0);
    this.buyProvision(ctx, hero, TEMPLE_PROVISION_IDS[wareIndex]);
  }

  /**
   * Wave Q2 — the temple speaks of the planes only to a hero who has gone as
   * far as a mortal can. Pure, so the renderer and the update path agree
   * without either of them re-deriving the rule.
   */
  static ascensionOffered(hero: SavedHero | null): boolean {
    return !!hero && hero.level >= LEVEL_CAP;
  }

  // ---------------------------------------------------------------- waydoor

  /**
   * Wave Q2 — THE WAYDOOR. The four planar contracts, then the road's next
   * chapter when one is open. Departing runs through the SAME depart(quest)
   * path the board uses, so provisions, briefings, saving and the whole
   * expedition lifecycle are the ones already proven — the Waydoor only
   * decides WHICH quest, never how one starts.
   */
  private updateWaydoor(ctx: TownCtx): void {
    const { input } = ctx;
    if (!input) return;
    const offered = TownController.waydoorOffers(ctx.hero);
    this.navigate(ctx, Math.max(1, offered.length));

    if (this.closeRequested(ctx)) return;

    const confirm =
      input.isKeyPressed('Space') || input.isKeyPressed('Enter') || input.isKeyPressed('KeyJ');
    if (!confirm || ctx.edges.confirmWas) return;
    const quest = offered[this.selection];
    if (!quest) {
      ctx.playSound('error', 0.35);
      return;
    }
    ctx.depart(QUESTS[quest]);
  }

  /**
   * What the Waydoor is showing: every planar contract, then the road's
   * current chapter if the road is still being walked. Pure and static so the
   * renderer and the update path can never disagree about which card is which.
   */
  static waydoorOffers(hero: SavedHero | null): QuestId[] {
    const offers: QuestId[] = [...PLANAR_CONTRACT_IDS];
    for (const sagaId of PLANAR_SAGA_IDS) {
      const next = currentChapter(hero?.sagas, sagaId);
      // A finished road may be walked again from its last chapter, exactly as
      // a told saga may relive its finale.
      if (next) offers.push(next);
      else offers.push(SAGAS[sagaId].quests[SAGAS[sagaId].quests.length - 1]);
    }
    return offers;
  }

  /** The rite's price grows with the hero (deep pockets, deep burdens). */
  static liftPrice(level: number): number {
    return CURSE_TUNING.LIFT_PRICE_BASE + CURSE_TUNING.LIFT_PRICE_PER_LEVEL * level;
  }

  /**
   * Wave P — Lastlight dressed for the tale it is living through. Pure: with no
   * live arc it returns the TOWN_PALETTE object ITSELF (identity — a town with
   * nothing running renders bit-for-bit as it always has), otherwise a tinted
   * copy. View-only; no gameplay may read the result.
   */
  static dressedPalette(saga: SagaDef | null): BiomePalette {
    if (!saga) return TOWN_PALETTE;
    const { color, accent } = saga.dressing;
    return {
      ...TOWN_PALETTE,
      floorA: mixHex(TOWN_PALETTE.floorA, color, TOWN_DRESSING.FLOOR_MIX),
      floorB: mixHex(TOWN_PALETTE.floorB, color, TOWN_DRESSING.FLOOR_MIX),
      wallTop: mixHex(TOWN_PALETTE.wallTop, color, TOWN_DRESSING.WALL_MIX),
      wallFace: mixHex(TOWN_PALETTE.wallFace, color, TOWN_DRESSING.WALL_MIX),
      flameOuter: mixHex(TOWN_PALETTE.flameOuter, color, TOWN_DRESSING.FLAME_MIX),
      flameInner: mixHex(TOWN_PALETTE.flameInner, accent, TOWN_DRESSING.FLAME_INNER_MIX),
    };
  }

  // ---------------------------------------------------------------- rendering

  /** The town routes its own overlay to the pure views. */
  renderOverlay(ctx: CanvasRenderingContext2D, hits: UiHits, hero: SavedHero | null): void {
    if (this.overlay === 'quests') {
      if (this.boardPage === 'sagas') {
        renderSagaBoard(
          ctx,
          hits,
          visibleSagaIds(hero?.sagas),
          hero?.sagas ?? {},
          this.selection,
          hero?.level ?? 1,
        );
      } else {
        renderQuestBoard(ctx, hits, boardQuestIds(hero?.level ?? 1), this.selection, hero?.level ?? 1);
      }
    } else if (this.overlay === 'inn') {
      renderInn(ctx, hits, ALL_NPC_IDS, this.selection, this.innRumor);
    } else if (this.overlay === 'smith') {
      renderSmith(
        ctx,
        hits,
        ALL_GEAR_IDS,
        this.selection,
        id => hero?.gear[id] ?? 0,
        hero?.gold ?? 0,
        hero?.level ?? 1,
      );
    } else if (this.overlay === 'alchemist') {
      renderAlchemist(
        ctx,
        hits,
        ALCHEMIST_PROVISION_IDS,
        this.selection,
        id => hero?.provisions.includes(id) ?? false,
        hero?.gold ?? 0,
      );
    } else if (this.overlay === 'temple') {
      renderTemple(
        ctx,
        hits,
        hero?.curse ?? null,
        TownController.liftPrice(hero?.level ?? 1),
        TEMPLE_PROVISION_IDS,
        this.selection,
        id => hero?.provisions.includes(id) ?? false,
        hero?.gold ?? 0,
        TownController.ascensionOffered(hero)
          ? { price: ascensionPrice(hero!.xp), done: hero!.ascended }
          : null,
      );
    } else if (this.overlay === 'waydoor') {
      const road = PLANAR_SAGA_IDS[0];
      renderWaydoor(ctx, hits, TownController.waydoorOffers(hero), this.selection, {
        done: chaptersDone(hero?.sagas, road),
        total: SAGAS[road].quests.length,
      });
    }
  }

  // ---------------------------------------------------------------- shared

  /** A tap on a list row. */
  select(index: number, ctx: Pick<TownCtx, 'hero' | 'pickRumor' | 'playSound'>): void {
    if (index === this.selection) return;
    this.selection = index;
    ctx.playSound('click', 0.3);
    if (this.overlay === 'inn') this.rollRumor(ctx);
  }

  /**
   * Move the open counter's cursor. The counters are lists, so UP/DOWN walk
   * them; LEFT/RIGHT do too, except on the board where they turn the page.
   */
  private navigate(ctx: TownCtx, count: number): void {
    const input = ctx.input!;
    const sideways = this.overlay !== 'quests';
    const back =
      (input.isUpPressed() && !ctx.edges.navUpWas) ||
      (sideways && input.isLeftPressed() && !ctx.edges.navLeftWas);
    const forward =
      (input.isDownPressed() && !ctx.edges.navDownWas) ||
      (sideways && input.isRightPressed() && !ctx.edges.navRightWas);
    if (back) {
      this.selection = (this.selection + count - 1) % count;
      ctx.playSound('click', 0.3);
    }
    if (forward) {
      this.selection = (this.selection + 1) % count;
      ctx.playSound('click', 0.3);
    }
    for (let i = 0; i < count; i++) {
      if (input.isKeyPressed(`Digit${i + 1}`)) this.selection = i;
    }
  }

  /** E closes any overlay (edge-detected). */
  private closeRequested(ctx: TownCtx): boolean {
    const interactDown = ctx.input?.isKeyPressed('KeyE') ?? false;
    if (interactDown && !ctx.edges.interactWas) {
      this.overlay = 'none';
      ctx.playSound('click', 0.35);
      return true;
    }
    return false;
  }
}

// ------------------------------------------------------------------ builder

function buildTown(): {
  plan: FloorPlan;
  spots: Record<TownStation, { x: number; y: number }>;
  banners: Array<{ x: number; y: number }>;
} {
  const cols = 26;
  const rows = 18;
  const map = new TileMap(cols, rows);

  // Open square ringed by walls.
  for (let ty = 1; ty < rows - 1; ty++) {
    for (let tx = 1; tx < cols - 1; tx++) {
      map.set(tx, ty, Tile.Floor);
    }
  }
  for (let tx = 0; tx < cols; tx++) {
    map.set(tx, 0, Tile.Wall);
    map.set(tx, rows - 1, Tile.Wall);
  }
  for (let ty = 0; ty < rows; ty++) {
    map.set(0, ty, Tile.Wall);
    map.set(cols - 1, ty, Tile.Wall);
  }

  // The Inn and, across the square, the chapel of the Temple (Wave O): solid
  // little buildings with south doors (set dressing).
  for (const house of [TOWN_BUILDINGS.inn, TOWN_BUILDINGS.temple]) {
    for (let ty = house.y0; ty <= house.y1; ty++) {
      for (let tx = house.x0; tx <= house.x1; tx++) {
        map.set(tx, ty, Tile.Wall);
      }
    }
    map.set(house.door, house.y1, Tile.Door);
  }

  // Wave Q2 — THE WAYDOOR: a free-standing arch on the east wall, away from
  // every other station and its door. It is masonry like anything else here —
  // whether it is OPEN is a property of the hero, not of the town.
  for (let ty = 10; ty <= 12; ty++) map.set(24, ty, Tile.Wall);

  // The gate down to the depths.
  const gateTile = { tx: 13, ty: 15 };
  map.set(gateTile.tx, gateTile.ty, Tile.Stairs);

  const torches: Array<{ tx: number; ty: number }> = [
    { tx: 11, ty: 0 },
    { tx: 15, ty: 0 },
    { tx: 3, ty: 6 },
    { tx: 7, ty: 6 },
    { tx: 0, ty: 11 },
    { tx: 25, ty: 8 },
    { tx: 12, ty: 17 },
    { tx: 14, ty: 17 },
  ];
  for (const torch of torches) map.set(torch.tx, torch.ty, Tile.TorchWall);

  const center = (tx: number, ty: number) => map.tileCenter(tx, ty);
  const spots = {
    quests: center(13, 4),
    smith: center(20, 8),
    alchemist: center(6, 11),
    // v5 Wave G — the keeper stands before the inn's south door.
    inn: center(5, 6),
    // Wave O — the temple keeper stands before the chapel's south door.
    temple: center(21, 5),
    // Wave Q2 — the arch's threshold, stood in front of rather than entered.
    waydoor: center(23, 11),
    gate: center(gateTile.tx, gateTile.ty),
  };

  // Wave P — three cloths for a live arc: the north wall between the square's
  // torches, the inn's face above its lamp, and the chapel's face. All hang on
  // WALL tiles, so none of them stands in a walker's way.
  const banners = [center(13, 0), center(3, 5), center(23, 4)];

  const plan: FloorPlan = {
    map,
    rooms: [{ tx: 1, ty: 1, w: cols - 2, h: rows - 2, kind: 'normal' }],
    playerStart: center(13, 9),
    stairsTile: gateTile,
    enemies: [],
    pickups: [],
    torches,
    isBossFloor: false,
    bossSpawn: null,
    shop: null,
    hazards: [],
    urns: [],
    chests: [],
    secrets: [],
  };

  return { plan, spots, banners };
}
