// Puzzle Quest: a match-3 duel told as an illuminated manuscript. This module
// only joins things up: the rules live in logic/, the pictures in render/ and
// view/.

import { BaseGame } from '@/games/shared/BaseGame';
import { idleTime, screenFlash } from '@/games/shared/fx/comfort';
import { HitStop, Shake } from '@/games/shared/fx/juice';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { GameSave } from '@/games/shared/save/GameSave';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, RunPhase } from '@/lib/types';
import { SFX, type SfxName } from './audio/sfx';
import type { ClassId, Difficulty } from './content/types';
import {
  buy,
  chooseEvent,
  concludeBattle,
  enterNode,
  leaveEvent,
  leaveShop,
  newRun,
  nextChapter,
  nextEndlessFight,
  nodeById,
  openNodes,
  retry,
  startEndless,
  takeCard,
  toggleLoadout,
  takeShrine,
  type Run,
} from './logic/campaign';
import { SAVE_ID, parseSave, type SaveData } from './state/save';
import { neighbour, widgetAt, type Direction } from './ui/widgets';
import { MIN_TEXT, TALL_TEXT, setTextFloor } from './render/text';
import { BATTLE_KEYS, BattleScene } from './view/battleScene';
import { surround, type Actions, type Screen } from './view/screens/common';
import { chapterScreen, defeatScreen, overScreen, victoryScreen } from './view/screens/endings';
import { endlessScreen, mapScreen, spellbookScreen } from './view/screens/map';
import { eventScreen, merchantScreen, rewardScreen, shrineScreen } from './view/screens/rooms';
import { howtoScreen, setupScreen, titleScreen } from './view/screens/title';
import * as tallPages from './view/screens/tall';

export type Menu = 'title' | 'howto' | 'setup' | 'spellbook' | 'campaign';

const MENU_KEYS: ReadonlyArray<[string, Direction]> = [
  ['ArrowLeft', 'left'],
  ['KeyA', 'left'],
  ['ArrowRight', 'right'],
  ['KeyD', 'right'],
  ['ArrowUp', 'up'],
  ['KeyW', 'up'],
  ['ArrowDown', 'down'],
  ['KeyS', 'down'],
];

/** What this run reports for achievements. Matched by name in definition.ts. */
const emptyMetrics = () => ({
  battles_won: 0,
  chapters_cleared: 0,
  campaigns_won: 0,
  master_wins: 0,
  classes_won: 0,
  best_cascade: 0,
  roses: 0,
  interrupts: 0,
  flawless_wins: 0,
  endless_depth: 0,
});

export class PuzzleQuestGame extends BaseGame {
  manifest: GameManifest = {
    id: 'puzzle-quest',
    title: 'The Gilded Psalter',
    thumbnail: '/games/puzzle-quest/puzzle-quest-thumb.webp',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 180,
    tier: 3,
    description: 'Bind the beasts of a gilded manuscript in match-3 duels.',
  };

  protected renderBaseHud = false;
  protected endGameSound = null;

  private readonly saves = new GameSave<SaveData>(SAVE_ID, parseSave);
  private data: SaveData = parseSave(null);
  private readonly input = new PressTracker();
  private readonly shake = new Shake(9, 0.012);
  private readonly hitStop = new HitStop();
  private menu: Menu = 'title';
  private screen: Screen | null = null;
  /** The canvas height on a phone held upright, or null for the 4:3 page. */
  private tall: number | null = null;
  private screenKey = '';
  private battle: BattleScene | null = null;
  private focus = '';
  private draft: { classId: ClassId; difficulty: Difficulty } = { classId: 'rubricator', difficulty: 'journeyman' };
  private confirmNew = false;
  /** Keys held over from the Start button must not act on the first page. */
  private armed = false;
  private guard = 0;
  private turnFade = 0;
  private clock = 0;
  private metrics = emptyMetrics();
  private readonly coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches === true;

  /** Whether to word things for a finger. */
  private get touch(): boolean {
    return this.coarse || this.input.isTouch();
  }

  private readonly actions: Actions = {
    go: to => this.go(to),
    newCampaign: () => {
      if (this.data.run && !this.confirmNew) {
        this.confirmNew = true;
        this.sound('deny');
        this.refresh();
        return;
      }
      this.go('setup');
    },
    pickClass: id => {
      this.draft.classId = id;
      this.sound('select', 1.1);
      this.refresh();
    },
    pickDifficulty: d => {
      this.draft.difficulty = d;
      this.sound('select', 0.9);
      this.refresh();
    },
    begin: () => this.begin(),
    enter: id => this.act(run => enterNode(run, id)),
    turnPage: () => this.act(run => nextEndlessFight(run)),
    toggleSpell: id => {
      const run = this.data.run;
      if (!run) return;
      if (!toggleLoadout(run, id)) {
        this.sound('deny');
        return;
      }
      this.sound('select');
      this.persist();
      this.refresh();
    },
    take: index => {
      this.sound(index === null ? 'ui' : 'pane');
      this.act(run => takeCard(run, index));
    },
    shrine: choice => {
      this.sound('heal');
      this.act(run => takeShrine(run, choice));
    },
    buy: index => {
      const run = this.data.run;
      if (!run) return;
      this.act(r => this.sound(buy(r, index) ? 'coin' : 'deny'));
    },
    leaveShop: () => this.act(run => leaveShop(run)),
    choose: index => {
      this.sound('page');
      this.act(run => chooseEvent(run, index));
    },
    leaveEvent: () => this.act(run => leaveEvent(run)),
    retry: () => this.act(run => retry(run)),
    nextChapter: () => this.act(run => nextChapter(run)),
    endless: () => this.act(run => startEndless(run)),
    closeBook: () => this.closeBook(),
  };

  protected onInit(): void {
    this.reset();
  }

  protected onRestart(): void {
    this.reset();
  }

  private reset(): void {
    this.data = this.saves.load();
    this.metrics = emptyMetrics();
    this.extendedGameData = { ...this.metrics };
    this.menu = 'title';
    this.battle = null;
    this.confirmNew = false;
    this.armed = false;
    this.guard = 0;
    this.turnFade = 0;
    this.clock = 0;
    this.screenKey = '';
    this.input.reset();
    this.shake.reset();
    this.hitStop.reset();
    if (this.data.run) {
      this.draft = { classId: this.data.run.classId, difficulty: this.data.run.difficulty };
    } else {
      // Someone who has never finished a fight starts gently unless they say otherwise.
      this.draft.difficulty = this.data.meta.taught ? 'journeyman' : 'novice';
    }
    this.tall = this.canvas.height > 600 ? this.canvas.height : null;
    this.refresh();
  }

  /**
   * Switches pages when the screen is turned, mid-turn or not. The shell
   * resizes the canvas; a taller one than 4:3 means the upright page.
   */
  private fitScreen(): void {
    const height = this.canvas.height > 600 ? this.canvas.height : null;
    if (height === this.tall) return;
    this.tall = height;
    const focus = this.focus;
    this.battle?.fit(height);
    this.refresh();
    if (this.screen?.widgets.some(w => w.id === focus)) this.focus = focus;
  }

  /** For tests and tools: where the player is. */
  view(): { menu: Menu; phase: string | null; focus: string; data: SaveData; buttons: string[] } {
    return {
      menu: this.menu,
      phase: this.data.run?.phase.k ?? null,
      focus: this.focus,
      data: this.data,
      buttons: this.screen?.widgets.map(w => w.id) ?? [],
    };
  }

  /** Where a button is, so tests and tools can point at it. */
  buttonRect(id: string): { x: number; y: number; w: number; h: number } | null {
    const list = this.battle && this.menu === 'campaign' ? this.battle.spellWidgets : (this.screen?.widgets ?? []);
    const found = list.find(w => w.id === id);
    return found ? { x: found.x, y: found.y, w: found.w, h: found.h } : null;
  }

  private sound(name: SfxName, rate = 1, volume = 1): void {
    this.services?.audio?.playSfx?.(SFX[name], { rate: rate * (0.98 + Math.random() * 0.04), volume });
  }

  private persist(): void {
    this.saves.store(this.data);
  }

  private go(to: Menu): void {
    if (to === 'setup' || to === 'howto' || to === 'spellbook') this.sound('page');
    else this.sound('ui');
    this.menu = to;
    if (to !== 'title') this.confirmNew = false;
    this.refresh();
  }

  private begin(): void {
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const run = newRun(this.draft.classId, this.draft.difficulty, seed);
    this.data.run = run;
    this.menu = 'campaign';
    this.sound('page');
    // A first-time player goes straight to the glass and learns by doing.
    if (!this.data.meta.taught) enterNode(run, openNodes(run)[0]);
    this.persist();
    this.refresh();
  }

  /** Every change to the quest goes through here, so nothing goes uncounted. */
  private act(change: (run: Run) => unknown): void {
    const run = this.data.run;
    if (!run) return;
    const score = run.score;
    const phase = run.phase.k;
    change(run);
    this.score += run.score - score;

    const meta = this.data.meta;
    const after = run.phase.k;
    if (after === 'victory' && phase !== 'victory') {
      meta.wins[run.classId]++;
      meta.endlessUnlocked = true;
      if (run.difficulty === 'master') meta.masterWins++;
      this.sound('victory');
    }
    meta.bestScore = Math.max(meta.bestScore, run.score);
    if (run.endless !== null) meta.bestEndless = Math.max(meta.bestEndless, run.endless);
    this.report(run);
    this.persist();
    this.refresh();
  }

  private report(run: Run): void {
    const meta = this.data.meta;
    const wins = Object.values(meta.wins);
    this.metrics = {
      battles_won: run.stats.fightsWon,
      chapters_cleared: run.stats.chapters,
      campaigns_won: wins.reduce((a, b) => a + b, 0),
      master_wins: meta.masterWins,
      classes_won: wins.filter(n => n > 0).length,
      best_cascade: run.stats.bestCascade,
      roses: run.stats.roses,
      interrupts: run.stats.interrupts,
      flawless_wins: run.stats.flawless,
      endless_depth: run.endless ?? 0,
    };
    this.extendedGameData = { ...this.metrics };
  }

  private finishBattle(): void {
    const run = this.data.run;
    if (!run) return;
    const node = run.at === null ? undefined : nodeById(run, run.at);
    const won = run.battle?.winner === 'player';
    this.data.meta.taught = true;
    this.battle = null;
    this.act(concludeBattle);
    if (won && run.endless === null && (node?.kind === 'elite' || node?.kind === 'boss')) this.pickups++;
    // A tap meant for the board must not pick a reward.
    this.guard = 0.35;
  }

  private closeBook(): void {
    const run = this.data.run;
    const phase = run?.phase.k;
    if (phase === 'victory' || phase === 'over') {
      this.endGameOutcome = phase === 'victory' ? 'completed' : 'died';
      this.data.run = null;
      this.persist();
    } else {
      this.endGameOutcome = run?.endless != null ? 'completed' : 'abandoned';
      this.endingWords = 'quit';
    }
    this.sound('page');
    this.finishRun();
  }

  /** Rebuilds whatever should be on screen for the current state. */
  private refresh(): void {
    const run = this.data.run;
    if (this.menu === 'campaign' && !run) this.menu = 'title';

    if (this.menu === 'campaign' && run?.phase.k === 'battle' && run.battle) {
      this.screen = null;
      if (!this.battle) this.openBattle(run);
      this.turnTo('battle');
      return;
    }
    this.battle = null;

    let screen: Screen;
    let key: string = this.menu;
    const tall = this.tall;
    if (this.menu === 'howto') screen = tall ? tallPages.howtoTall(this.actions, this.touch, tall) : howtoScreen(this.actions, this.touch);
    else if (this.menu === 'setup') screen = tall ? tallPages.setupTall(this.setupModel(), this.actions, tall) : setupScreen(this.setupModel(), this.actions);
    else if (this.menu === 'spellbook' && run) screen = tall ? tallPages.spellbookTall(run, this.actions, tall) : spellbookScreen(run, this.actions);
    else if (this.menu === 'campaign' && run) {
      key = run.phase.k;
      screen = tall ? this.tallCampaignScreen(run, tall) : this.campaignScreen(run);
    } else screen = tall ? tallPages.titleTall(this.setupModel(), this.actions, tall) : titleScreen(this.setupModel(), this.actions);

    this.screen = screen;
    if (key !== this.screenKey) this.focus = screen.initial ?? screen.widgets[0]?.id ?? '';
    else if (!screen.widgets.some(w => w.id === this.focus)) this.focus = screen.initial ?? '';
    if (key === 'map') this.focus = screen.initial ?? this.focus;
    this.turnTo(key);
  }

  private turnTo(key: string): void {
    if (key === this.screenKey) return;
    if (this.screenKey) this.turnFade = 1;
    this.screenKey = key;
  }

  private setupModel() {
    return { run: this.data.run, meta: this.data.meta, classId: this.draft.classId, difficulty: this.draft.difficulty, confirmNew: this.confirmNew, touch: this.touch };
  }

  private campaignScreen(run: Run): Screen {
    const phase = run.phase;
    const actions = this.actions;
    switch (phase.k) {
      case 'reward':
        return rewardScreen(run, phase.cards, phase.florins, phase.healed, actions);
      case 'shrine':
        return shrineScreen(run, actions);
      case 'merchant':
        return merchantScreen(run, phase.stock, actions);
      case 'event':
        return eventScreen(run, phase.eventId, phase.result, actions);
      case 'defeat':
        return defeatScreen(run, actions);
      case 'chapter':
        return chapterScreen(run, actions);
      case 'victory':
        return victoryScreen(run, actions);
      case 'over':
        return overScreen(run, this.setupModel(), actions);
      default:
        return run.endless === null ? mapScreen(run, actions, this.touch) : endlessScreen(run, this.setupModel(), actions);
    }
  }

  private tallCampaignScreen(run: Run, height: number): Screen {
    const phase = run.phase;
    const actions = this.actions;
    switch (phase.k) {
      case 'reward':
        return tallPages.rewardTall(run, phase.cards, phase.florins, phase.healed, actions, height);
      case 'shrine':
        return tallPages.shrineTall(run, actions, height);
      case 'merchant':
        return tallPages.merchantTall(run, phase.stock, actions, height);
      case 'event':
        return tallPages.eventTall(run, phase.eventId, phase.result, actions, height);
      case 'defeat':
        return tallPages.defeatTall(run, actions, height);
      case 'chapter':
        return tallPages.chapterTall(run, actions, height);
      case 'victory':
        return tallPages.victoryTall(run, actions, height);
      case 'over':
        return tallPages.overTall(run, this.setupModel(), actions, height);
      default:
        return run.endless === null ? tallPages.mapTall(run, actions, this.touch, height) : tallPages.endlessTall(run, this.setupModel(), actions, height);
    }
  }

  private openBattle(run: Run): void {
    const state = run.battle!;
    const node = run.at === null || run.endless !== null ? undefined : nodeById(run, run.at);
    this.battle = new BattleScene(
      state,
      { florins: run.florins, candles: run.endless === null ? run.candles : null, elite: node?.kind === 'elite', teach: !this.data.meta.taught, firstWin: run.stats.fightsWon === 0, touch: this.touch },
      {
        sfx: (name, rate, volume) => this.sound(name, rate, volume),
        persist: () => this.persist(),
        done: () => this.finishBattle(),
        shake: this.shake,
        hitStop: this.hitStop,
      }
    );
    this.battle.fit(this.tall);
    const boss = node?.kind === 'boss';
    this.services?.audio?.setMusicIntensity?.(boss ? 0.9 : 0.5);
  }

  protected runPhase(): RunPhase {
    if (this.menu !== 'campaign') return 'menu';
    const phase = this.data.run?.phase.k;
    return phase === 'victory' || phase === 'over' ? 'decided' : 'play';
  }

  protected onUpdate(dt: number): void {
    this.fitScreen();
    this.clock += dt;
    const codes = this.battle ? BATTLE_KEYS : [...MENU_KEYS.map(k => k[0]), 'Space', 'Enter', 'KeyX', 'Backspace'];
    this.input.update(this.services.input, codes, dt);
    this.shake.update(dt);
    this.turnFade = Math.max(0, this.turnFade - dt * 4);

    if (!this.armed) {
      this.armed = !this.input.pointerDown() && !['Space', 'Enter'].some(code => this.services.input.isKeyPressed(code));
      return;
    }
    if (this.guard > 0) {
      this.guard -= dt;
      return;
    }

    if (this.battle && this.menu === 'campaign') {
      this.battle.update(this.hitStop.filter(dt), this.input);
      return;
    }
    this.updateMenu();
  }

  private updateMenu(): void {
    const screen = this.screen;
    if (!screen) return;
    const input = this.input;
    const widgets = screen.widgets;
    const at = input.pointerPosition();
    const under = widgets[widgetAt(widgets, at.x, at.y)];

    if (input.pointerJustPressed()) {
      if (!under) return;
      // Without hover, the first tap on the map only reads the place.
      const readFirst = input.isTouch() && under.id.startsWith('node:') && under.id !== this.focus;
      this.focus = under.id;
      if (under.enabled && !readFirst) under.press();
      return;
    }
    if (!input.isTouch() && under && (at.x !== this.lastHover.x || at.y !== this.lastHover.y)) {
      this.focus = under.id;
    }
    this.lastHover = at;

    const index = Math.max(0, widgets.findIndex(w => w.id === this.focus));
    for (const [code, direction] of MENU_KEYS) {
      if (!input.justPressed(code)) continue;
      const next = widgets[neighbour(widgets, index, direction)];
      if (next && next.id !== this.focus) {
        this.focus = next.id;
        this.sound('select', 1, 0.5);
      }
      return;
    }
    if (input.anyJustPressed(['Space', 'Enter'])) {
      const chosen = widgets[index];
      if (chosen?.enabled) chosen.press();
      return;
    }
    if (input.anyJustPressed(['KeyX', 'Backspace'])) screen.back?.();
  }

  private lastHover = { x: -1, y: -1 };

  /** The same page, without the buttons and prompts that no longer work. */
  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.onRender(ctx);
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.fitScreen();
    setTextFloor(this.tall ? TALL_TEXT : MIN_TEXT);
    const over = !this.isRunning;
    ctx.save();
    this.shake.apply(ctx);
    if (this.battle && this.menu === 'campaign') {
      surround(ctx, this.tall ?? 600);
      this.battle.draw(ctx, over);
    } else if (this.screen) {
      const screen = this.screen;
      // Menu pages move only for show: they hold still with Reduce motion.
      screen.draw(ctx, this.focus, idleTime(this.clock));
      for (const widget of screen.widgets) {
        if (!over || !widget.button) widget.draw(ctx, widget.id === this.focus);
      }
      if (!over) screen.overlay?.(ctx, this.focus, idleTime(this.clock));
    }
    ctx.restore();
    const leaf = screenFlash(this.turnFade * 0.85);
    if (leaf > 0 && !getPlayerSettings().reducedMotion) {
      // A leaf of vellum sweeping off the new page: a flash of the whole screen.
      ctx.fillStyle = `rgba(236,223,186,${leaf})`;
      ctx.fillRect(0, 0, 800 * this.turnFade * this.turnFade, this.tall ?? 600);
    }
  }
}
