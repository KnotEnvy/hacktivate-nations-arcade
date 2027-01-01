// Comfort and accessibility choices every game must respect. Read at draw
// time with getPlayerSettings(); the shell owns the controls that change them.

export interface PlayerSettings {
  /** Fewer moving backgrounds, no parallax sway, no zoom punches. */
  reducedMotion: boolean;
  /** 0..1 multiplier on camera shake. Always 0 with reducedMotion. */
  screenShake: number;
  /** False means no flashes: nothing strobes, no screen-wide burst of light. */
  flashes: boolean;
  /** Text, players, dangers and pickups stand clearly off the background. */
  highContrast: boolean;
}

const KEY = 'hacktivate-player-settings';
const listeners = new Set<() => void>();
let cached: PlayerSettings | null = null;

function defaults(): PlayerSettings {
  const reduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
  return {
    reducedMotion: reduced,
    screenShake: reduced ? 0 : 1,
    flashes: !reduced,
    highContrast: false,
  };
}

/** Only what the player chose; everything else keeps following the system. */
let choices: Record<string, unknown> | null = null;

function readChoices(): Record<string, unknown> {
  if (choices) return choices;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    choices =
      raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  } catch {
    // Unreadable settings fall back to the defaults.
    choices = {};
  }
  return choices;
}

export function getPlayerSettings(): PlayerSettings {
  if (cached) return cached;
  const base = defaults();
  const raw = readChoices();
  for (const key of ['reducedMotion', 'flashes', 'highContrast'] as const) {
    const value = raw[key];
    if (typeof value === 'boolean') base[key] = value;
  }
  if (typeof raw.screenShake === 'number' && Number.isFinite(raw.screenShake)) {
    base.screenShake = Math.max(0, Math.min(1, raw.screenShake));
  }
  if (base.reducedMotion) base.screenShake = 0;
  cached = base;
  return base;
}

export function updatePlayerSettings(patch: Partial<PlayerSettings>): void {
  choices = { ...readChoices(), ...patch };
  cached = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(choices));
  } catch {
    // Private mode: the choice still applies to this visit.
  }
  listeners.forEach(fn => fn());
}

// Follow the system preference when it changes mid-visit.
if (
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function'
) {
  window
    .matchMedia('(prefers-reduced-motion: reduce)')
    ?.addEventListener?.('change', () => {
      cached = null;
      listeners.forEach(fn => fn());
    });
}

export function onPlayerSettingsChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** For tests. */
export function resetPlayerSettingsCache(): void {
  cached = null;
  choices = null;
}
