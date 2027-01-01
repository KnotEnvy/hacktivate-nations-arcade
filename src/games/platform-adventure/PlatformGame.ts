// Crystal Caverns: which screen is up, and what moves the run between them.
// Rules live in systems/ and entities/, drawing and sound in rendering/ and audio/.
import { BaseGame } from '@/games/shared/BaseGame';
import { HitStop } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { GameManifest, RunPhase } from '@/lib/types';
import { CavernSound } from './audio/sfx';
import { TIMER, VIEW_H, VIEW_W, ZOOM } from './core/config';
import { InputMapper, type Controls } from './core/input';
import { emptyInventory, type PlayerInventory, type PlayerIntent } from './entities/Player';
import { ALL_LEVELS } from './levels/LevelData';
import {
    DEFEAT_EPILOGUE, GLOBAL_STORY_EVENTS, HOMECOMING, INTRO_SCENES, OWL_APPROACH, SEEKER_CHOICES,
    STORY_BY_LEVEL, type CutsceneLine,
} from './levels/StoryData';
import { Camera } from './rendering/Camera';
import { drawCutscene } from './rendering/cutscenes';
import { Effects } from './rendering/effects';
import { react, type Stage } from './rendering/feedback';
import { captionLow, drawCaption, drawHud, freshHud, updateHud, type HudState } from './rendering/hud';
import { drawTriumph, Scene, STILL } from './rendering/scene';
import {
    backRect, CHAMBER_CARD_SECONDS, choiceRects, DIALOGUE_TALL, dialogueSkip, drawChamberCard, drawChoice, drawDialogue, drawFall, drawLevelSelect,
    drawNameEntry, drawPause, drawRunEnded, drawTally, drawTitle, drawVictory, type VictoryView, fallRects, levelRects, nameRects, NUMERALS,
    pauseRects, titleRects,
} from './rendering/screens';
import { inside, type Choice, type Rect } from './rendering/ui';
import { menuPoint, setViewHeight, view } from './rendering/view';
import { LevelSession, type Checkpoint, type SessionEvent } from './systems/level';
import {
    addToLeaderboard, cavernSave, LEVEL_COUNT, type LeaderboardEntry, type LifetimeStats, type Progress,
} from './systems/persistence';
import { Run, type BreakdownLine } from './systems/run';
import { Cutscene } from './systems/story';

export type Screen =
    | 'title' | 'levels' | 'cutscene' | 'playing' | 'pause'
    | 'tally' | 'triumph' | 'fall' | 'name' | 'victory';

type Track = 'epic_tension' | 'action_intense' | 'epic_heroic';

const GAME_ID = 'platform-adventure';
/** A press sooner than this is not meant for the story that just appeared. */
const STORY_GUARD = 0.3;
const TALLY_STEP = 0.3;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
/** The achievement types this game reports while it is being played. */
const LIVE_STATS = [
    'guards_defeated', 'captain_defeated', 'shadow_defeated', 'blocks_total', 'owl_found', 'gems_collected',
    'all_gems_level', 'flawless_level', 'speedrun_complete', 'time_bonus', 'pacifist_level1', 'score',
];

interface Queued {
    jump: boolean;
    strike: boolean;
    guard: boolean;
    stance: boolean;
}

const nothingQueued = (): Queued => ({ jump: false, strike: false, guard: false, stance: false });

export class PlatformGame extends BaseGame {
    manifest: GameManifest = {
        id: GAME_ID,
        title: 'Crystal Caverns',
        thumbnail: '/games/platform-adventure/platform-adventure-thumb.svg',
        inputSchema: ['keyboard', 'touch'],
        assetBudgetKB: 130,
        tier: 2,
    };

    protected renderBaseHud = false;

    private screen: Screen = 'title';
    /** Seconds on the current screen. */
    private age = 0;
    private clock = 0;
    private selected = 0;

    private readonly input = new InputMapper();
    private readonly sound = new CavernSound(() => this.services);
    private readonly scene = new Scene();
    private readonly effects = new Effects();
    private readonly camera = new Camera(VIEW_W / ZOOM, VIEW_H / ZOOM);
    private readonly hitStop = new HitStop();
    private hud: HudState = freshHud();

    private run = new Run();
    private session: LevelSession | null = null;
    private inventory: PlayerInventory = emptyInventory();
    private stats: LifetimeStats = { totalBlocksEver: 0, totalGemsEver: 0 };
    private progress: Progress = { unlockedLevels: 1, levelBestScores: [], levelBestTimes: [] };
    private board: LeaderboardEntry[] = [];

    /** Lines already heard in this chamber, kept across retries. */
    private heard = new Set<string>();
    /** The last solved ground in this chamber; a death goes back to it. */
    private checkpoint: Checkpoint | null = null;
    /** Where the chamber text was last drawn, so a tap on it turns the page. */
    private captionBox: Rect | null = null;
    private cutscene: Cutscene<CutsceneLine> | null = null;
    private afterCutscene: () => void = () => {};
    private tally: { lines: BreakdownLine[]; counted: number } = { lines: [], counted: 0 };
    private fall = { title: '', reason: '', epilogue: null as string | null, timeUp: false };
    private entry = { letters: ['A', 'A', 'A'], cursor: 0, then: (() => {}) as () => void };
    private reached: number | null = null;
    /** Offered on the title after Play Again, so a retry is one press. */
    private retryOffer: number | null = null;
    private track: Track | null = null;
    private queued = nothingQueued();
    private stepTimer = 0;
    private leftFoot = false;
    /** The crystal Kael is standing by, so it sounds once per visit. */
    private hummed = -1;
    private voiceAt = 0;
    private backdrop: Scene | null = null;
    private lastHurtBy: 'guard' | 'trap' = 'guard';

    protected onInit(): void {
        this.load();
        this.openTitle();
    }

    protected onRestart(): void {
        this.retryOffer = this.reached;
        this.endGameSound = 'game_over';
        this.endGameOutcome = 'died';
        this.extendedGameData = null;
        this.load();
        this.openTitle();
    }

    /**
     * Follow the canvas: an upright phone gives a taller one, and it can turn
     * in the middle of a run. Only what is drawn changes; the run goes on.
     */
    private fitScreen(): void {
        setViewHeight(this.canvas?.height ?? VIEW_H);
        this.camera.setView(VIEW_W / ZOOM, view.h / ZOOM);
    }

    protected onResize(): void {
        this.fitScreen();
    }

    protected onDestroy(): void {
        this.services?.audio?.stopMusic?.(0.4);
    }

    protected onGameEnd(): void {
        this.saveAll();
        this.extendedGameData = this.run.metrics(this.stats);
        this.services?.audio?.stopMusic?.(1);
        this.track = null;
    }

    private load(): void {
        const save = cavernSave.load();
        this.stats = save.stats;
        this.progress = save.progress;
        this.inventory = save.inventory;
        this.board = save.leaderboard;
    }

    private go(screen: Screen): void {
        this.screen = screen;
        this.age = 0;
        this.selected = 0;
    }

    private openTitle(): void {
        this.go('title');
        this.input.reset();
        this.run = new Run();
        this.session = null;
        this.cutscene = null;
        this.effects.clear();
        this.hitStop.reset();
        this.camera.reset();
        this.hud = freshHud();
        this.queued = nothingQueued();
        this.heard = new Set();
        this.track = null;
    }

    private music(track: Track): void {
        if (this.track === track) return;
        this.track = track;
        this.services?.audio?.playMusic?.(track, 1.2);
    }

    // ===== Flow =====

    private newGame(): void {
        this.retryOffer = null;
        this.inventory = emptyInventory();
        this.saveAll();
        this.run = new Run(0);
        this.playScenes(INTRO_SCENES, () => this.startLevel(0));
    }

    private startFrom(level: number): void {
        this.retryOffer = null;
        this.run = new Run(level);
        this.startLevel(level);
    }

    /** `retryCost` is the seconds a retry takes off; null for a first entry. */
    private startLevel(index: number, retryCost: number | null = null): void {
        if (retryCost === null) {
            this.heard = new Set();
            this.checkpoint = null;
            this.run.enterLevel(ALL_LEVELS[index].timeBonus);
        }
        const session = new LevelSession(index, this.run, this.inventory, this.stats, this.heard);
        if (retryCost !== null) {
            if (this.checkpoint) session.restore(this.checkpoint, retryCost);
            else this.run.retryLevel(retryCost);
            this.score = this.run.score;
        }
        this.session = session;
        this.reached = index;
        this.scene.build(session);
        this.hummed = -1;
        this.effects.clear();
        this.hitStop.reset();
        this.hud = freshHud();
        this.queued = nothingQueued();
        this.camera.reset();
        this.camera.setLevelBounds(session.world.pixelWidth, session.world.pixelHeight);
        this.camera.snapTo(session.player);
        // Play starts at once: the chamber's name sits to one side as it does
        this.hud.card = { level: index, left: CHAMBER_CARD_SECONDS };
        this.captionBox = null;
        this.go('playing');
        this.sound.play('uiPick');
        this.music('epic_tension');
        session.begin();
    }

    private playScenes(lines: readonly CutsceneLine[], then: () => void): void {
        this.cutscene = new Cutscene(lines);
        this.afterCutscene = then;
        this.go('cutscene');
    }

    private finishLevel(session: LevelSession): void {
        const { index, world } = session;
        const lines = this.run.breakdown(world.totalGems);
        const total = lines.reduce((sum, line) => sum + line.value, 0);
        this.run.score += total;
        this.score = this.run.score;
        const best = this.progress;
        best.levelBestScores[index] = Math.max(best.levelBestScores[index] ?? 0, total);
        best.levelBestTimes[index] = Math.max(best.levelBestTimes[index] ?? 0, Math.floor(this.run.time));
        best.unlockedLevels = Math.max(best.unlockedLevels, Math.min(LEVEL_COUNT, index + 2));
        this.saveAll();
        this.report();
        this.tally = { lines, counted: 0 };
        this.go('tally');
        this.sound.play('relic');
    }

    private takeOwl(session: LevelSession): void {
        this.score = this.run.score;
        this.endGameOutcome = 'completed';
        this.progress.unlockedLevels = LEVEL_COUNT;
        this.progress.levelBestScores[4] = Math.max(this.progress.levelBestScores[4] ?? 0, this.run.score);
        this.saveAll();
        this.report();
        const owl = session.world.owl;
        if (owl) this.effects.burst(owl.x, owl.y, '#ffd978', 70, 300, 'shard');
        session.player.startItemRaise();
        this.effects.flashScreen('#ffe29a', 0.35, 0.5);
        this.sound.play('owl');
        this.music('epic_heroic');
        this.go('triumph');
    }

    private ascend(): void {
        const wisdom = STORY_BY_LEVEL[4].find(e => e.trigger.type === 'victory');
        const lines: CutsceneLine[] = [...OWL_APPROACH];
        if (wisdom) lines.push({ scene: 'pedestal', speaker: 'owl', name: wisdom.title, text: wisdom.text });
        lines.push(...HOMECOMING);
        this.playScenes(lines, () => this.recordName(() => this.go('victory')));
    }

    private lose(timeUp: boolean): void {
        const boss = this.session?.boss;
        const shadow = boss?.type === 'shadow';
        this.fall = {
            timeUp,
            title: timeUp ? 'THE FLAME GOES DARK' : 'YOU HAVE FALLEN',
            reason: timeUp ? 'Your time ran out'
                : shadow ? 'The Shadow offers you rest'
                : this.lastHurtBy === 'trap' ? 'The caverns’ old traps took you' : 'Cut down by a guardian',
            epilogue: timeUp ? DEFEAT_EPILOGUE : shadow ? GLOBAL_STORY_EVENTS[0].text : null,
        };
        this.track = null;
        this.services?.audio?.stopMusic?.(1.5);
        if (timeUp) this.sound.play('die');
        this.saveAll();
        this.go('fall');
    }

    private retryLevel(): void {
        const index = this.session?.index ?? 0;
        // A spent clock is only given back with the whole chamber
        if (this.fall.timeUp) this.checkpoint = null;
        this.startLevel(index, this.fall.timeUp ? 0 : TIMER.deathPenalty);
    }

    /** Ask for initials if the score earns a place, then carry on. */
    private recordName(then: () => void): void {
        const lowest = this.board[this.board.length - 1]?.score ?? 0;
        if (this.run.score <= 0 || (this.board.length >= 10 && this.run.score <= lowest)) return then();
        this.entry = { letters: ['A', 'A', 'A'], cursor: 0, then };
        this.go('name');
    }

    private conclude(won: boolean): void {
        this.score = this.run.score;
        this.endGameSound = won ? 'success' : 'game_over';
        this.endGameOutcome = won ? 'completed' : 'died';
        this.endGame();
    }

    private saveAll(): void {
        cavernSave.store({
            version: 1,
            stats: this.stats,
            progress: this.progress,
            inventory: this.inventory,
            leaderboard: this.board,
        });
    }

    /** Tell the achievement service what has been done so far, and say so. */
    private report(): void {
        const values: Record<string, number | boolean> = { ...this.run.metrics(this.stats), score: this.run.score };
        for (const type of LIVE_STATS) {
            const value = Number(values[type] ?? 0);
            if (value <= 0) continue;
            const unlocked = this.services?.achievements?.trackGameSpecificStat?.(GAME_ID, type, value);
            const first = unlocked?.[0];
            if (first) this.hud.toast = { text: `Achievement: ${first.title}`, left: 3 };
        }
    }

    // ===== Update =====

    protected runPhase(): RunPhase {
        if (this.screen === 'playing') return 'play';
        const over = ['triumph', 'name', 'victory'].includes(this.screen);
        return over ? 'decided' : 'menu';
    }

    protected onUpdate(dt: number): void {
        this.fitScreen();
        const step = Math.min(dt, 0.05);
        this.age += step;
        this.clock += step;
        const controls = this.input.read(this.services.input, step);
        updateHud(this.hud, step);

        switch (this.screen) {
            case 'title': this.updateTitle(controls); break;
            case 'levels': this.updateLevels(controls); break;
            case 'cutscene': this.updateCutscene(controls, step); break;
            case 'playing': this.updatePlaying(controls, step); break;
            case 'pause': this.updatePause(controls); break;
            case 'tally': this.updateTally(controls); break;
            case 'triumph':
                this.effects.update(step);
                if (this.age > 2) this.ascend();
                break;
            case 'fall': this.updateFall(controls); break;
            case 'name': this.updateName(controls); break;
            case 'victory':
                if (this.age > 1 && (controls.confirm || controls.tap)) this.conclude(true);
                break;
        }
    }

    /** Move through a list of buttons; the chosen index on confirm or tap. */
    private menu(controls: Controls, rects: readonly Rect[]): number | null {
        const count = rects.length;
        if (controls.navY) {
            this.selected = (this.selected + controls.navY + count) % count;
            this.sound.play('uiMove');
        }
        if (controls.tap) {
            // Menus are laid out on 800x600 and drawn larger upright
            const tap = menuPoint(controls.tap);
            const hit = rects.findIndex(r => inside(r, tap));
            if (hit < 0) return null;
            this.selected = hit;
            return hit;
        }
        return controls.confirm ? this.selected : null;
    }

    private titleItems(): Array<Choice & { run: () => void }> {
        const items: Array<Choice & { run: () => void }> = [
            { label: 'New Game', run: () => this.newGame() },
            { label: 'Level Select', run: () => this.go('levels') },
        ];
        const offer = this.retryOffer;
        if (offer !== null) {
            items.unshift({ label: `Retry Chamber ${NUMERALS[offer]}`, detail: ALL_LEVELS[offer].name, run: () => this.startFrom(offer) });
        }
        return items;
    }

    private updateTitle(controls: Controls): void {
        const items = this.titleItems();
        const chosen = this.menu(controls, titleRects(items.length));
        if (chosen === null) return;
        this.sound.play('uiPick');
        items[chosen].run();
    }

    private updateLevels(controls: Controls): void {
        if (controls.back || (controls.tap && inside(backRect(), menuPoint(controls.tap)))) {
            this.sound.play('uiMove');
            this.go('title');
            return;
        }
        const chosen = this.menu(controls, levelRects());
        if (chosen === null) return;
        if (chosen >= this.progress.unlockedLevels) {
            this.sound.play('uiNo');
            return;
        }
        this.startFrom(chosen);
    }

    private updateCutscene(controls: Controls, dt: number): void {
        const scene = this.cutscene;
        if (!scene) return;
        scene.update(dt);
        this.murmur(scene.line.speaker, scene.characters, scene.revealed);
        // One press leaves the story; it turns by itself for whoever stays
        const skipped = this.age >= STORY_GUARD && (controls.confirm || controls.back || controls.tap !== null);
        if (skipped || ((controls.navX > 0 || scene.read) && scene.advance())) {
            this.cutscene = null;
            this.sound.play('uiMove');
            this.afterCutscene();
        }
    }

    /** A soft blip under typed-out speech, pitched by who speaks. */
    private murmur(speaker: string, characters: number, done: boolean): void {
        if (done || characters < this.voiceAt + 4) {
            if (characters < this.voiceAt) this.voiceAt = characters;
            return;
        }
        this.voiceAt = characters;
        if (speaker === 'shadow' || speaker === 'captain') this.sound.play('voiceLow', { volume: 0.6 });
        else if (speaker === 'owl' || speaker === 'spectral') this.sound.play('voiceHigh', { volume: 0.6 });
        else this.sound.play('voiceMid', { volume: 0.5 });
    }

    private stage(): Stage {
        return {
            sound: this.sound,
            effects: this.effects,
            camera: this.camera,
            hud: this.hud,
            hitStop: this.hitStop,
            theme: this.scene.theme,
            music: track => this.music(track),
        };
    }

    private updatePlaying(controls: Controls, dt: number): void {
        const session = this.session;
        if (!session) return;
        this.effects.update(dt);

        if (session.story.blocking) {
            this.queued = nothingQueued();
            this.converse(session, controls, dt);
            return;
        }
        if (session.choiceOpen) {
            this.choose(session, controls);
            return;
        }
        if (controls.back) {
            this.go('pause');
            this.sound.play('uiMove');
            return;
        }

        const tappedText = this.readAlong(session, controls, dt);
        // A click that turns the page is not also a punch
        const intent = tappedText ? { ...controls.intent, strikePressed: false } : controls.intent;
        const events = this.simulate(session, intent, dt);
        react(events, session, this.stage());
        this.score = this.run.score;
        this.follow(events, session, dt);
    }

    /** Chamber text types itself out beside the play. True if a tap turned it. */
    private readAlong(session: LevelSession, controls: Controls, dt: number): boolean {
        const story = session.story;
        if (!story.open) this.captionBox = null;
        // The chamber's name is read first
        if (!story.open || this.hud.card) return false;
        story.touch = this.input.touch;
        story.update(dt);
        const line = story.active;
        if (line) this.murmur(line.speaker, story.characters, story.revealed);
        const tap = controls.tap;
        if (!tap || !this.captionBox || !inside(this.captionBox, tap)) return false;
        story.advance();
        return true;
    }

    /** Advance the chamber; presses made during a hit-stop are held, not lost. */
    private simulate(session: LevelSession, intent: PlayerIntent, dt: number): SessionEvent[] {
        const queued = this.queued;
        queued.jump ||= intent.jumpPressed;
        queued.strike ||= intent.strikePressed;
        queued.guard ||= intent.guardPressed;
        queued.stance ||= intent.stancePressed;
        const step = this.hitStop.filter(dt);
        if (step <= 0) return [];
        this.queued = nothingQueued();
        return session.update(step, {
            ...intent,
            jumpPressed: queued.jump,
            strikePressed: queued.strike,
            guardPressed: queued.guard,
            stancePressed: queued.stance,
        });
    }

    private follow(events: SessionEvent[], session: LevelSession, dt: number): void {
        const player = session.player;
        this.camera.update(dt, player);
        this.scene.update(dt * session.timeScale, session, this.clock);
        this.sound.ambience(dt);
        this.hum(session);
        const view = this.camera.getOffset();
        this.effects.ambience(dt, view.x, view.y, this.scene.theme.crystal);

        this.stepTimer -= dt;
        if (player.state === 'run' && player.isGrounded && this.stepTimer <= 0) {
            this.stepTimer = player.inCombatMode ? 0.36 : 0.26;
            const row = Math.floor((player.feetY + 1) / 48);
            const onStone = session.world.solidityAt(Math.floor(player.centerX / 48), row) === 'solid';
            // Left and right foot, quieter when he creeps with a drawn sword.
            this.leftFoot = !this.leftFoot;
            this.sound.play(onStone ? 'stepStone' : 'stepLedge', { volume: (player.inCombatMode ? 0.4 : 0.52) * (onStone ? 0.8 : 1), rate: this.leftFoot ? 0.95 : 1.06 });
        }
        this.hud.hint = this.hintFor(session);

        for (const event of events) {
            if (event.type === 'trapHit' || event.type === 'graze') this.lastHurtBy = 'trap';
            else if (event.type === 'checkpoint') {
                this.checkpoint = event.checkpoint;
                this.hud.toast = { text: 'Checkpoint', left: 2 };
            }
            else if (event.type === 'combat' && event.event.type === 'hurt') this.lastHurtBy = 'guard';
            else if (event.type === 'collect' && event.item.type.startsWith('item_')) this.saveAll();
            else if (event.type === 'bossDown') this.report();
            else if (event.type === 'exit') this.finishLevel(session);
            else if (event.type === 'owl') this.takeOwl(session);
            else if (event.type === 'died') this.lose(false);
            else if (event.type === 'timeUp') this.lose(true);
        }
    }

    /** One short prompt for the moment, in the words of the device in hand. */
    private hintFor(session: LevelSession): string | null {
        const { player, guards, index } = session;
        const touch = this.input.touch;
        const threatened = guards.some(g => g.isAlive && g.isEngaged && Math.abs(g.x - player.x) < 260 && Math.abs(g.y - player.y) < 60);
        if (threatened) {
            if (player.inventory.hasBlade && !player.inCombatMode) return touch ? 'STANCE: draw your blade' : 'SHIFT: draw your blade';
            if (player.inCombatMode && player.inventory.hasBlade) return touch ? 'STRIKE to cut, hold GUARD to parry' : 'Z: strike    hold X: parry';
            return touch ? 'STRIKE: fight with your fists' : 'Z: fight with your fists';
        }
        // The first chamber teaches by doing
        if (index !== 0 || player.x > 900) return null;
        if (player.x < 330) return touch ? 'Move with the stick' : 'Arrows: move';
        return touch ? 'Push up or JUMP to climb' : 'Up: jump and climb';
    }

    /** Each crystal answers in its own note as Kael comes close. */
    private hum(session: LevelSession): void {
        const { player, world } = session;
        const near = [...world.crystals, ...world.torches].findIndex(c =>
            Math.abs(c.x - player.centerX) < 60 && Math.abs(c.y - player.centerY) < 100);
        if (near >= 0 && near !== this.hummed) this.sound.play('hum', { rate: 0.8 + (near % 6) * 0.12, volume: 0.6 });
        this.hummed = near;
    }

    private converse(session: LevelSession, controls: Controls, dt: number): void {
        const story = session.story;
        story.touch = this.input.touch;
        story.update(dt);
        this.scene.update(dt, session, this.clock);
        this.camera.update(dt, session.player);
        const line = story.active;
        if (!line) return;
        this.murmur(line.speaker, story.characters, story.revealed);
        const skip = dialogueSkip(this.dialogueAtTop(session));
        if (controls.back || (controls.tap && inside(skip, controls.tap))) {
            story.skip();
            this.sound.play('uiMove');
        } else if (controls.confirm || controls.tap) {
            story.advance();
        }
    }

    private dialogueAtTop(session: LevelSession): boolean {
        // The box goes wherever Kael's feet are not
        return (session.player.feetY - this.camera.getOffset().y) * ZOOM > (view.tall ? view.h - DIALOGUE_TALL.h - 20 : 360);
    }

    private choose(session: LevelSession, controls: Controls): void {
        const chosen = this.menu(controls, choiceRects());
        // A beat before it can be answered, so a held strike cannot pick
        if (chosen === null || this.age < 0.4) return;
        const choice = SEEKER_CHOICES[chosen];
        session.choose(choice.id);
        this.selected = 0;
        this.sound.play(choice.id === 'carried' ? 'relic' : 'uiPick');
        if (choice.id === 'carried') this.hud.toast = { text: `The seeker is safe. -${TIMER.carrySeeker} seconds`, left: 3 };
        if (choice.id === 'torch') this.hud.toast = { text: 'The dark closes in', left: 3 };
    }

    private updatePause(controls: Controls): void {
        if (controls.back) {
            this.go('playing');
            return;
        }
        const chosen = this.menu(controls, pauseRects());
        if (chosen === null) return;
        this.sound.play('uiPick');
        if (chosen === 0) this.go('playing');
        else if (chosen === 1) {
            this.checkpoint = null;
            this.startLevel(this.session?.index ?? 0, 0);
        } else {
            this.endingWords = 'quit';
            this.conclude(false);
        }
    }

    private updateTally(controls: Controls): void {
        const { lines } = this.tally;
        const shown = Math.min(lines.length, Math.floor(this.age / TALLY_STEP));
        if (shown > this.tally.counted) {
            this.tally.counted = shown;
            this.sound.play('tally', { rate: 1 + shown * 0.08 });
        }
        if (!(controls.confirm || controls.tap) || this.age < 0.4) return;
        if (shown < lines.length) {
            this.age = lines.length * TALLY_STEP;
            return;
        }
        this.startLevel((this.session?.index ?? 0) + 1);
    }

    private fallItems(): Choice[] {
        return [
            this.fall.timeUp
                ? { label: 'Try the chamber again', detail: 'The clock is restored' }
                : { label: 'Continue', detail: `${this.checkpoint ? 'From the checkpoint' : 'This chamber again'}, ${TIMER.deathPenalty} seconds lost` },
            { label: 'End Run' },
        ];
    }

    private updateFall(controls: Controls): void {
        if (this.age < 0.7) return;
        const chosen = this.menu(controls, fallRects());
        if (chosen === null) return;
        this.sound.play('uiPick');
        if (chosen === 0) this.retryLevel();
        else this.recordName(() => this.conclude(false));
    }

    private updateName(controls: Controls): void {
        const entry = this.entry;
        const rects = nameRects();
        const turn = (slot: number, by: number): void => {
            const at = LETTERS.indexOf(entry.letters[slot]);
            entry.letters[slot] = LETTERS[(at + by + LETTERS.length) % LETTERS.length];
            entry.cursor = slot;
            this.sound.play('uiMove');
        };
        if (controls.navX) entry.cursor = Math.max(0, Math.min(2, entry.cursor + controls.navX));
        if (controls.navY) turn(entry.cursor, -controls.navY);
        let done = controls.confirm && this.age > 0.5;
        const tap = controls.tap && menuPoint(controls.tap);
        if (tap) {
            rects.up.forEach((r, i) => inside(r, tap) && turn(i, 1));
            rects.down.forEach((r, i) => inside(r, tap) && turn(i, -1));
            done = inside(rects.done, tap);
        }
        if (!done) return;
        this.board = addToLeaderboard(this.board, {
            name: entry.letters.join(''),
            score: this.run.score,
            timeRemaining: Math.floor(this.run.time),
            deaths: this.run.deaths,
            date: Date.now(),
        });
        this.saveAll();
        this.sound.play('relic');
        entry.then();
    }

    // ===== Render =====

    /** The clock for decoration: it stands still with Reduce motion on. */
    private get decor(): number {
        return getPlayerSettings().reducedMotion ? STILL : this.clock;
    }

    protected onRender(ctx: CanvasRenderingContext2D): void {
        this.fitScreen();
        const session = this.session;
        const needsWorld = this.screen !== 'title' && this.screen !== 'levels' && this.screen !== 'cutscene';
        if (session && needsWorld) {
            const view = this.camera.getOffset();
            const settings = getPlayerSettings();
            const x = Math.round(view.x * 2) / 2;
            const y = Math.round(view.y * 2) / 2;
            this.scene.draw(ctx, session, this.effects, x, y, this.clock, {
                torchGiven: this.run.seekerChoice === 'torch',
                highContrast: settings.highContrast,
                reducedMotion: settings.reducedMotion,
            });
            ctx.save();
            ctx.scale(ZOOM, ZOOM);
            this.effects.drawPopups(ctx, x, y);
            ctx.restore();
            if (this.screen === 'triumph') drawTriumph(ctx, session, x, y, this.age);
        } else if (this.screen !== 'cutscene') {
            this.drawBackdrop(ctx);
        }
    }

    /** The cavern behind the menus. */
    private drawBackdrop(ctx: CanvasRenderingContext2D): void {
        if (!this.backdrop) {
            this.backdrop = new Scene();
            this.backdrop.buildBackdrop();
        }
        this.backdrop.drawBackdrop(ctx, this.clock, getPlayerSettings().reducedMotion);
    }

    /** The last scene, without the buttons and prompts that no longer work. */
    protected onRenderEnded(ctx: CanvasRenderingContext2D): void {
        this.onRender(ctx);
        const session = this.session;
        if (this.screen === 'victory') drawVictory(ctx, this.victory(''), this.decor, true);
        else if (this.screen === 'fall') {
            drawFall(ctx, { ...this.fall, score: this.run.score, items: [], rects: [], selected: 0 }, this.age);
        } else if (session && view.tall) drawRunEnded(ctx, session.index, this.run.score);
        else if (session) drawHud(ctx, session, { ...this.hud, hint: null }, session.world.totalGems, false);
    }

    private victory(prompt: string): VictoryView {
        const run = this.run;
        return {
            stats: [
                ['Score', run.score.toLocaleString('en-US')],
                ['Time to spare', `${Math.floor(run.time)}s`],
                ['Falls', String(run.deaths)],
                ['Gems', String(run.gems)],
                ['Secrets', String(run.secrets)],
            ],
            board: this.board,
            prompt,
        };
    }

    protected onRenderUI(ctx: CanvasRenderingContext2D): void {
        this.fitScreen();
        const session = this.session;
        const touch = this.input.touch;
        const press = touch ? 'Tap to continue' : 'Space to continue';
        const skipPrompt = touch ? 'Tap to skip the story' : 'Space: skip story    Right arrow: next line';
        switch (this.screen) {
            case 'title': {
                const items = this.titleItems();
                drawTitle(ctx, this.decor, items, titleRects(items.length), this.selected, touch ? 'Tap to choose' : 'Arrows to choose, Enter to begin');
                break;
            }
            case 'levels':
                drawLevelSelect(ctx, this.progress, this.selected, backRect());
                break;
            case 'cutscene': {
                const scene = this.cutscene;
                if (scene) drawCutscene(ctx, scene.line, scene.characters, scene.index === 0 ? scene.age : 1, this.decor, skipPrompt);
                break;
            }
            case 'playing':
            case 'triumph':
                if (session) this.renderPlaying(ctx, session, press);
                break;
            case 'pause':
                if (session) {
                    drawHud(ctx, session, this.hud, session.world.totalGems, false);
                    drawPause(ctx, this.selected, pauseRects(), ALL_LEVELS[session.index].name);
                }
                break;
            case 'tally':
                if (session) {
                    const { lines, counted } = this.tally;
                    drawTally(ctx, session.index, lines, counted, this.run.score, counted >= lines.length, press);
                }
                break;
            case 'fall':
                drawFall(ctx, { ...this.fall, score: this.run.score, items: this.fallItems(), rects: fallRects(), selected: this.selected }, this.age);
                break;
            case 'name':
                drawNameEntry(ctx, this.entry.letters, this.entry.cursor, this.run.score);
                break;
            case 'victory':
                drawVictory(ctx, this.victory(press), this.decor);
                break;
        }
        this.effects.drawFlash(ctx);
    }

    private renderPlaying(ctx: CanvasRenderingContext2D, session: LevelSession, press: string): void {
        const playing = this.screen === 'playing';
        const story = session.story;
        const line = story.active;
        const { card } = this.hud;
        // Words go to whichever end of the screen Kael is not in
        const low = captionLow(this.hud, (session.player.y - this.camera.getOffset().y) * ZOOM);
        const captioned = playing && line !== null && !story.blocking && !session.choiceOpen && !card;
        if (playing) drawHud(ctx, session, this.hud, session.world.totalGems, captioned && !low);
        if (playing && card && !story.blocking) drawChamberCard(ctx, card.level, card.left, low);
        this.captionBox = captioned ? drawCaption(ctx, line, story.text, story.characters, low, this.hud.toast !== null) : null;
        if (line && story.blocking) {
            const atTop = this.dialogueAtTop(session);
            const { text, characters, position } = story;
            const prompt = position ? `${position}  ${press}` : press;
            drawDialogue(ctx, line, text, characters, this.decor, this.scene.theme, atTop, prompt, dialogueSkip(atTop));
        } else if (session.choiceOpen) {
            drawChoice(ctx, SEEKER_CHOICES.map(c => ({ label: c.label, detail: c.cost })), this.selected, this.decor);
        }
    }
}
