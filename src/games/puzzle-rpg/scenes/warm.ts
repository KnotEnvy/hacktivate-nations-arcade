// Paint what a fight will need before it needs it, a little each frame, so a
// first lunge or flinch never stalls.

import type { EnemyLook } from '../content/enemies';
import type { HeroId } from '../content/heroes';
import { foeArt, stageScale } from '../render/foes';
import { figureJobs, portraitJob, type Figure, type Mood, type Pose } from '../render/heroes';
import { paintSoon, settle } from '../render/paint';
import { battleBackdrop } from '../render/scenery';

// The looks the battle stage asks for, the soonest needed first. Each comes with
// the portrait the party bar shows beside it, if that is a new one.
const STANCES: ReadonlyArray<{ look: readonly [Mood, Pose]; face?: readonly [Mood, boolean] }> = [
  { look: ['calm', 'idle'], face: ['calm', false] },
  { look: ['fierce', 'attack'], face: ['fierce', false] },
  { look: ['hurt', 'hurt'], face: ['hurt', false] },
  { look: ['glad', 'win'] },
  { look: ['hurt', 'idle'] },
  { look: ['hurt', 'down'], face: ['hurt', true] },
];

/** Ready the fight ahead: its backdrop, these creatures, and the party in every stance. */
export function warmFight(region: number, party: readonly HeroId[], foes: readonly EnemyLook[]): void {
  paintSoon([
    () => settle(battleBackdrop(region)),
    ...[...new Set(foes)].map(look => () => settle(foeArt(look, stageScale(look)).image)),
    ...STANCES.flatMap(({ look, face }) =>
      party.flatMap(id => [
        ...figureJobs(id, 1, [look]),
        ...(face ? [portraitJob(id, 33, face[0], face[1])] : []),
      ])
    ),
    // The reward screen stands them smaller.
    ...party.flatMap(id => figureJobs(id, 0.72, [['glad', 'win'], ['glad', 'idle']])),
  ]);
}

/** Ready a scene's speakers, in the order they speak: lit at the front, then stepped back. */
export function warmScene(lines: ReadonlyArray<readonly [Figure, Mood]>): void {
  paintSoon([
    ...lines.flatMap(([who, mood]) => figureJobs(who, 2.05, [[mood, 'idle']])),
    ...[...new Set(lines.map(([who]) => who))].flatMap(who => figureJobs(who, 1.55, [['calm', 'idle']])),
  ]);
}
