// Which full-page view the current state shows, and what it is handed.

import { ALL_CLASS_IDS, CLASSES, openLocksChance, removeTrapsChance } from '../data/classes';
import { ALL_LINEAGE_IDS, LINEAGES } from '../data/lineages';
import type { SpellId } from '../data/spells';
import type { Player } from '../entities/Player';
import type { DraftFlow } from '../progression/DraftFlow';
import type { ProgressionController } from '../progression/ProgressionController';
import type { QuestDirector } from '../progression/QuestDirector';
import type { RecapFlow } from '../progression/RecapFlow';
import type { Inventory } from '../systems/Inventory';
import type { TownController } from '../town/TownController';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { UiHits } from '../ui/hits';
import { renderBoonDraft, renderClassSelect, renderLineageSelect, renderRelicDraft } from './draftScreens';
import { renderInterlude, renderRecap, renderTitle, renderVictory } from './pageScreens';
import { renderCharacterSheet, renderInventory } from './recordScreens';

export type ScreenState =
  | 'title'
  | 'classSelect'
  | 'lineageSelect'
  | 'town'
  | 'playing'
  | 'relic'
  | 'levelUp'
  | 'victory'
  | 'interlude'
  | 'sheet'
  | 'inventory'
  | 'recap';

export interface ScreenView {
  state: ScreenState;
  town: TownController;
  quests: QuestDirector;
  drafts: DraftFlow;
  recap: RecapFlow;
  progression: ProgressionController;
  player: Player;
  inventory: Inventory;
  inTown: boolean;
  sheetPage: number;
  activeSpell: SpellId | null;
  score: number;
  gameTime: number;
  over: boolean;
}

export function renderStateScreen(ctx: CanvasRenderingContext2D, hits: UiHits, view: ScreenView): void {
  const { quests, drafts, recap, progression, player, inventory } = view;
  const hero = progression.character();
  switch (view.state) {
    case 'town':
      view.town.renderOverlay(ctx, hits, hero);
      break;
    case 'victory':
      if (quests.activeQuest && quests.victoryLedger) {
        renderVictory(ctx, hits, quests.activeQuest.name, quests.victoryLedger, quests.victoryTimer, view.over);
      }
      break;
    case 'interlude':
      if (quests.pendingInterlude) {
        renderInterlude(ctx, hits, quests.pendingInterlude, quests.interludeTimer, view.over);
      }
      break;
    case 'sheet':
      if (hero) {
        renderCharacterSheet(ctx, hits, {
          hero,
          page: view.sheetPage,
          activeSpell: view.activeSpell,
          xpFrac: progression.xpFrac(),
          hp: player.hp,
          maxHp: player.maxHp,
          // The thief's trade-skills, live percentages (level + DEX).
          tradeSkills:
            hero.classId === 'thief'
              ? {
                  locks: openLocksChance(hero.level, player.statMods.dex),
                  traps: removeTrapsChance(hero.level, player.statMods.dex),
                }
              : null,
          // The LIVE curse: a mid-run seizure shows at once.
          curse: player.curse,
        });
      }
      break;
    case 'inventory':
      renderInventory(ctx, hits, {
        equipped: inventory.wornMap(),
        list: inventory.browseList(),
        index: inventory.index,
        inTown: view.inTown,
        satchelCount: inventory.satchel.length,
      });
      break;
    case 'title':
      renderTitle(ctx, hits, view.gameTime, getPlayerSettings().reducedMotion);
      break;
    case 'classSelect':
      renderClassSelect(ctx, hits, ALL_CLASS_IDS, drafts.classIndex, id => {
        const known = progression.heroFor(id);
        return known
          ? { name: known.name, level: known.level, lineage: LINEAGES[known.lineage].name, line: known.lineage }
          : null;
      });
      break;
    case 'lineageSelect':
      if (drafts.pendingClass) {
        const { pendingClass } = drafts;
        renderLineageSelect(ctx, hits, ALL_LINEAGE_IDS, drafts.lineageIndex, CLASSES[pendingClass].name, pendingClass);
      }
      break;
    case 'relic':
      // The draft's owned-count only admits to NAMED stacks.
      renderRelicDraft(ctx, hits, drafts.relicChoices, drafts.relicIndex, id => player.identifiedRelicCount(id));
      break;
    case 'levelUp':
      renderBoonDraft(
        ctx,
        hits,
        drafts.choices,
        drafts.index,
        id => player.boonCount(id),
        (hero?.level ?? 1) + 1,
      );
      break;
    case 'recap':
      if (recap.stats) {
        renderRecap(ctx, hits, {
          stats: recap.stats,
          sessionXp: progression.sessionXp,
          score: view.score,
          timer: recap.timer,
          retired: recap.retired,
          hasHero: progression.hasCharacter(),
          retireHold: recap.retireHold,
          over: view.over,
        });
      }
      break;
    case 'playing':
      break;
  }
}
