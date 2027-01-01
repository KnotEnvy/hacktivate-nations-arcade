// How the browser writes names. The rule itself is in the database: supabase/tests.

import { createSupabaseAccessTokenClient } from '@/lib/supabase';
import { SupabaseArcadeService } from '@/services/SupabaseArcadeService';

jest.mock('@/lib/supabase', () => ({ createSupabaseAccessTokenClient: jest.fn() }));

type Row = Record<string, unknown>;

/** The profiles table with the trigger of 010, as the SQL behaves. */
const database = (rows: Row[] = [], refused = ['bad']) => {
  const bad = (name: unknown) => refused.includes(String(name));
  const refusal = { data: null, error: { code: 'P0001', message: 'username_refused' } };
  const client = {
    rpc: jest.fn(async (_name: string, args: Row) => ({ data: !bad(args._name), error: null as unknown })),
    from: () => {
      let id: unknown;
      let change: Row | null = null;
      let answer: unknown;
      const query = {
        select: () => query,
        eq: (_: string, value: unknown) => {
          id = value;
          return query;
        },
        update: (value: Row) => {
          change = value;
          return query;
        },
        upsert: (value: Row, options: { ignoreDuplicates?: boolean }) => {
          const row = rows.find(other => other.id === value.id);
          if (!row) rows.push({ ...value, username: bad(value.username) ? 'Player' : value.username });
          else if (!options.ignoreDuplicates) {
            if (bad(value.username) && row.username !== value.username) answer = refusal;
            else Object.assign(row, value);
          }
          return query;
        },
        single: () => query,
        then: (resolve: (value: unknown) => unknown) => {
          const row = rows.find(other => other.id === id);
          if (change && row) {
            if (bad(change.username) && row.username !== change.username) return resolve(refusal);
            Object.assign(row, change);
          }
          return resolve(answer ?? { data: row ? { ...row } : null, error: null });
        },
      };
      return query;
    },
  };
  jest.mocked(createSupabaseAccessTokenClient).mockReturnValue(client as never);
  return { client, service: new SupabaseArcadeService(client as never), rows };
};

const options = { accessToken: 't' };

describe('usernames from the browser', () => {
  it('a new account with a refused name is made, as Player', async () => {
    const { service } = database();
    await expect(service.createProfile({ id: 'u', username: 'bad' }, options)).resolves.toMatchObject({ username: 'Player' });
  });

  it('making an account the server has just made changes nothing and does not fail', async () => {
    const { service, rows } = database([{ id: 'u', username: 'Player' }]);
    await expect(service.createProfile({ id: 'u', username: 'bad' }, options)).resolves.toMatchObject({ username: 'Player' });
    expect(rows).toEqual([{ id: 'u', username: 'Player' }]);
  });

  it('odd sign-up data still makes an account', async () => {
    const { service } = database();
    await expect(
      service.createProfile({ id: 'u', username: { odd: 1 } as never }, options)
    ).resolves.toMatchObject({ username: 'Player' });
  });

  it('renames, and says when a name is refused or could not be saved', async () => {
    const { service, rows } = database([{ id: 'u', username: 'Ada' }]);
    await expect(service.renameProfile('u', ' Bo ', options)).resolves.toBe('Bo');
    await expect(service.renameProfile('u', 'bad', options)).resolves.toBeNull();
    expect(rows[0].username).toBe('Bo');
    await expect(service.renameProfile('nobody', 'Cy', options)).rejects.toThrow();
  });

  it('syncing the avatar never sends a name, so it cannot undo a rename made elsewhere', async () => {
    const { service, rows } = database([{ id: 'u', username: 'bad', avatar: 'a' }]);
    await service.updateAvatar('u', 'b', options);
    expect(rows).toEqual([{ id: 'u', username: 'bad', avatar: 'b', updated_at: expect.any(String) }]);
  });

  it('answers whether a name may be used, and lets it through when it cannot ask', async () => {
    const { service, client } = database();
    await expect(service.usernameAllowed('Ada')).resolves.toBe(true);
    await expect(service.usernameAllowed('bad')).resolves.toBe(false);
    client.rpc.mockResolvedValueOnce({ data: null as never, error: { code: 'PGRST202' } });
    await expect(service.usernameAllowed('bad')).resolves.toBe(true);
    client.rpc.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(service.usernameAllowed('bad')).resolves.toBe(true);
  });
});
