// ===== src/games/dungeon-crawl/rendering/TileRenderer.ts =====
// All retro drawing: tiles in camera space plus the chunky code-drawn sprites
// for hero, monsters, boss and loot. No assets — everything is fillRect art.

import { BiomePalette, PALETTE } from '../data/constants';
import { ITEMS } from '../data/items';
import { ShopItemPlan } from '../dungeon/DungeonGenerator';
import { TileMap } from '../dungeon/TileMap';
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
import { glow } from './glow';
import { Stonework } from './stonework';

export class TileRenderer {
  private readonly cast = new Cast();
  private readonly stone = new Stonework();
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

  /**
   * Draw the visible tile window. ctx is already camera-translated. `scenery`
   * paints what stands on the floor and never moves; `sceneryKey` names it.
   */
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
    scenery: ((g: CanvasRenderingContext2D) => void) | null = null,
    sceneryKey = '',
  ): void {
    const drift = getPlayerSettings().reducedMotion ? 0 : time; // the planes hold still
    // The floor's flame lights the cast; a new floor starts them afresh.
    if (map !== this.floor) {
      this.floor = map;
      this.cast.reset();
    }
    this.cast.rim = biome.flameOuter;
    this.stone.render(ctx, map, biome, camX, camY, viewW, viewH, time, drift, stairsLocked, scenery, sceneryKey);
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
      // The blade's wake: a broad pale body under two bright edges.
      ctx.strokeStyle = `rgba(255, 214, 160, ${(0.34 - swingProgress * 0.3).toFixed(3)})`;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(px, py, player.meleeRange() - 9, from, to);
      ctx.stroke();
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
    if (player.dashTimer > 0 && !getPlayerSettings().reducedMotion) {
      // Three streaks of wind behind the sprint.
      ctx.strokeStyle = 'rgba(214, 236, 255, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const side of [-9, 0, 9]) {
        const sx = player.x - player.dashDirY * side - player.dashDirX * 12;
        const sy = player.y + player.dashDirX * side - player.dashDirY * 12 - 6;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - player.dashDirX * (side ? 22 : 34), sy - player.dashDirY * (side ? 22 : 34));
      }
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
    // Closed, it keeps a promise of gold about it.
    glow(ctx, px, py - 2, 26, '#ffc24a', 0.3 + 0.12 * blink(0.5 + 0.5 * Math.sin(time * 2.4 + px), 0.5));
    ctx.fillStyle = 'rgba(6, 4, 14, 0.45)';
    ctx.fillRect(px - 12, py + 8, 24, 3);
    ctx.fillStyle = hollow;
    ctx.fillRect(px - 12, py - 12, 24, 22);
    ctx.fillStyle = body;
    ctx.fillRect(px - 11, py - 7, 22, 16);
    ctx.fillStyle = lid;
    ctx.fillRect(px - 11, py - 11, 22, 7); // lid
    ctx.fillStyle = cold ? '#7a8cb4' : '#b07a3c';
    ctx.fillRect(px - 11, py - 11, 22, 1); // the lid's lit edge
    ctx.fillStyle = band;
    ctx.fillRect(px - 11, py - 1, 22, 2); // band
    ctx.fillRect(px - 8, py - 11, 2, 20);
    ctx.fillRect(px + 6, py - 11, 2, 20);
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
    const r = (color: string, x: number, y: number, w: number, h: number): void => {
      ctx.fillStyle = color;
      ctx.fillRect(px + x, py + y, w, h);
    };
    // Every find sits in a little light of its own colour.
    const breath = 0.75 + 0.25 * blink(0.5 + 0.5 * Math.sin(time * 4 + pickup.bobPhase), 0.5);
    ctx.fillStyle = 'rgba(6, 4, 14, 0.4)';
    ctx.fillRect(px - 5, Math.round(pickup.y) + 8, 10, 3);

    switch (pickup.kind) {
      case 'gold': {
        glow(ctx, px, py, 13, '#ffb93a', 0.55 * breath);
        r('#8a5a0a', -3, -6, 6, 12);
        r('#8a5a0a', -6, -3, 12, 6);
        r('#8a5a0a', -5, -5, 10, 10);
        r(PALETTE.gold, -3, -5, 6, 10);
        r(PALETTE.gold, -5, -3, 10, 6);
        r(PALETTE.gold, -4, -4, 8, 8);
        r('#b8860b', -1, -3, 2, 6);
        r('#fff1b8', -4, -4, 3, 1);
        // A passing glint catches the torchlight.
        if (blink(Math.floor(time * 3 + pickup.bobPhase) % 4 === 0 ? 1 : 0) === 1) r('#ffffff', -3, -3, 2, 2);
        break;
      }
      case 'heart': {
        glow(ctx, px, py, 16, '#ff4d5e', 0.6 * breath);
        r('#7a1020', -8, -6, 16, 9);
        r('#7a1020', -6, 3, 12, 3);
        r('#7a1020', -3, 6, 6, 3);
        r(PALETTE.heart, -7, -5, 6, 7);
        r(PALETTE.heart, 1, -5, 6, 7);
        r(PALETTE.heart, -5, 0, 10, 4);
        r(PALETTE.heart, -3, 4, 6, 2);
        r(PALETTE.heart, -1, 6, 2, 2);
        r('#ffb0b8', -6, -4, 2, 2);
        break;
      }
      case 'dagger': {
        glow(ctx, px, py, 13, '#cfe6ff', 0.4 * breath);
        r('#3a4658', -2, -10, 5, 13);
        r(PALETTE.dagger, -1, -9, 3, 11);
        r('#ffffff', -1, -9, 1, 9);
        r('#8a6a1e', -5, 2, 11, 2);
        r('#c99a3a', -5, 2, 11, 1);
        r('#5a3a1a', -1, 4, 3, 4);
        break;
      }
      case 'potion': {
        glow(ctx, px, py, 14, '#5ad4ff', 0.55 * breath);
        r('#1c4a5e', -6, -3, 12, 11);
        r('#1c4a5e', -3, -9, 6, 7);
        r(PALETTE.potion, -5, -2, 10, 9);
        r('#cfe9f2', -2, -8, 4, 6);
        r('#8a5a2a', -2, -10, 4, 2);
        r('#ffffff', -4, 0, 2, 4);
        break;
      }
      case 'key': {
        glow(ctx, px, py, 14, '#ffd24a', 0.6 * breath);
        r('#6a4a0a', -8, -6, 9, 9);
        r('#6a4a0a', 0, -3, 9, 4);
        r(PALETTE.keyGold, -7, -5, 7, 7);
        r('#2b2118', -5, -3, 3, 3);
        r(PALETTE.keyGold, 0, -2, 8, 2);
        r(PALETTE.keyGold, 5, 0, 2, 3);
        r(PALETTE.keyGold, 2, 0, 2, 2);
        r('#fff6d8', -7, -5, 3, 1);
        break;
      }
      case 'relic-shrine': {
        // Pedestal with a pulsing gem.
        const pulse = blink(0.5 + 0.5 * Math.sin(time * 5));
        glow(ctx, px, py - 6, 24, '#b86bff', 0.5 + 0.35 * pulse);
        r('#2a241e', -9, 3, 18, 8);
        r('#5e5246', -8, 2, 16, 8);
        r('#7a6c5c', -8, 2, 16, 1);
        r('#5e5246', -5, -2, 10, 5);
        r('#7a6c5c', -5, -2, 10, 1);
        ctx.fillStyle = `rgba(200, 120, 255, ${0.7 + 0.3 * pulse})`;
        ctx.fillRect(px - 4, py - 11, 8, 8);
        ctx.fillRect(px - 2, py - 13, 4, 12);
        r('#ffffff', -2, -9, 2, 2);
        break;
      }
      case 'scroll': {
        // An unread scroll: rolled parchment with a wax-red ribbon.
        glow(ctx, px, py, 14, '#ffe08a', 0.45 * breath);
        r('#5a4a2a', -7, -4, 14, 9);
        r('#e8dcbc', -6, -3, 12, 7);
        r('#cfc09a', -6, -3, 12, 2);
        r('#fff8e0', -6, 3, 12, 1);
        r('#c22f2f', -1, -4, 2, 9);
        const shimmer = blink(Math.floor(time * 4 + pickup.bobPhase) % 3 === 0 ? 1 : 0) === 1;
        if (shimmer) r('#ffffff', -7, -5, 2, 2);
        break;
      }
      case 'item': {
        // A banded strongbox, its clasp glowing the find's colour.
        const tint = pickup.itemId ? ITEMS[pickup.itemId].color : PALETTE.gold;
        const pulse = blink(0.5 + 0.5 * Math.sin(time * 5 + pickup.bobPhase));
        if (/^#[0-9a-f]{6}$/i.test(tint)) glow(ctx, px, py, 17, tint, 0.45 + 0.3 * pulse);
        r('#24160c', -8, -5, 16, 12);
        r('#6a4428', -7, -4, 14, 10);
        r('#8a5c36', -7, -4, 14, 2);
        r('#3a2414', -7, -1, 14, 2);
        ctx.globalAlpha = 0.7 + 0.3 * pulse;
        r(tint, -2, -3, 4, 5);
        ctx.globalAlpha = 1;
        break;
      }
    }
  }
}
