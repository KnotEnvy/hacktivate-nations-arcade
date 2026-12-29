// Drives the whole game the way the shell does: keys held down, clicks on the
// buttons a screen is showing, frames stepped one at a time.

import { makeStubServices } from '@/games/shared/gameTestHarness';
import type { Services } from '@/lib/types';
import { IceHockeyGame } from '../IceHockeyGame';
import type { Command, Match } from '../sim/types';
import type { Button } from '../ui/menu';
import { PlayScreen } from '../ui/screens/play';
import type { Bot } from './bot';

const DT = 1 / 60;

interface Inside {
  screen: object;
}

interface WithButtons {
  list?: () => Button[];
  buttons?: Button[];
}

export class Driver {
  readonly game: IceHockeyGame;
  readonly services: Services;
  readonly keys = new Set<string>();
  private mouse = { x: 0, y: 0 };
  private pressed = false;

  constructor(canvas: HTMLCanvasElement, seed = 7) {
    this.services = makeStubServices();
    // Plain functions: a season is far too many calls for mocks to remember.
    const input = this.services.input as unknown as Record<string, unknown>;
    input.isKeyPressed = (code: string) => this.keys.has(code);
    input.isMousePressed = (button = 0) => button === 0 && this.pressed;
    input.getMousePosition = () => this.mouse;
    input.getTouches = () => [];
    const audio = this.services.audio as unknown as Record<string, unknown>;
    for (const key of Object.keys(audio)) audio[key] = () => {};
    this.game = new IceHockeyGame({ seed });
    this.game.init(canvas, this.services);
  }

  get screen(): object {
    return (this.game as unknown as Inside).screen;
  }

  get screenName(): string {
    return this.screen.constructor.name;
  }

  get match(): Match | null {
    const s = this.screen;
    return s instanceof PlayScreen ? s.match : null;
  }

  frames(n: number): void {
    for (let i = 0; i < n; i++) this.game.update(DT);
  }

  buttons(): Button[] {
    const s = this.screen as unknown as WithButtons;
    return s.list?.() ?? s.buttons ?? [];
  }

  click(id: string, held = 1): void {
    const b = this.buttons().find(x => x.id === id);
    if (!b) {
      throw new Error(`No button "${id}" on ${this.screenName}`);
    }
    this.mouse = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    this.frames(1);
    this.pressed = true;
    this.frames(held);
    this.pressed = false;
    this.frames(1);
  }

  private hold(c: Command): void {
    const { keys } = this;
    keys.clear();
    if (c.mx < 0) keys.add('ArrowLeft');
    if (c.mx > 0) keys.add('ArrowRight');
    if (c.my < 0) keys.add('ArrowUp');
    if (c.my > 0) keys.add('ArrowDown');
    if (c.sprint) keys.add('KeyC');
    if (c.shootHeld || c.shootPressed) keys.add('Space');
    if (c.passPressed) keys.add('KeyX');
    if (c.pokePressed) keys.add('KeyZ');
  }

  /** Play the match on screen until its final card. */
  playOut(bot: Bot, limit = 60 * 900): number {
    let frames = 0;
    while (this.screen instanceof PlayScreen && frames < limit) {
      this.hold(bot.play(this.screen.match, DT));
      this.frames(1);
      frames++;
    }
    this.keys.clear();
    this.frames(1);
    return frames;
  }
}
