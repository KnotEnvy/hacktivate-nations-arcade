// What a database error says about the SQL files that have been applied.

export type DbError = { message: string; code?: string };

/** For the owner, in the server log. Players are told in plain words. */
export const reportMissingMigration = (what: string, migration = '005') =>
  console.error(
    `[progression] ACTION NEEDED: this database lacks migration ${migration}. ${what} ` +
      'See DOCS/SUPABASE-PRODUCTION-RUNBOOK.md.'
  );

/** The function is not there yet. */
export const isMissingFunction = (error: DbError | null) =>
  error?.code === 'PGRST202' || error?.code === '42883';

/** The table is not there yet. */
export const isMissingTable = (error: DbError | null) =>
  error?.code === 'PGRST205' || error?.code === '42P01';
