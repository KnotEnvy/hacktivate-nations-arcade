// ===== src/games/dungeon-crawl/DungeonCrawlGame.ts =====
// The Ember Depths — Tier 3 action dungeon crawler. Orchestrates the seeded
// floor generator, real-time combat, relic draft, boss kits, biome hazards,
// the merchant shop, and the arcade service contract (scoring, achievements
// metrics, recap→endGame). Screen-space chrome lives in rendering/ and ui/.

import { BaseGame } from '@/games/shared/BaseGame';
import type { SoundName } from '@/services/AudioManager';
import { GameManifest } from '@/lib/types';
import {
  paletteById,
  BiomePalette,
  biomeForFloor,
  COMBAT,
  FLOOR_NAMES,
  JUICE,
  OVERLAY,
  PALETTE,
  PICKUPS,
  PLAYER,
  TILE,
  VIEW,
} from './data/constants';
import { BOON_TUNING } from './data/boons';
import { ClassId, THIEF_SKILLS } from './data/classes';
import { CURSES } from './data/curses';
import { Hireling } from './entities/Hireling';
import { RecapFlow } from './progression/RecapFlow';
import { BOSS } from './data/enemies';
import { PROGRESSION } from './data/progression';
import { bossKitById } from './data/bosses';
import { QuestDef } from './data/quests';
import { liveSagaId, SAGAS, SagaId } from './data/sagas';
import { RELIC_TUNING, RELICS } from './data/relics';
import { SCROLLS, ScrollId } from './data/scrolls';
import { bossItemWeights, ITEM_TUNING, rollItemDrop } from './data/items';
import { SPELLS, SpellId } from './data/spells';
import { DraftFlow } from './progression/DraftFlow';
import { ProgressionController } from './progression/ProgressionController';
import { QuestDirector } from './progression/QuestDirector';
import { TOWN_PALETTE, TownController } from './town/TownController';
import { FloorPlan, generateFloor, Room } from './dungeon/DungeonGenerator';
import { Rng } from './dungeon/rng';
import { Tile, TileMap } from './dungeon/TileMap';
import { Boss } from './entities/Boss';
import { Chest } from './entities/Chest';
import { Enemy } from './entities/Enemy';
import { Hazard } from './entities/Hazard';
import { Pickup } from './entities/Pickup';
import { Projectile } from './entities/Projectile';
import { isPlaneId, planeLawFor } from './data/planes';
import { Reinforcements } from './systems/Reinforcements';
import { blowKindFor, Player } from './entities/Player';
import { Urn } from './entities/Urn';
import { Combat, DeathCause } from './systems/Combat';
import { FloatingTextSystem } from './systems/FloatingText';
import { Juice } from './systems/Juice';
import { Lighting } from './systems/Lighting';
import { Minimap } from './systems/Minimap';
import { Inventory } from './systems/Inventory';
import { ParticleSystem } from './systems/ParticleSystem';
import { PickupResolver } from './systems/PickupResolver';
import { ScreenShake } from './systems/ScreenShake';
import { SecretRooms } from './systems/SecretRooms';
import { MerchantShop } from './systems/MerchantShop';
import { Rest } from './systems/Rest';
import { ThiefSkills } from './systems/ThiefSkills';
import { HudRenderer } from './rendering/HudRenderer';
import { SHEET_PAGES } from './rendering/recordScreens';
import { renderStateScreen, ScreenState } from './rendering/screenRouter';
import { getPlayerSettings } from '@/lib/playerSettings';
import { Footsteps, playCue } from './audio/sfx';
import { UiHits } from './ui/hits';
import { InputBuffer } from './systems/InputBuffer';
import { drawLastlight, drawTownBoards, drawTownscape } from './rendering/townscape';
import { renderChartAndBoss } from './rendering/chart';
import { TALL_FOOTER } from './ui/tallChoice';
import { cameraFor, enterWorld, enterWorldRect, SLOTS, View, viewFor } from './rendering/view';
import { keepTabOnGame, TapInput } from './ui/tapInput';
import { emitTorchEmbers, renderDarkness } from './rendering/lights';
import { TileRenderer } from './rendering/TileRenderer';

type GameState = ScreenState;

export class DungeonCrawlGame extends BaseGame {
  manifest: GameManifest = {
    id: 'dungeon-crawl',
    title: 'Dungeon Crawl',
    thumbnail: '/games/dungeon-crawl/dungeon-crawl-thumb.svg',
    inputSchema: ['keyboard'],
    assetBudgetKB: 160,
    tier: 3,
    description:
      'Descend the Ember Depths! Torchlit procedural dungeons, sword-and-dagger combat, relic drafts, and the Ember Guardian waiting below.',
  };

  // World.
  private runSeed = 1;
  private rng!: Rng; // gameplay-time randomness (drops, AI wander)
  private plan!: FloorPlan;
  private map!: TileMap;
  private biome!: BiomePalette;
  /** Wave P — the arc the town is currently dressed for (undefined = unread). */
  private dressedFor: SagaId | null | undefined = undefined;
  private player = new Player();
  private enemies: Enemy[] = [];
  private boss: Boss | null = null;
  private projectiles: Projectile[] = [];
  private pickupItems: Pickup[] = [];
  private hazards: Hazard[] = [];
  private urns: Urn[] = [];
  private chests: Chest[] = []; // Wave M — locked strongboxes
  private stairsLocked = false;

  // Systems.
  private particles = new ParticleSystem();
  private shake = new ScreenShake();
  private lighting = new Lighting();
  private juice = new Juice();
  private floatingText = new FloatingTextSystem();
  private minimap = new Minimap();
  private tiles = new TileRenderer();
  private hud = new HudRenderer();
  private hits = new UiHits();
  private pad = new TapInput(() => this.services?.input);
  private sheetPage = 0;
  private buffer = new InputBuffer();
  private releaseTab: (() => void) | null = null;
  private camX = 0;
  private camY = 0;
  /** The canvas height the camera was last placed for. */
  private camHeight = 600;

  // v3 — combat resolution system; the host closes over live run state so the
  // per-floor array/rng reassignments below stay visible to it.
  private combat = new Combat({
    player: () => this.player,
    rng: () => this.rng,
    map: () => this.map,
    enemies: () => this.enemies,
    urns: () => this.urns,
    projectiles: () => this.projectiles,
    boss: () => this.boss,
    particles: this.particles,
    shake: this.shake,
    juice: this.juice,
    floatingText: this.floatingText,
    addEnemy: enemy => this.enemies.push(enemy),
    addPickup: pickup => this.pickupItems.push(pickup),
    addProjectile: projectile => this.projectiles.push(projectile),
    findOpenSpotNear: (x, y) =>
      this.map.findOpenSpotNear(x, y) ?? { x: this.player.x, y: this.player.y },
    hazards: () => this.hazards,
    showBanner: (text, sub) => this.showBanner(text, sub),
    grantRelic: id => this.pickupResolver.grantRelic(id),
    levelPressure: () => this.progression.levelPressure(),
    // Wave N — the living depths: morale reads the hero vs the floor, the
    // floor's seeded pack size, and reports each foe's first rout as a metric.
    floor: () => this.floor,
    heroLevel: () => this.progression.character()?.level ?? 1,
    floorSpawnBaseline: () => this.plan.enemies.length,
    // Wave Q2 — the law where the hero is standing (empty in the depths).
    planeLaw: () => planeLawFor(this.biome.id),
    onFoeRouted: () => {
      this.foesRouted++;
      this.trackStat('foes_routed', this.foesRouted);
    },
    revealMap: () => this.minimap.revealAll(this.map),
    crackWall: (tx, ty) => this.crackWall(tx, ty),
    playSound: (name, volume) => this.cue(name, volume),
    damagePlayer: (amount, cause) => this.damagePlayer(amount, cause),
    registerKill: baseScore => this.registerKill(baseScore),
    onEnemySlain: enemy => this.onEnemySlain(enemy),
    onBossSlain: boss => this.onBossSlain(boss),
    onMimicWake: enemy => this.onMimicWake(enemy),
  });

  // v5 Wave F — floor-loot resolution (collect switch, relics, keyed doors);
  // mechanics live there, counters/metrics stay here in the callbacks.
  private pickupResolver = new PickupResolver({
    player: () => this.player,
    rng: () => this.rng,
    map: () => this.map,
    particles: this.particles,
    playSound: (name, volume) => this.cue(name, volume),
    showBanner: (text, sub) => this.showBanner(text, sub),
    shake: amount => this.shake.add(amount),
    floatText: (x, y, text, color) => this.floatingText.push(x, y, text, color),
    sayFind: (x, y, text, color) => this.floatingText.say(x, y, text, color),
    collectScroll: pickup => this.combat.collectScroll(pickup),
    collectItem: pickup => {
      // Full satchel leaves the find lying (the scroll precedent).
      if (pickup.itemId && !this.inventory.tryCollect(pickup.itemId)) pickup.alive = true;
    },
    onGold: () => {
      this.goldCollected++;
      this.goldBalance++;
      this.pickups += PICKUPS.GOLD_VALUE;
      this.score += PICKUPS.GOLD_SCORE;
      this.trackStat('gold_collected', this.goldCollected);
    },
    onPotionUsed: () => {
      this.potionsUsed++;
    },
    onKeyUsed: () => {
      this.keysUsed++;
      // v5 Wave F — the vault sometimes hides a keepable find.
      if (this.rng.chance(ITEM_TUNING.TREASURE_DROP_CHANCE)) {
        const room = this.plan.rooms.find(r => r.kind === 'treasure');
        if (room) this.dropItemInRoom(room, ITEM_TUNING.TREASURE_WEIGHTS);
      }
    },
    onRelicCollected: () => {
      this.relicsCollected++;
      this.trackStat('relics_collected', this.relicsCollected);
    },
    onCurseSuffered: () => {
      this.cursesSuffered++;
      this.trackStat('curses_suffered', this.cursesSuffered);
    },
  });

  // v5 Wave F — the found-equipment satchel/worn set behind its own host.
  private inventory = new Inventory({
    hero: () => this.progression.character(),
    inTown: () => this.inTownWorld(),
    save: () => this.progression.saveCheckpoint(),
    playSound: (name, volume) => this.cue(name, volume),
    showBanner: (text, sub) => this.showBanner(text, sub),
    refreshFolds: () => this.refreshItemFolds(),
    onItemFound: () => {
      this.itemsFound++;
      this.trackStat('items_found', this.itemsFound);
    },
  });

  // v4 Wave C — secret-room reveal/nest tracking behind its own narrow host.
  private secretRooms = new SecretRooms({
    spawnNest: spawns =>
      spawns.map(s => {
        const enemy = new Enemy(s.type, s.x, s.y, s.elite, this.progression.levelPressure());
        this.enemies.push(enemy);
        return enemy;
      }),
    showBanner: (text, sub) => this.showBanner(text, sub),
    playSound: (name, volume) => this.cue(name, volume),
    grantNestReward: gold => {
      this.goldBalance += gold; // run wallet only — arcade coins untouched
    },
    onSecretFound: room => {
      this.secretsFound++;
      this.trackStat('secrets_found', this.secretsFound);
      // v5 Wave F — some hoards hide a keepable find.
      if (this.rng.chance(ITEM_TUNING.SECRET_DROP_CHANCE)) {
        this.dropItemInRoom(room, ITEM_TUNING.TREASURE_WEIGHTS);
      }
    },
    onNestCleared: () => {
      this.nestsCleared++;
      this.trackStat('nests_cleared', this.nestsCleared);
    },
  });

  // Wave M — the rogue's trade (locked chests + trap disarming) behind its
  // own narrow host; mechanics in the system, counters/metrics here.
  private thiefSkills = new ThiefSkills({
    player: () => this.player,
    rng: () => this.rng,
    chests: () => this.chests,
    hazards: () => this.hazards,
    isThief: () => this.chosenClass === 'thief',
    heroLevel: () => this.progression.character()?.level ?? 1,
    dexDelta: () => this.player.statMods.dex,
    particles: this.particles,
    playSound: (name, volume) => this.cue(name, volume),
    floatText: (x, y, text, color) => this.floatingText.push(x, y, text, color),
    addPickup: pickup => this.pickupItems.push(pickup),
    findOpenSpotNear: (x, y) =>
      this.map.findOpenSpotNear(x, y) ?? { x: this.player.x, y: this.player.y },
    dropItemAt: (x, y) =>
      this.pickupItems.push(
        new Pickup('item', x, y, rollItemDrop(this.rng, ITEM_TUNING.TREASURE_WEIGHTS)),
      ),
    onChestOpened: viaKey => {
      this.juice.flashLight(this.player.x, this.player.y, JUICE.FLASH_CHEST_RADIUS, JUICE.FLASH_CHEST_LIFE);
      this.chestsOpened++;
      this.trackStat('chests_opened', this.chestsOpened);
      if (viaKey) this.keysUsed++;
    },
    onTrapDisarmed: () => {
      this.trapsDisarmed++;
      this.trackStat('traps_disarmed', this.trapsDisarmed);
      // 2e pays the specialist: a sliver of XP per trap made safe.
      this.progression.grantXp(
        THIEF_SKILLS.DISARM_XP_BASE + THIEF_SKILLS.DISARM_XP_PER_FLOOR * this.floor,
      );
    },
  });

  // Wave N — THE LIVING DEPTHS: the stairs camp behind its own narrow host.
  // The heal rides the canonical Combat.healPlayer path; the wandering pack is
  // rolled + built at GAME level (spawnWanderingPack, the nest-spawn precedent,
  // generator untouched). rest.update() runs ONLY from updatePlaying, so
  // Lastlight can never camp for free.
  private rest = new Rest({
    player: () => this.player,
    rng: () => this.rng,
    stairsCenter: () => this.map.tileCenter(this.plan.stairsTile.tx, this.plan.stairsTile.ty),
    onStairsTile: () => {
      const { tx, ty } = this.map.tileAtWorld(this.player.x, this.player.y);
      return tx === this.plan.stairsTile.tx && ty === this.plan.stairsTile.ty;
    },
    floorCleared: () =>
      (!this.boss || !this.boss.alive) && this.enemies.every(e => !e.alive || e.dormant),
    heal: amount => this.combat.healPlayer(amount),
    spawnWanderingPack: () => this.reinforcements.spawnPack(),
    particles: this.particles,
    playSound: (name, volume) => this.cue(name, volume),
    floatText: (x, y, text, color) => this.floatingText.push(x, y, text, color),
  });

  /** Wave Q2 valve — "the floor sends more monsters" (camp die + THE PIT). */
  private reinforcements = new Reinforcements({
    rng: () => this.rng,
    plan: () => this.plan,
    floor: () => this.floor,
    biomeId: () => this.biome.id,
    playerPos: () => ({ x: this.player.x, y: this.player.y }),
    levelPressure: () => this.progression.levelPressure(),
    addEnemy: enemy => this.enemies.push(enemy),
    showBanner: (text, sub) => this.showBanner(text, sub),
    playSound: (name, volume) => this.cue(name, volume),
  });

  // Run stats (extendedGameData / achievements).
  // Wave Q2 — distinct planes entered this run, and the plane-lords felled.
  private planesWalked = new Set<string>();
  private lordsSlain = 0;
  private floor = 1;
  private enemiesSlain = 0;
  private goldCollected = 0;
  private bossesSlain = 0;
  private relicsCollected = 0;
  private roomsExplored = 0;
  private daggersThrown = 0;
  private mimicsFound = 0;
  private perfectFloors = 0;
  private keysUsed = 0;
  private potionsUsed = 0;
  private maxCombo = 1;
  // v2 stats
  private elitesSlain = 0;
  private itemsBought = 0;
  private goldSpent = 0;
  private dashesUsed = 0;
  // v3 stats
  private abilitiesUsed = 0;
  private undeadSlain = 0;
  private uniqueSlainTypes = new Set<string>();
  private scrollsUsed = 0;
  private uniqueBossKits = new Set<string>();
  private goldBalance = 0; // spendable; `pickups` stays cumulative for the arcade
  // v5 Wave F
  private itemsFound = 0;
  // Wave M — the rogue's trade
  private chestsOpened = 0;
  private trapsDisarmed = 0;
  // Wave N — the living depths
  private foesRouted = 0;
  // Wave O — the temple and the curse
  private cursesSuffered = 0;
  private cursesLifted = 0;
  /** Wave O — the hired blade (one per expedition; null = none hired). */
  private hireling: Hireling | null = null;

  // Combo chain.
  private combo = 1;
  private killChain = 0;
  private comboTimer = 0;

  // Per-floor state.
  private visitedRooms = new Set<Room>();
  private damageTakenThisFloor = false;

  // State machine + overlays.
  private state: GameState = 'playing';
  private bannerText = '';
  private bannerSub = '';
  private bannerTimer = 0;
  /** Raised from inside a dialog, so it is drawn there too. */
  private bannerOverDialog = false;
  // v3 — run-start class draft.
  private chosenClass: ClassId | null = null;
  // v4 — the persistent hero + retire affordance.
  private progression = new ProgressionController();
  // v5 Wave E — class + level-up drafts (extracted); the host closes over
  // live run state (rng is reassigned per expedition).
  private draftFlow = new DraftFlow({
    input: () => this.pad,
    rng: () => this.rng,
    floor: () => this.floor,
    progression: () => this.progression,
    player: () => this.player,
    particles: () => this.particles,
    confirmWas: () => this.confirmWas,
    draftNav: (index, count) => this.draftNav(index, count),
    playSound: (name, volume) => this.cue(name, volume),
    showBanner: (text, sub) => this.showBanner(text, sub),
    trackStat: (key, value) => this.trackStat(key, value),
    setChosenClass: id => {
      this.chosenClass = id;
    },
    setActiveSpellIndex: index => {
      this.activeSpellIndex = index;
    },
    refreshStatMods: () => this.refreshItemFolds(),
    flashLight: (x, y) =>
      this.juice.flashLight(x, y, JUICE.FLASH_LEVEL_UP_RADIUS, JUICE.FLASH_LEVEL_UP_LIFE),
    // Wave O valve — the stair relic draft joined its sibling drafts.
    runSeed: () => this.runSeed,
    grantRelic: id => this.pickupResolver.grantRelic(id),
  });
  // Wave O valve — the death-recap overlay lifecycle (timers + hold-R retire).
  private recap = new RecapFlow({
    input: () => this.pad,
    confirmWas: () => this.confirmWas,
    progression: () => this.progression,
    playSound: (name, volume) => this.cue(name, volume),
    endGame: () => this.endGame(),
  });
  // v4 Wave B — Lastlight + quest expeditions. v5 Wave G: the expedition
  // lifecycle (depart/victory/interlude) lives in QuestDirector; the session
  // counters stay here in the host callbacks.
  private town = new TownController();
  private quests = new QuestDirector({
    input: () => this.pad,
    confirmWas: () => this.confirmWas,
    rng: () => this.rng,
    progression: () => this.progression,
    player: () => this.player,
    inventory: () => this.inventory,
    goldBalance: () => this.goldBalance,
    resetExpedition: () => this.resetExpedition(),
    loadFloor: () => this.loadFloor(),
    enterTownWorld: () => this.enterTownWorld(),
    openBoonDraft: returnTo =>
      this.progression.pendingLevelUp() ? this.draftFlow.openBoonDraft(returnTo) : null,
    refreshItemFolds: () => this.refreshItemFolds(),
    showBanner: (text, sub) => this.showBanner(text, sub),
    playSound: (name, volume) => this.cue(name, volume),
    triggerStinger: name => this.services?.audio?.triggerMusicStinger?.(name),
    shake: amount => this.shake.add(amount),
    trackStat: (key, value) => this.trackStat(key, value),
    onQuestBanked: banked => {
      this.questsCompleted++;
      this.goldBanked += banked;
      this.trackStat('quests_completed', this.questsCompleted);
      this.trackStat('gold_banked', this.goldBanked);
    },
    onSagaCompleted: () => {
      this.sagasCompleted++;
      this.trackStat('sagas_completed', this.sagasCompleted);
    },
    armHireling: () => {
      // Wave O — the sellsword provision hires one blade for the expedition.
      this.hireling = new Hireling();
    },
  });
  private questsCompleted = 0;
  private goldBanked = 0;
  private sagasCompleted = 0;
  private secretsFound = 0;
  private nestsCleared = 0;
  private spellsCast = 0;
  private activeSpellIndex = 0;
  private sheetReturn: 'playing' | 'town' = 'playing';
  private inventoryReturn: 'playing' | 'town' = 'playing';

  // Wave N valve — the dungeon merchant (pedestals, haggle, purchase) behind
  // its own narrow host; the run's gold ledger + buy metrics stay here.
  private merchantShop = new MerchantShop({
    player: () => this.player,
    goldBalance: () => this.goldBalance,
    particles: this.particles,
    playSound: (name, volume) => this.cue(name, volume),
    applyPurchase: product => this.combat.applyShopPurchase(product),
    onPurchase: (product, price) => {
      this.goldBalance -= price;
      this.goldSpent += price;
      this.itemsBought++;
      if (product === 'potion') this.potionsUsed++;
      this.trackStat('items_bought', this.itemsBought);
      this.trackStat('gold_spent', this.goldSpent);
    },
  });

  // Input edges.
  private attackWas = false;
  private readonly footsteps = new Footsteps();
  private daggerWas = false;
  private dashWas = false;
  private abilityWas = false;
  private scrollWas = false;
  private interactWas = false;
  private confirmWas = false;
  private navLeftWas = false;
  private navRightWas = false;
  private navUpWas = false;
  private navDownWas = false;
  private spellWas = false;
  private spellCycleWas = false;
  private sheetWas = false;
  private invWas = false;

  // Audio bookkeeping.
  private musicIntensity = -1;

  // ------------------------------------------------------------ lifecycle

  protected onInit(): void {
    this.renderBaseHud = false;
    this.hits.touch = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    this.releaseTab = keepTabOnGame(this.canvas, () => this.isRunning && !this.isPaused);
    this.startRun();
  }

  protected onRestart(): void {
    this.startRun();
  }

  protected onDestroy(): void {
    this.releaseTab?.();
    // v4 — a mid-floor quit still banks the hero's progress.
    this.progression.saveCheckpoint();
    this.services?.audio?.setMusicIntensity?.(0.5);
  }

  private startRun(): void {
    this.runSeed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    this.rng = new Rng(this.runSeed ^ 0x51ed270b);
    this.floor = 1;
    this.enemiesSlain = 0;
    this.goldCollected = 0;
    this.bossesSlain = 0;
    this.relicsCollected = 0;
    this.roomsExplored = 0;
    this.daggersThrown = 0;
    this.mimicsFound = 0;
    this.perfectFloors = 0;
    this.keysUsed = 0;
    this.potionsUsed = 0;
    this.maxCombo = 1;
    this.elitesSlain = 0;
    this.itemsBought = 0;
    this.goldSpent = 0;
    this.dashesUsed = 0;
    this.abilitiesUsed = 0;
    this.undeadSlain = 0;
    this.uniqueSlainTypes.clear();
    this.scrollsUsed = 0;
    this.uniqueBossKits.clear();
    this.goldBalance = 0;
    this.itemsFound = 0;
    this.chestsOpened = 0;
    this.trapsDisarmed = 0;
    this.foesRouted = 0;
    this.cursesSuffered = 0;
    this.cursesLifted = 0;
    this.planesWalked.clear();
    this.lordsSlain = 0;
    this.inventory.reset();
    this.combo = 1;
    this.killChain = 0;
    this.comboTimer = 0;
    this.chosenClass = null;
    this.draftFlow.reset();
    this.recap.reset();
    this.player.reset(0, 0);
    this.shake.reset();
    this.particles.clear();
    this.juice.reset();
    this.floatingText.clear();
    this.musicIntensity = -1;

    // v4.1 — the roster: each class keeps its own persistent hero. Wave I —
    // every session now opens on the TITLE PAGE; Lastlight glows behind it
    // and behind the roster overlay that follows.
    this.progression.load();
    this.progression.resetSessionCounters();
    this.quests.reset();
    this.questsCompleted = 0;
    this.goldBanked = 0;
    this.sagasCompleted = 0;
    this.secretsFound = 0;
    this.nestsCleared = 0;
    this.spellsCast = 0;
    this.activeSpellIndex = 0;
    this.sheetPage = 0;
    this.pad.reset();
    this.hits.clear();
    this.state = 'title';

    this.enterTownWorld();
    this.syncExtendedData();
  }

  /** v4 Wave B — swap the live world for Lastlight (state set by callers). */
  private enterTownWorld(): void {
    this.town.reset();
    this.quests.clearQuest();
    this.plan = this.town.plan;
    this.map = this.plan.map;
    this.biome = TOWN_PALETTE;
    this.dressedFor = undefined; // Wave P — re-read the live arc on arrival
    this.refreshTownDressing();
    this.enemies = [];
    this.pickupItems = [];
    this.hazards = [];
    this.urns = [];
    this.chests = [];
    this.merchantShop.reset();
    this.projectiles = [];
    this.combat.reset();
    this.secretRooms.resetFor([]);
    this.thiefSkills.reset();
    this.rest.reset();
    this.boss = null;
    this.stairsLocked = false;
    this.player.placeAt(this.plan.playerStart.x, this.plan.playerStart.y);
    this.minimap.resetFor(this.map);
    this.visitedRooms.clear();
    this.damageTakenThisFloor = false;
    this.particles.clear();
    this.floatingText.clear();
    this.juice.reset();
    this.juice.startCurtain(); // Wave K — Lastlight fades in
    this.musicIntensity = 0.45;
    this.services?.audio?.setMusicIntensity?.(0.45);
  }

  /**
   * Wave P — Lastlight wears the tale it is living through: while an arc is
   * started-but-unfinished the square's torchlight leans toward its colour and
   * its cloths hang on the walls. Memoized on the live arc id, so this costs a
   * comparison per frame and repaints only when the story actually turns.
   * VIEW ONLY — no gameplay reads the dressing.
   */
  private refreshTownDressing(): void {
    const live = liveSagaId(this.progression.character()?.sagas);
    if (live === this.dressedFor) return;
    this.dressedFor = live;
    this.biome = TownController.dressedPalette(live ? SAGAS[live] : null);
  }

  /** Whether the live world is Lastlight (for draws + HUD gold source). */
  private inTownWorld(): boolean {
    return (
      this.state === 'town' ||
      this.state === 'victory' ||
      this.state === 'interlude' ||
      this.state === 'title' ||
      this.state === 'classSelect' ||
      this.state === 'lineageSelect' ||
      (this.state === 'levelUp' && this.draftFlow.returnState === 'town') ||
      (this.state === 'inventory' && this.inventoryReturn === 'town') ||
      (this.state === 'sheet' && this.sheetReturn === 'town')
    );
  }

  private loadFloor(): void {
    // v4 Wave B — quest shape: fixed biome, boss ONLY on the final floor.
    const quest = this.quests.activeQuest;
    const questFloors = quest && quest.floors > 0 ? quest.floors : 0;
    const isFinal = questFloors > 0 && this.floor === questFloors;
    this.plan = generateFloor(
      this.runSeed,
      this.floor,
      questFloors > 0 ? { forceBoss: isFinal, biomeId: quest!.biomeId ?? undefined } : undefined,
    );
    this.map = this.plan.map;
    // Wave Q2 — resolves planes as well as dungeon biomes (paletteById), so
    // the view matches whatever the generator just built.
    this.biome = paletteById(quest?.biomeId) ?? biomeForFloor(this.floor);
    // Wave Q2 — how much of the wider multiverse this run has actually stood in.
    if (isPlaneId(this.biome.id))
      this.trackStat('planes_walked', this.planesWalked.add(this.biome.id).size);
    // v4 — level pressure: the hero's legend hardens the opposition.
    const pressure = this.progression.levelPressure();
    this.enemies = this.plan.enemies.map(s => new Enemy(s.type, s.x, s.y, s.elite, pressure));
    this.pickupItems = this.plan.pickups.map(p => new Pickup(p.kind, p.x, p.y));
    this.hazards = this.plan.hazards.map(
      (h, i) => new Hazard(h.tx, h.ty, h.style, (i * 0.37) % 1),
    );
    this.urns = this.plan.urns.map(u => new Urn(u.x, u.y, u.variant));
    this.chests = this.plan.chests.map(c => new Chest(c.x, c.y)); // Wave M
    this.merchantShop.loadFor(this.plan.shop);
    this.projectiles = [];
    this.combat.reset();
    this.secretRooms.resetFor(this.plan.secrets);
    this.thiefSkills.reset();
    this.rest.reset();
    this.boss = this.plan.isBossFloor && this.plan.bossSpawn
      ? new Boss(
          this.plan.bossSpawn.x,
          this.plan.bossSpawn.y,
          isFinal ? quest!.bossTier : Math.max(1, Math.floor(this.floor / 3)),
          isFinal && quest!.bossKitId ? bossKitById(quest!.bossKitId) : undefined,
        )
      : null;
    this.stairsLocked = this.plan.isBossFloor;
    this.player.placeAt(this.plan.playerStart.x, this.plan.playerStart.y);
    this.player.rechargeStoneSense(); // Wave I — a new floor, a fresh warning
    if (this.hireling?.alive) {
      // Wave O — the sellsword falls in beside the hero on every floor.
      const spot =
        this.map.findOpenSpotNear(this.player.x + 24, this.player.y) ?? {
          x: this.player.x,
          y: this.player.y,
        };
      this.hireling.placeAt(spot.x, spot.y);
    }
    this.minimap.resetFor(this.map);
    this.visitedRooms.clear();
    this.damageTakenThisFloor = false;
    this.particles.clear();
    this.floatingText.clear();
    this.juice.reset();
    this.juice.startCurtain(); // Wave K — the new floor fades in under its banner

    const floorLabel =
      questFloors > 0 ? `FLOOR ${this.floor} OF ${questFloors}` : `FLOOR ${this.floor}`;
    if (this.boss) {
      this.showBanner(floorLabel, `${this.boss.kit.name} AWAITS`);
    } else {
      this.showBanner(
        floorLabel,
        questFloors > 0 ? quest!.name : FLOOR_NAMES[(this.floor - 1) % FLOOR_NAMES.length],
      );
    }
  }

  /** A counter, the sheet or the pack is up over the world. */
  private dialogOpen(): boolean {
    return this.state === 'town' ? this.town.overlay !== 'none' : this.state === 'sheet' || this.state === 'inventory';
  }

  private showBanner(text: string, sub: string): void {
    this.bannerOverDialog = this.dialogOpen();
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerTimer = OVERLAY.BANNER_FADE_IN + OVERLAY.BANNER_HOLD + OVERLAY.BANNER_FADE_OUT;
  }

  // ------------------------------------------------------------ update

  protected onUpdate(dt: number): void {
    this.shake.update(dt);
    this.particles.update(dt);
    this.lighting.update(dt);
    this.juice.update(dt); // real dt — freezes thaw in real time
    this.floatingText.update(dt); // real dt — numbers read through hit-stop
    const tap = this.pad.poll(dt, this.hits);
    if (tap) this.onTap(tap.x, tap.y);
    if (this.state !== 'playing') this.buffer.clear(); // a menu press is not a swing
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.merchantShop.tickFlash(dt); // Wave K — the buy-denial flash fades on real dt

    // v4 Wave D — Tab flips the character sheet open from play or town (and
    // closed again); the world holds its breath underneath.
    const tabDown = this.pad?.isKeyPressed('Tab') ?? false;
    if (tabDown && !this.sheetWas && this.progression.hasCharacter()) {
      if (this.state === 'playing' || this.state === 'town') {
        this.sheetReturn = this.state;
        this.state = 'sheet';
        this.cue('click', 0.4);
      } else if (this.state === 'sheet') {
        this.state = this.sheetReturn;
        this.cue('click', 0.35);
      }
    }

    // v5 Wave F — I flips the pack open the same way (world frozen beneath).
    const invDown = this.pad?.isKeyPressed('KeyI') ?? false;
    if (invDown && !this.invWas && this.progression.hasCharacter()) {
      if (this.state === 'playing' || this.state === 'town') {
        this.inventoryReturn = this.state;
        this.state = 'inventory';
        this.cue('click', 0.4);
      } else if (this.state === 'inventory') {
        this.state = this.inventoryReturn;
        this.cue('click', 0.35);
      } else if (this.state === 'sheet') {
        // The sheet's own "open pack" button.
        this.inventoryReturn = this.sheetReturn;
        this.state = 'inventory';
        this.cue('click', 0.4);
      }
    }

    switch (this.state) {
      case 'title': {
        // Wave I — the opening page: any confirm turns it.
        const input = this.pad;
        const confirm =
          input?.isKeyPressed('Space') || input?.isKeyPressed('Enter') || input?.isKeyPressed('KeyJ');
        if (confirm && !this.confirmWas) {
          this.state = 'classSelect';
          this.cue('success', 0.5);
        }
        break;
      }
      case 'classSelect': {
        const next = this.draftFlow.updateClassSelect();
        if (next) this.state = next;
        break;
      }
      case 'lineageSelect': {
        const next = this.draftFlow.updateLineageSelect();
        if (next) this.state = next;
        break;
      }
      case 'town':
        this.updateTown(dt);
        break;
      case 'playing':
        // Wave K — hit-stop freezes ONLY the sim; view systems above ride real dt.
        this.updatePlaying(this.juice.simDt(dt));
        break;
      case 'sheet':
        this.updateSheet(); // the world stays frozen beneath
        break;
      case 'inventory':
        this.inventory.update(this.pad, {
          navUpWas: this.navUpWas,
          navDownWas: this.navDownWas,
          confirmWas: this.confirmWas,
        });
        break;
      case 'relic':
        if (this.draftFlow.updateRelicChoice() === 'descend') this.descend();
        break;
      case 'levelUp': {
        const next = this.draftFlow.updateBoonChoice();
        if (next) this.state = next;
        break;
      }
      case 'victory': {
        const next = this.quests.updateVictory(dt);
        if (next) this.state = next;
        break;
      }
      case 'interlude': {
        const next = this.quests.updateInterlude(dt);
        if (next) this.state = next;
        break;
      }
      case 'recap':
        this.recap.update(dt);
        break;
    }

    this.updateInputEdges();
    this.syncExtendedData();
  }

  /** Turn the sheet's pages and ready the next spell from it. */
  private updateSheet(): void {
    const turn =
      (this.pad.isRightPressed() && !this.navRightWas ? 1 : 0) -
      (this.pad.isLeftPressed() && !this.navLeftWas ? 1 : 0);
    if (turn !== 0) {
      this.sheetPage = (this.sheetPage + turn + SHEET_PAGES) % SHEET_PAGES;
      this.cue('click', 0.3);
    }
    if (this.pad.isKeyPressed('KeyG') && !this.spellCycleWas) this.cycleActiveSpell();
  }

  /** A tap or click on a recorded region. Key regions are one-frame presses. */
  private onTap(x: number, y: number): void {
    const action = this.hits.at(x, y);
    const counter: Parameters<TownController['select']>[1] = {
      hero: this.progression.character(),
      pickRumor: pool => this.rng.pick(pool),
      playSound: (name, volume) => this.cue(name, volume),
    };
    if (!action && this.state === 'town') {
      const view = this.view();
      this.town.tapAt(x / view.zoom + this.camX, (y - view.top) / view.zoom + this.camY, counter);
    }
    if (!action) return;
    if (action.kind === 'key') return this.pad.press(action.code);
    if (action.kind !== 'select') return;
    const { index } = action;
    if (this.state === 'town') return this.town.select(index, counter);
    if (this.state === 'inventory') this.inventory.index = index;
    else if (this.state === 'sheet') this.sheetPage = index;
    else this.draftFlow.select(this.state, index);
    this.cue('click', 0.3);
  }

  private updateInputEdges(): void {
    const input = this.pad;
    this.attackWas = input.isKeyPressed('Space') || input.isKeyPressed('KeyJ');
    this.daggerWas = input.isKeyPressed('KeyX') || input.isKeyPressed('KeyK');
    this.dashWas =
      input.isKeyPressed('ShiftLeft') || input.isKeyPressed('ShiftRight') || input.isKeyPressed('KeyC');
    this.abilityWas = input.isKeyPressed('KeyQ') || input.isKeyPressed('KeyL');
    this.scrollWas = input.isKeyPressed('KeyF') || input.isKeyPressed('KeyO');
    this.interactWas = input.isKeyPressed('KeyE');
    this.confirmWas =
      input.isKeyPressed('Space') || input.isKeyPressed('Enter') || input.isKeyPressed('KeyJ');
    this.navLeftWas = input.isLeftPressed();
    this.navRightWas = input.isRightPressed();
    this.navUpWas = input.isUpPressed();
    this.navDownWas = input.isDownPressed();
    this.spellWas = input.isKeyPressed('KeyV');
    this.spellCycleWas = input.isKeyPressed('KeyG');
    this.sheetWas = input.isKeyPressed('Tab');
    this.invWas = input.isKeyPressed('KeyI');
  }

  /** Shared arrow/digit navigation for every draft list (edge-detected). */
  private draftNav(index: number, count: number): number {
    const input = this.pad;
    if (count === 0) return index;
    let next = index;
    if ((input.isLeftPressed() && !this.navLeftWas) || (input.isUpPressed() && !this.navUpWas)) {
      next = (next + count - 1) % count;
      this.cue('click', 0.3);
    }
    if ((input.isRightPressed() && !this.navRightWas) || (input.isDownPressed() && !this.navDownWas)) {
      next = (next + 1) % count;
      this.cue('click', 0.3);
    }
    for (let i = 0; i < count; i++) {
      if (input.isKeyPressed(`Digit${i + 1}`)) next = i;
    }
    return next;
  }

  // ------------------------------------------------------------ v4 the town

  private updateTown(dt: number): void {
    const input = this.pad;
    this.refreshTownDressing(); // Wave P — the square wears the live arc
    this.town.update({
      dt,
      input,
      edges: {
        interactWas: this.interactWas,
        confirmWas: this.confirmWas,
        navLeftWas: this.navLeftWas,
        navRightWas: this.navRightWas,
        navUpWas: this.navUpWas,
        navDownWas: this.navDownWas,
      },
      player: this.player,
      hero: this.progression.character(),
      save: () => this.progression.saveCheckpoint(),
      playSound: (name, volume) => this.cue(name, volume),
      showBanner: (text, sub) => this.showBanner(text, sub),
      depart: quest => this.departOnQuest(quest),
      pickRumor: pool => this.rng.pick(pool),
      onCurseLifted: () => {
        this.cursesLifted++;
        this.trackStat('curses_lifted', this.cursesLifted);
      },
      // Wave Q2 — the rite is done; the ways stand open from here on.
      onAscended: () => this.refreshTownDressing(),
    });
    this.updateCamera();
    this.minimap.reveal(
      this.map,
      this.player.x,
      this.player.y,
      Lighting.playerTorchRadius(this.player.torchBonus()),
    );
    emitTorchEmbers(this.plan.torches, this.player, this.biome, this.particles);
  }

  /** Set out from the gate (thin delegate — QuestDirector owns the flow). */
  private departOnQuest(quest: QuestDef): void {
    this.state = this.quests.depart(quest);
  }

  /** The final boss fell and the stairs were taken: the quest is won. */
  private openVictory(): void {
    this.state = this.quests.openVictory();
  }

  /** Expedition-scoped resets (session metrics keep accumulating). */
  private resetExpedition(): void {
    this.hireling = null; // Wave O — a blade is hired per expedition
    this.floor = 1;
    this.combo = 1;
    this.killChain = 0;
    this.comboTimer = 0;
    this.goldBalance = 0;
    this.runSeed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    this.rng = new Rng(this.runSeed ^ 0x51ed270b);
  }

  // ------------------------------------------------------------ v4 level-ups

  /** Open the level-up draft (DraftFlow owns it; null = auto-leveled). */
  private openBoonDraft(returnTo: 'playing' | 'town' = 'playing'): void {
    const next = this.draftFlow.openBoonDraft(returnTo);
    if (next) this.state = next;
  }

  private updatePlaying(dt: number): void {
    const input = this.pad;

    // --- Player movement + combat inputs.
    let moveX = 0;
    let moveY = 0;
    if (input) {
      if (input.isLeftPressed()) moveX -= 1;
      if (input.isRightPressed()) moveX += 1;
      if (input.isUpPressed()) moveY -= 1;
      if (input.isDownPressed()) moveY += 1;
    }
    this.player.update(dt, moveX, moveY, this.map);
    this.footsteps.update(this.player.moving && this.player.dashTimer <= 0, dt, (name, volume) => this.cue(name, volume));

    const attackDown = input
      ? input.isKeyPressed('Space') || input.isKeyPressed('KeyJ')
      : false;
    const owed = this.buffer;
    if (owed.want('attack', attackDown && !this.attackWas, dt) && this.player.trySwing()) {
      owed.spend('attack');
      this.cue('sword_swing', 0.4);
    }

    const daggerDown = input ? input.isKeyPressed('KeyX') || input.isKeyPressed('KeyK') : false;
    if (owed.want('dagger', daggerDown && !this.daggerWas, dt)) {
      const thrown = this.player.tryThrowDagger();
      if (thrown) {
        owed.spend('dagger');
        this.daggersThrown++;
        this.projectiles.push(
          new Projectile(
            'dagger',
            this.player.x,
            this.player.y,
            thrown.dirX * PLAYER.DAGGER_SPEED,
            thrown.dirY * PLAYER.DAGGER_SPEED,
            this.player.daggerDamage(),
            this.player.daggersPierce(),
            this.player.kit.daggerHoming, // v3 — mage mana bolts seek
          ),
        );
        this.cue('whoosh', 0.35);
      }
    }

    // v2 — dodge dash.
    const dashDown = input
      ? input.isKeyPressed('ShiftLeft') || input.isKeyPressed('ShiftRight') || input.isKeyPressed('KeyC')
      : false;
    if (owed.want('dash', dashDown && !this.dashWas, dt) && this.player.tryDash(moveX, moveY)) {
      owed.spend('dash');
      this.dashesUsed++;
      this.cue('whoosh', 0.45);
      this.particles.spray(this.player.x, this.player.y, -this.player.faceX, -this.player.faceY, '#9a7bff', 8);
      this.trackStat('dashes_used', this.dashesUsed);
    }

    // v3 — signature class ability (Q / L). Effects resolve in Combat; the
    // thief's hide is pure player state.
    const abilityDown = input ? input.isKeyPressed('KeyQ') || input.isKeyPressed('KeyL') : false;
    const skill = owed.want('ability', abilityDown && !this.abilityWas, dt);
    if (skill && this.chosenClass && this.player.tryAbility()) {
      owed.spend('ability');
      this.abilitiesUsed++;
      this.trackStat('abilities_used', this.abilitiesUsed);
      this.combat.castAbility(this.player.kit.abilityId);
    }

    // v3 wave 3 — read the held scroll (F / O).
    const scrollDown = input ? input.isKeyPressed('KeyF') || input.isKeyPressed('KeyO') : false;
    if (scrollDown && !this.scrollWas && this.player.scroll) {
      this.castScroll(this.player.scroll);
      this.player.scroll = null;
      this.scrollsUsed++;
      this.trackStat('scrolls_used', this.scrollsUsed);
    }

    // v4 Wave D — the grimoire: V casts the active spell, G readies the next.
    if ((input?.isKeyPressed('KeyV') ?? false) && !this.spellWas) this.castActiveSpell();
    if ((input?.isKeyPressed('KeyG') ?? false) && !this.spellCycleWas) this.cycleActiveSpell();

    // --- Sword swing, enemies, boss, projectiles — the whole entity turn
    //     resolves in Combat (Wave M valve; arrays compacted in place).
    this.combat.updateSwing();
    this.combat.updateEnemies(dt);
    if (this.hireling) this.combat.updateHireling(dt, this.hireling); // Wave O
    this.combat.updateBoss(dt);
    this.combat.updateProjectiles(dt);

    // --- v2: bombs in flight -> staged explosions -> booms; shockwaves; hazards.
    this.combat.update(dt);
    this.combat.updateHazards(dt);

    // --- Pickups.
    for (const pickup of this.pickupItems) {
      pickup.update(dt, this.player.x, this.player.y, this.player.hasCoinMagnet());
      const reach = pickup.collectRadius + this.player.size / 2;
      if (Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y) < reach) {
        this.pickupResolver.collectPickup(pickup);
      }
    }
    this.pickupItems = this.pickupItems.filter(p => p.alive);

    // --- v2: shop interaction.
    const interactDown = input ? input.isKeyPressed('KeyE') : false;
    this.merchantShop.update(dt, interactDown, this.interactWas);

    // --- Wave M: locked chests + trap disarming (shop pedestals win the E).
    this.thiefSkills.update(dt, interactDown && !this.merchantShop.hasActive(), this.interactWas);

    // --- Wave N: the stairs camp. E priority: shop pedestal > chest/trap >
    //     camp, so the camp only sees the E when nothing else claims it. Held
    //     movement breaks the fire (the input read, not the walled result).
    const moveHeld = moveX !== 0 || moveY !== 0;
    this.rest.update(
      dt,
      interactDown && !this.merchantShop.hasActive() && !this.thiefSkills.prompt(),
      this.interactWas,
      moveHeld,
    );

    // --- Wave Q2: THE PIT's law — the legion is relieved on schedule, and it
    //     does not care whether you have stopped to rest. Never on a lord's
    //     floor: that arena is its own fight.
    this.reinforcements.tickLegion(dt, !!planeLawFor(this.biome.id).ranks && !this.plan.isBossFloor);

    // --- Combo decay.
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.killChain = 0;
        this.combo = 1;
      }
    }

    // --- World interactions: locked doors, room discovery, stairs.
    this.pickupResolver.tryOpenDoors();
    this.trackRoomDiscovery();
    this.secretRooms.update(this.player.x, this.player.y);
    this.checkStairs();

    // v4 — banked XP crossing a threshold opens the level-up draft (never
    // mid-combat-resolution; stairs/relic state wins if it fired this frame).
    if (this.state === 'playing' && this.progression.pendingLevelUp()) {
      this.openBoonDraft();
    }

    // --- Camera, fog reveal, ambience.
    this.updateCamera();
    this.minimap.reveal(
      this.map,
      this.player.x,
      this.player.y,
      Lighting.playerTorchRadius(this.player.torchBonus()),
    );
    emitTorchEmbers(this.plan.torches, this.player, this.biome, this.particles);
    this.updateMusicIntensity();
  }


  /** v3 wave 3 — one-shot scroll effects. The satchel empties after the cast. */
  private castScroll(id: ScrollId): void {
    this.showBanner(SCROLLS[id].name, SCROLLS[id].blurb);
    this.combat.castScroll(id, this.player.scholarMult());
  }

  // ------------------------------------------------------------ v4 the grimoire

  /** The hero's readied spell (null before any is learned). */
  private activeSpell(): SpellId | null {
    const spells = this.progression.character()?.spells;
    if (!spells || spells.length === 0) return null;
    return spells[this.activeSpellIndex % spells.length];
  }

  private castActiveSpell(): void {
    const id = this.activeSpell();
    if (!id) return;
    if (this.player.spellCooldown(id) > 0) {
      this.cue('error', 0.3);
      return;
    }
    this.player.startSpellCooldown(id, SPELLS[id].cooldown);
    this.combat.castSpell(id, this.player.scholarMult(), this.player.sculptMult());
    this.spellsCast++;
    this.trackStat('spells_cast', this.spellsCast);
  }

  private cycleActiveSpell(): void {
    const spells = this.progression.character()?.spells;
    if (!spells || spells.length < 2) return;
    this.activeSpellIndex = (this.activeSpellIndex + 1) % spells.length;
    this.cue('click', 0.35);
    this.showBanner(SPELLS[spells[this.activeSpellIndex]].name, 'READIED — V TO CAST');
  }

  /**
   * v5 Wave F — re-fold worn equipment + effective scores into the player.
   * Wave Q1 — SIGNATURE ITEM's amplification lives in Inventory (it owns the
   * worn set); the orchestrator only hands over the multiplier the boon earns.
   */
  private refreshItemFolds(): void {
    this.player.applyEquipment(
      this.inventory.mergedEffects(
        this.player.boonCount('signature-item') > 0 ? BOON_TUNING.SIGNATURE_ITEM_MULT : 1,
      ),
    );
    this.player.setStatMods(this.progression.equippedStatDeltas(this.inventory.equippedIds()));
  }

  /** v5 Wave F — drop a rolled find at a room's center (live rng only). */
  private dropItemInRoom(
    room: { tx: number; ty: number; w: number; h: number },
    weights: Parameters<typeof rollItemDrop>[1],
  ): void {
    const center = this.map.tileCenter(
      room.tx + Math.floor(room.w / 2),
      room.ty + Math.floor(room.h / 2),
    );
    this.pickupItems.push(new Pickup('item', center.x, center.y, rollItemDrop(this.rng, weights)));
  }

  /**
   * Wave N — the dark answers the campfire (Rest calls in on a wander hit): ONE
   * pack of a single type arrives to hunt. Type rolled from the floor's spawn
   * table on the LIVE rng with the mimic row EXCLUDED (an ambusher does not
   * wander); built at GAME level with level pressure (the nest-spawn precedent —
   * the generator is never touched). They come aggro'd (they smelled the fire)
   * and flagged `wandering`, so killEnemy scatters no lair gold. Their arrival
   * re-blocks rest; their deaths re-allow it.
   */

  // ------------------------------------------------------------ combat

  private onMimicWake(enemy: Enemy): void {
    this.mimicsFound++;
    this.shake.add(0.25);
    this.cue('sword_draw', 0.5);
    this.particles.burst(enemy.x, enemy.y, PALETTE.gold, 10, 100, 0.5);
    this.trackStat('mimics_found', this.mimicsFound);
  }

  /** Post-kill stat bookkeeping — mechanics live in systems/Combat.ts. */
  private onEnemySlain(enemy: Enemy): void {
    this.enemiesSlain++;
    // v4 — the hero learns from every kill (elites teach triple).
    this.progression.grantXp(
      enemy.config.xp * (enemy.elite ? PROGRESSION.ELITE_XP_MULT : 1),
    );
    this.trackStat('xp_earned', this.progression.sessionXp);
    if (enemy.elite) {
      this.elitesSlain++;
      this.trackStat('elites_slain', this.elitesSlain);
      // v5 Wave F — elites sometimes carry a find worth keeping.
      if (this.rng.chance(ITEM_TUNING.ELITE_DROP_CHANCE)) {
        this.pickupItems.push(
          new Pickup('item', enemy.x, enemy.y, rollItemDrop(this.rng, ITEM_TUNING.ELITE_WEIGHTS)),
        );
      }
    }
    // v3 — bestiary stats: the restless dead + the menagerie tally.
    if (enemy.config.undead) {
      this.undeadSlain++;
      this.trackStat('undead_slain', this.undeadSlain);
    }
    if (!this.uniqueSlainTypes.has(enemy.config.id)) {
      this.uniqueSlainTypes.add(enemy.config.id);
      this.trackStat('unique_slain', this.uniqueSlainTypes.size);
    }
    this.trackStat('enemies_slain', this.enemiesSlain);
  }

  /** Boss-kill bookkeeping: stats, score bonus, stairs unlock, fanfare. */
  private onBossSlain(boss: Boss): void {
    this.bossesSlain++;
    this.enemiesSlain++;
    // v4 — a felled Guardian is a chapter of the hero's legend.
    this.progression.grantXp(PROGRESSION.BOSS_XP);
    this.trackStat('xp_earned', this.progression.sessionXp);
    this.uniqueBossKits.add(boss.kit.id);
    // Wave Q2 — a LORD is any boss felled under a plane's law. There is no
    // separate lord entity: the planes' finales are Bosses like any other,
    // pinned to their unique kits, so this reads where they were fought.
    if (isPlaneId(this.biome.id)) this.trackStat('lords_slain', ++this.lordsSlain);
    this.registerKill(BOSS.SCORE);
    this.score += COMBAT.BOSS_BONUS;
    this.services?.audio?.triggerMusicStinger?.('success');

    // v5 Wave F — a Guardian always yields a find; deeper tiers pay rarer.
    const quest = this.quests.activeQuest;
    const tier =
      quest && quest.bossTier > 0 ? quest.bossTier : Math.max(1, Math.floor(this.floor / 3));
    this.pickupItems.push(
      new Pickup('item', boss.x, boss.y, rollItemDrop(this.rng, bossItemWeights(tier))),
    );

    // Unlock the way down.
    this.stairsLocked = false;
    this.cue('gate_open', 0.6);
    this.showBanner(`${boss.kit.name} FELLED`, 'THE STAIRS ARE OPEN');
    this.trackStat('bosses_slain', this.bossesSlain);
    this.trackStat('unique_bosses', this.uniqueBossKits.size);
    this.trackStat('enemies_slain', this.enemiesSlain);
  }

  /** Combo/depth-scaled score credit for a kill + vampire fang bookkeeping. */
  private registerKill(baseScore: number): void {
    this.killChain++;
    this.comboTimer = COMBAT.COMBO_WINDOW;
    this.combo = Math.min(
      COMBAT.MAX_COMBO,
      1 + Math.floor(this.killChain / COMBAT.COMBO_KILLS_PER_STEP),
    );
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
      this.trackStat('combo', this.maxCombo);
    }
    const depthMult = 1 + COMBAT.DEPTH_MULT_PER_FLOOR * (this.floor - 1);
    this.score += Math.round(baseScore * this.combo * depthMult);

    if (this.player.onKill()) {
      this.particles.burst(this.player.x, this.player.y, PALETTE.heart, 8, 80, 0.5);
      this.cue('powerup', 0.3);
    }
  }

  /** Single damage funnel for the player. */
  private damagePlayer(amount: number, cause: DeathCause): void {
    if (this.state !== 'playing') return;
    // Wave Q1 valve — the absorption chain (stone-sense / EVASION / Blur
    // Cloak) is Player state asking about Player state, so it lives there now.
    // The funnel and every consequence below are unchanged; the orchestrator
    // only says what KIND of harm arrived and plays what answered it.
    const absorbed = this.player.absorbBlow(blowKindFor(cause), this.rng);
    if (absorbed === 'stone-sense') {
      this.cue('collision', 0.25);
      this.particles.burst(this.player.x, this.player.y, '#9aa0a8', 10, 90, 0.4);
      return;
    }
    if (absorbed) {
      this.cue('whoosh', 0.3);
      this.particles.burst(this.player.x, this.player.y, '#8fd8ff', 10, 100, 0.45);
      if (absorbed === 'evasion') {
        this.floatingText.push(this.player.x, this.player.y - 18, 'EVADED', '#8fd8ff');
      }
      return;
    }
    // Wave Q1 — the applied amount, not the raw roll: HARDINESS soaks part of
    // the blow inside takeDamage, and the Wave L rule is that the number over
    // the hero's head is what ACTUALLY landed.
    const applied = this.player.takeDamage(amount);
    if (!applied) return;
    this.rest.onPlayerDamaged(); // Wave N — a wound that lands breaks camp
    // Wave L — the wound reads in blood over the hero's head.
    this.floatingText.push(this.player.x, this.player.y - 18, `-${applied}`, PALETTE.blood, 1.15);
    this.damageTakenThisFloor = true;
    this.killChain = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.shake.add(0.4);
    this.shake.kick(0, 1, JUICE.KICK_HURT); // Wave K — the hit jolts downward
    this.juice.hitStop(JUICE.HITSTOP_PLAYER_HURT); // Wave K — the blow lands heavy
    this.cue('hurt_grunt', 0.5);
    this.particles.burst(this.player.x, this.player.y, PALETTE.blood, 10, 120, 0.5, 200);

    // v2 — Thorn Mail: retaliate against everything close.
    const thorns = this.player.relicCount('thorn-mail');
    if (thorns > 0) {
      for (const enemy of this.enemies) {
        if (!enemy.alive || enemy.dormant) continue;
        if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) < RELIC_TUNING.THORN_MAIL_RADIUS) {
          this.combat.woundEnemy(enemy, thorns * RELIC_TUNING.THORN_MAIL_DAMAGE);
        }
      }
      this.particles.burst(this.player.x, this.player.y, '#7fae3f', 12, 140, 0.4);
    }

    if (this.player.hp <= this.player.maxHp * PLAYER.LOW_HP_FRAC) {
      this.services?.audio?.triggerMusicStinger?.('danger');
    }
    if (this.player.hp <= 0) {
      // v2 — Phoenix Feather cheats death once per stack.
      if (this.player.tryConsumePhoenix()) {
        this.shake.add(0.6);
        this.cue('extraLife', 0.7);
        this.particles.burst(this.player.x, this.player.y, '#ff9a3d', 30, 200, 0.9);
        this.showBanner('THE FEATHER BURNS', 'DEATH REFUSED');
        return;
      }
      // v4 — Survivor training: magic burns before grit, grit before the grave.
      if (this.player.tryConsumeSurvivor()) {
        this.shake.add(0.6);
        this.cue('extraLife', 0.7);
        this.particles.burst(this.player.x, this.player.y, '#ffd24a', 26, 180, 0.8);
        this.showBanner('SHEER GRIT', 'DEATH REFUSED — ONCE');
        return;
      }
      // Wave I — a halfling's luck gets the last word (after magic and grit).
      if (this.player.tryConsumeLuck()) {
        this.shake.add(0.6);
        this.cue('extraLife', 0.7);
        this.particles.burst(this.player.x, this.player.y, '#d8c96a', 26, 180, 0.8);
        this.showBanner("LUCK'S LAST WORD", 'THE BLOW MISSES — ONCE');
        return;
      }
      this.openRecap(cause);
    }
  }

  // ------------------------------------------------------------ pickups + world

  /** v4 Wave C — a player blast breaks a cracked wall open (Combat calls in). */
  private crackWall(tx: number, ty: number): void {
    if (this.map.get(tx, ty) !== Tile.CrackedWall) return;
    this.map.set(tx, ty, Tile.Floor);
    const center = this.map.tileCenter(tx, ty);
    this.particles.burst(center.x, center.y, this.biome.wallFace, 14, 120, 0.6);
    this.particles.burst(center.x, center.y, this.biome.floorCrack, 8, 80, 0.5);
    this.shake.add(0.2);
    this.juice.flashLight(center.x, center.y, JUICE.FLASH_SPELL_RADIUS, JUICE.FLASH_SPELL_LIFE);
    this.cue('collision', 0.5);
    this.secretRooms.onWallCracked(tx, ty);
  }

  private trackRoomDiscovery(): void {
    const ptx = this.player.x / TILE;
    const pty = this.player.y / TILE;
    for (const room of this.plan.rooms) {
      if (this.visitedRooms.has(room)) continue;
      if (ptx >= room.tx && ptx < room.tx + room.w && pty >= room.ty && pty < room.ty + room.h) {
        this.visitedRooms.add(room);
        this.roomsExplored++;
        this.score += 10;
        this.trackStat('rooms_explored', this.roomsExplored);
      }
    }
  }

  private checkStairs(): void {
    if (this.stairsLocked) return;
    const { tx, ty } = this.map.tileAtWorld(this.player.x, this.player.y);
    if (tx === this.plan.stairsTile.tx && ty === this.plan.stairsTile.ty) {
      // v4 Wave B — the final floor's stairs lead home, not deeper.
      const quest = this.quests.activeQuest;
      if (quest && quest.floors > 0 && this.floor === quest.floors) {
        this.openVictory();
      } else {
        this.draftFlow.openRelicDraft(); // Wave O valve — the draft lives there
        this.state = 'relic';
      }
    }
  }

  // ------------------------------------------------------------ descent

  private descend(): void {
    // Floor-clear bookkeeping happens for the floor being left.
    if (!this.damageTakenThisFloor) {
      this.perfectFloors++;
      this.trackStat('perfect_floors', this.perfectFloors);
    }
    this.score += COMBAT.FLOOR_CLEAR_BONUS_BASE + COMBAT.FLOOR_CLEAR_BONUS_PER_FLOOR * this.floor;
    this.floor++;
    this.trackStat('depth', this.floor);
    if (this.chosenClass) this.trackStat(`${this.chosenClass}_depth`, this.floor);
    this.progression.saveCheckpoint(); // v4 — bank the floor's XP
    this.cue('gate_open', 0.5);
    this.services?.audio?.triggerMusicStinger?.('transition');
    this.state = 'playing';
    this.loadFloor();
  }

  // ------------------------------------------------------------ death + recap

  private openRecap(cause: DeathCause): void {
    this.state = 'recap';
    // v4 — the hero endures: death banks XP/boons and counts the fall.
    // Wave O — and the run's curse CLINGS to them until the temple lifts it.
    this.progression.recordDeath(this.player.curse);
    // The game assembles its frozen stats; RecapFlow owns the overlay from here.
    this.recap.open({
      cause,
      depth: this.floor,
      kills: this.enemiesSlain,
      gold: this.goldCollected,
      bosses: this.bossesSlain,
      relics: this.relicsCollected,
      maxCombo: this.maxCombo,
      timeMs: Date.now() - this.startTime,
      // v5 Wave F — run finds that died unbanked.
      itemsLost: this.inventory.lostCount(this.progression.character()),
      // Wave O — death lifts every veil, and names what clings.
      veiledNames: this.player.veiledRelics.map(id => RELICS[id].name),
      curseName: this.player.curse ? CURSES[this.player.curse].name : null,
    });
    this.shake.add(0.6);
    this.syncExtendedData();
  }

  // ------------------------------------------------------------ camera / ambience / metrics

  /** How this canvas shows the world; see rendering/view.ts. */
  private view(): View {
    return viewFor(this.canvas.height, Lighting.playerTorchRadius(this.player.torchBonus()));
  }

  private updateCamera(): void {
    const camera = cameraFor(this.view(), this.player, this.map.cols * TILE, this.map.rows * TILE);
    this.camX = camera.x;
    this.camY = camera.y;
    this.camHeight = this.canvas.height;
  }

  private updateMusicIntensity(): void {
    let target = 0.5;
    if (this.boss?.alive) {
      target = this.boss.enraged ? 0.95 : 0.85;
    } else {
      const inCombat = this.enemies.some(
        e =>
          e.alive &&
          e.aggro &&
          !e.dormant &&
          Math.hypot(e.x - this.player.x, e.y - this.player.y) < 320,
      );
      target = inCombat ? 0.7 : 0.5;
    }
    if (Math.abs(target - this.musicIntensity) > 0.05) {
      this.musicIntensity = target;
      this.services?.audio?.setMusicIntensity?.(target);
    }
  }

  private cue(name: SoundName, volume: number): void {
    playCue(this.services?.audio, name, volume);
  }

  private trackStat(type: string, value: number): void {
    this.services?.achievements?.trackGameSpecificStat?.(this.manifest.id, type, value);
  }

  private syncExtendedData(): void {
    this.extendedGameData = {
      depth: this.floor,
      enemies_slain: this.enemiesSlain,
      gold_collected: this.goldCollected,
      bosses_slain: this.bossesSlain,
      relics_collected: this.relicsCollected,
      rooms_explored: this.roomsExplored,
      combo: this.maxCombo,
      daggers_thrown: this.daggersThrown,
      mimics_found: this.mimicsFound,
      perfect_floors: this.perfectFloors,
      keys_used: this.keysUsed,
      potions_used: this.potionsUsed,
      elites_slain: this.elitesSlain,
      items_bought: this.itemsBought,
      gold_spent: this.goldSpent,
      unique_bosses: this.uniqueBossKits.size,
      dashes_used: this.dashesUsed,
      // v3 — class keys: depth reached this run under that class, else 0.
      fighter_depth: this.chosenClass === 'fighter' ? this.floor : 0,
      thief_depth: this.chosenClass === 'thief' ? this.floor : 0,
      cleric_depth: this.chosenClass === 'cleric' ? this.floor : 0,
      mage_depth: this.chosenClass === 'mage' ? this.floor : 0,
      abilities_used: this.abilitiesUsed,
      undead_slain: this.undeadSlain,
      unique_slain: this.uniqueSlainTypes.size,
      scrolls_used: this.scrollsUsed,
      // v4 — the hero's ledger.
      character_level: this.progression.character()?.level ?? 1,
      xp_earned: this.progression.sessionXp,
      levels_gained: this.progression.sessionLevels,
      boons_chosen: this.progression.sessionBoons,
      quests_completed: this.questsCompleted,
      gold_banked: this.goldBanked,
      // v4 Wave C — sagas + secret rooms.
      sagas_completed: this.sagasCompleted,
      secrets_found: this.secretsFound,
      nests_cleared: this.nestsCleared,
      // v4 Wave D — the grimoire.
      spells_learned: this.progression.sessionSpellsLearned,
      spells_cast: this.spellsCast,
      // v5 Wave F — vaults & reliquaries.
      items_found: this.itemsFound,
      // Wave M — the rogue's trade.
      chests_opened: this.chestsOpened,
      traps_disarmed: this.trapsDisarmed,
      // Wave N — the living depths.
      foes_routed: this.foesRouted,
      // Wave O — the temple and the curse.
      curses_suffered: this.cursesSuffered,
      curses_lifted: this.cursesLifted,
      // Wave Q2 — THE PLANES.
      planes_walked: this.planesWalked.size,
      lords_slain: this.lordsSlain,
    };
  }

  // ------------------------------------------------------------ render

  /** The finished page is drawn once more, without what can no longer be pressed. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.onRender(ctx);
    this.onRenderUI(ctx);
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    // The phone turned while the world stood still: place the camera again.
    if (this.canvas.height !== this.camHeight) this.updateCamera();
    const view = this.view();
    const offset = this.shake.getOffset();
    const { zoom } = view;
    ctx.save();
    enterWorld(ctx, view, this.camX - offset.x, this.camY - offset.y);

    this.tiles.renderTiles(
      ctx,
      this.map,
      this.camX,
      this.camY,
      VIEW.WIDTH / zoom,
      view.h / zoom,
      this.gameTime,
      this.stairsLocked,
      this.biome,
      this.inTownWorld() ? g => drawTownscape(g, this.biome, this.town.spots) : null, // houses and lamps, kept with the floor
    );

    for (const hazard of this.hazards) this.tiles.drawHazard(ctx, hazard, this.gameTime);
    for (const urn of this.urns) if (urn.alive) this.tiles.drawUrn(ctx, urn, this.biome.cold);
    for (const chest of this.chests) this.tiles.drawChest(ctx, chest, this.gameTime, this.biome.cold);
    this.merchantShop.render(ctx, this.tiles, this.gameTime, view.minType);
    const live = this.dressedFor ? SAGAS[this.dressedFor].dressing : null;
    if (this.inTownWorld()) drawLastlight(ctx, this.tiles, this.town, live, this.gameTime);
    for (const pickup of this.pickupItems) this.tiles.drawPickup(ctx, pickup, this.gameTime);
    this.tiles.drawFallen(ctx, this.gameTime);
    for (const enemy of this.enemies) this.tiles.drawEnemy(ctx, enemy, this.gameTime);
    // Wave O — the sellsword stays below ground.
    this.tiles.drawHireling(ctx, this.inTownWorld() ? null : this.hireling, this.gameTime);
    if (this.boss?.alive) this.tiles.drawBoss(ctx, this.boss, this.gameTime);

    this.tiles.drawProjectiles(ctx, this.projectiles);
    this.combat.renderEffects(ctx, this.gameTime);

    this.tiles.drawPlayer(ctx, this.player, this.gameTime, this.state === 'recap');
    this.particles.render(ctx);
    this.floatingText.render(ctx, view.minType); // Wave L — combat numbers ride world space
    ctx.restore();

    // Darkness + torchlight (screen space) — assembly AND composite live in
    // rendering/lights.ts; the orchestrator only says what is on screen.
    ctx.save();
    if (view.tall) enterWorldRect(ctx, view);
    ctx.scale(zoom, zoom);
    renderDarkness(ctx, this.lighting, {
      player: this.player,
      torches: this.plan.torches,
      enemies: this.enemies,
      stairsLocked: this.stairsLocked,
      stairsCenter: this.map.tileCenter(this.plan.stairsTile.tx, this.plan.stairsTile.ty),
      merchant: this.merchantShop.merchant(),
      townSpots: this.inTownWorld() ? this.town.spots : null,
      boss: this.boss,
      flashLights: this.juice.lights(),
      camX: this.camX - offset.x,
      camY: this.camY - offset.y,
      // Whole numbers: the dark's buffer is only resized when these change.
      width: Math.ceil(VIEW.WIDTH / zoom),
      height: Math.ceil(view.h / zoom),
      floor: this.floor,
      darkness: this.biome.darkness, // a plane is lit by what it IS
      tint: { shade: this.biome.shade ?? '4, 2, 8', glow: this.biome.flameOuter },
      // What High contrast outlines over the dark.
      time: this.gameTime,
      hireling: this.inTownWorld() ? null : this.hireling,
      projectiles: this.projectiles,
      hazards: this.hazards,
      chests: this.chests,
      pickups: this.pickupItems,
    });
    ctx.restore();
    if (this.state === 'town') drawTownBoards(ctx, this.town, view, this.camX, this.camY, this.town.waysOpen(this.progression.character()), this.bannerTimer > 0, this.town.promptText() !== null);
  }

  protected onRenderUI(ctx: CanvasRenderingContext2D): void {
    this.hits.clear();
    this.hits.height = this.canvas.height;
    // Wave K — floor-entry curtain: the world fades in under the HUD chrome.
    const curtain = this.juice.curtainAlpha();
    if (curtain > 0) {
      ctx.fillStyle = `rgba(2, 1, 4, ${curtain.toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW.WIDTH, this.hits.height);
    }
    if (this.state === 'playing' || (this.state === 'town' && this.town.overlay === 'none')) {
      this.renderPlayChrome(ctx);
    }
    this.renderScreen(ctx);
    // A purchase or a refusal is answered where it was asked.
    // 502 is just above the dialog's buttons; upright they stand lower.
    if (this.bannerOverDialog && this.dialogOpen()) {
      this.paintBanner(ctx, false, this.hits.tall ? this.hits.height - TALL_FOOTER - 8 : 502);
    }
  }

  private paintBanner(ctx: CanvasRenderingContext2D, underBossBar: boolean, bottom?: number): void {
    if (this.bannerTimer <= 0) return;
    const still = getPlayerSettings().reducedMotion;
    const tallTop = this.hits.tall ? this.view().top : undefined;
    this.hud.renderBanner(ctx, this.bannerText, this.bannerSub, this.bannerTimer, underBossBar, still, this.hits.touch, bottom, tallTop);
  }

  /** The HUD and everything that floats over the live world. */
  private renderPlayChrome(ctx: CanvasRenderingContext2D): void {
    const inTown = this.inTownWorld();
    const readiedSpell = this.activeSpell();
    const comfort = getPlayerSettings();
    const view = this.view();
    this.hud.renderHud(ctx, this.hits, {
      score: this.score,
      // In Lastlight the ledger shows the hero's banked treasury.
      goldBalance: inTown ? this.progression.character()?.gold ?? 0 : this.goldBalance,
      floor: this.floor,
      inTown,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      daggers: this.player.daggers,
      keys: this.player.keys,
      combo: this.combo,
      comboTimer: this.comboTimer,
      dashFrac: this.player.dashCooldownFrac(),
      classId: this.chosenClass,
      abilityFrac: this.player.abilityCooldownFrac(),
      scrollId: this.player.scroll,
      spellId: readiedSpell,
      spellFrac: readiedSpell
        ? this.player.spellCooldown(readiedSpell) /
          this.player.spellCooldownFull(SPELLS[readiedSpell].cooldown)
        : 0,
      spellCount: this.progression.character()?.spells.length ?? 0,
      heroLevel: this.progression.character()?.level ?? null,
      heroXpFrac: this.progression.xpFrac(),
      buffs: this.player.buffs,
      relics: this.player.relics,
      veiledRelics: this.player.veiledRelics, // Wave O — the tally masks these
      itemCount: this.inventory.satchel.length,
      hurtFlash: this.player.hitFlash,
      gameTime: this.gameTime,
      steady: !comfort.flashes,
      world: {
        camX: this.camX,
        camY: this.camY,
        zoom: view.zoom,
        ...(view.tall ? { top: view.top, bottom: view.height, slotsAt: view.height - SLOTS } : {}),
        hero: this.player,
        enemies: this.enemies,
        boss: this.boss,
        projectiles: this.projectiles,
        things: [...this.pickupItems, ...this.chests, ...this.urns, ...this.hazards],
      },
    });
    renderChartAndBoss(ctx, view, {
      minimap: this.minimap,
      hud: this.hud,
      map: this.map,
      biome: this.biome,
      player: this.player,
      boss: this.boss,
    });
    // Interact prompts (playing only), in E-priority order: shop pedestal >
    // chest/trap (Wave M) > stairs camp (Wave N). Each falls through to the next.
    if (this.state === 'playing' && !this.merchantShop.renderPrompt(ctx, this.hits, this.hud)) {
      const prompt = this.thiefSkills.prompt();
      if (prompt) {
        this.hud.renderShopPrompt(ctx, this.hits, prompt.text, prompt.ok, this.thiefSkills.denied(), 'NO KEY TO TURN');
      } else {
        const camp = this.rest.prompt();
        if (camp) this.hud.renderShopPrompt(ctx, this.hits, camp.text, camp.ok, 0);
      }
    }
    const townPrompt = this.state === 'town' ? this.town.promptText() : null;
    if (townPrompt) this.hud.renderShopPrompt(ctx, this.hits, townPrompt, true, 0);
    this.paintBanner(ctx, !!this.boss?.alive);
  }

  /** The full-page view for the state, if it has one. */
  private renderScreen(ctx: CanvasRenderingContext2D): void {
    renderStateScreen(ctx, this.hits, {
      state: this.state,
      town: this.town,
      quests: this.quests,
      drafts: this.draftFlow,
      recap: this.recap,
      progression: this.progression,
      player: this.player,
      inventory: this.inventory,
      inTown: this.inTownWorld(),
      sheetPage: this.sheetPage,
      activeSpell: this.activeSpell(),
      score: this.score,
      gameTime: this.gameTime,
      over: this.isGameOver(),
    });
  }
}
