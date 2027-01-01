// Gamepads and on-screen buttons speak keyboard: they send real key events, so
// every game (including ones with their own listeners) supports them for free.

const held = new Map<string, number>();

const PUNCTUATION: Record<string, string> = {
  Space: ' ',
  NumpadEnter: 'Enter',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
};

/** The `KeyboardEvent.key` a physical key of this `code` sends, unshifted. */
export const keyFor = (code: string): string =>
  PUNCTUATION[code] ??
  code
    .replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1')
    .replace(/^(Key|Digit|Numpad)(?=.$)/, '')
    .replace(/^[A-Z]$/, c => c.toLowerCase());

/** Send one synthetic key event, as a gamepad or on-screen button does. */
export const sendKey = (type: 'keydown' | 'keyup', code: string): void => {
  document.dispatchEvent(
    new KeyboardEvent(type, {
      code,
      key: keyFor(code),
      bubbles: true,
      cancelable: true,
    })
  );
};

export function pressKey(code: string): void {
  const count = held.get(code) ?? 0;
  held.set(code, count + 1);
  if (count === 0) sendKey('keydown', code);
}

export function releaseKey(code: string): void {
  const count = held.get(code);
  if (!count) return;
  if (count > 1) {
    held.set(code, count - 1);
    return;
  }
  held.delete(code);
  sendKey('keyup', code);
}

export function releaseAllKeys(): void {
  for (const code of [...held.keys()]) {
    held.delete(code);
    sendKey('keyup', code);
  }
}

/**
 * Standard-mapping defaults. A game's definition can override any button.
 * Start (9) is left out: the run shell uses it to start and pause.
 */
export const DEFAULT_GAMEPAD: Record<number, string> = {
  0: 'Space',
  1: 'KeyX',
  2: 'KeyZ',
  3: 'KeyC',
  4: 'KeyQ',
  5: 'KeyE',
  8: 'Tab',
  12: 'ArrowUp',
  13: 'ArrowDown',
  14: 'ArrowLeft',
  15: 'ArrowRight',
};
const DEAD_ZONE = 0.4;

export class GamepadKeys {
  private down = new Set<string>();
  /** Keys already held when polling began; ignored until let go. */
  private stale: Set<string> | null = null;

  constructor(private readonly map: Record<number, string> = DEFAULT_GAMEPAD) {}

  poll(): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const next = new Set<string>();
    for (const pad of navigator.getGamepads()) {
      if (!pad?.connected) continue;
      pad.buttons.forEach((button, i) => {
        if (button.pressed && this.map[i]) next.add(this.map[i]);
      });
      const [x = 0, y = 0] = pad.axes;
      if (x < -DEAD_ZONE) next.add('ArrowLeft');
      if (x > DEAD_ZONE) next.add('ArrowRight');
      if (y < -DEAD_ZONE) next.add('ArrowUp');
      if (y > DEAD_ZONE) next.add('ArrowDown');
    }
    // The button that started or resumed the run must not also act in it.
    this.stale ??= new Set(next);
    for (const code of this.stale) {
      if (!next.delete(code)) this.stale.delete(code);
    }
    for (const code of next) if (!this.down.has(code)) pressKey(code);
    for (const code of this.down) if (!next.has(code)) releaseKey(code);
    this.down = next;
  }

  release(): void {
    for (const code of this.down) releaseKey(code);
    this.down.clear();
  }
}
