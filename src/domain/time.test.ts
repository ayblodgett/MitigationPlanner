import fc from 'fast-check'
import { formatTime, parseTime } from './time'

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [65, '1:05'],
    [606, '10:06'],
    [-30, '-0:30'],
    [-90, '-1:30'],
    [12.9, '0:12'],
  ])('formats %s as %s', (input, expected) => {
    expect(formatTime(input)).toBe(expected)
  })

  it('rejects non-finite input', () => {
    expect(() => formatTime(Number.NaN)).toThrow(RangeError)
  })
})

describe('parseTime', () => {
  it.each([
    ['1:05', 65],
    ['-0:30', -30],
    ['10:06', 606],
    ['75', 75],
    ['-30', -30],
    [' 2:00 ', 120],
  ])('parses %s as %s', (input, expected) => {
    expect(parseTime(input)).toBe(expected)
  })

  it.each(['', 'abc', '1:60', '1:5', '::'])('returns null for %j', (input) => {
    expect(parseTime(input)).toBeNull()
  })

  it('round-trips any whole-second time', () => {
    fc.assert(
      fc.property(fc.integer({ min: -600, max: 3600 }), (t) => {
        expect(parseTime(formatTime(t))).toBe(t)
      }),
    )
  })
})
