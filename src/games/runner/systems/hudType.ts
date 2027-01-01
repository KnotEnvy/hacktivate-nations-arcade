// ===== src/games/runner/systems/hudType.ts =====
//
// The HUD's colours and type, apart from the layouts that use them so the
// wide and the upright layout can both reach them.

/** Design tokens, mirrored from globals.css so canvas can use them. */
export const UI = {
  canvasDeep: '#06070a',
  surface: 'rgba(16, 18, 25, 0.82)',
  surfaceSolid: '#101219',
  line: 'rgba(255, 255, 255, 0.10)',
  lineStrong: 'rgba(255, 255, 255, 0.18)',
  ink: '#edeff5',
  inkMuted: '#a2a9b8',
  // Lifted from the page's #6d7484: on a moving picture that was too dim to read.
  inkFaint: '#8b93a5',
  brand: '#7c6bff',
  brandBright: '#9182ff',
  coin: '#f0b429',
  good: '#34d399',
  warn: '#fbbf24',
  bad: '#f87171',
} as const;

/**
 * next/font exposes the real family name through a CSS variable. Canvas can
 * not read a CSS var inside a font string, so resolve it once here and keep a
 * plain system fallback for jsdom and for the frames before the font loads.
 */
function resolveFamily(variable: string, fallback: string): string {
  try {
    if (typeof document === 'undefined') return fallback;
    // layout.tsx puts the next/font variables on <body>, not on <html>, so
    // read the body first and only fall back to the root element.
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const value = getComputedStyle(el).getPropertyValue(variable).trim();
      if (value) return `${value}, ${fallback}`;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

let displayFamily: string | null = null;
let sansFamily_: string | null = null;
let monoFamily: string | null = null;

/** Orbitron: the wordmark and big numerals only. */
export function displayFont(size: number, weight = 700): string {
  if (displayFamily === null) {
    displayFamily = resolveFamily('--font-orbitron', 'system-ui, sans-serif');
  }
  return `${weight} ${size}px ${displayFamily}`;
}

/** Inter: everything the player reads as prose. */
export function sansFont(size: number, weight = 600): string {
  return `${weight} ${size}px ${sansFamily()}`;
}

/** The resolved Inter family on its own, for callers that build their own
 *  font strings (the score popups draw in the game layer, not the HUD). */
export function sansFamily(): string {
  if (sansFamily_ === null) {
    sansFamily_ = resolveFamily('--font-inter', 'system-ui, sans-serif');
  }
  return sansFamily_;
}

/** JetBrains Mono: anything the player reads as a value. */
export function monoFont(size: number, weight = 600): string {
  if (monoFamily === null) {
    monoFamily = resolveFamily('--font-jetbrains-mono', 'ui-monospace, monospace');
  }
  return `${weight} ${size}px ${monoFamily}`;
}
