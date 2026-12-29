// Puts a chamber on screen: depth, rock, props, people, then the dark and the
// lights that cut it.
import { VIEW_H, VIEW_W, ZOOM } from '../core/config';
import { TILE_SIZE as T } from '../data/TileTypes';
import type { LevelSession } from '../systems/level';
import { Background } from './background';
import type { Effects } from './effects';
import { drawGuard } from './guards';
import { HeroArt } from './hero';
import { Lighting, type Light } from './lighting';
import { glow, stroke } from './paint';
import { drawDoor, drawItem, drawLip, drawMechanisms, drawOwl, drawSeeker, drawSpectral, drawTorch, drawTrap } from './props';
import { Terrain } from './terrain';
import { themeFor, type Theme } from './theme';

export interface SceneOptions {
    /** Kael gave his torch away: he sees far less. */
    torchGiven: boolean;
    highContrast: boolean;
    reducedMotion: boolean;
}

export class Scene {
    theme: Theme = themeFor(0);
    readonly hero = new HeroArt();
    private readonly background = new Background();
    private readonly lighting = new Lighting();
    private terrain: Terrain | null = null;
    private readonly lights: Light[] = [];
    private lit = 0;

    build(session: LevelSession): void {
        this.theme = themeFor(session.index);
        this.background.build(session.index, this.theme);
        this.terrain = new Terrain(session.world, this.theme);
    }

    /** The cavern alone, behind the menus. */
    buildBackdrop(): void {
        this.background.build(0, this.theme);
    }

    drawBackdrop(ctx: CanvasRenderingContext2D, time: number, still: boolean): void {
        this.background.draw(ctx, time * 14, 0, time, still);
    }

    update(dt: number, session: LevelSession, time: number): void {
        this.hero.update(dt, session.player, time);
    }

    draw(
        ctx: CanvasRenderingContext2D,
        session: LevelSession,
        effects: Effects,
        camX: number,
        camY: number,
        time: number,
        options: SceneOptions,
    ): void {
        const { world, player, guards } = session;
        const theme = this.theme;
        this.background.draw(ctx, camX, camY, time, options.reducedMotion);
        ctx.save();
        ctx.scale(ZOOM, ZOOM);
        this.terrain?.draw(ctx, camX, camY);

        drawDoor(ctx, world, session.doorLocked, camX, camY, time, theme);
        drawMechanisms(ctx, world, camX, camY, time, theme);
        for (const t of world.torches) drawTorch(ctx, t.x - camX, t.y - camY, time, theme);
        for (const c of world.crystals) drawSpectral(ctx, c.x - camX, c.y - camY, time, theme);
        if (world.seeker) {
            const freed = session.seekerMoved;
            const x = world.seeker.x + (freed ? -T * 1.4 : 0);
            drawSeeker(ctx, x - camX, world.seeker.y + T - camY, time, freed, session.run.seekerChoice === 'left');
        }
        for (const lip of world.lips) drawLip(ctx, lip, camX, camY);
        for (const trap of world.traps) drawTrap(ctx, trap, camX, camY, time, theme);
        for (const item of world.collectibles) if (!item.collected) drawItem(ctx, item, camX, camY, theme);
        this.terrain?.drawSecrets(ctx, camX, camY, time);
        for (const guard of guards) drawGuard(ctx, guard, camX, camY, time);
        this.hero.draw(ctx, player, world, camX, camY, time, options.highContrast, session.story.blocking);

        ctx.restore();

        this.gather(session, camX, camY, time, options);
        this.lighting.draw(ctx, theme, this.lights, this.lit, options.torchGiven ? 0.14 : 0);

        // What shines keeps shining through the dark
        ctx.save();
        ctx.scale(ZOOM, ZOOM);
        for (const t of world.torches) glow(ctx, theme.crystal, t.x - camX, t.y - camY - 4, 22, 0.5);
        for (const c of world.crystals) glow(ctx, theme.crystal2, c.x - camX, c.y - camY, 30, 0.45);
        for (const item of world.collectibles) {
            if (!item.collected && item.type === 'gem') glow(ctx, theme.crystal, item.x - camX, item.y - camY, 14, 0.4);
        }
        effects.draw(ctx, camX, camY);
        ctx.restore();
    }

    private light(x: number, y: number, radius: number, strength: number): void {
        if (x < -radius || x > VIEW_W + radius || y < -radius || y > VIEW_H + radius) return;
        const spot = this.lights[this.lit] ?? (this.lights[this.lit] = { x: 0, y: 0, radius: 0, strength: 0 });
        // The dark is drawn at screen size
        spot.x = x * ZOOM;
        spot.y = y * ZOOM;
        spot.radius = radius * ZOOM;
        spot.strength = strength;
        this.lit++;
    }

    private gather(session: LevelSession, camX: number, camY: number, time: number, options: SceneOptions): void {
        const { world, player, guards } = session;
        this.lit = 0;
        const flicker = (seed: number): number => 1 + Math.sin(time * 9 + seed) * 0.025 + Math.sin(time * 15 + seed * 2) * 0.015;
        const reach = options.torchGiven ? 112 : 215;
        this.light(player.centerX - camX, player.centerY - camY, reach * flicker(1), 1);
        for (const t of world.torches) this.light(t.x - camX, t.y - camY + 14, 150 * flicker(t.x), 0.9);
        for (const c of world.crystals) this.light(c.x - camX, c.y - camY, 180 * flicker(c.x), 0.85);
        // Danger is never left in the dark
        for (const t of world.traps) if (t.type !== 'loose_floor') this.light(t.x + T / 2 - camX, t.y + T * 0.6 - camY, 66, 0.8);
        for (const item of world.collectibles) {
            if (item.collected) continue;
            const owl = item.type === 'owl';
            this.light(item.x - camX, item.y - camY, owl ? 300 : item.type === 'gem' ? 58 : 84, owl ? 1 : 0.75);
        }
        if (world.door) this.light((world.door.tileX + 0.5) * T - camX, (world.door.tileY + 0.3) * T - camY, 130, 0.8);
        for (const p of world.plates) this.light((p.tileX + 0.5) * T - camX, (p.tileY + 0.7) * T - camY, 62, 0.7);
        for (const g of world.gates) if (!g.open) this.light((g.tileX + 0.5) * T - camX, (g.tileY + 0.5) * T - camY, 64, 0.6);
        for (const guard of guards) {
            if (!guard.isAlive) continue;
            const boss = guard.type === 'captain' || guard.type === 'shadow';
            // Eyes and steel catch enough to be read before they strike
            this.light(guard.centerX - camX, guard.y + 22 - camY, boss ? 140 : guard.isEngaged ? 96 : 66, boss ? 0.8 : 0.6);
        }
        if (world.seeker && session.run.seekerChoice !== 'left') this.light(world.seeker.x - camX, world.seeker.y + 24 - camY, 100, 0.7);
    }
}

/** The Owl lifts from its perch into Kael's hands, and the dark gives way. */
export function drawTriumph(ctx: CanvasRenderingContext2D, session: LevelSession, camX: number, camY: number, age: number): void {
    const rise = Math.min(1, age / 1.4);
    const x = (session.player.centerX - camX) * ZOOM;
    const y = (session.player.y - camY) * ZOOM - 30 - rise * 50;
    ctx.fillStyle = `rgba(6,5,18,${0.45 * rise})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    glow(ctx, '#ffd978', x, y, 140 + rise * 240, 0.55);
    for (let i = 0; i < 12; i++) {
        const a = age * 0.5 + (i * Math.PI) / 6;
        const reach = 90 + rise * (i % 2 ? 130 : 220);
        stroke(ctx, [[x + Math.cos(a) * 50, y + Math.sin(a) * 50], [x + Math.cos(a) * reach, y + Math.sin(a) * reach]], 'rgba(255,224,150,0.28)', 5);
    }
    drawOwl(ctx, x, y, age, 1.4 + rise * 0.8);
}
