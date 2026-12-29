// One game's save on this device. Two tabs can hold the same save, so a tab that
// would write over progress it has never read puts its copy to one side instead,
// and the player chooses between them.

import { readDevice, removeDevice, writeDevice } from '@/lib/deviceStorage';

const sideKey = (key: string): string => `hna-save-side:${key}`;
const timeKey = (key: string): string => `hna-save-time:${key}`;

/** What this tab last read from or wrote to each slot. */
const seen = new Map<string, string | null>();
const listeners = new Set<(key: string) => void>();

/** For a game about to play from this save. */
export const openSlot = (key: string): string | null => {
  const text = readDevice(key);
  seen.set(key, text);
  return text;
};

/** For a game saving. False when the device would not take it. */
export const saveSlot = (key: string, text: string): boolean => {
  const current = readDevice(key);
  const known = seen.get(key);
  const changedElsewhere =
    known !== undefined && current !== null && current !== known && current !== text;
  const target = changedElsewhere ? sideKey(key) : key;
  const written = writeDevice(target, text);
  if (!changedElsewhere) seen.set(key, text);
  writeDevice(timeKey(target), new Date().toISOString());
  listeners.forEach(listener => listener(key));
  return written;
};

/** For the sync layer, when no game in this tab is playing from the slot. */
export const replaceSlot = (key: string, text: string, savedAt: string | null): boolean => {
  const written = writeDevice(key, text);
  if (savedAt) writeDevice(timeKey(key), savedAt);
  else removeDevice(timeKey(key));
  return written;
};

export const peekSlot = (key: string): string | null => readDevice(key);
export const slotTime = (key: string): string | null => readDevice(timeKey(key));

/** The copy an out-of-date tab put to one side. */
export const peekSide = (key: string): string | null => readDevice(sideKey(key));
export const sideTime = (key: string): string | null => slotTime(sideKey(key));
export const clearSide = (key: string): void => {
  removeDevice(sideKey(key));
  removeDevice(timeKey(sideKey(key)));
};

/** Called with the slot's key after every save a game makes in this tab. */
export const onSlotSaved = (listener: (key: string) => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
