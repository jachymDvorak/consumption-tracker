import { KEYS, type Key } from './trackers'
import type { Trackers } from './settings'
import type { Entry } from './store'
import { isHabit } from './habits'
import { monthStart, today, weekday } from './day'

export type Range = 7 | 30 | 90 | 'year'

/** Totals per day in the shown unit, and everything the screens derive from them. */
export class Stats {
  private sums = new Map<string, number>()
  private used = new Set<number>()
  /** First day with any entry. Nothing before it counts. */
  first = today()

  constructor(entries: Iterable<Entry>, private t: Trackers) {
    for (const e of entries) {
      if (e.deleted || isHabit(e.tracker)) continue
      const id = `${e.tracker}:${e.day}`
      this.sums.set(id, (this.sums.get(id) ?? 0) + e.amount / t[e.tracker].per)
      this.used.add(e.day)
      if (e.day < this.first) this.first = e.day
    }
  }

  sum(k: Key, day: number) { return this.sums.get(`${k}:${day}`) ?? 0 }

  /** Daily average from `from` to `to`, or null when no day counts. */
  average(k: Key, from: number, to: number): number | null {
    let total = 0, days = 0
    for (let n = Math.max(this.first, from); n <= to; n++) {
      if (this.t[k].skipEmpty && !this.used.has(n)) continue
      total += this.sum(k, n)
      days++
    }
    return days ? total / days : null
  }

  /** The seven finished days before today, so it does not dip every morning. */
  average7(k: Key, before = today()) { return this.average(k, before - 7, before - 1) }

  /** Running total that includes today. */
  week(k: Key) {
    let total = 0
    for (let i = 0; i < 7; i++) total += this.sum(k, today() - i)
    return total
  }

  /** The number the limit applies to. */
  judged(k: Key) {
    const j = this.t[k].judge
    return j === 'today' ? this.sum(k, today()) : j === 'week' ? this.week(k) : this.average7(k) ?? 0
  }

  exceeds(k: Key, v: number) { return k !== 'water' && v > this.t[k].limit + 0.001 }

  /** Trackers judged on their average also warn when today alone is over. */
  over(k: Key) {
    return this.exceeds(k, this.judged(k)) || (this.t[k].judge === 'average' && this.exceeds(k, this.sum(k, today())))
  }

  /** Finished days in a range. Only the year follows the calendar. */
  span(range: Range, year: number): [number, number] {
    const end = today() - 1
    return range === 'year'
      ? [Math.max(this.first, monthStart(year)), Math.min(end, monthStart(year + 1) - 1)]
      : [Math.max(this.first, today() - range), end]
  }

  /** Days and full Monday-to-Sunday weeks with none, plus the current streak. */
  free(k: Key, [from, to]: [number, number]) {
    const none = (n: number) => this.sum(k, n) < 0.001
    let days = 0, weeks = 0, allWeeks = 0, streak = 0
    for (let n = from; n <= to; n++) {
      if (none(n)) days++
      if (weekday(n) === 6 && n - 6 >= this.first) {
        allWeeks++
        if ([0, 1, 2, 3, 4, 5, 6].every((i) => none(n - i))) weeks++
      }
    }
    if (none(today())) for (let n = today() - 1; n >= this.first && none(n); n--) streak++
    return { days, allDays: Math.max(0, to - from + 1), weeks, allWeeks, streak, none }
  }
}

export const isKey = (s: string): s is Key => (KEYS as string[]).includes(s)
