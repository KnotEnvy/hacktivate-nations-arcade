import { act, renderHook, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';

jest.mock('@/lib/supabase', () => ({
  getSupabaseBrowserClient: jest.fn(),
}));

const mockedGetSupabaseBrowserClient = jest.mocked(getSupabaseBrowserClient);

const createSession = (userId = 'user-1'): Session =>
  ({
    access_token: 'token-123',
    user: {
      id: userId,
      email: 'player@example.com',
      user_metadata: {},
    },
  }) as Session;

describe('useSupabaseAuth', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('loads the authenticated server profile and clears it on sign out', async () => {
    const session = createSession();
    let authStateCallback: ((event: string, nextSession: Session | null) => void) | null = null;

    const profileRow = {
      id: session.user.id,
      username: 'ServerPlayer',
      avatar: '🎮',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-04-15T00:00:00.000Z',
    };

    const profileQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: profileRow, error: null }),
    };

    const supabase = {
      auth: {
        getSession: jest.fn().mockResolvedValue({ data: { session }, error: null }),
        onAuthStateChange: jest.fn(callback => {
          authStateCallback = callback;
          return {
            data: {
              subscription: {
                unsubscribe: jest.fn(),
              },
            },
          };
        }),
        signOut: jest.fn().mockResolvedValue({ error: null }),
        signInWithOtp: jest.fn(),
        signInWithPassword: jest.fn(),
        signUp: jest.fn(),
      },
      from: jest.fn(() => profileQuery),
    };

    mockedGetSupabaseBrowserClient.mockReturnValue(supabase as never);

    const { result } = renderHook(() => useSupabaseAuth());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    await waitFor(() => {
      expect(result.current.session?.user.id).toBe(session.user.id);
      expect(result.current.profile?.username).toBe('ServerPlayer');
    });

    expect(supabase.from).toHaveBeenCalledWith('profiles');
    expect(profileQuery.single).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.signOut();
    });

    expect(supabase.auth.signOut).toHaveBeenCalledTimes(1);
    expect(result.current.session).toBeNull();
    expect(result.current.profile).toBeNull();

    act(() => {
      authStateCallback?.('SIGNED_OUT', null);
    });

    expect(result.current.session).toBeNull();
    expect(result.current.profile).toBeNull();
  });

  it('keeps the session when this device cannot even forget it', async () => {
    const session = createSession();
    const profileRow = {
      id: session.user.id,
      username: 'ServerPlayer',
      avatar: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-04-15T00:00:00.000Z',
    };
    const profileQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: profileRow, error: null }),
    };
    const supabase = {
      auth: {
        getSession: jest.fn().mockResolvedValue({ data: { session }, error: null }),
        onAuthStateChange: jest.fn(() => ({
          data: { subscription: { unsubscribe: jest.fn() } },
        })),
        signOut: jest.fn().mockResolvedValue({
          error: { message: 'Network request failed' },
        }),
      },
      from: jest.fn(() => profileQuery),
    };

    mockedGetSupabaseBrowserClient.mockReturnValue(supabase as never);
    const { result } = renderHook(() => useSupabaseAuth());

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.signOut();
    });

    expect(result.current.session?.user.id).toBe(session.user.id);
    expect(result.current.profile?.username).toBe('ServerPlayer');
    expect(result.current.error).toBe('Network request failed');
  });

  it('forgets the sign-in on this device when the server cannot be told', async () => {
    const session = createSession();
    localStorage.setItem('sb-project-auth-token', JSON.stringify(session));
    localStorage.setItem('hacktivate-sync-op-v2:user-1:kept', '{}');
    const profileQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: null, error: null }),
      upsert: jest.fn().mockReturnThis(),
    };
    const supabase = {
      auth: {
        getSession: jest.fn().mockResolvedValue({ data: { session }, error: null }),
        onAuthStateChange: jest.fn(() => ({
          data: { subscription: { unsubscribe: jest.fn() } },
        })),
        // As supabase-js does: offline it gives up, unless nothing is stored.
        signOut: jest.fn(async () => ({
          error: localStorage.getItem('sb-project-auth-token')
            ? { message: 'Failed to fetch' }
            : null,
        })),
      },
      from: jest.fn(() => profileQuery),
    };

    mockedGetSupabaseBrowserClient.mockReturnValue(supabase as never);
    const { result } = renderHook(() => useSupabaseAuth());

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.signOut();
    });

    expect(result.current.session).toBeNull();
    expect(result.current.error).toBeNull();
    expect(localStorage.getItem('sb-project-auth-token')).toBeNull();
    // What was earned and not yet sent stays for the next sign-in.
    expect(localStorage.getItem('hacktivate-sync-op-v2:user-1:kept')).toBe('{}');
  });

  describe('the name asked for at sign-up', () => {
    const setup = async (allowed: unknown) => {
      const signUp = jest.fn().mockResolvedValue({ data: { session: null }, error: null });
      const rpc = jest.fn().mockResolvedValue(allowed);
      mockedGetSupabaseBrowserClient.mockReturnValue({
        auth: {
          getSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
          onAuthStateChange: jest.fn(() => ({
            data: { subscription: { unsubscribe: jest.fn() } },
          })),
          signUp,
        },
        rpc,
      } as never);
      const { result } = renderHook(() => useSupabaseAuth());
      await waitFor(() => expect(result.current.loading).toBe(false));
      return { result, signUp, rpc };
    };

    it('makes no account with a refused name, says so kindly, and lets the player try again', async () => {
      const { result, signUp, rpc } = await setup({ data: false, error: null });
      await act(() => result.current.signUpWithPassword('a@qa.test', 'secret', 'rude word'));
      expect(signUp).not.toHaveBeenCalled();
      expect(result.current.error).toMatch(/can’t be used here/);
      expect(result.current.error).not.toContain('rude');
      expect(result.current.loading).toBe(false);

      rpc.mockResolvedValue({ data: true, error: null });
      await act(() => result.current.signUpWithPassword('a@qa.test', 'secret', 'Ada'));
      expect(signUp).toHaveBeenCalledTimes(1);
      expect(result.current.error).toBeNull();
      expect(result.current.emailSentMode).toBe('signup');
    });

    it('signs up as before when the name cannot be checked, and asks nothing without one', async () => {
      const { result, signUp, rpc } = await setup({ data: null, error: { code: 'PGRST202' } });
      await act(() => result.current.signUpWithPassword('a@qa.test', 'secret', 'Ada'));
      await act(() => result.current.signUpWithPassword('a@qa.test', 'secret'));
      expect(signUp).toHaveBeenCalledTimes(2);
      expect(rpc).toHaveBeenCalledTimes(1);
    });
  });
});
