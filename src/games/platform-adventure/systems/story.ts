// What is being said, what waits to be said, and what has been heard.
import { TILE_SIZE } from '../data/TileTypes';
import { getTileAt, type LevelDefinition } from '../levels/LevelData';
import { isStoryCard, type StoryEvent, type StoryTrigger } from '../levels/StoryData';

const CHARS_PER_SECOND = 55;
/** A press sooner than this after a line appears is treated as leftover mashing. */
const GUARD_SECONDS = 0.25;
/** Longest page: three rows of type large enough for an upright phone. */
export const PAGE_CHARS = 96;

/** How long a typed-out line stays before it turns by itself. */
export const readingSeconds = (text: string): number => 1.6 + text.length * 0.04;

/** Where a page may end, best first: after a sentence, after a clause, between words. */
const BREAKS = [/[.!?]["']?(?= )/g, /[,;:](?= )| -(?= )/g, /\S(?= )/g];

/** Cuts a long line into pages, keeping sentences whole where they fit. */
export function paginate(text: string, limit = PAGE_CHARS): string[] {
    const pages: string[] = [];
    let rest = text.trim();
    while (rest.length > limit) {
        // Leave something worth a page behind
        const reach = rest.length < limit + 24 ? rest.length - 24 : limit;
        const head = rest.slice(0, reach + 1);
        let cut = 0;
        for (const pattern of BREAKS) {
            for (const found of head.matchAll(pattern)) cut = found.index + found[0].length;
            if (cut >= reach * 0.4) break;
        }
        if (cut === 0) cut = reach;
        pages.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
    }
    if (rest) pages.push(rest);
    return pages;
}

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
    /** Touch screens get their own wording for lines that name keys. */
    touch = false;
    private page = 0;
    private paged: { event: StoryEvent; touch: boolean; pages: string[] } | null = null;
    private readonly queue: StoryEvent[] = [];
    private age = 0;
    private shown = 0;
    /** Seconds the whole page has been on screen. */
    private settled = 0;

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

    /** Queue a line, heard before or not. Story cards go ahead of chamber text. */
    say(event: StoryEvent): void {
        this.seen.add(event.id);
        if (!this.active) {
            this.queue.push(event);
            this.next();
        } else if (!isStoryCard(event)) {
            this.queue.push(event);
        } else if (!isStoryCard(this.active)) {
            // The chamber text steps aside and is heard again afterwards.
            this.queue.unshift(this.active);
            this.active = event;
            this.turn(0);
        } else {
            const chamber = this.queue.findIndex(queued => !isStoryCard(queued));
            this.queue.splice(chamber < 0 ? this.queue.length : chamber, 0, event);
        }
    }

    get open(): boolean {
        return this.active !== null;
    }

    /** The chamber waits: a story card is up. */
    get blocking(): boolean {
        return this.active !== null && isStoryCard(this.active);
    }

    private get pages(): readonly string[] {
        const event = this.active;
        if (!event) return [];
        if (this.paged?.event !== event || this.paged.touch !== this.touch) {
            this.paged = { event, touch: this.touch, pages: paginate((this.touch && event.touchText) || event.text) };
        }
        return this.paged.pages;
    }

    /** The page being read. */
    get text(): string {
        return this.pages[this.page] ?? '';
    }

    /** "2/3" while a line runs over several pages. */
    get position(): string {
        return this.pages.length > 1 ? `${this.page + 1}/${this.pages.length}` : '';
    }

    /** How much of the page is on screen. */
    get characters(): number {
        return Math.floor(this.shown);
    }

    get revealed(): boolean {
        return this.shown >= this.text.length;
    }

    update(dt: number): void {
        if (!this.active) return;
        this.age += dt;
        this.shown = Math.min(this.text.length, this.shown + dt * CHARS_PER_SECOND);
        if (!this.revealed || this.blocking) return;
        this.settled += dt;
        if (this.settled >= readingSeconds(this.text)) this.pass();
    }

    /** A confirm press: finish the page, turn it, or move to the next line. */
    advance(): void {
        if (!this.active || this.age < GUARD_SECONDS) return;
        if (!this.revealed) {
            this.shown = this.text.length;
            return;
        }
        this.pass();
    }

    private pass(): void {
        if (this.page < this.pages.length - 1) this.turn(this.page + 1);
        else this.next();
    }

    /** Drop the whole conversation. */
    skip(): void {
        this.queue.length = 0;
        this.active = null;
    }

    private next(): void {
        this.active = this.queue.shift() ?? null;
        this.turn(0);
    }

    private turn(page: number): void {
        this.page = page;
        this.age = 0;
        this.shown = 0;
        this.settled = 0;
    }
}

/** A set scene: lines in order, turning by themselves, skippable as a whole. */
export class Cutscene<Line extends { text: string }> {
    index = 0;
    /** Seconds since the current line began. */
    age = 0;
    private shown = 0;
    private settled = 0;
    private readonly lines: readonly Line[];

    constructor(lines: readonly Line[]) {
        this.lines = lines.flatMap(line => paginate(line.text).map(text => ({ ...line, text })));
    }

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
        if (this.revealed) this.settled += dt;
    }

    /** The line has been up long enough to have been read. */
    get read(): boolean {
        return this.settled >= readingSeconds(this.line.text);
    }

    /** Turn the line. True when the last line has been passed. */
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
        this.settled = 0;
        return false;
    }
}
