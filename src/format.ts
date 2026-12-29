import type { Key, Tracker } from './trackers'
import { HABITS, isHabit } from './habits'
import type { Trackers } from './settings'
import type { Entry } from './store'

export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const n1 = (x: number) => String(+x.toFixed(1))
/** Litres keep two decimals, so 150 ml is visible. */
export const val = (k: Key, v: number) => (k === 'water' ? String(+v.toFixed(2)) : n1(v))
export const unit = (k: Key, v: number, t: Trackers) =>
  k === 'nicotine' && n1(v) === '1' ? 'pouch' : k === 'caffeine' && n1(v) === '1' ? 'shot' : k === 'alcohol' && n1(v) === '1' ? 'unit' : t[k].shown

/** Stored amount as text, in the unit it was logged in. */
export const amount = (k: Key, a: number) => {
  if (k === 'alcohol') return n1(a / 10) === '1' ? '1 unit' : `${n1(a / 10)} units`
  if (k === 'nicotine') { const p = n1(a / 10.9); return p === '1' ? '1 pouch' : `${p} pouches` }
  return `${n1(a)} ${k === 'water' ? 'ml' : k === 'caffeine' ? 'mg' : 'g'}`
}
export const entryName = (e: Entry, t: Trackers) => (isHabit(e.tracker) ? HABITS[e.tracker].name : !e.preset || e.tracker === 'water' ? `${amount(e.tracker, e.amount)} ${t[e.tracker].name.toLowerCase()}` : e.preset)

export const limitText = (k: Key, t: Tracker) =>
  `${k === 'water' ? 'min' : 'max'} ${n1(t.limit)}${t.shown === 'l' || t.shown === 'g' ? ` ${t.shown}` : ''}${t.judge === 'week' ? ' a week' : ''}`
