// Turning a wave script into a timetable, and writing new ones for endless.

import { ENEMIES } from '../content/enemies';
import { MAPS, type MapDef } from '../content/maps';
import type { EnemyKind, Spawn } from './types';

export interface Group {
  kind: EnemyKind;
  count: number;
  gap: number;
  delay: number;
  door: number;
}

const GROUP = /^([a-z]+)\*(\d+)(?:@([\d.]+))?(?:\+([\d.]+))?(?:#(\d))?$/;

export function parseWave(script: string): Group[] {
  return script
    .trim()
    .split(/\s+/)
    .map(token => {
      const m = GROUP.exec(token);
      if (!m || !(m[1] in ENEMIES)) {
        throw new Error(`Bad wave group: ${token}`);
      }
      return {
        kind: m[1] as EnemyKind,
        count: Number(m[2]),
        gap: Number(m[3] ?? 1),
        delay: Number(m[4] ?? 0),
        door: Number(m[5] ?? 0),
      };
    });
}

export function schedule(groups: readonly Group[], doors: number): Spawn[] {
  const out: Spawn[] = [];
  for (const g of groups) {
    for (let i = 0; i < g.count; i++) {
      out.push({
        kind: g.kind,
        at: g.delay + i * g.gap,
        entry: g.door < doors ? g.door : 0,
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Every kind a sheet ever sends, in order of first appearance. */
export function mapRoster(map: MapDef): EnemyKind[] {
  const kinds: EnemyKind[] = [];
  for (const wave of map.waves) {
    for (const g of parseWave(wave)) {
      if (!kinds.includes(g.kind)) kinds.push(g.kind);
    }
  }
  return kinds;
}

const BOSSES: EnemyKind[] = ['tick', 'roller', 'dragon', 'musicbox'];

/** Waves past the last one: the same sheet, ever busier. */
export function endlessWave(mapIndex: number, wave: number): Group[] {
  const map = MAPS[mapIndex];
  const extra = wave - map.waves.length;
  const roster = mapRoster(map).filter(k => !ENEMIES[k].boss);
  const flyers: EnemyKind[] = extra >= 2 ? ['spinner', 'plane'] : [];
  const pool = [...new Set([...roster, ...flyers])];
  const doors = Math.max(1, map.layout.join('').replace(/[^123]/g, '').length);
  const groups: Group[] = [];
  const picks = 3 + Math.min(2, Math.floor(extra / 8));
  for (let i = 0; i < picks; i++) {
    const kind = pool[(extra * 3 + i * 5 + mapIndex) % pool.length];
    const def = ENEMIES[kind];
    // Cheap toys come in droves, tough ones in squads.
    const count = Math.max(3, Math.round((620 + extra * 45) / (def.hp + 30)));
    groups.push({
      kind,
      count: Math.min(36, count),
      gap: def.hp < 40 ? 0.3 : 0.9,
      delay: i * 3,
      door: (extra + i) % doors,
    });
  }
  if (extra % 6 === 5) {
    groups.push({
      kind: BOSSES[Math.floor(extra / 6) % BOSSES.length],
      count: 1,
      gap: 1,
      delay: 6,
      door: extra % doors,
    });
  }
  return groups;
}

export function waveGroups(mapIndex: number, wave: number): Group[] {
  const map = MAPS[mapIndex];
  return wave < map.waves.length
    ? parseWave(map.waves[wave])
    : endlessWave(mapIndex, wave);
}
