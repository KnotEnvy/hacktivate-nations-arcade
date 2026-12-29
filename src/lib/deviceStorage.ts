// localStorage that can be full, blocked or shared with other tabs. Anything it
// refuses is kept in memory, so nothing is lost while the page stays open.

const RESERVE_KEY = 'hna-storage-reserve';
/** Space set aside so a finished run still fits when storage is full. */
const RESERVE = '.'.repeat(16 * 1024);

const held = new Map<string, string>();

const read = (key: string): string | null => {
  try {
    return typeof window === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string): boolean => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

/** Set the spare space aside. Call when nothing important is waiting. */
export const keepReserve = (): void => {
  if (read(RESERVE_KEY) === null) write(RESERVE_KEY, RESERVE);
};

/** The newest value, including one that storage refused. */
export const readDevice = (key: string): string | null => held.get(key) ?? read(key);

/** True when the value is on disk; false when only this page still has it. */
export const writeDevice = (key: string, value: string): boolean => {
  if (write(key, value) || (read(RESERVE_KEY) !== null && spendReserve() && write(key, value))) {
    held.delete(key);
    return true;
  }
  held.set(key, value);
  return false;
};

const spendReserve = (): boolean => {
  try {
    localStorage.removeItem(RESERVE_KEY);
    return true;
  } catch {
    return false;
  }
};

export const removeDevice = (key: string): void => {
  held.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Blocked storage has nothing to remove.
  }
};

export const isOnlyInMemory = (key: string): boolean => held.has(key);

/** Every stored key with this prefix, on disk or in memory. */
export const deviceKeys = (prefix: string): string[] => {
  const keys = new Set(held.keys());
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key) keys.add(key);
    }
  } catch {
    // Only the ones in memory, then.
  }
  return [...keys].filter(key => key.startsWith(prefix));
};
