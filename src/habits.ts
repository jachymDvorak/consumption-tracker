import type { Entry } from './store'
import { today } from './day'

// Things done once a day or not at all. A done day is one entry with amount 1,
// a missed day is simply a day without one.

export type Habit = 'stretching' | 'supplements'
export const HABITS: Record<Habit, { name: string; note: string }> = {
  stretching: { name: 'Stretching', note: '15 min' },
  supplements: { name: 'Supplements', note: 'Omega-3, B12, D' },
}
export const HABIT_KEYS = Object.keys(HABITS) as Habit[]
export const isHabit = (s: string): s is Habit => (HABIT_KEYS as string[]).includes(s)

export function habitStats(entries: Iterable<Entry>, h: Habit) {
  const done = new Set<number>()
  for (const e of entries) if (e.tracker === h && !e.deleted) done.add(e.day)
  const now = today(), first = Math.min(now, ...done)
  // Today counts as missed only once it is over.
  const end = done.has(now) ? now : now - 1
  const last = (n: number) => {
    const all = Math.max(0, Math.min(n, end - first + 1))
    let days = 0
    for (let i = 0; i < all; i++) if (done.has(end - i)) days++
    return { days, all }
  }
  let streak = 0
  while (done.has(end - streak)) streak++
  return { done, first, last, streak }
}
