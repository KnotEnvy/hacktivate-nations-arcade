// Paint what the next screens will need before they need it, a little each
// frame, so a click never waits on a painting. Each screen queues what lies
// ahead of it, soonest first.

import type { EnemyLook } from '../content/enemies';
import { HEROES, type HeroId } from '../content/heroes';
import { REGIONS } from '../content/regions';
import { SCENES, type Speaker } from '../content/story';
import { nodeStatus } from '../progress/campaign';
import type { SaveData } from '../progress/save';
import { foeArt, stageScale } from '../render/foes';
import { figureJobs, portraitJob, type Mood, type Pose } from '../render/heroes';
import { settle, type Job } from '../render/paint';
import { backdropJobs, mapSheetJobs } from '../render/scenery';
import { boardJobs } from './battle-view';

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

/** The region behind each scene; scenes not listed are told in the village. */
export const SCENE_REGION: Record<string, number> = {
  'r1-intro': 0, ilse: 0, 'heron-before': 0, 'heron-after': 0,
  'r2-intro': 1, orchard: 1, 'stag-before': 1, 'stag-after': 1,
  'r3-intro': 2, bells: 2, 'warden-before': 2, 'warden-after': 2,
  'r4-intro': 3, moths: 3, 'mother-before': 3, 'mother-after': 3,
  'r5-intro': 4, stair: 4, 'keeper-before': 4, ending: 4,
};

export const moodFor = (speaker: Speaker, line: string): Mood => {
  if (speaker === 'ysolde') return 'hurt';
  if (/[?]$/.test(line)) return 'calm';
  if (/yes\b|warm|Come on/i.test(line)) return 'glad';
  if (/not|Then|Leave|cut|no /i.test(line)) return 'fierce';
  return 'calm';
};

/** A fight: its backdrop, these creatures, and the party in every stance. */
export function fightJobs(region: number, party: readonly HeroId[], foes: readonly EnemyLook[]): Job[] {
  return [
    ...backdropJobs(region),
    ...boardJobs(party.map(id => HEROES[id].element)),
    ...[...new Set(foes)].map(look => () => settle(foeArt(look, stageScale(look)).image)),
    ...STANCES.flatMap(({ look, face }) =>
      party.flatMap(id => [
        ...figureJobs(id, 1, [look]),
        ...(face ? [portraitJob(id, 33, face[0], face[1])] : []),
      ])
    ),
    // The reward screen stands them smaller.
    ...party.flatMap(id => figureJobs(id, 0.72, [['glad', 'win'], ['glad', 'idle']])),
  ];
}

/** A scene's backdrop and its speakers, in the order they speak. */
export function sceneJobs(id: string, from = 0): Job[] {
  const region = SCENE_REGION[id];
  const lines = SCENES[id].lines
    .slice(from)
    .flatMap(([speaker, words]) => (speaker === 'none' ? [] : [[speaker, moodFor(speaker, words)] as const]));
  return [
    ...(region === undefined ? [] : backdropJobs(region)),
    // Lit at the front, then stepped back.
    ...lines.flatMap(([who, mood]) => figureJobs(who, 2.05, [[mood, 'idle']])),
    ...[...new Set(lines.map(([who]) => who))].flatMap(who => figureJobs(who, 1.55, [['calm', 'idle']])),
  ];
}

/** A region's road: its opening words if unheard, the scroll, and the next fights. */
export function roadJobs(save: SaveData, region: number): Job[] {
  const { intro, nodes } = REGIONS[region];
  const open = nodes.filter(n => nodeStatus(save, n) === 'open');
  return [
    ...(save.seen.includes(intro) ? [] : sceneJobs(intro)),
    ...mapSheetJobs(region),
    ...fightJobs(region, save.party, open.flatMap(n => n.foes ?? [])),
  ];
}

/** Where the title's first button leads. */
export function titleJobs(save: SaveData): Job[] {
  if (!save.started) return [...sceneJobs('prologue'), ...roadJobs(save, 0)];
  if (save.place === 'story' && save.story) return sceneJobs(save.story.id, save.story.line);
  if (save.place === 'battle' && save.battle) {
    const { heroes, foes } = save.battle.state;
    const region = REGIONS.findIndex(r => r.nodes.some(n => n.id === save.battle!.node));
    return fightJobs(Math.max(0, region), heroes.map(h => h.id), foes.map(f => f.id));
  }
  if (save.place === 'map') return roadJobs(save, save.region);
  return [];
}
