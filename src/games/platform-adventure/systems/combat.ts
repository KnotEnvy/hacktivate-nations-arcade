// Who hit whom this frame. Changes health and guard state; the game adds the
// sound, sparks and score.
import { SCORING } from '../core/config';
import type { Guard } from '../entities/Guard';
import type { Player } from '../entities/Player';

export type CombatEvent =
    | { type: 'clash' | 'clank' | 'stagger' | 'ko'; guard: Guard }
    | { type: 'wound'; guard: Guard; killed: boolean; counter: boolean }
    | { type: 'parry'; guard: Guard; scored: boolean }
    | { type: 'hurt'; guard: Guard; damage: number; died: boolean };

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (box: Box, t: { left: number; right: number; top: number; bottom: number }): boolean =>
    box.x < t.right && box.x + box.w > t.left && box.y < t.bottom && box.y + box.h > t.top;

function strike(player: Player, guard: Guard): CombatEvent | null {
    const away = guard.centerX >= player.centerX ? 1 : -1;
    if (player.attackBlade) {
        if (guard.isBlocking) return { type: 'clash', guard };
        const counter = guard.parried;
        const damage = guard.type === 'recruit' ? guard.maxHealth : player.inventory.hasHeart ? 2 : 1;
        const result = guard.takeDamage(damage);
        if (result === 'ignored') return null;
        guard.walk(away * 10);
        return { type: 'wound', guard, counter, killed: result === 'killed' };
    }
    // Fists only trouble the lightly armoured.
    if (guard.type === 'recruit') {
        const counter = guard.parried;
        const result = guard.takeDamage(1);
        if (result === 'ignored') return null;
        guard.walk(away * 18);
        if (result === 'killed') {
            guard.knockOut();
            return { type: 'ko', guard };
        }
        return { type: 'wound', guard, counter, killed: false };
    }
    if (guard.type === 'soldier') {
        guard.punchHitCount++;
        if (guard.punchHitCount % 3 === 0) {
            guard.stagger();
            guard.walk(away * 24);
            return { type: 'stagger', guard };
        }
    }
    return { type: 'clank', guard };
}

export function resolveCombat(player: Player, guards: Guard[]): CombatEvent[] {
    const events: CombatEvent[] = [];
    const swing = player.attackHitbox;
    if (swing) {
        for (const guard of guards) {
            if (!guard.isAlive || guard.state === 'knocked_out') continue;
            if (guard.lastSwingTaken === swing.swing || !overlaps(swing, guard)) continue;
            guard.lastSwingTaken = swing.swing;
            const event = strike(player, guard);
            if (event) events.push(event);
        }
    }
    for (const guard of guards) {
        const blade = guard.attackHitbox;
        if (!blade || !player.isAlive) continue;
        if (guard.lastSwingLanded === blade.swing || !overlaps(blade, player)) continue;
        if (player.isBlocking && !guard.attackIgnoresBlock) {
            guard.lastSwingLanded = blade.swing;
            const scored = guard.blocksScored < SCORING.SCORED_BLOCKS_PER_GUARD;
            if (scored) guard.blocksScored++;
            guard.onAttackBlocked();
            events.push({ type: 'parry', guard, scored });
            continue;
        }
        if (player.invulnTimer > 0) continue;
        guard.lastSwingLanded = blade.swing;
        player.hurtDirection = guard.facingRight ? 1 : -1;
        const damage = guard.attackDamage;
        const died = player.takeDamage(damage, guard.attackIgnoresBlock);
        events.push({ type: 'hurt', guard, damage, died });
    }
    return events;
}
