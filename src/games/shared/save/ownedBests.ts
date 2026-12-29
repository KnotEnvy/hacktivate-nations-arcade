// Best scores, one set per account on this device.
//
// Some games used to keep a best under one key for the whole device, so a
// second account saw the first one's. The first account to read such a value
// takes it over; the old key is left exactly as it was.

import { readDevice, writeDevice } from '@/lib/deviceStorage';
import { currentSaveOwner, GameSave } from './GameSave';

type Bests = Record<string, string>;

/** Which account took an old device-wide value over. */
export const claimKey = (legacyKey: string): string => `hna-best-claim:${legacyKey}`;

const parse = (raw: unknown): Bests => {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(
    Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
  );
};

export class OwnedBests {
  private readonly store: GameSave<Bests>;
  /** The account these belong to: whoever was signed in at the first read. */
  private owner: string | null = null;
  private held: Bests = {};

  constructor(gameId: string) {
    this.store = new GameSave<Bests>(gameId, parse);
  }

  /** The best kept under `legacyKey`, the name the device-wide value had. */
  read(legacyKey: string): string | null {
    this.sync();
    if (legacyKey in this.held) return this.held[legacyKey];
    const old = readDevice(legacyKey);
    // Signed out, the old value is shown but stays unclaimed.
    if (old === null || this.owner === 'guest') return old;
    const claimedBy = readDevice(claimKey(legacyKey));
    if (claimedBy !== null && claimedBy !== this.owner) return null;
    writeDevice(claimKey(legacyKey), this.owner!);
    this.write(legacyKey, old);
    return old;
  }

  write(legacyKey: string, value: string): void {
    this.sync();
    this.held = { ...this.held, [legacyKey]: value };
    this.store.store(this.held);
  }

  /**
   * Pick up what another tab has stored. Once someone else is signed in the
   * slot is left where it is: a run belongs to whoever started it.
   */
  private sync(): void {
    const now = currentSaveOwner();
    this.owner ??= now;
    if (now === this.owner) this.held = { ...this.held, ...this.store.load() };
  }
}
