/**
 * Settings that belong to this machine, not the account: latency, speed, keys.
 * Kept out of the cloud save on purpose.
 */
import { LANES } from '../chart/types';
import { DEFAULT_MODS, type Modifiers } from '../systems/score';

const KEY = 'hna-rhythm-device';

export interface DeviceSettings {
  /** 1-10 */
  speed: number;
  /** Seconds the player's strikes read late; from calibration. */
  inputOffset: number;
  /** Seconds the picture is shifted against the music. */
  visualOffset: number;
  calibrated: boolean;
  keys: string[];
  hitSounds: boolean;
  mods: Modifiers;
}

export const DEFAULT_KEYS: readonly string[] = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];

export const freshSettings = (): DeviceSettings => ({
  speed: 5,
  inputOffset: 0,
  visualOffset: 0,
  calibrated: false,
  keys: [...DEFAULT_KEYS],
  hitSounds: true,
  mods: { ...DEFAULT_MODS },
});

const within = (v: unknown, low: number, high: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.max(low, Math.min(high, v))
    : fallback;

/** Keys the game keeps for menus and the shell. */
export const RESERVED_KEYS = ['KeyP', 'Escape', 'Enter', 'Backspace', 'Tab'];

export function parseSettings(raw: unknown): DeviceSettings {
  const out = freshSettings();
  if (typeof raw !== 'object' || raw === null) return out;
  const r = raw as Record<string, unknown>;
  out.speed = Math.round(within(r.speed, 1, 10, out.speed));
  out.inputOffset = within(r.inputOffset, -0.25, 0.35, 0);
  out.visualOffset = within(r.visualOffset, -0.2, 0.2, 0);
  out.calibrated = r.calibrated === true;
  if (
    Array.isArray(r.keys) &&
    r.keys.length === LANES &&
    r.keys.every(
      k => typeof k === 'string' && k && !RESERVED_KEYS.includes(k)
    ) &&
    new Set(r.keys).size === LANES
  ) {
    out.keys = [...(r.keys as string[])];
  }
  out.hitSounds = r.hitSounds !== false;
  if (typeof r.mods === 'object' && r.mods !== null) {
    const m = r.mods as Record<string, unknown>;
    if (m.timing === 'relaxed' || m.timing === 'strict') {
      out.mods.timing = m.timing;
    }
    out.mods.mirror = m.mirror === true;
    out.mods.fade = m.fade === true;
    out.mods.noFail = m.noFail === true;
  }
  return out;
}

export function loadSettings(): DeviceSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return parseSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return freshSettings();
  }
}

export function storeSettings(settings: DeviceSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private mode: the choice still applies to this visit.
  }
}
