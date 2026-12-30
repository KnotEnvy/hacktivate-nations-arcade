// High contrast in the dark: the hero, monsters, their wind-ups and the loot
// are outlined again over the darkness, but only where a light already reaches
// them, so nothing the torch hides is given away. View only.

import { mark } from '@/games/shared/fx/comfort';
import { Boss } from '../entities/Boss';
import { Chest } from '../entities/Chest';
import { Enemy } from '../entities/Enemy';
import { Hazard } from '../entities/Hazard';
import { Hireling } from '../entities/Hireling';
import { Pickup } from '../entities/Pickup';
import { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { lightLeft, LightSource } from '../systems/Lighting';
import { enemyFeet, enemyHead, warn } from './cast';
import { bossFigure } from './figures/bosses';
import { MOBS } from './figures';

/** The most dark that may still lie over something for it to be outlined. */
const SEEN = 0.65;
/** World px, so the line grows with the closer upright camera. */
const LINE = 1.5;

export interface ContrastView {
  time: number;
  player: Player;
  hireling: Hireling | null;
  enemies: ReadonlyArray<Enemy>;
  boss: Boss | null;
  projectiles: ReadonlyArray<Projectile>;
  hazards: ReadonlyArray<Hazard>;
  chests: ReadonlyArray<Chest>;
  pickups: ReadonlyArray<Pickup>;
}

/** Draws in world space, given the lights the dark was just cut with. */
export function renderContrastMarks(
  ctx: CanvasRenderingContext2D,
  view: ContrastView,
  lights: readonly LightSource[],
  dark: number,
): void {
  const seen = (at: { x: number; y: number }): boolean =>
    lightLeft(lights, dark, at.x, at.y) <= SEEN;
  const loot = (x: number, y: number, r: number): void => mark(ctx, 'pickup', x, y, r, r, LINE);

  for (const hazard of view.hazards) {
    if (hazard.disarmed || hazard.phase === 'down' || !seen(hazard)) continue;
    mark(ctx, 'danger', hazard.x, hazard.y, 13, 13, LINE);
  }
  for (const chest of view.chests) {
    if (!chest.opened && seen(chest)) loot(chest.x, chest.y, chest.radius + 3);
  }
  for (const pickup of view.pickups) {
    if (pickup.alive && seen(pickup)) loot(pickup.x, pickup.y, pickup.radius + 4);
  }
  for (const enemy of view.enemies) {
    if (!enemy.alive || !seen(enemy)) continue;
    // A mimic still asleep is marked as the chest it pretends to be.
    if (enemy.dormant) {
      loot(enemy.x, enemy.y, enemy.radius + 5);
      continue;
    }
    const tall = MOBS[enemy.config.id].h * (enemy.elite ? 1.2 : 1);
    const feet = enemyFeet(enemy);
    mark(ctx, 'danger', enemy.x, feet - tall * 0.42, enemy.radius + 4, tall * 0.48, LINE);
    if (enemy.windup > 0) warn(ctx, enemy.x, enemyHead(enemy) - 8, view.time);
  }
  const boss = view.boss;
  if (boss?.alive && seen(boss)) {
    const tall = bossFigure(boss.kit, boss.enraged).h;
    const feet = boss.y + boss.radius;
    mark(ctx, 'danger', boss.x, feet - tall * 0.42, boss.radius + 10, tall * 0.5, LINE * 1.5);
    if (boss.phase === 'telegraph') warn(ctx, boss.x, feet - 104, view.time);
  }
  for (const shot of view.projectiles) {
    if (shot.alive && shot.kind === 'bolt' && seen(shot)) mark(ctx, 'danger', shot.x, shot.y, 8, 8, LINE);
  }

  const sword = view.hireling;
  if (sword?.alive) mark(ctx, 'player', sword.x, sword.y + sword.radius - 1, sword.radius + 3, (sword.radius + 3) * 0.45, LINE);
  const hero = view.player;
  const reach = hero.size / 2 + 6;
  mark(ctx, 'player', hero.x, hero.y + hero.size / 2 - 1, reach, reach * 0.45, LINE);
}
