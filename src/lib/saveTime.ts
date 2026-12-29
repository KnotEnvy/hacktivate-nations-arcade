/** When a save was made, for the player. */
export const formatSaveTime = (savedAt: string | null): string => {
  const time = savedAt ? new Date(savedAt) : null;
  return time && !Number.isNaN(time.getTime())
    ? time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : 'Date not known';
};
