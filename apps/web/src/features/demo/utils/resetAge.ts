/**
 * How long ago the last Reset ran, as a Member reads it. `null` when this process
 * has not reset anything yet, so the panel can say so instead of inventing an age.
 */
export const resetAge = (lastResetAt: string | null, now: Date = new Date()): string | null => {
  if (lastResetAt === null) {
    return null
  }
  const minutes = Math.floor((now.getTime() - new Date(lastResetAt).getTime()) / (60 * 1000))
  if (minutes < 1) {
    return 'à l’instant'
  }
  if (minutes < 60) {
    return `il y a ${minutes} min`
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return `il y a ${hours} h`
  }
  return `il y a ${Math.floor(hours / 24)} j`
}
