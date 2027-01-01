import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayOf, isoDay, isoTime, toTs, weekday } from '../src/day'

describe('days', () => {
  beforeEach(() => vi.stubEnv('TZ', 'Europe/Prague'))
  afterEach(() => vi.unstubAllEnvs())
  const at = (s: string) => new Date(s).getTime()

  it('ends a day at 05:00', () => {
    expect(isoDay(dayOf(at('2026-12-29T01:00:00+01:00')))).toBe('2026-12-28')
    expect(isoDay(dayOf(at('2026-12-29T04:59:00+01:00')))).toBe('2026-12-28')
    expect(isoDay(dayOf(at('2026-12-29T05:00:00+01:00')))).toBe('2026-12-29')
    expect(isoDay(dayOf(at('2027-01-01T02:00:00+01:00')))).toBe('2026-12-31')
  })
  it('survives both clock changes', () => {
    expect(isoDay(dayOf(at('2026-03-29T03:30:00+02:00')))).toBe('2026-03-28')
    expect(isoDay(dayOf(at('2026-03-29T05:00:00+02:00')))).toBe('2026-03-29')
    expect(isoDay(dayOf(at('2026-10-25T04:59:00+01:00')))).toBe('2026-10-24')
    expect(isoDay(dayOf(at('2026-10-25T05:00:00+01:00')))).toBe('2026-10-25')
  })
  it('puts a time back into its own day', () => {
    const n = dayOf(at('2026-12-28T12:00:00+01:00'))
    for (const h of [0, 3, 4, 5, 12, 23]) expect(dayOf(toTs(n, h, 30))).toBe(n)
    expect(weekday(n)).toBe(0)
  })
  it('writes local time with its offset', () => {
    expect(isoTime(at('2026-12-28T17:05:09Z'))).toBe('2026-12-28T18:05:09+01:00')
  })
})
