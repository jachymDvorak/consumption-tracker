import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dayOf, isoDay, parseDay } from '../src/day'
import { endDayAtFive, type Entry } from '../src/store'

beforeEach(() => vi.stubEnv('TZ', 'Europe/Prague'))
afterEach(() => vi.unstubAllEnvs())

const e = (time: string, day: string, saved = time): Entry =>
  ({ id: time + day, ts: Date.parse(time), day: parseDay(day), tracker: 'alcohol', preset: '', amount: 1, updated: Date.parse(saved), dirty: false, deleted: false })

it('moves only what was logged live between 04:00 and 05:00', () => {
  const live = e('2027-01-01T04:45:00+01:00', '2027-01-01')
  const others = [
    e('2026-12-31T04:45:00+01:00', '2026-12-31', '2027-01-01T04:45:00+01:00'), // backdated with "Yesterday"
    e('2027-01-01T03:30:00+01:00', '2026-12-31'),
    e('2027-01-01T05:10:00+01:00', '2027-01-01'),
  ]
  const before = others.map((x) => x.day)
  expect(endDayAtFive([live, ...others])).toEqual([live])
  expect(isoDay(live.day)).toBe('2026-12-31')
  expect(live.day).toBe(dayOf(live.ts))
  expect(live.dirty).toBe(true)
  expect(others.map((x) => x.day)).toEqual(before)
  expect(endDayAtFive([live, ...others])).toEqual([])
})
