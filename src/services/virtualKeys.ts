// Gamepads and on-screen buttons speak keyboard: they send real key events, so
// every game (including ones with their own listeners) supports them for free.

const held = new Map<string, number>();

const keyFor = (code: string): string =>
  code === 'Space'
    ? ' '
    : code.replace(/^(Key|Digit)/, '').replace(/^[A-Z]$/, c => c.toLowerCase());

const send = (type: 'keydown' | 'keyup', code: string) =>
  document.dispatchEvent(
    new KeyboardEvent(type, {
      code,
      key: keyFor(code),
      bubbles: true,
      cancelable: true,
    })
  );

export function pressKey(code: string): void {
  const count = held.get(code) ?? 0;
  held.set(code, count + 1);
  if (count === 0) send('keydown', code);
}

export function releaseKey(code: string): void {
  const count = held.get(code);
  if (!count) return;
  if (count > 1) {
    held.set(code, count - 1);
    return;
  }
  held.delete(code);
  send('keyup', code);
}

export function releaseAllKeys(): void {
  for (const code of [...held.keys()]) {
    held.delete(code);
    send('keyup', code);
  }
}

/** Standard-mapping defaults. A game's definition can override any button. */
export const DEFAULT_GAMEPAD: Record<number, string> = {
  0: 'Space',
  1: 'KeyX',
  2: 'KeyZ',
  3: 'KeyC',
  4: 'KeyQ',
  5: 'KeyE',
  8: 'Tab',
  9: 'Enter',
  12: 'ArrowUp',
  13: 'ArrowDown',
  14: 'ArrowLeft',
  15: 'ArrowRight',
};
const DEAD_ZONE = 0.4;

export class GamepadKeys {
  private down = new Set<string>();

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
    for (const code of next) if (!this.down.has(code)) pressKey(code);
    for (const code of this.down) if (!next.has(code)) releaseKey(code);
    this.down = next;
  }

  release(): void {
    for (const code of this.down) releaseKey(code);
    this.down.clear();
  }
}
