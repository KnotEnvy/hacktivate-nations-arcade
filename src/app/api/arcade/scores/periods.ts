export type Period = 'daily' | 'weekly' | 'monthly' | 'all_time';

const dateKey = (date: Date) => date.toISOString().slice(0, 10);

/** The first day of the period holding `now`, as the database records it (UTC). */
export const periodStartFor = (period: Period, now: Date): string => {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  switch (period) {
    case 'daily':
      return dateKey(day);
    case 'weekly':
      day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
      return dateKey(day);
    case 'monthly':
      day.setUTCDate(1);
      return dateKey(day);
    default:
      return '1970-01-01';
  }
};
