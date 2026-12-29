/** The letter a finished run earns on the recap card. */
export interface RunGrade {
  letter: string;
  color: string;
  caption: string;
}

/**
 * Skill counts, not just endurance: distance is the spine, and boss kills,
 * near misses and stomps are weighted heavily enough that a short, sharp run
 * can outgrade a long careful one.
 */
export function gradeRun(run: {
  distance: number;
  bossesDefeated: number;
  pickups: number;
  nearMisses: number;
  enemiesStomped: number;
}): RunGrade {
  const rating =
    run.distance +
    run.bossesDefeated * 1500 +
    run.pickups * 8 +
    run.nearMisses * 40 +
    run.enemiesStomped * 60;
  if (rating >= 12000) return { letter: 'S', color: '#f0b429', caption: 'Untouchable' };
  if (rating >= 8000) return { letter: 'A', color: '#34d399', caption: 'Excellent' };
  if (rating >= 5000) return { letter: 'B', color: '#7c6bff', caption: 'Strong run' };
  if (rating >= 2500) return { letter: 'C', color: '#9182ff', caption: 'Getting there' };
  if (rating >= 1000) return { letter: 'D', color: '#a2a9b8', caption: 'Keep at it' };
  return { letter: 'E', color: '#6d7484', caption: 'Warming up' };
}
