/** The player asked the browser to save data, or the line is very slow. */
export const prefersLightData = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  return Boolean(connection?.saveData || connection?.effectiveType?.endsWith('2g'));
};
