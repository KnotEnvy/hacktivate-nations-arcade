// Every menu and control is a list of boxes, so keys, mouse and touch share
// one path.

export interface Button {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  disabled?: boolean;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

export const buttonAt = (buttons: readonly Button[], x: number, y: number): Button | undefined =>
  buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

/** The nearest button that way, or the current one if there is none. */
export function navigate(buttons: readonly Button[], focus: string, direction: Direction): string {
  const from = buttons.find(b => b.id === focus) ?? buttons[0];
  if (!from) return focus;
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  let best: Button | undefined;
  let cost = Infinity;
  for (const b of buttons) {
    if (b === from) continue;
    const dx = b.x + b.w / 2 - (from.x + from.w / 2);
    const dy = b.y + b.h / 2 - (from.y + from.h / 2);
    const along = (horizontal ? dx : dy) * sign;
    if (along <= 4) continue;
    // Buttons in the same row or column come before anything off to one side.
    const inLine = horizontal ? b.y < from.y + from.h && from.y < b.y + b.h : b.x < from.x + from.w && from.x < b.x + b.w;
    const c = along + Math.abs(horizontal ? dy : dx) * 2.2 + (inLine ? 0 : 1000);
    if (c < cost) {
      cost = c;
      best = b;
    }
  }
  return best?.id ?? from.id;
}
