// A player's own best scores, and, only when the site's owner switches them on,
// the public leaderboards. The browser reads neither table itself.
//
// Switch: ARCADE_PUBLIC_LEADERBOARDS=on (server only, off by default). Scores
// are recorded either way.

import { NextResponse } from 'next/server';
import { isGameImplemented } from '@/lib/gameCatalog';
import { createSupabaseServerClient } from '@/lib/supabase';
import { periodStartFor, type Period } from './periods';

export const dynamic = 'force-dynamic';

const publicBoards = () => process.env.ARCADE_PUBLIC_LEADERBOARDS === 'on';

const PERIODS: readonly string[] = ['daily', 'weekly', 'monthly', 'all_time'];
const BOARD_SIZE = 25;
/** The most rows read to find a player's best in each game. */
const OWN_ROWS = 1000;

const jsonError = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

export async function GET(request: Request) {
  try {
    const [scheme, token] = (request.headers.get('authorization') ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return jsonError('Missing bearer token.', 401);
    }
    const auth = await createSupabaseServerClient({ accessToken: token }).auth.getUser(token);
    if (auth.error || !auth.data.user) return jsonError('Authentication failed.', 401);
    const userId = auth.data.user.id;
    const client = createSupabaseServerClient({ useServiceRole: true });

    const params = new URL(request.url).searchParams;
    const gameId = params.get('game');
    if (gameId !== null) {
      if (!publicBoards()) return jsonError('Public leaderboards are off.', 404);
      const period = params.get('period') ?? 'all_time';
      if (!isGameImplemented(gameId) || !PERIODS.includes(period)) {
        return jsonError('No such leaderboard.', 400);
      }
      const { data, error } = await client
        .from('leaderboards_view')
        .select('*')
        .eq('game_id', gameId)
        .eq('period', period as Period)
        .eq('period_start', periodStartFor(period as Period, new Date()))
        .order('score', { ascending: false })
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(BOARD_SIZE);
      if (error) throw new Error(`leaderboard: ${error.code ?? ''} ${error.message}`);
      return NextResponse.json({ rows: data ?? [] });
    }

    const [state, scores] = await Promise.all([
      client.from('player_state').select('settings').eq('user_id', userId).maybeSingle(),
      client
        .from('leaderboard_scores')
        .select('game_id, score')
        .eq('user_id', userId)
        .eq('period', 'all_time')
        .order('score', { ascending: false })
        .limit(OWN_ROWS),
    ]);
    if (state.error) throw new Error(`own bests: ${state.error.message}`);
    if (scores.error) throw new Error(`own scores: ${scores.error.message}`);

    // Both records count: old runs are only in the scores, and a game far down
    // the score list is only in the settings.
    const bests: Record<string, number> = {};
    const settings = state.data?.settings as { bestScoresByGame?: Record<string, number> } | null;
    const recorded = [
      ...Object.entries(settings?.bestScoresByGame ?? {}),
      ...(scores.data ?? []).map(row => [row.game_id, row.score] as const),
    ];
    for (const [id, score] of recorded) {
      if (isGameImplemented(id) && Number(score) > (bests[id] ?? 0)) bests[id] = Number(score);
    }
    return NextResponse.json({ publicBoards: publicBoards(), bests });
  } catch (error) {
    console.error('[scores]', error instanceof Error ? error.message : error);
    return jsonError('Scores are temporarily unavailable.', 500);
  }
}
