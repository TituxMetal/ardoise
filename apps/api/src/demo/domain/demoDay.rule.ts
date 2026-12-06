/**
 * The day a seeded row carries: `daysBefore` whole days before the demo moment,
 * counted in UTC so a Reset cannot move the dataset by a timezone.
 *
 * The dataset never reads a clock of its own: every seeded row is this function
 * applied to the moment the seed or the Reset was handed, which is what keeps an
 * untouched demo from looking like it comes from another era.
 */
export const demoDayAt = (now: Date, daysBefore: number): string => {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  day.setUTCDate(day.getUTCDate() - daysBefore)
  return day.toISOString().slice(0, 10)
}
