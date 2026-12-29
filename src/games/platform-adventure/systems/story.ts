// What is being said, what waits to be said, and what has been heard.
import { TILE_SIZE } from '../data/TileTypes';
import { getTileAt, type LevelDefinition } from '../levels/LevelData';
import type { StoryEvent, StoryTrigger } from '../levels/StoryData';

const CHARS_PER_SECOND = 55;
/** A press sooner than this after a line appears is treated as leftover mashing. */
const GUARD_SECONDS = 0.25;

export interface Anchor {
    event: StoryEvent;
    x: number;
    y: number;
    radius: number;
}

/** The places in a level that start a line when Kael comes near. */
export function anchorsFor(definition: LevelDefinition, events: StoryEvent[]): Anchor[] {
    const anchors: Anchor[] = [];
    for (const event of events) {
        const trigger = event.trigger;
        if (trigger.type === 'position') {
            anchors.push({ event, ...centre(trigger.x, trigger.y), radius: (trigger.radius ?? 1.5) * TILE_SIZE });
        } else if (trigger.type === 'tile_proximity') {
            // Row by row, so "index" means the same tile every time.
            let index = trigger.index ?? 0;
            for (let y = 0; y < definition.height; y++) {
                for (let x = 0; x < definition.width; x++) {
                    if (getTileAt(definition, x, y) !== trigger.tileType) continue;
                    if (index-- === 0) {
                        anchors.push({ event, ...centre(x, y), radius: (trigger.radius ?? 1.5) * TILE_SIZE });
                    }
                }
            }
        }
    }
    return anchors;
}

const centre = (tx: number, ty: number): { x: number; y: number } =>
    ({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE });

export class StoryDirector {
    active: StoryEvent | null = null;
    private readonly queue: StoryEvent[] = [];
    private age = 0;
    private shown = 0;

    constructor(
        private readonly events: StoryEvent[],
        /** Lines already heard; shared across retries of a level. */
        readonly seen: Set<string> = new Set(),
    ) {}

    /** Queue every unheard line whose trigger matches, in the order written. */
    play(match: (trigger: StoryTrigger, event: StoryEvent) => boolean): boolean {
        const found = this.events.filter(e => !this.seen.has(e.id) && match(e.trigger, e));
        for (const event of found) this.say(event);
        return found.length > 0;
    }

    /** Queue a line, heard before or not. */
    say(event: StoryEvent): void {
        this.seen.add(event.id);
        this.queue.push(event);
        if (!this.active) this.next();
    }

    get open(): boolean {
        return this.active !== null;
    }

    /** How much of the line is on screen. */
    get characters(): number {
        return Math.floor(this.shown);
    }

    get revealed(): boolean {
        return !this.active || this.shown >= this.active.text.length;
    }

    update(dt: number): void {
        if (!this.active) return;
        this.age += dt;
        this.shown = Math.min(this.active.text.length, this.shown + dt * CHARS_PER_SECOND);
    }

    /** A confirm press: finish the line, or move to the next. */
    advance(): void {
        if (!this.active || this.age < GUARD_SECONDS) return;
        if (!this.revealed) {
            this.shown = this.active.text.length;
            return;
        }
        this.next();
    }

    /** Drop the whole conversation. */
    skip(): void {
        this.queue.length = 0;
        this.active = null;
    }

    private next(): void {
        this.active = this.queue.shift() ?? null;
        this.age = 0;
        this.shown = 0;
    }
}

/** A set scene: lines in order, skippable as a whole. */
export class Cutscene<Line extends { text: string }> {
    index = 0;
    /** Seconds since the current line began. */
    age = 0;
    private shown = 0;

    constructor(private readonly lines: readonly Line[]) {}

    get line(): Line {
        return this.lines[Math.min(this.index, this.lines.length - 1)];
    }

    get characters(): number {
        return Math.floor(this.shown);
    }

    get revealed(): boolean {
        return this.shown >= this.line.text.length;
    }

    update(dt: number): void {
        this.age += dt;
        this.shown = Math.min(this.line.text.length, this.shown + dt * CHARS_PER_SECOND);
    }

    /** A confirm press. True when the last line has been passed. */
    advance(): boolean {
        if (this.age < GUARD_SECONDS) return false;
        if (!this.revealed) {
            this.shown = this.line.text.length;
            return false;
        }
        if (this.index >= this.lines.length - 1) return true;
        this.index++;
        this.age = 0;
        this.shown = 0;
        return false;
    }
}
