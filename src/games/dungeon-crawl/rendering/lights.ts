// ===== src/games/dungeon-crawl/rendering/lights.ts =====
// Wave K — view assembly for the darkness pass: gathers every LightSource the
// frame offers (player torch, wall torches, glowing monsters, the unlocked
// stairs, merchants, Lastlight's fixtures, the boss). Pure: reads the view
// snapshot it is handed and returns a fresh array. Extracted from the
// orchestrator's onRender — the Wave C "view assembly lives with the views"
// precedent.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BiomePalette, TILE, VIEW } from '../data/constants';
import { Boss } from '../entities/Boss';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Lighting, LightSource, Tint } from '../systems/Lighting';
import { ParticleSystem } from '../systems/ParticleSystem';
import { ContrastView, renderContrastMarks } from './contrast';
import { TOWN_LIGHTS } from './townscape';

/** Sparks drift off the wall torches near the hero. */
export function emitTorchEmbers(
  torches: LightGatherView['torches'],
  player: { x: number; y: number },
  biome: BiomePalette,
  particles: ParticleSystem,
): void {
  for (const torch of torches) {
    const x = torch.tx * TILE + TILE / 2;
    const y = torch.ty * TILE + TILE / 2;
    if (Math.abs(x - player.x) > VIEW.WIDTH / 2 + TILE) continue;
    if (Math.abs(y - player.y) > VIEW.HEIGHT / 2 + TILE) continue;
    if (Math.random() < 0.02) {
      particles.ember(x, y - 6, Math.random() < 0.5 ? biome.flameOuter : biome.flameInner);
    }
  }
}

export interface LightGatherView {
  player: Player;
  torches: ReadonlyArray<{ tx: number; ty: number }>;
  enemies: ReadonlyArray<Enemy>;
  stairsLocked: boolean;
  stairsCenter: { x: number; y: number };
  merchant: { x: number; y: number } | null;
  /** Lastlight's lit fixtures — null outside the town world. */
  townSpots: Record<'smith' | 'alchemist' | 'inn' | 'quests', { x: number; y: number }> | null;
  boss: Boss | null;
}

export function gatherLights(view: LightGatherView): LightSource[] {
  const lights: LightSource[] = [
    {
      x: view.player.x,
      y: view.player.y,
      radius: Lighting.playerTorchRadius(view.player.torchBonus()),
      flicker: 0.6,
      warm: 1.5,
    },
  ];
  for (const torch of view.torches) lights.push(Lighting.wallTorchLight(torch.tx, torch.ty));
  // v3 — fire beetles carry their own glow: glands bright enough to read by.
  // Wave P — and the lantern wisp, whose whole hunting method is being seen.
  for (const enemy of view.enemies) {
    if (!enemy.alive) continue;
    if (enemy.config.id === 'fire-beetle') {
      lights.push({ x: enemy.x, y: enemy.y, radius: 70, flicker: 0.6, warm: 2.2 });
    } else if (enemy.config.id === 'lantern-wisp') {
      lights.push({ x: enemy.x, y: enemy.y, radius: 90, flicker: 0.9, warm: 2.2 });
    } else if (enemy.config.id === 'lantern-sentry') {
      // Wave Q2 — the Brass Marches' watchman IS the lamp. Steadier than the
      // wisp's lure and brighter: the Marches do not sneak up on anyone.
      lights.push({ x: enemy.x, y: enemy.y, radius: 120, flicker: 0.2, warm: 2 });
    }
  }
  if (!view.stairsLocked) {
    lights.push({ x: view.stairsCenter.x, y: view.stairsCenter.y, radius: 80, flicker: 0.4, warm: 2.6 });
  }
  if (view.merchant) {
    lights.push({ x: view.merchant.x, y: view.merchant.y, radius: 110, flicker: 0.5, warm: 2 });
  }
  if (view.townSpots) {
    lights.push({ x: view.townSpots.smith.x, y: view.townSpots.smith.y, radius: 110, flicker: 0.5, warm: 1.8 });
    lights.push({ x: view.townSpots.alchemist.x, y: view.townSpots.alchemist.y, radius: 110, flicker: 0.5, warm: 1.8 });
    lights.push({ x: view.townSpots.inn.x, y: view.townSpots.inn.y, radius: 110, flicker: 0.5, warm: 1.8 });
    lights.push({ x: view.townSpots.quests.x, y: view.townSpots.quests.y, radius: 95, flicker: 0.4, warm: 1.8 });
    lights.push(...TOWN_LIGHTS); // street lamps and lit windows
  }
  if (view.boss?.alive) {
    lights.push({ x: view.boss.x, y: view.boss.y, radius: 130, flicker: 1, warm: 1.6 });
  }
  return lights;
}

/**
 * Wave Q2 valve — the whole darkness pass, not just the gather. This block was
 * always view assembly (the Wave C rule, and the reason gatherLights lives
 * here at all); the orchestrator was still holding the composite half of it.
 * Now it hands over what it knows and this file owns the look end to end.
 *
 * `darkness` is the live palette's override: a plane is lit by what it IS, so
 * it names its own light. Undefined on every dungeon floor, which keeps the
 * floor-derived torchlit dark exactly as it was.
 */
export interface DarknessView extends LightGatherView, ContrastView {
  /** Wave K — transient explosion/spell flashes, appended after the gather. */
  flashLights: readonly LightSource[];
  camX: number;
  camY: number;
  width: number;
  height: number;
  floor: number;
  /** The live palette's override; undefined on every dungeon floor. */
  darkness: number | undefined;
  tint: Tint;
}

export function renderDarkness(
  ctx: CanvasRenderingContext2D,
  lighting: Lighting,
  view: DarknessView,
): void {
  let lights = gatherLights(view);
  const { flashes, reducedMotion, highContrast } = getPlayerSettings();
  if (flashes) lights.push(...view.flashLights);
  // The flames hold still: no edge of the dark breathes or crackles.
  if (!flashes || reducedMotion) lights = lights.map((light) => ({ ...light, flicker: 0 }));
  lighting.render(
    ctx,
    view.width,
    view.height,
    view.camX,
    view.camY,
    view.floor,
    lights,
    view.darkness,
    view.tint,
  );
  if (!highContrast) return;
  // High contrast: outlines over the dark, where the light already reaches.
  ctx.save();
  ctx.translate(-view.camX, -view.camY);
  renderContrastMarks(ctx, view, lights, Lighting.darknessFor(view.floor, view.darkness));
  ctx.restore();
}
