import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { habitStats, type Habit } from '../src/habits'
import { applySettings } from '../src/settings'
import { Stats } from '../src/stats'
import { fromRow, toRow } from '../src/sync'
import { today } from '../src/day'
import type { Entry } from '../src/store'

const e = (ago: number, tracker: Habit = 'stretching'): Entry =>
  ({ id: `${tracker}${ago}`, ts: Date.now() - ago * 864e5, day: today() - ago, tracker, preset: '15 min', amount: 1, updated: 1, dirty: false, deleted: false })

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 28, 18)) })
afterEach(() => { vi.useRealTimers() })

describe('habits', () => {
  it('counts done days, and today only once it is done', () => {
    const past = [e(1), e(2), e(4)]
    expect(habitStats(past, 'stretching')).toMatchObject({ streak: 2 })
    expect(habitStats(past, 'stretching').last(7)).toEqual({ days: 3, all: 4 })
    const s = habitStats([e(0), ...past], 'stretching')
    expect([s.streak, s.last(7), s.last(2)]).toEqual([3, { days: 4, all: 5 }, { days: 2, all: 2 }])
    expect(habitStats([e(2)], 'stretching').streak).toBe(0)
  })
  it('keeps the two apart and starts empty', () => {
    expect(habitStats([e(1)], 'supplements').last(7)).toEqual({ days: 0, all: 0 })
  })
  it('does not change the averages of the other trackers', () => {
    const t = applySettings([]), s = new Stats([e(5)], t)
    expect(s.first).toBe(today())
    expect(s.average7('alcohol')).toBeNull()
  })
  it('survives the trip through the sheet', () => {
    const x = { ...e(1, 'supplements'), ts: Math.floor(Date.now() / 1000) * 1000 }
    expect(toRow(x)).toMatchObject({ tracker: 'supplements', amount: 1, unit: 'done' })
    expect(fromRow(toRow(x))).toEqual(x)
  })
})
