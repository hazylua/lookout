const SECOND = 1000;
const LONGEST_DELAY_MS = 30 * SECOND;
const PERMANENT_DELAY_MS = 5 * 60 * SECOND;

/** After a minute without trouble the next failure is a new one. */
export const SETTLED_AFTER_MS = 60 * SECOND;

export function retryDelay(failuresInARow: number, permanent: boolean): number {
  if (permanent) return PERMANENT_DELAY_MS;
  return Math.min(SECOND * 2 ** Math.max(0, failuresInARow - 1), LONGEST_DELAY_MS);
}
