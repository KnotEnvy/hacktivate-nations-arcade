// How to run: see postgres.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { as, sqlFile, startPostgres } from './postgres.mjs';
import { ALLOWED, REFUSED } from './usernames.mjs';

const BEFORE_005 = ['001', '002', '003', '004'];
const REST = ['005', '006', '007', '008', '009'];
const ALL = [...BEFORE_005, ...REST, '010'];
const PRICES = [
  { id: 'first_jump', reward: 50 },
  { id: 'combo_master', reward: 400 },
  { id: 'rich_player', reward: 1000 },
  { id: 'free', reward: 0 },
];

let server;
let count = 0;
before(async () => (server = await startPostgres()));
after(() => server.stop());

const one = async (db, sql, params) => (await db.query(sql, params)).rows[0];
const everything = async db => {
  const { rows } = await db.query(`select tablename from pg_tables where schemaname = 'public' order by 1`);
  const all = {};
  for (const { tablename } of rows) {
    all[tablename] = (await db.query(`select to_jsonb(t) as row from public.${tablename} t order by 1`)).rows;
  }
  return all;
};

const addPlayer = async (db, { balance = 100, settings = {}, username = 'qa' } = {}) => {
  const id = `00000000-0000-0000-0000-${String((count += 1)).padStart(12, '0')}`;
  await db.query('insert into auth.users(id) values ($1)', [id]);
  await db.query('insert into profiles(id, username) values ($1, $2)', [id, username]);
  await db.query(
    `insert into player_state(user_id, level, experience, games_played, settings, stats)
     values ($1, 7, 4200, 30, $2, '{"coinsEarned": 500}')`,
    [id, settings]
  );
  await db.query('insert into wallets(user_id, balance, lifetime_earned) values ($1, $2, 900)', [id, balance]);
  return id;
};

/** The function every release since April 2026 recorded an unpaid unlock with. */
const recordOld = (db, id, ids, { mutation = 'old', reward = 0, settings = {} } = {}) =>
  as(db, 'service_role', null,
    `select * from commit_trusted_game_session($1, 'runner', 10, $2, $3, 31, 60, '{"coinsEarned": 500}', $4, '[]', $5)`,
    [id, reward, ids, settings, mutation]);

const pay = async (db, id, prices = PRICES) =>
  (await as(db, 'service_role', null, 'select pay_owed_achievements($1, $2) as r', [id, JSON.stringify(prices)]))[0].r;
const wallet = (db, id) => one(db, 'select balance, lifetime_earned from wallets where user_id = $1', [id]);
const row = (db, id, achievement) =>
  one(db, 'select reward_awarded from achievements where user_id = $1 and achievement_id = $2', [id, achievement]);

// ---- Paying what was recorded and never paid --------------------------------

test('an unlock the old release recorded is paid once, in coins only', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db);
  await recordOld(db, id, ['first_jump', 'combo_master']);
  const state = await one(db, 'select * from player_state where user_id = $1', [id]);

  assert.deepEqual(await pay(db, id), { coins: 450, achievements: 2, balance: 550, id: 1 });
  assert.deepEqual(await wallet(db, id), { balance: 550, lifetime_earned: 1350 });
  assert.equal((await row(db, id, 'combo_master')).reward_awarded, 400);

  const now = await one(db, 'select * from player_state where user_id = $1', [id]);
  assert.deepEqual(
    { ...now, stats: null, updated_at: null },
    { ...state, stats: null, updated_at: null },
    'level, experience, settings and unlocks are untouched'
  );
  assert.deepEqual(now.stats, { coinsEarned: 950 });
  assert.equal(Number((await one(db, 'select count(*) from challenge_assignments')).count), 0);

  assert.deepEqual(await pay(db, id), { coins: 0, achievements: 0, balance: 550, id: null });
  assert.equal((await wallet(db, id)).balance, 550);
});

test('rows that were paid by an earlier release are left alone', async () => {
  // Every writer there has been, from the history of the repo.
  const { db } = await server.database([...BEFORE_005, '005', '010']);
  const id = await addPlayer(db);
  const insert = (achievement, progress, unlocked) =>
    db.query('insert into achievements(user_id, achievement_id, progress, unlocked_at) values ($1,$2,$3,$4)', [id, achievement, progress, unlocked]);
  // Browser, Nov 2025 to Apr 2026: it added the coins and wrote the wallet itself.
  await insert('first_jump', 1, '2026-01-10T10:00:00.123Z');
  // Browser, first sign-in: play from before the account, with its coins.
  await insert('combo_master', null, null);
  // Server, Apr to Jul 2026: claim-achievements paid as it recorded.
  await insert('rich_player', 10000, '2026-05-10T10:00:00.123Z');
  assert.deepEqual(await pay(db, id), { coins: 0, achievements: 0, balance: 100, id: null });
  assert.equal((await row(db, id, 'rich_player')).reward_awarded, null);
});

test('what 005 paid is not paid again', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db);
  await as(db, 'service_role', null, 'select grant_arcade_achievements($1, $2)', [id, JSON.stringify(PRICES.slice(0, 1))]);
  assert.equal((await wallet(db, id)).balance, 150);
  assert.equal((await pay(db, id)).coins, 0);
});

test('unknown ids pay nothing and are closed', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db);
  await recordOld(db, id, ['retired_long_ago', 'free', 'first_jump']);
  assert.deepEqual(await pay(db, id), { coins: 50, achievements: 1, balance: 150, id: 1 });
  assert.equal((await row(db, id, 'retired_long_ago')).reward_awarded, 0);
  assert.equal((await row(db, id, 'free')).reward_awarded, 0);
  const other = await addPlayer(db);
  await recordOld(db, other, ['retired_long_ago']);
  assert.deepEqual(await pay(db, other), { coins: 0, achievements: 0, balance: 100, id: null });
  assert.equal(Number((await one(db, 'select count(*) from achievement_back_pay')).count), 1, 'no empty receipt');
});

test('coins this release held before 005 are not paid here as well', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db);
  await recordOld(db, id, ['combo_master'], { mutation: 'a' });
  await recordOld(db, id, ['first_jump'], {
    mutation: 'b',
    settings: { heldRewards: { coins: 50 }, heldAchievementIds: ['first_jump'] },
  });
  // Whether the hold has been paid yet or not.
  assert.equal((await pay(db, id)).coins, 400);
  assert.equal((await row(db, id, 'first_jump')).reward_awarded, 50, 'settled by the hold');

  const released = await addPlayer(db, { settings: { heldRewards: null, heldAchievementIds: ['first_jump'] } });
  await db.query(`insert into achievements(user_id, achievement_id, unlocked_at) values ($1, 'first_jump', now())`, [released]);
  assert.equal((await pay(db, released)).coins, 0);

  // A hold that does not say what was in it: nobody can tell, so nothing moves.
  const unclear = await addPlayer(db, { settings: { heldRewards: null } });
  await db.query(`insert into achievements(user_id, achievement_id, unlocked_at) values ($1, 'first_jump', now())`, [unclear]);
  assert.equal((await pay(db, unclear)).coins, 0);
  assert.equal((await row(db, unclear, 'first_jump')).reward_awarded, null);
});

test('two devices at the same moment are paid once between them', async () => {
  const { db, another } = await server.database(ALL);
  const devices = await Promise.all(Array.from({ length: 6 }, another));
  for (let round = 0; round < 15; round += 1) {
    const id = await addPlayer(db);
    await recordOld(db, id, ['first_jump', 'combo_master']);
    const answers = await Promise.all(devices.map(device => pay(device, id)));
    assert.deepEqual(answers.map(a => a.coins).sort((a, b) => b - a), [450, 0, 0, 0, 0, 0]);
    assert.ok(answers.every(answer => answer.balance === 550), 'each is told the paid balance');
    assert.equal((await wallet(db, id)).balance, 550);
  }
});

test('the second device really waits for the first', async () => {
  const { db, another } = await server.database(ALL);
  const [a, b] = [await another(), await another()];
  const id = await addPlayer(db);
  await recordOld(db, id, ['first_jump']);
  await a.query('begin');
  await a.query(`select set_config('request.jwt.claim.role', 'service_role', true)`);
  await a.query('select pay_owed_achievements($1, $2)', [id, JSON.stringify(PRICES)]);
  let answered = false;
  const second = pay(b, id).then(answer => ((answered = true), answer));
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(answered, false);
  await a.query('commit');
  assert.equal((await second).coins, 0);
  assert.equal((await wallet(db, id)).balance, 150);
});

test('a payment and a run at the same moment both count', async () => {
  const { db, another } = await server.database(ALL);
  const [a, b] = [await another(), await another()];
  for (let round = 0; round < 15; round += 1) {
    const id = await addPlayer(db);
    await recordOld(db, id, ['first_jump', 'combo_master'], { mutation: 'old' });
    const [, [run]] = await Promise.all([
      pay(a, id),
      as(b, 'service_role', null,
        `select commit_arcade_session($1, 'new', 31, 'runner', 5, 40, 0, 60, 7, 4300, '{"coinsEarned": 540}', '{}', '[]', '[]') as r`, [id]),
    ]);
    assert.equal(run.r.status, 'committed');
    assert.equal((await wallet(db, id)).balance, 100 + 450 + 40);
  }
});

test('a failed payment changes nothing, and can be asked for again', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db, { balance: 2147483647 });
  await recordOld(db, id, ['first_jump']);
  await assert.rejects(pay(db, id), /out of range/);
  assert.equal((await row(db, id, 'first_jump')).reward_awarded, null);
  await db.query('update wallets set balance = 0 where user_id = $1', [id]);
  assert.equal((await pay(db, id)).coins, 50);
  // No prices is a mistake in the caller, not news that nothing is worth anything.
  await assert.rejects(pay(db, id, []), /prices/);
  await assert.rejects(pay(db, id, { id: 'x' }), /prices/);
});

test('only the server may pay, or see the receipts', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db);
  await recordOld(db, id, ['first_jump']);
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(as(db, role, id, `select pay_owed_achievements($1, '[]')`, [id]), /permission denied/);
    await assert.rejects(as(db, role, id, 'select * from achievement_back_pay'), /permission denied/);
    await assert.rejects(
      as(db, role, id, `insert into achievement_back_pay(user_id, coins, achievements) values ($1, 1, 1)`, [id]),
      /permission denied/
    );
  }
  await pay(db, id);
  const seen = await as(db, 'service_role', null,
    'update achievement_back_pay set seen_at = now() where user_id = $1 and seen_at is null returning coins', [id]);
  assert.deepEqual(seen, [{ coins: 50 }]);
});

test('010 refuses to start without 005, and a second run changes nothing', async () => {
  const { db: early } = await server.database(BEFORE_005);
  // 001 makes the column in a new project; a database from before 005 has none.
  await early.query('alter table achievements drop column reward_awarded');
  await assert.rejects(early.query(sqlFile('010')), /010 needs/);
  await early.query('rollback');

  const { db } = await server.database([...BEFORE_005, ...REST]);
  const id = await addPlayer(db, { username: 'shithead' });
  await recordOld(db, id, ['first_jump']);
  const rows = await everything(db);
  await db.query(sqlFile('010'));
  assert.deepEqual(await everything(db), { ...rows, achievement_back_pay: [] }, 'applying it changes no row');
  await pay(db, id);
  const paid = await everything(db);
  await db.query(sqlFile('010'));
  assert.deepEqual(await everything(db), paid);
});

// ---- Names ------------------------------------------------------------------

test('ordinary names pass and the others do not', async () => {
  const { db } = await server.database(ALL);
  const wrong = [];
  for (const [names, expected] of [[ALLOWED, true], [REFUSED, false]]) {
    for (const name of names) {
      const { ok } = await one(db, 'select username_allowed($1) as ok', [name]);
      if (ok !== expected) wrong.push(`${expected ? 'refused' : 'allowed'}: ${JSON.stringify(name)}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.equal((await one(db, 'select username_allowed(null) as ok')).ok, false);
});

const UPSERT = `insert into profiles(id, username, avatar) values ($1, $2, $3)
  on conflict (id) do update set username = excluded.username, avatar = excluded.avatar returning username, avatar`;

test('a new account with a refused name becomes Player, whoever writes it', async () => {
  const { db } = await server.database(ALL);
  for (const role of ['authenticated', 'service_role']) {
    const id = `00000000-0000-0000-0001-${String((count += 1)).padStart(12, '0')}`;
    await db.query('insert into auth.users(id) values ($1)', [id]);
    assert.deepEqual(await as(db, role, id, UPSERT, [id, 'f.u.c.k', null]), [{ username: 'Player', avatar: null }]);
  }
});

test('a browser writing its own row cannot take a refused name', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db, { username: 'Ada' });
  const rename = name => as(db, 'authenticated', id, 'update profiles set username = $2 where id = $1 returning username', [id, name]);
  await assert.rejects(rename('Hacktivate Support'), /username_refused/);
  await assert.rejects(as(db, 'authenticated', id, UPSERT, [id, 'n1gger', null]), /username_refused/);
  assert.equal((await one(db, 'select username from profiles where id = $1', [id])).username, 'Ada');
  assert.deepEqual(await rename('Scunthorpe'), [{ username: 'Scunthorpe' }]);
});

test('a player who already has a refused name keeps it, and can play, save and change it', async () => {
  const { db } = await server.database([...BEFORE_005, ...REST]);
  const id = await addPlayer(db, { username: 'shithead' });
  await db.query(sqlFile('010'));
  assert.deepEqual(await as(db, 'authenticated', id, UPSERT, [id, 'shithead', '🦊']), [{ username: 'shithead', avatar: '🦊' }]);
  await as(db, 'authenticated', id, `update profiles set avatar = '🐼' where id = $1`, [id]);
  await as(db, 'service_role', null,
    `select commit_arcade_session($1, 'm', 30, 'runner', 5, 40, 0, 60, 7, 4300, '{}', '{}', '[]', '[]')`, [id]);
  await as(db, 'authenticated', id, `select save_game('snake', '{"a": 1}', 0, 'w', false)`);
  assert.equal((await wallet(db, id)).balance, 140);
  await assert.rejects(as(db, 'authenticated', id, UPSERT, [id, 'shitface', null]), /username_refused/);
  await as(db, 'authenticated', id, `update profiles set username = 'Bo' where id = $1`, [id]);
});

test('anyone may ask about a name; the list of words is not readable', async () => {
  const { db } = await server.database(ALL);
  assert.deepEqual(await as(db, 'anon', null, `select username_allowed('Ada') as ok`), [{ ok: true }]);
  const { rows } = await db.query(`
    select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and has_function_privilege('authenticated', p.oid, 'execute') order by 1`);
  assert.deepEqual(rows.map(r => r.proname), ['save_game', 'upsert_game_save']);
  assert.equal(Number((await one(db, `select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef`)).count), 14);
});

// ---- What the runbook tells the owner to run ---------------------------------

const runbook = fs.readFileSync(new URL('../../DOCS/SUPABASE-PRODUCTION-RUNBOOK.md', import.meta.url), 'utf8');
const block = words => {
  const found = [...runbook.matchAll(/```sql\n([\s\S]*?)```/g)].map(match => match[1]).filter(sql => sql.includes(words));
  assert.equal(found.length, 1, `one SQL block with "${words}"`);
  return found[0];
};

test('the runbook lists who is owed and which names are refused', async () => {
  const { db } = await server.database([...BEFORE_005, ...REST]);
  const owed = await addPlayer(db);
  await recordOld(db, owed, ['first_jump', 'combo_master']);
  const rude = await addPlayer(db, { username: 'Shithead' });
  assert.deepEqual((await db.query(block('as achievements'))).rows, [{ user_id: owed, achievements: '2' }]);
  await db.query(sqlFile('010'));
  assert.deepEqual((await db.query(block('not public.username_allowed'))).rows.map(r => r.id), [rude]);
});

test('the runbook gives a member of staff their name, and the rule stays on', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db);
  await db.query(block('disable trigger').replace('<their id>', id));
  assert.equal((await one(db, 'select username from profiles where id = $1', [id])).username, 'Admin');
  const other = await addPlayer(db);
  await assert.rejects(db.query(`update profiles set username = 'Admin' where id = $1`, [other]), /username_refused/);
});

test('the runbook undoes 010; coins stay paid, and are not paid again when it comes back', async () => {
  const { db } = await server.database(ALL);
  const id = await addPlayer(db);
  await recordOld(db, id, ['first_jump']);
  await pay(db, id);
  const paid = await wallet(db, id);
  await db.query(block('-- Undo 010'));
  const left = await db.query(`select proname from pg_proc where proname in
    ('username_allowed', 'pay_owed_achievements', 'check_profile_username')`);
  assert.equal(left.rows.length, 0);
  await db.query(`update profiles set username = 'Admin' where id = $1`, [id]);
  await db.query(sqlFile('010'));
  assert.equal((await pay(db, id)).coins, 0);
  assert.deepEqual(await wallet(db, id), paid);
});
