// ===== src/games/dungeon-crawl/rendering/TileRenderer.ts =====
// All retro drawing: tiles in camera space plus the chunky code-drawn sprites
// for hero, monsters, boss and loot. No assets — everything is fillRect art.

import { BiomePalette, PALETTE, TILE, mixHex } from '../data/constants';
import { ITEMS } from '../data/items';
import { ShopItemPlan } from '../dungeon/DungeonGenerator';
import { Tile, TileMap } from '../dungeon/TileMap';
import { Enemy } from '../entities/Enemy';
import { Boss } from '../entities/Boss';
import { Chest } from '../entities/Chest';
import { Hazard } from '../entities/Hazard';
import { Hireling } from '../entities/Hireling';
import { Pickup } from '../entities/Pickup';
import { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { Urn } from '../entities/Urn';
import { Cast } from './cast';
import { VendorId, VENDORS } from './figures/folk';
import { blink } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { drawCliff, drawCrackedWall, drawDoor, drawFloor, drawStairs, drawWall } from './terrain';

export class TileRenderer {
  private readonly cast = new Cast();
  private floor: TileMap | null = null;

  /** Bolts + daggers (mage mana bolts glow arcane; plain daggers stay steel). */
  drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: readonly Projectile[]): void {
    for (const proj of projectiles) {
      // Wave K — motion trail: two fading chips back along the flight path.
      const speed = Math.hypot(proj.vx, proj.vy) || 1;
      const dirX = proj.vx / speed;
      const dirY = proj.vy / speed;
      ctx.fillStyle =
        proj.kind === 'bolt'
          ? proj.homing > 0 ? '#c99aff' : '#78beff'
          : proj.homing > 0 ? '#9ad8ff' : PALETTE.dagger;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(Math.round(proj.x - dirX * 7) - 2, Math.round(proj.y - dirY * 7) - 2, 4, 4);
      ctx.globalAlpha = 0.15;
      ctx.fillRect(Math.round(proj.x - dirX * 13) - 1, Math.round(proj.y - dirY * 13) - 1, 3, 3);
      ctx.globalAlpha = 1;
      if (proj.kind === 'bolt') {
        ctx.fillStyle = proj.homing > 0 ? '#c99aff' : '#78beff';
        ctx.fillRect(Math.round(proj.x) - 3, Math.round(proj.y) - 3, 6, 6);
        ctx.fillStyle = '#d8ecff';
        ctx.fillRect(Math.round(proj.x) - 1, Math.round(proj.y) - 1, 2, 2);
      } else {
        ctx.fillStyle = proj.homing > 0 ? '#9ad8ff' : PALETTE.dagger;
        ctx.fillRect(Math.round(proj.x) - 2, Math.round(proj.y) - 2, 4, 4);
        if (proj.homing > 0) {
          ctx.fillStyle = '#e8f6ff';
          ctx.fillRect(Math.round(proj.x) - 1, Math.round(proj.y) - 1, 2, 2);
        }
      }
    }
  }

  /** Draw the visible tile window. ctx is already camera-translated. */
  renderTiles(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    stairsLocked: boolean,
    biome: BiomePalette,
  ): void {
    const x0 = Math.max(0, Math.floor(camX / TILE));
    const y0 = Math.max(0, Math.floor(camY / TILE));
    const x1 = Math.min(map.cols - 1, Math.floor((camX + viewW) / TILE) + 1);
    const y1 = Math.min(map.rows - 1, Math.floor((camY + viewH) / TILE) + 1);

    const drift = getPlayerSettings().reducedMotion ? 0 : time; // the planes hold still
    // The floor's flame lights the cast; a new floor starts them afresh.
    if (map !== this.floor) {
      this.floor = map;
      this.cast.reset();
    }
    this.cast.rim = biome.flameOuter;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const tile = map.get(tx, ty);
        const px = tx * TILE;
        const py = ty * TILE;
        if (tile === Tile.Void) {
          // THE FINALE — the out-of-bounds used to be SKIPPED outright, which
          // left pure-black rectangles that read as unrendered holes rather
          // than as anything at all (rubric R2.4). It is not one thing in both
          // worlds: on a plane it genuinely IS the edge of the world and takes
          // the same starfield as the void walls, but in the dungeon it is
          // solid unlit bedrock, where stars would be nonsense.
          if (biome.style === 'void') this.drawVoid(ctx, px, py, tx, ty, biome);
          else this.drawBedrock(ctx, px, py, tx, ty, biome);
          continue;
        }
        switch (tile) {
          case Tile.Floor:
            drawFloor(ctx, map, biome, tx, ty, drift);
            break;
          case Tile.Wall:
          case Tile.TorchWall:
            // Past the gate a solid tile is not masonry, it is where the plane
            // stops. Nothing about it CHANGES (collision, sight, pathing and
            // secret seals read the same tile); it is drawn as a drop.
            if (biome.style === 'void') {
              this.drawVoid(ctx, px, py, tx, ty, biome);
              drawCliff(ctx, map, biome, tx, ty);
            } else {
              drawWall(ctx, map, biome, tx, ty);
            }
            if (tile === Tile.TorchWall) this.drawTorch(ctx, px, py, time, tx, ty, biome);
            break;
          case Tile.CrackedWall:
            drawCrackedWall(ctx, map, biome, tx, ty);
            break;
          case Tile.Door:
          case Tile.LockedDoor:
            drawDoor(ctx, map, biome, tx, ty, tile === Tile.LockedDoor);
            break;
          case Tile.Stairs:
            drawStairs(ctx, biome, tx, ty, stairsLocked, time);
            break;
        }
      }
    }
  }

  /**
   * Wave Q2 — the edge of the world. A flat well of the plane's own dark with
   * a scatter of far lights, positioned by a hash of the TILE (never the
   * clock), so the field is rock-steady as the camera moves and identical on
   * every frame and every replay of the same floor. fillRect only — jest's
   * canvas stub knows nothing fancier.
   */
  /**
   * THE FINALE — the dungeon's out-of-bounds: solid rock the torches never
   * reach. Deliberately NOT pure black (that reads as a missing tile) and
   * deliberately NOT the starfield (that belongs to the planes): the biome's
   * own wall tone taken most of the way down, with a sparse deterministic
   * grain so a large expanse still reads as a surface rather than a void.
   */
  private drawBedrock(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    tx: number,
    ty: number,
    biome: BiomePalette,
  ): void {
    ctx.fillStyle = mixHex(biome.wallFace, '#000000', 0.62);
    ctx.fillRect(px, py, TILE, TILE);
    // Same cheap hash as the starfield — per TILE, never the clock, so it is
    // rock-steady under a moving camera and identical on every replay.
    let h = (tx * 83492791) ^ (ty * 29874361);
    h = (h ^ (h >>> 13)) >>> 0;
    if (h % 3 !== 0) return; // most tiles stay plain; grain is an accent
    ctx.fillStyle = mixHex(biome.wallFace, '#000000', 0.48);
    const gx = px + (h % TILE);
    h = (h * 1664525 + 1013904223) >>> 0;
    const gy = py + (h % TILE);
    ctx.fillRect(gx, gy, 3, 2);
  }

  private drawVoid(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    tx: number,
    ty: number,
    biome: BiomePalette,
  ): void {
    ctx.fillStyle = biome.wallFace;
    ctx.fillRect(px, py, TILE, TILE);
    // A cheap deterministic hash; the low bits scatter well enough for stars.
    let h = (tx * 73856093) ^ (ty * 19349663);
    h = (h ^ (h >>> 13)) >>> 0;
    const stars = h % 3; // 0-2 far lights per tile: sparse, never a texture
    for (let i = 0; i < stars; i++) {
      h = (h * 1664525 + 1013904223) >>> 0;
      const sx = px + (h % TILE);
      h = (h * 1664525 + 1013904223) >>> 0;
      const sy = py + (h % TILE);
      const bright = (h >>> 16) % 4 === 0;
      ctx.fillStyle = bright ? biome.flameInner : biome.wallTop;
      ctx.fillRect(sx, sy, bright ? 2 : 1, bright ? 2 : 1);
    }
  }

  private drawTorch(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    time: number,
    tx: number,
    ty: number,
    biome: BiomePalette,
  ): void {
    // Sconce.
    ctx.fillStyle = biome.cold ? '#3a4258' : '#241a10';
    ctx.fillRect(px + 13, py + 16, 6, 10);
    // Animated flame — two stacked blocks that jitter deterministically.
    const flick = Math.sin(time * 11 + tx * 3.1 + ty * 1.7);
    ctx.fillStyle = biome.flameOuter;
    ctx.fillRect(px + 12, py + 8 + (flick > 0.3 ? 1 : 0), 8, 8);
    ctx.fillStyle = biome.flameInner;
    ctx.fillRect(px + 14, py + 10 + (flick > -0.2 ? 1 : 0), 4, 5);
  }

  // ------------------------------------------------------------- the cast

  drawPlayer(ctx: CanvasRenderingContext2D, player: Player, time: number, fallen = false): void {
    if (fallen) return this.cast.heroFallen(ctx, player, time);
    // Sword slash arc (visual tail) + Wave K bright inner edge.
    const flicker = getPlayerSettings().flashes && player.invuln > 0 && Math.floor(time * 16) % 2 === 0;
    if (player.swingAnim > 0 && !flicker) {
      const swingProgress = 1 - player.swingAnim / 0.22;
      const lunge = Math.sin(Math.min(1, swingProgress) * Math.PI) * 3;
      const px = Math.round(player.x + player.faceX * lunge);
      const py = Math.round(player.y + player.faceY * lunge);
      const angle = Math.atan2(player.faceY, player.faceX);
      const sweep = (player.meleeArcDeg() * Math.PI) / 180;
      const from = angle - sweep / 2 + sweep * swingProgress * 0.4;
      const to = angle + sweep / 2 - sweep * (1 - swingProgress) * 0.1;
      ctx.strokeStyle = `rgba(255, 232, 200, ${0.9 - swingProgress * 0.8})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, py, player.meleeRange() - 6, from, to);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 244, ${0.55 - swingProgress * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, player.meleeRange() - 11, from, to);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    this.cast.player(ctx, player, time);
  }

  /** The hero going down, while the recap comes up. */
  /** Whatever died on screen since the last frame. */
  drawFallen(ctx: CanvasRenderingContext2D, time: number): void {
    this.cast.drawFallen(ctx, time);
  }

  drawEnemy(ctx: CanvasRenderingContext2D, enemy: Enemy, time: number): void {
    if (!enemy.dormant) {
      this.cast.enemy(ctx, enemy, time);
      return;
    }
    // Innocent chest: the mimic's disguise, until it wakes.
    const px = Math.round(enemy.x);
    const py = Math.round(enemy.y);
    const half = Math.round(enemy.radius);
    ctx.fillStyle = enemy.config.color;
    ctx.fillRect(px - half, py - half + 4, half * 2, half * 2 - 6);
    ctx.fillStyle = '#6b4520';
    ctx.fillRect(px - half, py - half, half * 2, 7);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(px - 2, py - 1, 5, 6);
  }

  drawBoss(ctx: CanvasRenderingContext2D, boss: Boss, time: number): void {
    const px = Math.round(boss.x);
    const py = Math.round(boss.y);
    const half = Math.round(boss.radius);
    const telegraph = boss.phase === 'telegraph';
    const kit = boss.kit;

    // Teleport fade-in (Hollow King) — sprite ghosts back into existence.
    if (boss.fading > 0) ctx.globalAlpha = Math.max(0.15, 1 - boss.fading);

    // Wave K — the enrage flare: a blood ring erupts as the threshold breaks.
    if (boss.enrageFlash > 0) {
      const f = boss.enrageFlash; // 1 -> 0 over the flare second
      ctx.strokeStyle = `rgba(214, 61, 61, ${0.75 * f})`;
      ctx.lineWidth = 2 + 3 * f;
      ctx.beginPath();
      ctx.arc(px, py, half + 10 + (1 - f) * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // Telegraph ring — the dodge cue.
    if (telegraph) {
      const pulse = blink(0.5 + 0.5 * Math.sin(time * 20));
      ctx.strokeStyle = kit.crackColor;
      ctx.globalAlpha = 0.35 + 0.5 * pulse;
      ctx.lineWidth = 3;
      ctx.strokeRect(px - half - 6, py - half - 6, half * 2 + 12, half * 2 + 12);
      ctx.globalAlpha = boss.fading > 0 ? Math.max(0.15, 1 - boss.fading) : 1;
      ctx.lineWidth = 1;
    }

    this.cast.drawBoss(ctx, boss, time);
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------- v2 sprites

  /** A keeper of Lastlight, or the dungeon's merchant. */
  drawMerchant(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, who: VendorId = 'merchant'): void {
    this.cast.folk(ctx, VENDORS[who], x, y, time);
  }

  /** Wave O — THE SELLSWORD: leather and steel at the hero's shoulder. */
  drawHireling(ctx: CanvasRenderingContext2D, hireling: Hireling | null, time: number): void {
    if (!hireling?.alive) return;
    this.cast.hireling(ctx, hireling, time);
    // A sliver of hired health over the helm.
    const px = Math.round(hireling.x);
    const top = Math.round(hireling.y) - 38;
    const frac = Math.max(0, hireling.hp / hireling.maxHp);
    ctx.fillStyle = '#241d38';
    ctx.fillRect(px - 8, top, 16, 2);
    ctx.fillStyle = frac > 0.35 ? '#7ae0a8' : '#ff6a5e';
    ctx.fillRect(px - 8, top, Math.round(16 * frac), 2);
  }

  /** v4 — Lastlight's quest board: post, plank, pinned parchments. */
  drawQuestBoard(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
    const px = Math.round(x);
    const py = Math.round(y);
    // Posts.
    ctx.fillStyle = '#54401f';
    ctx.fillRect(px - 12, py - 8, 3, 18);
    ctx.fillRect(px + 9, py - 8, 3, 18);
    // Plank.
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(px - 14, py - 18, 28, 14);
    ctx.fillStyle = '#54401f';
    ctx.fillRect(px - 14, py - 18, 28, 2);
    // Pinned notices (one flutters).
    const flutter = Math.floor(time * 3) % 2 === 0 ? 0 : 1;
    ctx.fillStyle = '#e8dcbc';
    ctx.fillRect(px - 11, py - 15, 6, 8);
    ctx.fillRect(px - 3, py - 15, 6, 8 + flutter);
    ctx.fillRect(px + 5, py - 15, 6, 7);
    ctx.fillStyle = '#c22f2f';
    ctx.fillRect(px - 10, py - 15, 2, 2); // wax pins
    ctx.fillRect(px - 2, py - 15, 2, 2);
    ctx.fillRect(px + 6, py - 15, 2, 2);
  }

  /**
   * Wave P — a saga banner hung on a Lastlight wall: rail, cloth, a pale sigil
   * band, and a ragged hem that drifts. The sway is DERIVED from gameTime and
   * the hanging point, so two cloths never breathe in unison and nothing here
   * holds state (the Wave K view-only rule).
   */
  drawBanner(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    accent: string,
    time: number,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const drift = Math.sin(time * 1.4 + px * 0.11) * 1.6;
    // Rail.
    ctx.fillStyle = '#54401f';
    ctx.fillRect(px - 9, py - 12, 18, 3);
    // Cloth, leaning with the draught.
    ctx.fillStyle = color;
    ctx.fillRect(px - 7 + Math.round(drift * 0.3), py - 9, 14, 18);
    // Sigil band + trim.
    ctx.fillStyle = accent;
    ctx.fillRect(px - 5 + Math.round(drift * 0.5), py - 3, 10, 3);
    ctx.fillRect(px - 2 + Math.round(drift * 0.5), py - 7, 4, 4);
    // Ragged hem — the corner that never stops moving.
    ctx.fillStyle = color;
    ctx.fillRect(px - 7 + Math.round(drift), py + 9, 5, 3);
    ctx.fillRect(px + 1 + Math.round(drift), py + 9, 5, 2 + Math.round(Math.abs(drift)));
  }

  drawShopItem(
    ctx: CanvasRenderingContext2D,
    item: ShopItemPlan,
    sold: boolean,
    time: number,
    minType = 0,
  ): void {
    const px = Math.round(item.x);
    const py = Math.round(item.y);
    // Pedestal.
    ctx.fillStyle = '#4d4238';
    ctx.fillRect(px - 8, py + 2, 16, 7);
    ctx.fillRect(px - 5, py - 2, 10, 5);
    if (sold) return;
    // Product hovers above the pedestal.
    const bob = Math.round(Math.sin(time * 4 + px) * 2);
    const iy = py - 12 + bob;
    switch (item.product) {
      case 'heart':
        ctx.fillStyle = PALETTE.heart;
        ctx.fillRect(px - 6, iy - 3, 5, 5);
        ctx.fillRect(px + 1, iy - 3, 5, 5);
        ctx.fillRect(px - 4, iy, 8, 5);
        ctx.fillRect(px - 2, iy + 5, 4, 3);
        break;
      case 'daggers':
        ctx.fillStyle = PALETTE.dagger;
        ctx.fillRect(px - 4, iy - 6, 3, 10);
        ctx.fillRect(px + 2, iy - 4, 3, 10);
        ctx.fillStyle = '#8a6a1e';
        ctx.fillRect(px - 6, iy + 3, 7, 2);
        ctx.fillRect(px, iy + 5, 7, 2);
        break;
      case 'potion':
        ctx.fillStyle = PALETTE.potion;
        ctx.fillRect(px - 4, iy - 2, 8, 8);
        ctx.fillStyle = '#cfe9f2';
        ctx.fillRect(px - 2, iy - 7, 4, 5);
        break;
      case 'relic': {
        const pulse = blink(0.5 + 0.5 * Math.sin(time * 5));
        ctx.fillStyle = `rgba(200, 120, 255, ${0.6 + 0.4 * pulse})`;
        ctx.fillRect(px - 4, iy - 4, 8, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px - 2, iy - 2, 2, 2);
        break;
      }
      case 'scroll': {
        // v3 — rolled parchment, ribbon-tied; contents unknown.
        ctx.fillStyle = '#e8dcbc';
        ctx.fillRect(px - 6, iy - 3, 12, 7);
        ctx.fillStyle = '#cfc09a';
        ctx.fillRect(px - 6, iy - 3, 12, 2);
        ctx.fillStyle = '#c22f2f';
        ctx.fillRect(px - 1, iy - 4, 2, 9);
        break;
      }
    }
    // Price tag under the pedestal, grown when the type has to be.
    const size = Math.max(minType, 18);
    const price = `${item.price}g`;
    const width = size > 18 ? Math.max(48, Math.ceil(size * 0.6 * price.length) + 8) : 48;
    ctx.fillStyle = 'rgba(8, 5, 3, 0.82)';
    ctx.fillRect(px - width / 2, py + 13, width, size + 3);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold ${size}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(price, px, py + 12 + size);
  }

  drawUrn(ctx: CanvasRenderingContext2D, urn: Urn, cold = false): void {
    const px = Math.round(urn.x);
    const py = Math.round(urn.y);
    const warm = urn.variant === 2 ? '#7a5638' : '#8a6244';
    const clay = cold ? (urn.variant === 2 ? '#4a5a78' : '#5a6a86') : warm;
    ctx.fillStyle = clay;
    if (urn.variant === 1) {
      // Squat pot.
      ctx.fillRect(px - 8, py - 4, 16, 12);
      ctx.fillRect(px - 5, py - 8, 10, 5);
    } else {
      // Tall urn.
      ctx.fillRect(px - 6, py - 8, 12, 17);
      ctx.fillRect(px - 8, py - 2, 16, 6);
    }
    ctx.fillStyle = cold ? '#28344e' : '#54401f';
    ctx.fillRect(px - 6, py - 1, 12, 2); // band
    ctx.fillStyle = cold ? '#161c2c' : '#2b2118';
    ctx.fillRect(px - 4, py - 10, 8, 3); // mouth
  }

  /**
   * Wave M — locked strongboxes. A closed box deliberately echoes the mimic's
   * innocent disguise (approaching ANY chest should stay tense); the padlock
   * and keyhole are the honest tell once the torchlight reaches it.
   */
  drawChest(ctx: CanvasRenderingContext2D, chest: Chest, time: number, cold = false): void {
    const body = cold ? '#4a5878' : '#7c5226';
    const lid = cold ? '#3c4866' : '#6b4520';
    const band = cold ? '#232c46' : '#54401f';
    const hollow = cold ? '#101526' : '#241407';
    const jig = chest.jiggle > 0 ? Math.round(Math.sin(time * 40) * 2) : 0;
    const px = Math.round(chest.x) + jig;
    const py = Math.round(chest.y);
    if (chest.opened) {
      // Lid thrown back, dark and emptied.
      ctx.fillStyle = lid;
      ctx.fillRect(px - 11, py - 13, 22, 5);
      ctx.fillStyle = band;
      ctx.fillRect(px - 11, py - 6, 22, 13);
      ctx.fillStyle = hollow;
      ctx.fillRect(px - 9, py - 4, 18, 9);
      return;
    }
    ctx.fillStyle = body;
    ctx.fillRect(px - 11, py - 7, 22, 16);
    ctx.fillStyle = lid;
    ctx.fillRect(px - 11, py - 11, 22, 7); // lid
    ctx.fillStyle = band;
    ctx.fillRect(px - 11, py - 1, 22, 2); // band
    // The padlock.
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(px - 3, py - 3, 7, 8);
    ctx.fillStyle = hollow;
    ctx.fillRect(px - 1, py - 1, 3, 3); // keyhole
    // A passing glint so the box catches the eye (Wave K idiom).
    if (Math.floor(time * 2.5 + (px % 7)) % 5 === 0) {
      ctx.fillStyle = '#fff6d8';
      ctx.fillRect(px - 9, py - 10, 2, 2);
    }
  }

  drawHazard(ctx: CanvasRenderingContext2D, hazard: Hazard, time: number): void {
    const px = Math.round(hazard.x);
    const py = Math.round(hazard.y);

    // Base plate marks the trap even when dormant — fair, learnable.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.fillRect(px - 12, py - 12, 24, 24);

    // Wave M — a disarmed trap: the plate stays, the pulled works lie dead.
    if (hazard.disarmed) {
      ctx.fillStyle = '#77808c';
      ctx.fillRect(px - 8, py + 2, 6, 2);
      ctx.fillRect(px + 2, py + 4, 7, 2);
      return;
    }

    if (hazard.style === 'spikes') {
      if (hazard.phase === 'down') return;
      const h = hazard.phase === 'telegraph' ? 3 : 9;
      ctx.fillStyle = hazard.phase === 'up' ? '#cfd6e0' : '#77808c';
      for (let i = 0; i < 3; i++) {
        const sx = px - 9 + i * 8;
        ctx.fillRect(sx, py + 6 - h, 3, h);
        ctx.fillRect(sx + 1, py + 4 - h, 1, 2);
      }
    } else {
      // Ember vent: grate always visible; flame column during 'up'.
      ctx.fillStyle = '#3a3026';
      ctx.fillRect(px - 9, py - 3, 18, 6);
      ctx.fillStyle = '#15100c';
      ctx.fillRect(px - 7, py - 1, 3, 2);
      ctx.fillRect(px - 1, py - 1, 3, 2);
      ctx.fillRect(px + 5, py - 1, 3, 2);
      if (hazard.phase === 'telegraph') {
        const hiss = blink(Math.floor(time * 16) % 2 === 0 ? 1 : 0) === 1;
        if (hiss) {
          ctx.fillStyle = 'rgba(255, 122, 26, 0.5)';
          ctx.fillRect(px - 4, py - 8, 8, 5);
        }
      } else if (hazard.phase === 'up') {
        const flick = blink(Math.sin(time * 22 + px) > 0 ? 1 : 0, 0);
        ctx.fillStyle = PALETTE.ember;
        ctx.fillRect(px - 6, py - 16 - flick * 2, 12, 16);
        ctx.fillStyle = PALETTE.emberBright;
        ctx.fillRect(px - 3, py - 12 - flick * 2, 6, 10);
      }
    }
  }

  drawPickup(ctx: CanvasRenderingContext2D, pickup: Pickup, time: number): void {
    const bob = Math.round(Math.sin(pickup.bobPhase) * 2);
    const px = Math.round(pickup.x);
    const py = Math.round(pickup.y) + bob;

    switch (pickup.kind) {
      case 'gold': {
        ctx.fillStyle = PALETTE.gold;
        ctx.fillRect(px - 4, py - 4, 8, 8);
        ctx.fillStyle = '#b8860b';
        ctx.fillRect(px - 1, py - 3, 2, 6);
        // Wave K — a passing glint catches the torchlight.
        if (blink(Math.floor(time * 3 + pickup.bobPhase) % 4 === 0 ? 1 : 0) === 1) {
          ctx.fillStyle = '#fff6d8';
          ctx.fillRect(px - 3, py - 3, 2, 2);
        }
        break;
      }
      case 'heart': {
        // Wave K — a soft beat: the heart glows on its pulse.
        if (blink(Math.sin(time * 4 + pickup.bobPhase) > 0.55 ? 1 : 0) === 1) {
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = PALETTE.heart;
          ctx.fillRect(px - 8, py - 6, 16, 15);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = PALETTE.heart;
        ctx.fillRect(px - 6, py - 4, 5, 5);
        ctx.fillRect(px + 1, py - 4, 5, 5);
        ctx.fillRect(px - 4, py - 1, 8, 5);
        ctx.fillRect(px - 2, py + 4, 4, 3);
        break;
      }
      case 'dagger': {
        ctx.fillStyle = PALETTE.dagger;
        ctx.fillRect(px - 1, py - 7, 3, 10);
        ctx.fillStyle = '#8a6a1e';
        ctx.fillRect(px - 4, py + 3, 9, 3);
        break;
      }
      case 'potion': {
        ctx.fillStyle = PALETTE.potion;
        ctx.fillRect(px - 4, py - 2, 8, 8);
        ctx.fillStyle = '#cfe9f2';
        ctx.fillRect(px - 2, py - 7, 4, 5);
        break;
      }
      case 'key': {
        ctx.fillStyle = PALETTE.keyGold;
        ctx.fillRect(px - 5, py - 5, 6, 6);
        ctx.fillStyle = '#2b2118';
        ctx.fillRect(px - 3, py - 3, 2, 2);
        ctx.fillStyle = PALETTE.keyGold;
        ctx.fillRect(px + 1, py - 1, 6, 2);
        ctx.fillRect(px + 4, py + 1, 2, 3);
        break;
      }
      case 'relic-shrine': {
        // Pedestal with a pulsing gem.
        ctx.fillStyle = '#4d4238';
        ctx.fillRect(px - 8, py + 2, 16, 8);
        ctx.fillRect(px - 5, py - 2, 10, 5);
        const pulse = blink(0.5 + 0.5 * Math.sin(time * 5));
        ctx.fillStyle = `rgba(200, 120, 255, ${0.6 + 0.4 * pulse})`;
        ctx.fillRect(px - 4, py - 10, 8, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px - 2, py - 8, 2, 2);
        break;
      }
      case 'scroll': {
        // v3 — unidentified scroll: rolled parchment with a wax-red ribbon.
        ctx.fillStyle = '#e8dcbc';
        ctx.fillRect(px - 6, py - 3, 12, 7);
        ctx.fillStyle = '#cfc09a';
        ctx.fillRect(px - 6, py - 3, 12, 2);
        ctx.fillStyle = '#c22f2f';
        ctx.fillRect(px - 1, py - 4, 2, 9);
        const shimmer = blink(Math.floor(time * 4 + pickup.bobPhase) % 3 === 0 ? 1 : 0) === 1;
        if (shimmer) {
          ctx.fillStyle = 'rgba(255, 224, 138, 0.5)';
          ctx.fillRect(px - 7, py - 5, 2, 2);
        }
        break;
      }
      case 'item': {
        // v5 Wave F — a banded strongbox, its clasp glowing the find's color.
        const glow = pickup.itemId ? ITEMS[pickup.itemId].color : PALETTE.gold;
        ctx.fillStyle = '#5a3a22';
        ctx.fillRect(px - 7, py - 4, 14, 10);
        ctx.fillStyle = '#3a2414';
        ctx.fillRect(px - 7, py - 1, 14, 2);
        const pulse = blink(0.5 + 0.5 * Math.sin(time * 5 + pickup.bobPhase));
        ctx.globalAlpha = 0.6 + 0.4 * pulse;
        ctx.fillStyle = glow;
        ctx.fillRect(px - 2, py - 3, 4, 5);
        ctx.globalAlpha = 1;
        break;
      }
    }
  }
}
