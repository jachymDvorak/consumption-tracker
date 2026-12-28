import type { Key } from './trackers'
import type { Trackers } from './settings'
import type { Range, Stats } from './stats'
import { fmtDay, monthStart, nameDay, today, weekday } from './day'
import { limitText, n1, unit, val } from './format'

export type Point = { day: number; label: string; value: number; mean: number | null }

export function points(k: Key, s: Stats, range: Range, year: number): Point[] {
  const now = today()
  if (range === 'year') {
    return Array.from({ length: 12 }, (_, m) => {
      const from = monthStart(year, m), to = Math.min(now - 1, monthStart(year, m + 1) - 1)
      return { day: from, label: fmtDay(from, { month: 'long' }), value: s.average(k, from, to) ?? 0, mean: null }
    })
  }
  return Array.from({ length: range }, (_, i) => {
    const day = now - range + 1 + i
    const mean = range > 7 && day < now && day >= s.first ? s.average7(k, day + 1) : null
    return { day, label: nameDay(day), value: s.sum(k, day), mean }
  })
}

const LEFT = 30, BOTTOM = 22, TOP = 34, HEIGHT = 168

export const hit = (x: number, width: number, count: number) =>
  Math.max(0, Math.min(count - 1, Math.floor((x - LEFT) / ((width - LEFT) / count))))

export function chart(k: Key, p: Point[], s: Stats, trackers: Trackers, range: Range, W: number, active = -1) {
  const t = trackers[k], limit = t.judge === 'week' ? t.limit / 7 : t.limit
  const max = Math.max(limit * 1.15, ...p.map((q) => q.value))
  const step = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((x) => max / x <= 4) ?? max / 4
  const y = (v: number) => HEIGHT - BOTTOM - (v / max) * (HEIGHT - BOTTOM - TOP)
  const slot = (W - LEFT) / p.length, mid = (i: number) => LEFT + (i + 0.5) * slot
  const w = Math.max(1.5, Math.min(24, slot - (slot > 5 ? 2 : 1)))
  let h = ''
  for (let v = 0; v <= max; v += step) h += `<line x1="${LEFT}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${LEFT - 6}" y="${y(v) + 4}" text-anchor="end">${n1(v)}</text>`
  p.forEach((q, i) => {
    if (q.value <= 0) return
    const x = mid(i) - w / 2, Y = y(q.value), r = Math.min(3, w / 2, y(0) - Y)
    const color = t.judge !== 'week' && s.exceeds(k, q.value) ? '#ee8a80' : 'var(--c)'
    h += `<path d="M${x} ${y(0)}V${Y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z" fill="${color}" opacity="${active < 0 || active === i ? 1 : 0.4}"/>`
    if (range === 7) h += `<text x="${mid(i)}" y="${Y - 5}" text-anchor="middle" class="cap">${n1(q.value)}</text>`
  })
  h += `<line x1="${LEFT}" x2="${W}" y1="${y(limit)}" y2="${y(limit)}" stroke="#a0a0a8" stroke-width="1.5" stroke-dasharray="6 4"/>`
  const line = p.flatMap((q, i) => (q.mean === null ? [] : [`${mid(i)},${y(q.mean)}`])).join(' ')
  if (line) h += `<polyline points="${line}" fill="none" stroke="var(--card)" stroke-width="4" stroke-linejoin="round"/><polyline points="${line}" fill="none" stroke="var(--i)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
  h += `<text x="${W}" y="12" text-anchor="end">limit: ${limitText(k, t)}</text>`
  const label = (x: number, anchor: string, text: string) => `<text x="${x}" y="${HEIGHT - 4}" text-anchor="${anchor}">${text}</text>`
  if (range === 'year') p.forEach((q, i) => (h += label(mid(i), 'middle', fmtDay(q.day, { month: 'narrow' }))))
  else if (range === 7) p.forEach((q, i) => (h += label(mid(i), 'middle', i === 6 ? 'Today' : fmtDay(q.day, { weekday: 'short' }))))
  else {
    const half = Math.floor(p.length / 2), short = (i: number) => fmtDay(p[i].day, { day: 'numeric', month: 'short' })
    h += label(LEFT, 'start', short(0)) + label(mid(half), 'middle', short(half)) + label(W, 'end', 'Today')
  }
  return h
}

/** Zero days as a small calendar: a row per week for short ranges, a column per week for long ones. */
export function calendar(k: Key, s: Stats, trackers: Trackers, range: Range, [from, to]: [number, number], withToday: boolean, none: (n: number) => boolean) {
  const now = today(), end = withToday ? now : to, start = from - weekday(from), weeks = Math.floor((end - start) / 7) + 1
  const byRow = range === 7 || range === 30, WIDTH = 326, gap = byRow ? 6 : weeks > 20 ? 1.5 : 4
  const fit = byRow ? (WIDTH + gap) / 7 - gap : (WIDTH - 32 + gap) / weeks - gap
  const ch = byRow ? 18 : Math.min(fit, 14), cw = byRow ? fit : ch, labels = byRow || ch > 8, off = byRow ? 18 : labels ? 32 : 0
  let h = ''
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  if (labels) names.forEach((d, i) => {
    if (byRow) h += `<text x="${i * (cw + gap) + cw / 2}" y="11" text-anchor="middle">${d[0]}</text>`
    else if (i % 2 === 0) h += `<text x="0" y="${i * (ch + gap) + ch / 2 + 4}" style="font-size:11px">${d}</text>`
  })
  for (let n = from; n <= end; n++) {
    const week = Math.floor((n - start) / 7), d = weekday(n), free = none(n), open = n === now && free
    const x = byRow ? d * (cw + gap) : off + week * (cw + gap), y = byRow ? off + week * (ch + gap) : d * (ch + gap)
    h += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="${Math.min(ch / 3, 6)}" fill="${open ? 'none' : free ? 'var(--c)' : '#ececf0'}"${open ? ' stroke="var(--c)" stroke-width="1.5"' : ''}><title>${nameDay(n)}: ${val(k, s.sum(k, n))} ${unit(k, s.sum(k, n), trackers)}</title></rect>`
  }
  const height = byRow ? off + weeks * (ch + gap) - gap : 7 * (ch + gap) - gap
  return `<svg class="g" viewBox="-1 -1 328 ${height + 2}" aria-hidden="true">${h}</svg>`
}
