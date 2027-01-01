/** A run for a game the server does not have as unlocked yet. */
import { TrustedProgressionRequestError } from '@/services/SupabaseArcadeService';
import { SupabaseSyncOutbox } from '@/services/SupabaseSyncOutbox';

const REASON = 'Coastline Turbo is not unlocked on this account.';
const notUnlocked = () => new TrustedProgressionRequestError(REASON, 409, 'not_unlocked');

const run = (id: string) => ({
  kind: 'trusted-session-record' as const,
  payload: { gameId: 'speed-racer', score: 10, pickups: 1, timePlayedMs: 1000, clientMutationId: id },
});
const unlock = { kind: 'trusted-game-unlock' as const, payload: { gameId: 'speed-racer' } };

const setup = () => {
  const sent: string[] = [];
  let owned = false;
  const service = {
    recordTrustedGameSession: jest.fn(async (payload: { clientMutationId?: string }) => {
      sent.push(`run ${payload.clientMutationId}`);
      if (!owned && payload.clientMutationId !== 'owned') throw notUnlocked();
      return { balance: 1 };
    }),
    unlockGameTrusted: jest.fn(async () => {
      sent.push('unlock');
      owned = true;
      return { balance: 0, unlockedTiers: [0], unlockedGames: ['speed-racer'] };
    }),
  };
  return { sent, service: service as never, outbox: new SupabaseSyncOutbox('user-1') };
};

describe('a run waiting for its unlock', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  test('lets the unlock behind it through, then goes in the same flush', async () => {
    const { outbox, service, sent } = setup();
    outbox.enqueue(run('early'));
    outbox.enqueue(unlock);
    const onSessionRecorded = jest.fn();

    const result = await outbox.flush(service, 'token', { onSessionRecorded });

    expect(sent).toEqual(['run early', 'unlock', 'run early']);
    expect(result.remaining).toBe(0);
    expect(onSessionRecorded).toHaveBeenCalledTimes(1);
  });

  test('is kept, holds nothing up, and tells whoever is waiting why', async () => {
    const { outbox, service, sent } = setup();
    const first = outbox.enqueue(run('early'));
    outbox.enqueue(run('owned'));
    const answer = outbox.waitFor(first.id);
    const onSessionRejected = jest.fn();

    await outbox.flush(service, 'token', { onSessionRejected });

    await expect(answer).resolves.toEqual({ status: 'waiting', held: REASON });
    expect(sent).toEqual(['run early', 'run owned']);
    expect(outbox.getPendingCount()).toBe(1);
    expect(onSessionRejected).not.toHaveBeenCalled();
  });

  test('is refused plainly after a day without the unlock', async () => {
    const { outbox, service } = setup();
    outbox.enqueue(run('early'));
    const later = Date.now() + 25 * 60 * 60 * 1000;
    jest.spyOn(Date, 'now').mockReturnValue(later);
    const onSessionRejected = jest.fn();

    await outbox.flush(service, 'token', { onSessionRejected });

    expect(onSessionRejected).toHaveBeenCalledWith(REASON);
    expect(outbox.getPendingCount()).toBe(0);
  });
});
