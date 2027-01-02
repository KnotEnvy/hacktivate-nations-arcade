// A computer match played quietly behind the menus.

import {
  DEFAULT_ASSISTS,
  DIFFICULTIES,
  tacticsForStyle,
} from '../../content/rules';
import { TEAMS } from '../../content/teams';
import type { Ctx } from '../../render/kit';
import { Scene } from '../../render/scene';
import { restingView } from '../../render/view';
import { createMatch, stepMatch } from '../../sim/match';
import type { Match } from '../../sim/types';

export class Backdrop {
  private match!: Match;
  private scene!: Scene;
  private games = 0;

  constructor(private readonly seed: () => number) {
    this.restart();
  }

  private restart(): void {
    const home = TEAMS[this.games % TEAMS.length];
    const away = TEAMS[(this.games + 3) % TEAMS.length];
    this.games++;
    this.match = createMatch({
      home,
      away,
      difficulty: DIFFICULTIES.pro,
      assists: DEFAULT_ASSISTS,
      periodSeconds: 60,
      suddenDeath: false,
      tactics: [tacticsForStyle(home.style), tacticsForStyle(away.style)],
      training: null,
      human: false,
      seed: this.seed(),
    });
    this.match.faceoff.in = 0.2;
    for (const s of this.match.skaters) {
      const dir = s.side === 0 ? 1 : -1;
      s.x = 370 - dir * (s.slot === 0 ? 22 : 44);
      s.y = 212 + (s.slot === 0 ? 0 : s.slot === 1 ? 88 : -88);
    }
    this.scene = new Scene(home, away);
    // Skip ahead so the menu opens on play already in motion.
    for (let i = 0; i < 200; i++) this.tick(1 / 60);
  }

  private tick(dt: number): void {
    stepMatch(this.match, dt, null);
    for (const e of this.match.events) this.scene.react(e, this.match);
    this.match.events.length = 0;
    this.scene.update(dt, this.match, { zoom: 1 });
  }

  update(dt: number): void {
    this.tick(dt);
    if (this.match.phase === 'over') this.restart();
  }

  /** `dim` is how far the rink falls back behind the menu. */
  draw(ctx: Ctx, dim: number, height = 600): void {
    this.scene.draw(ctx, this.match, {
      marker: false,
      view: height > 600 ? restingView(height) : undefined,
    });
    ctx.fillStyle = `rgba(5, 10, 22, ${dim})`;
    ctx.fillRect(0, 0, 800, height);
  }
}
