// The floor chart and the boss's bar: top corner and top middle on a wide
// screen, both inside the band on an upright phone, off the world.

import { getPlayerSettings } from '@/lib/playerSettings';
import { BiomePalette, mixHex, VIEW } from '../data/constants';
import type { Boss } from '../entities/Boss';
import type { TileMap } from '../dungeon/TileMap';
import type { Minimap } from '../systems/Minimap';
import type { HudRenderer } from './HudRenderer';
import { renderTallBossBar } from './tallHud';
import type { View } from './view';

export function renderChartAndBoss(
  ctx: CanvasRenderingContext2D,
  view: View,
  world: {
    minimap: Minimap;
    hud: HudRenderer;
    map: TileMap;
    biome: BiomePalette;
    player: { x: number; y: number };
    boss: Boss | null;
  },
): void {
  const { minimap, hud, map, biome, player } = world;
  const boss = world.boss?.alive ? world.boss : null;
  minimap.render(
    ctx,
    map,
    VIEW.WIDTH,
    player.x,
    player.y,
    boss ? { x: boss.x, y: boss.y } : null,
    // Void palettes have near-black "walls": chart their rims by flame.
    biome.style === 'void'
      ? { wall: mixHex(biome.flameOuter, '#000000', 0.55), floor: biome.floorA }
      : { wall: mixHex(biome.wallTop, '#ffffff', 0.08), floor: biome.floorB },
    // Upright, the chart sits in the band's right-hand corner.
    view.tall ? { w: 190, h: view.top - 52 } : undefined,
  );
  if (!boss) return;
  const { flashes } = getPlayerSettings();
  const flash = flashes ? boss.flash : 0;
  if (view.tall) {
    renderTallBossBar(ctx, view.top, boss.kit.name, boss.hp, boss.maxHp, boss.enraged, flash);
  } else {
    hud.renderBossBar(ctx, boss.kit.name, boss.hp, boss.maxHp, boss.enraged, flash, flashes ? boss.enrageFlash : 0);
  }
}
