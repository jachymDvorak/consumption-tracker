// A day runs from 05:00 to 05:00, so a beer at 01:00 belongs to the evening before.
// Days are whole numbers (days since 1970-01-01), which keeps arithmetic free of time zones.

export const DAY = 864e5
const START = 5

export const dayOf = (ts: number) => {
  const d = new Date(ts)
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - (d.getHours() < START ? 1 : 0)) / DAY)
}
/** Between midnight and 05:00, when today still means the evening before. */
export const isLate = (ts = Date.now()) => new Date(ts).getHours() < START
export const today = () => dayOf(Date.now())
export const isoDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
export const parseDay = (s: string) => Math.round(Date.parse(s.slice(0, 10)) / DAY)
export const toTs = (n: number, h: number, m: number) => {
  const d = new Date(n * DAY)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + (h < START ? 1 : 0), h, m).getTime()
}
/** Monday 0 to Sunday 6. */
export const weekday = (n: number) => (new Date(n * DAY).getUTCDay() + 6) % 7
export const yearOf = (n: number) => new Date(n * DAY).getUTCFullYear()
export const monthStart = (y: number, m = 0) => Date.UTC(y, m, 1) / DAY

export const hm = (ts: number) => {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const fmtDay = (n: number, o: Intl.DateTimeFormatOptions) => new Date(n * DAY).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o })
export const nameDay = (n: number) => {
  const ago = today() - n
  return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : fmtDay(n, { weekday: 'short', day: 'numeric', month: 'short' })
}
/** Local time with its offset, such as 2026-12-28T18:05:00+01:00. */
export const isoTime = (ts: number) => {
  const off = -new Date(ts).getTimezoneOffset()
  const p = (x: number) => String(Math.floor(Math.abs(x))).padStart(2, '0')
  return new Date(ts + off * 6e4).toISOString().slice(0, 19) + (off < 0 ? '-' : '+') + p(off / 60) + ':' + p(off % 60)
}
