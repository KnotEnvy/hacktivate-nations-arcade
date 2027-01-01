// A throwaway Postgres with the parts of Supabase the SQL files rely on. It is
// a real server, so two connections really do wait for each other. Nothing here
// can reach a hosted project: it only ever uses a socket in its own new folder.
//
// The app does not depend on these packages. Put them anywhere outside the repo:
//   npm i pg @embedded-postgres/linux-x64
//   PG_TOOLS=/that/folder node --test supabase/tests/*.test.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const TOOLS = process.env.PG_TOOLS;
if (!TOOLS) throw new Error('Set PG_TOOLS: see the top of supabase/tests/postgres.mjs.');
const { Client } = createRequire(path.join(TOOLS, 'package.json'))('pg');
const bin = name =>
  path.join(TOOLS, 'node_modules/@embedded-postgres/linux-x64/native/bin', name);
const SUPABASE = path.join(import.meta.dirname, '..');

export const sqlFile = prefix => {
  const name = fs.readdirSync(SUPABASE).find(file => file.startsWith(prefix) && file.endsWith('.sql'));
  return fs.readFileSync(path.join(SUPABASE, name), 'utf8');
};

export async function startPostgres() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hna-sql-'));
  const data = path.join(home, 'data');
  const quiet = { stdio: 'ignore' };
  execFileSync(
    bin('initdb'),
    ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', `--locale=${process.env.PG_LOCALE ?? 'C.UTF-8'}`, '--no-sync'],
    quiet
  );
  execFileSync(
    bin('pg_ctl'),
    ['-D', data, '-w', '-l', path.join(home, 'log'), '-o', `-k ${home} -c listen_addresses='' -c fsync=off`, 'start'],
    quiet
  );
  let count = 0;
  const open = [];
  const connect = async database => {
    const client = new Client({ host: home, user: 'postgres', database });
    await client.connect();
    open.push(client);
    return client;
  };
  return {
    /** A new database with these files applied, in order. */
    async database(files) {
      const name = `t${(count += 1)}`;
      const root = await connect('postgres');
      await root.query(`create database ${name}`);
      const db = await connect(name);
      await db.query(`
        do $$ begin
          if not exists (select 1 from pg_roles where rolname = 'anon') then
            create role anon nologin; create role authenticated nologin;
            create role service_role nologin bypassrls;
          end if;
        end $$;
        create schema auth;
        create table auth.users(id uuid primary key);
        create function auth.uid() returns uuid language sql stable as
          $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create function auth.role() returns text language sql stable as
          $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
        grant usage on schema auth, public to anon, authenticated, service_role;
        alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
        alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
        alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
      `);
      for (const file of files) await db.query(sqlFile(file));
      return { db, another: () => connect(name) };
    },
    async stop() {
      await Promise.all(open.map(client => client.end().catch(() => {})));
      execFileSync(bin('pg_ctl'), ['-D', data, '-m', 'immediate', 'stop'], quiet);
      fs.rmSync(home, { recursive: true, force: true });
    },
  };
}

/** Run as one of the API roles, the way a request would. */
export async function as(db, role, userId, sql, params) {
  await db.query('begin');
  try {
    await db.query(
      `select set_config('request.jwt.claim.role', $1, true), set_config('request.jwt.claim.sub', $2, true)`,
      [role, userId ?? '']
    );
    await db.query(`set local role ${role}`);
    const { rows } = await db.query(sql, params);
    await db.query('commit');
    return rows;
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
}
