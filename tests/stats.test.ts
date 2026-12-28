import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applySettings, defaultRows } from '../src/settings'
import { Stats } from '../src/stats'
import { today } from '../src/day'
import type { Entry } from '../src/store'
import { alcohol, type Key } from '../src/trackers'

const t = applySettings([])
const e = (tracker: Key, ago: number, amount: number): Entry =>
  ({ id: `${Math.random()}`, ts: 0, day: today() - ago, tracker, preset: '', amount, updated: 1, dirty: false, deleted: false })

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 28, 18)) }) // a Monday
afterEach(() => { vi.useRealTimers() })

describe('averages', () => {
  it('leaves today out and uses the days available at first', () => {
    const s = new Stats([e('water', 0, 5000), e('water', 1, 2000), e('water', 2, 1000)], t)
    expect(s.average7('water')).toBe(1.5)
    expect(new Stats([e('water', 0, 300)], t).average7('water')).toBeNull()
  })
  it('counts empty days as zero, except for water, sugar and fat on days with nothing at all', () => {
    const s = new Stats([e('water', 4, 2000), e('alcohol', 4, 40), e('caffeine', 2, 80)], t)
    expect(s.average7('alcohol')).toBe(1) // 4 units over 4 days
    expect(s.average7('water')).toBe(1) // 2 l over the 2 days in use
  })
  it('includes today in the 7-day total', () => {
    const s = new Stats([e('nicotine', 0, 10.9), e('nicotine', 6, 10.9 * 2), e('nicotine', 7, 10.9 * 5)], t)
    expect(s.week('nicotine')).toBeCloseTo(3)
  })
})

describe('limits', () => {
  it('flags only what is over, and never water', () => {
    expect(new Stats([e('caffeine', 0, 240)], t).over('caffeine')).toBe(false)
    expect(new Stats([e('caffeine', 0, 241)], t).over('caffeine')).toBe(true)
    expect(new Stats([e('water', 0, 9000)], t).over('water')).toBe(false)
    expect(new Stats([e('nicotine', 0, 20 * 10.9)], t).over('nicotine')).toBe(false)
  })
  it('flags sugar and fat when today alone is over', () => {
    expect(new Stats([e('sugar', 0, 63)], t).over('sugar')).toBe(true)
    expect(new Stats([e('fat', 0, 28)], t).over('fat')).toBe(false)
  })
})

describe('zero days', () => {
  it('counts finished days, full weeks and the streak', () => {
    const s = new Stats([e('alcohol', 20, 17), e('alcohol', 2, 17)], t)
    const f = s.free('alcohol', s.span(30, 2026))
    expect(f).toMatchObject({ days: 18, allDays: 20, weeks: 1, allWeeks: 2, streak: 1 })
    expect(new Stats([e('alcohol', 3, 17), e('alcohol', 0, 17)], t).free('alcohol', [today() - 3, today() - 1]).streak).toBe(0)
  })
  it('follows the calendar only for the year', () => {
    const s = new Stats([e('water', 400, 300)], t)
    expect(s.span('year', 2026)).toEqual([Date.UTC(2026, 0, 1) / 864e5, today() - 1])
    expect(s.span(7, 2026)).toEqual([today() - 7, today() - 1])
  })
})

describe('settings from the sheet', () => {
  it('round-trips the defaults', () => expect(applySettings(defaultRows())).toEqual(t))
  it('takes changed limits and presets, and ignores broken rows', () => {
    const row = { type: 'limit', tracker: 'sugar', name: '', amount: 40, unit: 'g', note: '' }
    const out = applySettings([row, { ...row, tracker: 'fat', amount: 0 }, { ...row, tracker: 'nope' },
      { type: 'preset', tracker: 'alcohol', name: 'Kozel', amount: 16, unit: 'g', note: '' }])
    expect(out.sugar.limit).toBe(40)
    expect(out.fat.limit).toBe(28)
    expect(out.alcohol.presets).toHaveLength(1)
    expect(out.alcohol.button).toEqual(['+1', 'Kozel'])
  })
  it('matches the alcohol figures in the spec', () => {
    expect([alcohol(500, 4.4), alcohol(500, 6), alcohol(40, 40), alcohol(20, 53), alcohol(150, 12)]).toEqual([17.4, 23.7, 12.6, 8.4, 14.2])
  })
})
