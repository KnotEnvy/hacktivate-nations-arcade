// Comfort and accessibility choices every game must respect. Read at draw
// time with getPlayerSettings(); the shell owns the controls that change them.

export interface PlayerSettings {
  /** Fewer moving backgrounds, no parallax sway, no zoom punches. */
  reducedMotion: boolean;
  /** 0..1 multiplier on camera shake. Always 0 with reducedMotion. */
  screenShake: number;
  /** False caps full-screen flashes to a soft tint. */
  flashes: boolean;
  /** Stronger outlines and shape cues on anything told apart by colour. */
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

export function getPlayerSettings(): PlayerSettings {
  if (cached) return cached;
  const base = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<
      string,
      unknown
    >;
    for (const key of ['reducedMotion', 'flashes', 'highContrast'] as const) {
      if (typeof raw[key] === 'boolean') base[key] = raw[key];
    }
    if (
      typeof raw.screenShake === 'number' &&
      Number.isFinite(raw.screenShake)
    ) {
      base.screenShake = Math.max(0, Math.min(1, raw.screenShake));
    }
  } catch {
    // Unreadable settings fall back to the defaults.
  }
  if (base.reducedMotion) base.screenShake = 0;
  cached = base;
  return base;
}

export function updatePlayerSettings(patch: Partial<PlayerSettings>): void {
  const next = { ...getPlayerSettings(), ...patch };
  if (next.reducedMotion) next.screenShake = 0;
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: the choice still applies to this visit.
  }
  listeners.forEach(fn => fn());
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
}
