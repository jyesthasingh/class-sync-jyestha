export function getRecentWeekStarts(now: Date): string[] {
  const current = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayFromMonday = (current.getUTCDay() + 6) % 7;
  current.setUTCDate(current.getUTCDate() - dayFromMonday);

  return Array.from({ length: 8 }, (_, index) => {
    const start = new Date(current);
    start.setUTCDate(current.getUTCDate() - (7 * (7 - index)));
    return start.toISOString().slice(0, 10);
  });
}