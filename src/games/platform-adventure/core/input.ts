// Turns the platform's level-state input into what the game asks each frame.
import { PressTracker, type InputSource, type PointerLike } from '@/games/shared/input/PressTracker';
import type { PlayerIntent } from '../entities/Player';

const KEYS = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    up: ['ArrowUp', 'KeyW'],
    down: ['ArrowDown', 'KeyS'],
    jump: ['ArrowUp', 'KeyW', 'KeyC'],
    strike: ['KeyZ', 'Space', 'Enter'],
    guard: ['KeyX'],
    stance: ['ShiftLeft', 'ShiftRight'],
    confirm: ['Space', 'Enter', 'KeyZ', 'KeyC'],
    back: ['Escape', 'Backspace'],
} as const;

const ALL_CODES = [...new Set<string>(Object.values(KEYS).flat())];

export interface Controls {
    intent: PlayerIntent;
    confirm: boolean;
    back: boolean;
    /** Menu steps this frame. */
    navX: -1 | 0 | 1;
    navY: -1 | 0 | 1;
    /** Where a click or tap landed this frame. */
    tap: PointerLike | null;
}

export class InputMapper {
    private readonly press = new PressTracker();
    private armed = false;
    private touchDevice: boolean;

    constructor() {
        this.touchDevice = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)')?.matches;
    }

    /** Whether prompts should name on-screen buttons. */
    get touch(): boolean {
        return this.touchDevice;
    }

    /** Ignore whatever is already held: a Start press must not act on the next screen. */
    reset(): void {
        this.press.reset();
        this.armed = false;
    }

    read(source: InputSource, dt: number): Controls {
        const press = this.press;
        press.update(source, ALL_CODES, dt);
        if (press.pointerDown()) this.touchDevice = press.isTouch();

        const live = this.armed;
        this.armed = true;
        const down = (codes: readonly string[]): boolean => codes.some(c => press.isDown(c));
        const hit = (codes: readonly string[]): boolean => live && press.anyJustPressed(codes);
        const axis = (neg: boolean, pos: boolean): -1 | 0 | 1 => (neg === pos ? 0 : neg ? -1 : 1);
        const tap = live && press.pointerJustPressed() ? press.pointerPosition() : null;

        return {
            intent: {
                move: axis(down(KEYS.left), down(KEYS.right)),
                down: down(KEYS.down),
                jumpPressed: hit(KEYS.jump),
                jumpHeld: down(KEYS.jump),
                // A click strikes too; a tap on glass does not, the STRIKE button does.
                strikePressed: hit(KEYS.strike) || (tap !== null && !press.isTouch()),
                guardPressed: hit(KEYS.guard),
                guardHeld: down(KEYS.guard),
                stancePressed: hit(KEYS.stance),
            },
            confirm: hit(KEYS.confirm),
            back: hit(KEYS.back),
            navX: axis(hit(KEYS.left), hit(KEYS.right)),
            navY: axis(hit(KEYS.up), hit(KEYS.down)),
            tap,
        };
    }
}
