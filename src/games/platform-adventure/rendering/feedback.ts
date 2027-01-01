// What each thing that happens looks, sounds and feels like. Every impact gets
// a sound, something to see and a change of timing.
import type { HitStop } from '@/games/shared/fx/juice';
import type { CavernSound } from '../audio/sfx';
import { VIEW_W } from '../core/config';
import { TILE_SIZE as T } from '../data/TileTypes';
import type { Guard } from '../entities/Guard';
import type { PlayerEvent } from '../entities/Player';
import type { CombatEvent } from '../systems/combat';
import type { LevelSession, SessionEvent } from '../systems/level';
import type { Camera } from './Camera';
import type { Effects } from './effects';
import type { HudState } from './hud';
import type { Theme } from './theme';

export interface Stage {
    sound: CavernSound;
    effects: Effects;
    camera: Camera;
    hud: HudState;
    hitStop: HitStop;
    theme: Theme;
    music(track: 'epic_tension' | 'action_intense' | 'epic_heroic'): void;
}

const ITEM_NAMES: Record<string, string> = {
    item_sword: 'Ancient Blade', item_armor: 'Iron Armor', item_boots: 'Dash Boots', item_heart: 'Crystal Heart',
};

/** Where a sound sits across the screen, from where it happens. */
const pan = (session: LevelSession, x: number): number =>
    Math.max(-0.9, Math.min(0.9, (x - session.player.centerX) / (VIEW_W / 2)));

const near = (session: LevelSession, x: number, y: number): number =>
    Math.max(0, 1 - Math.hypot(x - session.player.centerX, y - session.player.centerY) / (T * 9));

export function react(events: readonly SessionEvent[], session: LevelSession, stage: Stage): void {
    const { sound, effects, camera, hud } = stage;
    const player = session.player;
    for (const e of events) {
        switch (e.type) {
            case 'player': onPlayer(e.event, session, stage); break;
            case 'guard': {
                const g = e.guard;
                const at = { pan: pan(session, g.centerX), volume: 0.35 + near(session, g.centerX, g.y) * 0.65 };
                if (e.event.type === 'alerted') sound.play('guardAlert', at);
                else if (e.event.type === 'windup') sound.play('windup', { ...at, rate: g.type === 'recruit' ? 0.85 : g.type === 'shadow' ? 1.25 : 1 });
                else if (e.event.type === 'swing') sound.play('swingBlade', { ...at, rate: 0.7 });
                else {
                    sound.play('bossRise', { rate: 1.3 });
                    effects.burst(g.centerX, g.y + 24, '#c46bff', 26, 260, 'shard');
                    effects.flashScreen('#7a2fd0', 0.3, 0.4);
                    camera.shakePreset('PHASE_CHANGE');
                }
                break;
            }
            case 'combat': onCombat(e.event, session, stage); break;
            case 'trap': {
                const x = e.trap.x + T / 2;
                const volume = near(session, x, e.trap.y);
                if (volume <= 0) break;
                const at = { volume, pan: pan(session, x) };
                if (e.event === 'spring') sound.play('spikes', at);
                else if (e.event === 'snap') sound.play('snap', at);
                else if (e.event === 'crack') sound.play('crack', at);
                else {
                    sound.play('crumble', at);
                    effects.dust(x, e.trap.y + 10, 8, 90);
                }
                break;
            }
            case 'trapHit':
                sound.play('hurt');
                sound.play('bite');
                effects.burst(player.centerX, player.centerY, '#ff8a7a', 18, 260, 'spark');
                effects.impact(player.centerX, player.centerY, '#ff8a7a', 1.3);
                effects.flashScreen('#f87171', 0.28, 0.25);
                camera.shakePreset('TRAP_HIT');
                stage.hitStop.trigger(0.09);
                hud.hurtPulse = 0.35;
                break;
            case 'graze':
                sound.play('hurt');
                sound.play('mantle');
                effects.burst(player.centerX, player.feetY, '#ff8a7a', 10, 180, 'spark');
                effects.flashScreen('#f87171', 0.18, 0.2);
                effects.popup(player.centerX, player.y - 14, 'Grazed', '#ffb4aa');
                camera.shakePreset('PLAYER_HURT');
                stage.hitStop.trigger(0.06);
                hud.hurtPulse = 0.35;
                break;
            case 'collect': {
                const { item, points } = e;
                const gain = points ? `+${points}` : '';
                if (item.type === 'gem') {
                    sound.gem();
                    effects.burst(item.x, item.y, stage.theme.crystal, 12, 170, 'shard');
                    effects.popup(item.x, item.y - 18, gain);
                    hud.gemPulse = 0.25;
                } else if (item.type === 'time') {
                    sound.play('timeCrystal');
                    effects.burst(item.x, item.y, '#bfe9ff', 10, 140);
                    effects.popup(item.x, item.y - 18, '+15s', '#bfe9ff');
                } else if (item.type === 'potion_hp' || item.type === 'potion_max') {
                    sound.play('potion');
                    effects.burst(player.centerX, player.centerY, '#8dffba', 16, 130);
                    effects.popup(player.centerX, player.y - 12, item.type === 'potion_max' ? 'Vigour +1' : 'Healed', '#8dffba');
                } else {
                    sound.play('relic');
                    effects.flashScreen('#e8f6ff', 0.35, 0.5);
                    effects.burst(item.x, item.y, '#e8f6ff', 24, 220, 'shard');
                    effects.popup(player.centerX, player.y - 24, ITEM_NAMES[item.type] ?? 'Relic');
                    stage.hitStop.trigger(0.12);
                }
                break;
            }
            case 'plate':
                sound.play('plate');
                effects.dust(player.centerX, player.feetY, 6, 70);
                break;
            case 'gate':
                sound.play('gate', { pan: pan(session, (e.gate.tileX + 0.5) * T) });
                effects.dust((e.gate.tileX + 0.5) * T, (e.gate.tileY + 1) * T, 10, 80);
                camera.shake(3, 0.5, 30);
                break;
            case 'secret':
                sound.play('secret');
                effects.burst(e.x, e.y, stage.theme.crystal, 22, 160, 'shard');
                effects.popup(e.x, e.y - 26, '+250');
                hud.toast = { text: 'Hidden alcove found', left: 2.4 };
                break;
            case 'bossEngaged':
                sound.play('bossRise');
                stage.music('action_intense');
                break;
            case 'bossLost':
                stage.music('epic_tension');
                break;
            case 'bossDown': {
                const shadow = e.guard.type === 'shadow';
                sound.play('bossFall');
                stage.music('epic_heroic');
                camera.shakePreset(shadow ? 'SHADOW_DEATH' : 'CAPTAIN_DEATH');
                effects.flashScreen(shadow ? '#8a4bff' : '#bff4ff', 0.5, 0.8);
                effects.burst(e.guard.centerX, e.guard.y + 24, shadow ? '#c46bff' : '#9ff0ff', 60, 340, 'shard');
                effects.burst(e.guard.centerX, e.guard.y + 24, '#ffffff', 30, 240, 'spark');
                stage.hitStop.trigger(0.15);
                break;
            }
            case 'banner':
                hud.banner = { text: e.text, left: 2.6 };
                break;
            case 'bark':
                hud.bark = { speaker: e.speaker, text: e.text, left: 3.8 };
                sound.play(e.speaker === 'kael' ? 'voiceMid' : 'voiceLow', { rate: e.speaker === 'shadow' ? 0.7 : 1 });
                break;
            case 'locked':
                sound.play('uiNo');
                hud.toast = { text: 'The Captain holds this door', left: 2.2 };
                break;
            default:
                break;
        }
    }
}

function onPlayer(event: PlayerEvent, session: LevelSession, stage: Stage): void {
    const { sound, effects, camera } = stage;
    const player = session.player;
    switch (event.type) {
        case 'jump':
            sound.play('jump');
            effects.dust(player.centerX, player.feetY, 5, 80);
            break;
        case 'land': {
            const hard = event.impact > 480;
            if (event.impact < 120) break;
            sound.play(hard ? 'landHard' : 'landSoft');
            effects.dust(player.centerX, player.feetY, hard ? 14 : 6, hard ? 180 : 90);
            // The floor answers to his weight
            effects.thud(player.centerX, player.feetY, hard ? 1.25 : 0.7);
            if (hard) camera.shakePreset('LANDING_IMPACT');
            break;
        }
        case 'mantle':
            sound.play('mantle');
            effects.dust(player.centerX + (player.facingRight ? 12 : -12), player.y + 30, 4, 40);
            break;
        case 'dash':
            sound.play('dash');
            effects.burst(player.centerX, player.centerY, '#9fe8ff', 14, 200, 'spark', player.facingRight ? -1 : 1);
            break;
        case 'drop': sound.play('stepLedge'); break;
        case 'block': sound.play('clank', { volume: 0.35, rate: 1.4 }); break;
        case 'stance': sound.play('stepStone', { volume: 0.8, rate: 1.3 }); break;
        case 'draw': sound.play('clash', { volume: 0.5, rate: 1.35 }); break;
        case 'sheathe': sound.play('clank', { volume: 0.45, rate: 1.1 }); break;
        case 'raised': sound.play('uiPick'); break;
        case 'swing': sound.play(event.blade ? 'swingBlade' : 'swingFist'); break;
    }
}

const sparkOf = (guard: Guard): string =>
    guard.type === 'shadow' ? '#d79bff' : guard.type === 'captain' ? '#bff4ff' : '#ffe9b0';

function onCombat(event: CombatEvent, session: LevelSession, stage: Stage): void {
    const { sound, effects, camera, hitStop, hud } = stage;
    const player = session.player;
    const guard = event.guard;
    const gx = guard.centerX;
    const gy = guard.y + 24;
    const dir = gx >= player.centerX ? 1 : -1;
    const boss = guard.type === 'captain' || guard.type === 'shadow';
    switch (event.type) {
        case 'wound':
            sound.play(player.attackBlade ? 'bite' : 'punchHit', { pan: pan(session, gx) });
            effects.burst(gx, gy, sparkOf(guard), event.counter ? 20 : 12, 260, 'spark', dir);
            effects.burst(gx, gy, '#cfe2ff', 6, 160, 'shard', dir);
            // Where the blow landed, larger the more it counted for
            effects.impact(gx - dir * 6, gy - 2, sparkOf(guard), event.killed ? 1.7 : event.counter ? 1.4 : 1.1);
            camera.shakePreset(boss ? 'HIT_ENEMY' : 'GUARD_DEATH');
            hitStop.trigger(event.killed ? 0.12 : event.counter ? 0.1 : 0.06);
            if (event.counter) effects.popup(gx, guard.y - 14, 'COUNTER', '#bff6ff');
            if (event.killed) {
                sound.play('guardFall', { pan: pan(session, gx) });
                effects.burst(gx, gy, '#9fb4d8', 24, 240, 'shard');
                effects.popup(gx, guard.y - 30, '+200');
            }
            break;
        case 'clash':
            sound.play('clash', { pan: pan(session, gx) });
            effects.burst(gx - dir * 10, gy - 4, '#fff2c0', 14, 240, 'spark', -dir);
            effects.impact(gx - dir * 12, gy - 4, '#fff2c0', 0.9);
            camera.shakePreset('BLOCK_CLASH');
            hitStop.trigger(0.05);
            effects.popup(gx, guard.y - 14, 'Guarded', '#ffe9b0');
            break;
        case 'clank':
            sound.play('clank', { pan: pan(session, gx) });
            effects.burst(gx - dir * 8, gy, '#c8d0dc', 6, 150, 'spark', -dir);
            hitStop.trigger(0.02);
            break;
        case 'stagger':
            sound.play('punchHit', { rate: 0.75 });
            effects.burst(gx, gy, '#ffe9b0', 12, 220, 'spark', dir);
            effects.impact(gx - dir * 6, gy - 2, '#ffe9b0', 1.1);
            effects.popup(gx, guard.y - 14, 'Staggered', '#ffe9b0');
            camera.shakePreset('GUARD_DEATH');
            hitStop.trigger(0.07);
            break;
        case 'ko':
            sound.play('punchHit', { rate: 0.6 });
            sound.play('landHard', { volume: 0.6 });
            effects.popup(gx, guard.y - 14, 'Out cold', '#ffe9b0');
            effects.dust(gx, guard.bottom, 10, 120);
            effects.impact(gx - dir * 6, gy - 6, '#ffe9b0', 1.4);
            effects.thud(gx, guard.bottom, 1.2);
            hitStop.trigger(0.1);
            break;
        case 'parry':
            sound.play('parry');
            effects.burst(player.centerX + dir * 16, player.centerY - 6, '#dffcff', 22, 280, 'spark');
            // Steel turned aside, right on the guard he holds up
            effects.impact(player.centerX + dir * 18, player.centerY - 6, '#dffcff', 1.6);
            effects.flashScreen('#dffcff', 0.18, 0.18);
            camera.shakePreset('BLOCK_CLASH');
            hitStop.trigger(0.11);
            effects.popup(player.centerX, player.y - 14, event.scored ? 'PARRY +50' : 'PARRY', '#bff6ff');
            break;
        case 'hurt':
            sound.play('hurt');
            if (event.died) sound.play('die');
            effects.burst(player.centerX, player.centerY, '#ff8a7a', 14, 220, 'spark', -dir);
            effects.impact(player.centerX + dir * 6, player.centerY - 4, '#ff8a7a', 1.2);
            effects.flashScreen('#f87171', 0.22, 0.25);
            camera.shakePreset('PLAYER_HURT');
            hitStop.trigger(0.05 + event.damage * 0.03);
            hud.hurtPulse = 0.35;
            break;
    }
}
