// Sim Farm: the run shell's face of the farm. Input becomes commands, commands
// become feedback, and each frame paints the valley and whatever screen is up.

import { dimScenery, markBox } from '@/games/shared/fx/comfort';
import { BaseGame } from '@/games/shared/BaseGame';
import { PressTracker } from '@/games/shared/input/PressTracker';
import { GameSave } from '@/games/shared/save/GameSave';
import { copyOwed } from '@/games/shared/save/purse';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, GameScore } from '@/lib/types';
import { FarmAudio } from './audio/sfx';
import { blit, makeLayer, type Layer } from './render/brush';
import { drawField, stillKey, type FieldLook } from './render/field';
import { card, clearCardCache, focusRing, text, textWidth } from './render/kit';
import { drawLife } from './render/life';
import { paintScene, sceneKey, type SceneSpec } from './render/scenery';
import { drawNight, drawWeather } from './render/sky';
import { stageFor } from './render/stage';
import { canSow, seasonOf, yearOf } from './sim/rules';
import { parseSave, type SaveData } from './sim/save';
import type { Farm, FarmEvent } from './sim/types';
import type { View, Widget } from './ui/app';
import { chores, type Chore } from './ui/chores';
import { estateView } from './ui/estate';
import { farmView } from './ui/farmView';
import { Fx } from './ui/fx';
import { marketView } from './ui/market';
import { nextCard } from './ui/nextStep';
import {
  challengesView,
  confirmView,
  helpView,
  overView,
  reportView,
  titleView,
} from './ui/pages';
import { seedsView, soilView } from './ui/pickers';
import { Session, runScoreFor } from './ui/session';
import { commandsFor, strokeFor, type Stroke } from './ui/stroke';
import { tallEnded, tallView } from './ui/tall';
import { townView } from './ui/townView';
import { drawLesson, lessonFor, type Lesson } from './ui/tutorial';
import { button } from './ui/widgets';

type Dir = 'up' | 'down' | 'left' | 'right';

const ARROWS: ReadonlyArray<readonly [Dir, string, string]> = [
  ['up', 'ArrowUp', 'KeyW'],
  ['down', 'ArrowDown', 'KeyS'],
  ['left', 'ArrowLeft', 'KeyA'],
  ['right', 'ArrowRight', 'KeyD'],
];

const KEYS = [
  ...ARROWS.flatMap(([, a, b]) => [a, b]),
  'Space',
  'Enter',
  'KeyX',
  'Backspace',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'KeyQ',
  'KeyE',
  'KeyM',
  'KeyT',
  'KeyF',
  'KeyB',
  'KeyG',
  'KeyN',
  'KeyZ',
  'KeyO',
  'KeyH',
  'KeyR',
];

const TOOLS = ['hand', 'seed', 'water', 'soil'] as const;
const FARM_SCREENS = new Set(['farm', 'seeds', 'soil', 'market', 'town', 'estate', 'report']);
/** The middle of the coin beside the money on each shape of market page. */
const MARKET_PURSE = { tall: { x: 528, y: 66 }, desk: { x: 216, y: 55 } };
const NIGHT_SECONDS = 0.85;
const FAST_NIGHT_SECONDS = 0.45;
const FAST_GAP = 0.3;

interface Drag {
  stroke: Stroke;
  visited: Set<number>;
  warned: boolean;
}

const specOf = (farm: Farm): SceneSpec => ({
  season: seasonOf(farm.day),
  // The village grows as the years go by.
  year: farm.challenge ? 1 : Math.min(3, yearOf(farm.day)),
  land: farm.land,
  house: farm.upgrades.house,
  coop: farm.upgrades.coop,
  byre: farm.upgrades.byre,
  well: farm.upgrades.well,
  barrel: farm.upgrades.barrel,
  mill: farm.upgrades.mill,
  kitchen: farm.upgrades.kitchen,
  dairy: farm.upgrades.dairy,
  press: farm.upgrades.press,
  loom: farm.upgrades.loom,
  bridge: farm.goals.bridge?.done === true,
  bakery: farm.goals.bakery?.done === true,
  school: farm.goals.school?.done === true,
  windmill: farm.goals.windmill?.done === true,
  lanterns: farm.goals.lanterns?.done === true,
  fair: farm.goals.fair?.done === true,
  granary: farm.goals.granary?.done === true,
  clinic: farm.goals.clinic?.done === true,
  banquet: farm.goals.banquet?.done === true,
});

export class SimFarmGame extends BaseGame {
  manifest: GameManifest = {
    id: 'sim-farm',
    title: 'Sim Farm',
    thumbnail: '/games/sim-farm/sim-farm-thumb.jpg',
    inputSchema: ['keyboard', 'touch'],
    assetBudgetKB: 250,
    tier: 4,
    description:
      'Tend a painted valley farm through three years: rotate crops, read the sky, work the market and wake the town.',
  };

  protected renderBaseHud = false;

  private session!: Session;
  private fx!: Fx;
  private audio!: FarmAudio;
  private readonly tracker = new PressTracker();
  private view: View = { widgets: [] };
  private drag: Drag | null = null;
  /** A seed press that has found nothing to sow yet, but may further along. */
  private sweeping = false;
  private held: string | null = null;
  private focus: string | null = null;
  private hover: string | null = null;
  private keyboard = false;
  private primed = false;
  private night: { t: number; length: number; done: boolean; events: FarmEvent[] } | null = null;
  private fastClock = 0;
  private clock = 0;
  private shownMoney = 0;
  private shownFarm: Farm | null = null;
  private shownScreen = '';
  private stormClock = 4;
  private lastPointer = { x: -1, y: -1 };
  /** Where the last press happened, for coins and complaints. */
  private at: [number, number] = [400, 300];
  /** The canvas's pixels per unit, for painting the tall valley 1:1. */
  private backing = 1;
  private scene: { key: string; layer: Layer } | null = null;
  /** The valley and the resting field as one picture, kept until they change. */
  private valley: { key: string; layer: Layer } | null = null;
  private leaving = false;

  protected onInit(): void {
    const save = new GameSave<SaveData>('sim-farm', parseSave);
    this.audio = new FarmAudio(() => this.services?.audio);
    this.fx = new Fx((name, rate) => this.audio.play(name, rate));
    this.session = new Session(
      save,
      new GameSave<SaveData>('sim-farm-spare', parseSave),
      {
        events: events => this.onFarmEvents(events),
        say: (value, tone) => this.fx.say(value, tone),
        sfx: (name, rate) => this.audio.play(name, rate),
        rest: () => {
          this.endGameOutcome = 'completed';
          this.endGameSound = null;
          this.audio.play('season');
          this.finishRun();
        },
        sleep: () => this.beginNight(),
      },
      () => Math.floor(Math.random() * 0x7fffffff)
    );
    this.begin();
  }

  /** Everything that must be clean at the start of a run. */
  private begin(): void {
    this.endGameSound = null;
    this.endGameOutcome = 'completed';
    this.leaving = false;
    this.tracker.reset();
    this.primed = false;
    this.drag = null;
    this.sweeping = false;
    this.held = null;
    this.focus = null;
    this.hover = null;
    this.keyboard = false;
    this.night = null;
    this.fastClock = 0;
    this.clock = 0;
    this.lastPointer = { x: -1, y: -1 };
    this.fx.reset();
    this.shownFarm = null;
    this.countMoney(0);
    this.fit();
    this.rebuild();
    this.refreshScore();
  }

  private onFarmEvents(events: FarmEvent[]): void {
    // News from the night waits for the morning to be visible.
    if (this.night && !this.night.done) this.night.events = events;
    else this.fx.events(events, this.session.farm, this.at);
  }

  private beginNight(): void {
    const { session } = this;
    if (this.night || !session.playing || session.farm.over) return;
    if (session.farm.report) return;
    this.drag = null;
    this.night = {
      t: 0,
      length: session.fast ? FAST_NIGHT_SECONDS : NIGHT_SECONDS,
      done: false,
      events: [],
    };
    this.audio.play('night', session.fast ? 1.4 : 1, session.fast ? 0.5 : 1);
  }

  private stepNight(dt: number): void {
    const night = this.night;
    if (!night) return;
    night.t += dt;
    if (!night.done && night.t >= night.length / 2) {
      const events = this.session.night();
      night.done = true;
      this.fx.events(events, this.session.farm, this.at);
      if (this.session.fast && this.shouldWake(events)) this.session.fast = false;
      this.rebuild();
    }
    if (night.t >= night.length) {
      this.night = null;
      this.fastClock = FAST_GAP;
    }
  }

  /** Fast days stop for anything that wants a decision. */
  private shouldWake(events: FarmEvent[]): boolean {
    const farm = this.session.farm;
    const wants = events.some(
      e =>
        e.t === 'ripe' ||
        e.t === 'die' ||
        e.t === 'season' ||
        (e.t === 'news' && e.tone === 'bad') ||
        (e.t === 'news' && e.text.startsWith('Town wants'))
    );
    if (wants) return true;
    if (chores(farm).some(c => c.id === 'water' || c.id === 'cover')) {
      this.fx.say('The beds need you', 'info');
      return true;
    }
    if (farm.orders.some(o => o.due - farm.day <= 1)) {
      this.fx.say('An order is due', 'info');
      return true;
    }
    return false;
  }

  // ---- Screens ----------------------------------------------------------

  /**
   * Set everything out for the canvas as it is now: 4:3, or tall on an upright
   * phone. A phone can turn at any moment, and the farm stays as it was.
   */
  private fit(): void {
    const app = this.session;
    const stage = stageFor(this.canvas.height, app.farm.land);
    if (app.stage === stage) return;
    const turned = app.stage.h !== stage.h;
    app.stage = stage;
    this.fx.stage = stage;
    if (!turned) return;
    // Whatever was under a finger is somewhere else now.
    this.endDrag();
    this.sweeping = false;
    this.held = null;
    this.hover = null;
    this.primed = false;
    this.fx.leaveScreen();
    this.scene = null;
    this.valley = null;
    this.rebuild();
  }

  private buildView(): View {
    const app = this.session;
    const keepFarming = () => app.keepFarming();
    if (app.stage.tall && app.screen !== 'farm') {
      return tallView(app, { time: this.clock, keepFarming });
    }
    switch (app.screen) {
      case 'title':
        return titleView(app, { time: this.clock });
      case 'confirm':
        return confirmView(app);
      case 'challenges':
        return challengesView(app);
      case 'help':
        return helpView(app);
      case 'seeds':
        return seedsView(app);
      case 'soil':
        return soilView(app);
      case 'market':
        return marketView(app);
      case 'town':
        return townView(app);
      case 'estate':
        return estateView(app);
      case 'report':
        return reportView(app);
      case 'over':
        return overView(app, keepFarming);
      case 'farm': {
        const view = farmView(app, {
          chore: chore => this.doChore(chore),
          pet: () => {
            this.fx.wag = 2.5;
            this.audio.play('tap', 1.6);
          },
          shownMoney: Math.round(this.shownMoney),
        });
        if (this.lesson()) {
          const size = app.stage.tall ? 34 : 22;
          view.widgets.push(
            button('skip', app.stage.skip, { label: 'Skip', size }, () =>
              app.finishLessons()
            )
          );
        } else {
          const next = nextCard(app);
          if (next) view.widgets.push(next);
        }
        return view;
      }
    }
  }

  private rebuild(): void {
    this.view = this.buildView();
    const ids = this.view.widgets;
    if (!this.focus || !ids.some(w => w.id === this.focus)) {
      this.focus = this.view.focus ?? ids.find(w => w.press || w.tile !== undefined)?.id ?? null;
    }
  }

  private lesson(): Lesson | null {
    const app = this.session;
    if (!app.teaching || app.screen !== 'farm') return null;
    return lessonFor(app, app.townSeen);
  }

  // ---- Acting -----------------------------------------------------------

  private widgetAt(x: number, y: number): Widget | null {
    const list = this.view.widgets;
    for (let i = list.length - 1; i >= 0; i--) {
      const w = list[i];
      if (!w.press && w.tile === undefined) continue;
      if (x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h) return w;
    }
    return null;
  }

  private activate(widget: Widget): void {
    this.at = [widget.x + widget.w / 2, widget.y + widget.h / 2];
    const screen = this.session.screen;
    if (!widget.quiet) {
      this.audio.play(widget.id === 'close' ? 'back' : 'tap');
    }
    widget.press?.();
    this.session.flush();
    if (this.session.screen !== screen) this.focus = null;
    this.rebuild();
  }

  private beginDrag(tile: number): void {
    const app = this.session;
    const stroke = strokeFor(app.farm, app, tile);
    if (!stroke) {
      // Seed in hand on a sown bed: the job is further along the drag.
      this.sweeping = app.tool === 'seed';
      return;
    }
    if (stroke === 'pick') {
      const out = app.seed !== null && !canSow(app.farm, tile, app.seed);
      if (out) app.say('That seed is out of season', 'info');
      app.tool = 'seed';
      app.go('seeds');
      this.audio.play('tap');
      this.focus = null;
      this.rebuild();
      return;
    }
    this.drag = { stroke, visited: new Set(), warned: false };
    this.strokeTile(tile);
  }

  /** A drag has reached a bed, perhaps the first one with anything to do. */
  private crossTile(tile: number): void {
    if (this.sweeping) {
      const app = this.session;
      const stroke = strokeFor(app.farm, app, tile);
      // Picking a seed is for a tap; a sweep does not stop to open it.
      if (!stroke || stroke === 'pick') return;
      this.sweeping = false;
      this.held = null;
      this.drag = { stroke, visited: new Set(), warned: false };
    }
    this.strokeTile(tile);
  }

  private strokeTile(tile: number): void {
    const app = this.session;
    const drag = this.drag;
    if (!drag || drag.visited.has(tile)) return;
    drag.visited.add(tile);
    const commands = commandsFor(app.farm, app, drag.stroke, tile);
    for (const command of commands) {
      const result = app.run(command);
      if (result.ok) continue;
      if (!drag.warned) {
        drag.warned = true;
        const widget = this.view.widgets.find(w => w.tile === tile);
        if (widget) {
          const why = result.why === 'Out of energy' ? 'Tired! Sleep' : (result.why ?? 'No');
          this.fx.nope(widget.x + widget.w / 2, widget.y + 8, why);
        }
      }
      break;
    }
    if (commands.length) this.rebuild();
  }

  private endDrag(): void {
    if (!this.drag) return;
    this.drag = null;
    this.fx.strokeDone();
    this.session.flush();
    this.rebuild();
  }

  private doChore(chore: Chore): void {
    const app = this.session;
    let done = 0;
    let why = '';
    for (const command of chore.commands) {
      const result = app.run(command);
      if (result.ok) done++;
      else why ||= result.why ?? '';
    }
    if (done < chore.commands.length && why) {
      this.fx.nope(70, 420, why === 'Out of energy' ? 'Tired! Sleep' : why);
    }
    app.flush();
  }

  private moveFocus(dir: Dir): void {
    const list = this.view.widgets.filter(w => w.press || w.tile !== undefined);
    const from = list.find(w => w.id === this.focus) ?? list[0];
    if (!from) return;
    const fx = from.x + from.w / 2;
    const fy = from.y + from.h / 2;
    const horizontal = dir === 'left' || dir === 'right';
    const sign = dir === 'left' || dir === 'up' ? -1 : 1;
    let best: Widget | null = null;
    let bestCost = Infinity;
    for (const w of list) {
      if (w === from) continue;
      const dx = w.x + w.w / 2 - fx;
      const dy = w.y + w.h / 2 - fy;
      const along = (horizontal ? dx : dy) * sign;
      const across = Math.abs(horizontal ? dy : dx);
      if (along <= 4) continue;
      const cost = along + across * 2.2;
      if (cost < bestCost) {
        best = w;
        bestCost = cost;
      }
    }
    if (best) this.focus = best.id;
  }

  private hotkeys(): void {
    const t = this.tracker;
    const app = this.session;
    if (t.justPressed('KeyX') || t.justPressed('Backspace')) {
      if (app.screen !== 'report' && app.screen !== 'over' && app.screen !== 'title') {
        this.audio.play('back');
        app.back();
        this.focus = null;
        this.rebuild();
      }
      return;
    }
    if (!app.playing || !['farm', 'market', 'town', 'estate', 'seeds', 'soil'].includes(app.screen)) {
      return;
    }
    const press = (id: string): void => {
      const widget = this.view.widgets.find(w => w.id === id);
      if (widget) this.activate(widget);
    };
    const open = (screen: 'market' | 'town' | 'estate'): void => {
      this.audio.play('tap');
      app.go(app.screen === screen ? 'farm' : screen);
      this.focus = null;
      this.rebuild();
    };
    if (t.justPressed('KeyM')) return open('market');
    if (t.justPressed('KeyT')) return open('town');
    if (t.justPressed('KeyF') || t.justPressed('KeyB')) return open('estate');
    if (app.screen !== 'farm') return;
    TOOLS.forEach((tool, i) => {
      if (t.justPressed(`Digit${i + 1}`)) press(`tool-${tool}`);
    });
    const turn = t.justPressed('KeyE') ? 1 : t.justPressed('KeyQ') ? -1 : 0;
    if (turn) {
      const next = TOOLS[(TOOLS.indexOf(app.tool) + turn + TOOLS.length) % TOOLS.length];
      app.tool = next;
      app.lens = next === 'soil' ? 'soil' : app.lens === 'soil' ? 'none' : app.lens;
      this.audio.play('tap');
      this.rebuild();
    }
    if (t.justPressed('KeyG')) press('next');
    if (t.justPressed('KeyN')) press('sleep');
    if (t.justPressed('KeyZ')) press('fast');
    if (t.justPressed('KeyO')) press('lens');
    if (t.justPressed('KeyH')) press('chore-harvest');
    if (t.justPressed('KeyR')) press('chore-water');
  }

  private input(dt: number): void {
    const input = this.services?.input;
    if (!input) return;
    const t = this.tracker;
    t.update(input, KEYS, dt);
    if (!this.primed) {
      // Whatever opened the run is still held; it must not act here.
      this.primed = true;
      t.update(input, KEYS, 0);
      return;
    }
    const p = t.pointerPosition();
    const moved = Math.abs(p.x - this.lastPointer.x) + Math.abs(p.y - this.lastPointer.y) > 0.5;
    const from = this.lastPointer;
    this.lastPointer = p;

    if (this.night) {
      // Only the fast button answers in the dark.
      if (t.pointerJustPressed() && this.widgetAt(p.x, p.y)?.id === 'fast') {
        this.session.fast = false;
      }
      if (t.justPressed('KeyZ')) this.session.fast = false;
      return;
    }

    if (t.pointerJustPressed()) {
      this.keyboard = false;
      this.session.touch = t.isTouch();
      const widget = this.widgetAt(p.x, p.y);
      this.hover = widget?.id ?? null;
      // A press on open ground or scenery may be a sweep coming into the field.
      this.sweeping = this.session.screen === 'farm' && (!widget || widget.spot === true);
      if (widget) {
        if (widget.id !== 'fast') this.session.fast = false;
        this.focus = widget.id;
        this.at = [p.x, p.y];
        if (widget.tile !== undefined) this.beginDrag(widget.tile);
        else this.held = widget.id;
      }
    } else if (moved && !t.isTouch()) {
      this.keyboard = false;
      this.hover = this.widgetAt(p.x, p.y)?.id ?? null;
    }

    // The path since the last frame of this same press, release included. On
    // the first frame there is none: a finger may have lifted anywhere.
    const travelling = t.pointerJustReleased() || (t.pointerDown() && !t.pointerJustPressed());
    if (travelling && moved && (this.drag || this.sweeping)) {
      // Walk the path so a quick sweep does not skip beds.
      const steps = Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 20) || 1;
      for (let i = 1; i <= steps; i++) {
        const x = from.x + ((p.x - from.x) * i) / steps;
        const y = from.y + ((p.y - from.y) * i) / steps;
        const widget = this.widgetAt(x, y);
        if (widget?.tile !== undefined) {
          this.focus = widget.id;
          this.hover = widget.id;
          this.crossTile(widget.tile);
        }
      }
    }

    if (t.pointerJustReleased()) {
      if (this.held) {
        const widget = this.widgetAt(p.x, p.y);
        const id = this.held;
        this.held = null;
        if (widget?.id === id) this.activate(widget);
      }
      this.sweeping = false;
      this.endDrag();
      if (t.isTouch()) this.hover = null;
    }

    for (const [dir, arrow, letter] of ARROWS) {
      if (!t.justPressed(arrow) && !t.justPressed(letter)) continue;
      if (!this.keyboard && this.hover) this.focus = this.hover;
      this.keyboard = true;
      this.moveFocus(dir);
      this.session.fast = false;
      const widget = this.view.widgets.find(w => w.id === this.focus);
      if ((this.drag || this.sweeping) && widget?.tile !== undefined) this.crossTile(widget.tile);
    }

    if (t.justPressed('Space') || t.justPressed('Enter')) {
      this.keyboard = true;
      this.session.fast = false;
      const widget = this.view.widgets.find(w => w.id === this.focus);
      if (widget) {
        this.at = [widget.x + widget.w / 2, widget.y + widget.h / 2];
        if (widget.tile !== undefined) this.beginDrag(widget.tile);
        else this.activate(widget);
      }
    }
    if (t.justReleased('Space') || t.justReleased('Enter')) {
      this.sweeping = false;
      this.endDrag();
    }

    this.hotkeys();
  }

  // ---- Frame ------------------------------------------------------------

  private refreshScore(): void {
    this.score = runScoreFor(this.session.save.unpaid, this.playTime);
    this.extendedGameData = {
      ...this.session.metrics(),
      earnings: copyOwed(this.session.save.owed),
    };
  }

  /** The purse counts up to what is in it; a different farm shows at once. */
  private countMoney(dt: number): void {
    const { farm } = this.session;
    if (farm !== this.shownFarm) {
      this.shownFarm = farm;
      this.shownMoney = farm.money;
    }
    this.shownMoney += (farm.money - this.shownMoney) * Math.min(1, dt * 9);
    if (Math.abs(farm.money - this.shownMoney) < 1) this.shownMoney = farm.money;
  }

  protected onUpdate(dt: number): void {
    const app = this.session;
    this.clock += dt;
    this.fit();
    this.input(dt);
    if (!this.isRunning) return;
    this.stepNight(dt);
    if (app.fast && !this.night && app.screen === 'farm') {
      this.fastClock -= dt;
      if (this.fastClock <= 0) this.beginNight();
    }
    // Buying land moves the beds.
    this.fit();
    if (app.screen === 'farm' && !this.night) this.fx.onFarm();
    this.fx.update(dt);
    this.countMoney(dt);

    const weather = app.farm.sky[0].w;
    if (FARM_SCREENS.has(app.screen) && app.playing) {
      this.audio.ambience(dt, weather, seasonOf(app.farm.day));
    }
    if (weather === 'storm') {
      this.stormClock -= dt;
      if (this.stormClock <= 0) {
        this.stormClock = 5 + (this.clock % 4);
        this.fx.flash = 0.22;
        this.fx.shake.add(0.2);
      }
    }
    const shown = `${app.screen}:${app.tab}`;
    if (shown !== this.shownScreen) {
      this.shownScreen = shown;
      this.fx.leaveScreen();
    }
    if (app.teaching && app.screen === 'town') app.townSeen = true;
    if (app.teaching && app.screen === 'farm' && !lessonFor(app, app.townSeen)) {
      app.finishLessons();
    }
    this.rebuild();
    this.refreshScore();
  }

  private sceneLayer(): Layer {
    const spec = specOf(this.session.farm);
    const { stage } = this.session;
    const key = stage.tall
      ? `${sceneKey(spec)}:${stage.h}:${this.backing}`
      : sceneKey(spec);
    if (this.scene?.key !== key) {
      this.scene = { key, layer: paintScene(spec, stage, this.backing) };
    }
    return this.scene.layer;
  }

  /**
   * The valley with the field at rest on it. Painting forty beds every frame
   * is the costly part of a farm, and they seldom change.
   */
  private stillValley(look: FieldLook): Layer {
    const { farm, stage } = this.session;
    const { highContrast } = getPlayerSettings();
    const scene = this.sceneLayer();
    const key = `${this.scene!.key}:${stage.h}:${this.backing}:${highContrast}:${stillKey(farm, look)}`;
    if (this.valley?.key === key) return this.valley.layer;
    const wide = Math.ceil(800 * this.backing);
    const high = Math.ceil(stage.h * this.backing);
    let layer = this.valley?.layer;
    if (!layer || layer.canvas.width !== wide || layer.canvas.height !== high) {
      layer = makeLayer(800, stage.h, this.backing, true);
    }
    blit(layer.ctx, scene, 0, 0);
    // High contrast: the valley steps back behind beds, stock and cards.
    dimScenery(layer.ctx, 0, 0, 800, stage.h, 0.35);
    drawField(layer.ctx, farm, look, stage, 'still');
    this.valley = { key, layer };
    return layer;
  }

  private paintValley(ctx: CanvasRenderingContext2D): void {
    const app = this.session;
    const farm = app.farm;
    const { stage } = app;
    const look: FieldLook = {
      lens: app.lens,
      seed: app.screen === 'farm' && app.tool === 'seed' ? app.seed : null,
      time: this.clock,
      pop: this.fx.pop,
    };
    ctx.save();
    this.fx.shake.apply(ctx);
    blit(ctx, this.stillValley(look), 0, 0);
    drawField(ctx, farm, look, stage, 'live');
    drawLife(
      ctx,
      farm,
      { time: this.clock, wag: this.fx.wag },
      {
        house: farm.upgrades.house,
        bakery: farm.goals.bakery?.done === true,
        kitchen: farm.upgrades.kitchen > 0,
        windmill: farm.goals.windmill?.done === true,
      },
      stage
    );
    drawWeather(
      ctx,
      farm.sky[0].w,
      seasonOf(farm.day),
      this.clock,
      { flash: this.fx.flash },
      stage.barY
    );
    ctx.restore();
  }

  private paintWidgets(ctx: CanvasRenderingContext2D, view: View): void {
    for (const w of view.widgets) {
      // The lesson draws its own button, on top of its bubble.
      if (w.id === 'skip') continue;
      w.draw?.(ctx, {
        focus: this.focus === w.id,
        held: this.held === w.id,
        time: this.clock,
      });
    }
  }

  private paintCursor(ctx: CanvasRenderingContext2D): void {
    const id = this.keyboard ? this.focus : this.hover;
    const widget = this.view.widgets.find(w => w.id === id);
    if (!widget) return;
    if (this.keyboard) {
      const ring = widget.ring ?? widget;
      focusRing(ctx, ring.x, ring.y, ring.w, ring.h, this.clock);
    } else if (widget.tile !== undefined || widget.spot) {
      ctx.strokeStyle = 'rgba(255,246,200,0.95)';
      ctx.lineWidth = 3;
      ctx.strokeRect(widget.x + 2, widget.y + 2, widget.w - 4, widget.h - 4);
      markBox(ctx, 'player', widget.x, widget.y, widget.w, widget.h, 1, 3);
    }
  }

  private paintInfo(ctx: CanvasRenderingContext2D, y: number): void {
    const id = this.keyboard ? this.focus : this.hover;
    const widget = this.view.widgets.find(w => w.id === id);
    const value = widget?.info?.();
    if (!value) return;
    const { tall } = this.session.stage;
    const size = tall ? 30 : 21;
    const h = tall ? 54 : 38;
    const w = Math.min(tall ? 776 : 560, textWidth(ctx, value, size, 700) + 40);
    card(ctx, 400 - w / 2, y, Math.round(w / 8) * 8, h, 'slip');
    text(ctx, value, 400, y + h / 2, { size, align: 'center', max: w - 20 });
  }

  protected onRender(ctx: CanvasRenderingContext2D): void {
    this.backing = backingScale(ctx);
    this.fit();
    const app = this.session;
    const view = this.view;
    const { stage } = app;
    const onFarm = app.screen === 'farm';
    // A tall screen's pages cover everything but the title's farm.
    const covered =
      stage.tall && !onFarm && app.screen !== 'title' && app.screen !== 'confirm';
    if (!covered) this.paintValley(ctx);
    if (!covered && !onFarm && app.playing && FARM_SCREENS.has(app.screen)) {
      farmView(app, {
        chore: () => {},
        pet: () => {},
        shownMoney: Math.round(this.shownMoney),
      }).paint?.(ctx, this.clock);
    }
    const night = this.night;
    if (night) drawNight(ctx, night.t / night.length, stage.barY);
    view.paint?.(ctx, this.clock);
    this.paintWidgets(ctx, view);

    const lesson = this.lesson();
    if (onFarm) {
      this.paintCursor(ctx);
      if (lesson && !night) {
        drawLesson(
          ctx,
          lesson,
          getPlayerSettings().reducedMotion ? 0 : this.clock,
          stage
        );
        const skip = view.widgets.find(w => w.id === 'skip');
        skip?.draw?.(ctx, { focus: false, held: this.held === 'skip', time: this.clock });
        if (this.keyboard && this.focus === 'skip') this.paintCursor(ctx);
      }
      if (!night) {
        // News sits under the lesson or the farm card, whichever is up.
        const card = view.widgets.some(w => w.id === 'next');
        const under = stage.tall
          ? lesson
            ? stage.lesson.y + stage.lesson.h + 14
            : stage.newsY
          : lesson
            ? 174
            : card
              ? stage.newsY + 7
              : 68;
        if (this.fx.toast) this.fx.drawToast(ctx, under);
        else if (!lesson) this.paintInfo(ctx, under);
      }
    } else {
      this.paintCursor(ctx);
      // A tall page's heading is at the top: news goes just above its foot.
      this.fx.drawToast(ctx, stage.tall ? stage.h - 236 : 4);
    }
    // The market shows its own purse, so a sale's coins fly there.
    this.fx.purse =
      app.screen !== 'market' ? null : stage.tall ? MARKET_PURSE.tall : MARKET_PURSE.desk;
    this.fx.draw(ctx);
  }

  protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
    this.backing = backingScale(ctx);
    this.fit();
    this.paintValley(ctx);
    if (this.session.stage.tall) return tallEnded(ctx, this.session.stage);
    ctx.fillStyle = 'rgba(40,24,48,0.42)';
    ctx.fillRect(0, 0, 800, 600);
    card(ctx, 180, 240, 440, 108, 'paper');
    text(ctx, 'The farm will be waiting', 400, 278, {
      size: 30,
      weight: 800,
      align: 'center',
    });
    text(ctx, 'Saved. See you next season.', 400, 318, {
      size: 20,
      align: 'center',
    });
  }

  protected onPause(): void {
    this.session.fast = false;
    this.endDrag();
    this.held = null;
    this.session.flush();
  }

  protected onResume(): void {
    this.tracker.reset();
    this.primed = false;
  }

  protected onRestart(): void {
    this.session.reset();
    this.begin();
  }

  finishRun(): void {
    this.refreshScore();
    super.finishRun();
  }

  protected onGameEnd(finalScore: GameScore): void {
    // Leaving without ending the run pays nothing and keeps it for next time.
    if (!this.leaving) this.session.settle(finalScore.score);
    else this.session.flush();
  }

  destroy(): void {
    if (this.isRunning) {
      this.leaving = true;
      this.score = 0;
    }
    super.destroy();
  }

  protected onDestroy(): void {
    this.scene = null;
    clearCardCache();
  }
}

/** How many real pixels the canvas gives each unit (2 at most). */
function backingScale(ctx: CanvasRenderingContext2D): number {
  try {
    const a = CanvasRenderingContext2D.prototype.getTransform.call(ctx).a;
    return a > 1 ? Math.min(2, a) : 1;
  } catch {
    return 1;
  }
}
