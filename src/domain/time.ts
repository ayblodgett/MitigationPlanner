/**
 * Time in the planner is always a number of seconds relative to the pull.
 * Prepull times are negative (e.g. -30 = thirty seconds before the pull).
 */

/** Formats seconds as `m:ss`, with a leading `-` for prepull times. Fractions are truncated toward zero. */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) throw new RangeError(`Invalid time: ${seconds}`)
  const sign = seconds < 0 ? '-' : ''
  const total = Math.trunc(Math.abs(seconds))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${sign}${mins}:${String(secs).padStart(2, '0')}`
}

/**
 * Parses `m:ss`, `-m:ss` or a plain number of seconds (`"75"`, `"-30"`).
 * Returns `null` when the input is not a valid time.
 */
export function parseTime(input: string): number | null {
  const text = input.trim()
  const plain = /^-?\d+(\.\d+)?$/
  if (plain.test(text)) return Number(text)

  const match = /^(-)?(\d+):([0-5]\d)$/.exec(text)
  if (!match) return null
  const [, minus, mins, secs] = match
  const value = Number(mins) * 60 + Number(secs)
  return minus ? -value : value
}
