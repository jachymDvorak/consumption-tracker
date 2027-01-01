import './style.css'
import { KEYS, alcohol, type Key } from './trackers'
import { HABITS, HABIT_KEYS, habitStats, isHabit, type Habit } from './habits'
import { applySettings, type SettingRow, type Trackers } from './settings'
import { Stats, isKey, type Range } from './stats'
import { endDayAtFive, getValue, loadEntries, setValue, writeEntries, type Entry } from './store'
import { Sync, type Connection } from './sync'
import { isLate, monthStart, weekday, DAY, dayOf, fmtDay, hm, isoDay, nameDay, parseDay, toTs, today, yearOf } from './day'
import { amount, entryName, esc, limitText, n1, unit, val } from './format'
import { calendar, chart, hit, points } from './charts'
import { icon } from './icons'

const $ = (id: string) => document.getElementById(id)!
const nav = $('nav'), sheetEl = $('sheet')

// ---------- State ----------

type Field = { unit: string; value: string; fresh: boolean }
type Sheet =
  | { kind: 'log'; k: Key; ago: number; count: number; pad: Field[] | null; at: number }
  | { kind: 'edit'; k: Key; entry: Entry; pad: Field[]; at: number; typed: boolean; day: string; time: string }
  | { kind: 'total'; k: Key; pad: Field[]; at: number }
  | { kind: 'connection'; url: string; key: string; message: string; busy: boolean }

let trackers: Trackers = applySettings([])
const entries = new Map<string, Entry>()
let stats = new Stats([], trackers)
let view: 'home' | 'graphs' | 'detail' = 'home'
let tab: 'home' | 'graphs' = 'home'
let current: Key | Habit = 'water'
/** Months back from this one on a habit's page. */
let monthsBack = 0
let range: Range = 7
let year = yearOf(today())
let shownDays = 14
/** What the bar at the bottom shows: the entries added together last, or the ones just removed. */
let last: Entry[] = []
let removed: Entry[] | null = null
/** The last rewrite of today's amount: the entries it replaced and the one it made. */
let rewrite: { k: Key; gone: Entry[]; made: Entry | null } | null = null
let sheet: Sheet | null = null
let opener: Element | null = null
let drawnDay = today()

const sync = new Sync({
  entries,
  save: writeEntries,
  settings(rows: SettingRow[]) {
    trackers = applySettings(rows)
    void setValue('settings', rows)
  },
  changed: () => refresh(),
})

// ---------- Changing entries ----------

let saving: Promise<unknown> = Promise.resolve()

/** Shows the change at once, then writes it to the phone, then to the sheet. */
function save(...changed: Entry[]) {
  for (const e of changed) {
    e.updated = Math.max(Date.now(), e.updated + 1)
    e.dirty = true
    entries.set(e.id, e)
  }
  refresh()
  saving = writeEntries(changed)
  saving.then(() => sync.push(), (err) => alert(`Not saved on this phone: ${err}`))
}

function create(k: Key | Habit, preset: string, value: number, ago = 0): Entry {
  const ts = Date.now() - ago * DAY
  return { id: crypto.randomUUID(), ts, day: dayOf(ts), tracker: k, preset, amount: value, updated: 0, dirty: true, deleted: false }
}

function log(k: Key, preset: string, value: number, ago = 0, count = 1) {
  last = Array.from({ length: count }, () => create(k, preset, value, ago))
  removed = rewrite = null
  save(...last)
}

const todays = (k: Key) => [...entries.values()].filter((e) => e.tracker === k && !e.deleted && e.day === today()).sort((a, b) => b.ts - a.ts)

/** Makes today's amount exactly `value`, as one entry. Zero just clears the day. */
function setToday(k: Key, value: number) {
  const gone = todays(k), made = value > 0 ? create(k, '', value) : null
  if (!gone.length && !made) return
  gone.forEach((e) => { e.deleted = true })
  rewrite = { k, gone, made }
  removed = null
  last = []
  save(...gone, ...(made ? [made] : []))
}

function undoRewrite() {
  const { gone, made } = rewrite!
  gone.forEach((e) => { e.deleted = false })
  if (made) made.deleted = true
  rewrite = null
  last = gone.slice(0, 1)
  save(...gone, ...(made ? [made] : []))
}

/** Marks a day as done, or takes the mark away. */
function toggle(h: Habit, day = today()) {
  const marks = [...entries.values()].filter((e) => e.tracker === h && e.day === day && !e.deleted)
  if (marks.length) return remove(...marks)
  const e = create(h, HABITS[h].note, 1)
  if (day !== today()) Object.assign(e, { day, ts: toTs(day, 12, 0) })
  last = [e]
  removed = rewrite = null
  save(e)
}

function remove(...gone: Entry[]) {
  gone.forEach((e) => { e.deleted = true })
  removed = gone
  rewrite = null
  save(...gone)
}

// ---------- Home ----------

const R = 35.5, RING = 2 * Math.PI * R

function buildHome() {
  $('bands').innerHTML = KEYS.map((k) => {
    const t = trackers[k]
    return `<section class="band ${k}" id="b-${k}"><button class="info" data-a="detail" data-k="${k}"></button>${
      `<div class="tools"><button class="more" data-a="change" data-k="${k}" aria-label="${t.name}: change today's amount">${icon('pencil')}</button>${t.pad ? '' : `<button class="more" data-a="more" data-k="${k}" aria-label="${t.name}: other amounts">${icon('dots')}</button>`}</div>`
    }<button class="add" data-a="add" data-k="${k}"><svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="${R}"/><circle class="p" cx="38" cy="38" r="${R}" stroke-dasharray="${RING}"/></svg><span></span></button></section>`
  }).join('') + `<div class="habits">${HABIT_KEYS.map((h) => `<section class="habit ${h}" id="b-${h}"><button class="info" data-a="detail" data-k="${h}"></button><button class="check" data-a="toggle" data-k="${h}"></button></section>`).join('')}</div>`
}

function drawHabits() {
  for (const h of HABIT_KEYS) {
    const s = habitStats(entries.values(), h), done = s.done.has(today()), week = s.last(7), card = $(`b-${h}`), check = card.querySelector('.check')!
    card.querySelector('.info')!.innerHTML = `<b>${HABITS[h].name}</b><span>${done ? 'Done today' : 'Not yet today'}</span><span>${week.all ? `${week.days} of ${week.all} ${week.all === 1 ? 'day' : 'days'}` : '\u00a0'}</span>`
    check.setAttribute('aria-pressed', String(done))
    check.setAttribute('aria-label', `${HABITS[h].name} done today`)
    check.innerHTML = icon(done ? 'check' : h)
  }
}

function drawHome() {
  drawHabits()
  $('date').textContent = fmtDay(today(), { weekday: 'long', day: 'numeric', month: 'short' })
  for (const k of KEYS) {
    const t = trackers[k], card = $(`b-${k}`), v = stats.sum(k, today()), judged = stats.judged(k), over = stats.over(k)
    const part = over ? 1 : Math.min(1, judged / t.limit), ring = card.querySelector<SVGCircleElement>('.p')!
    card.classList.toggle('over', over)
    ring.style.strokeDashoffset = String(RING * (1 - part))
    ring.style.opacity = part ? '1' : '0'
    const add = card.querySelector<HTMLElement>('.add')!
    add.setAttribute('aria-label', `Add ${t.button.join(' ')} to ${t.name}`)
    add.querySelector('span')!.innerHTML = `${esc(t.button[0])}<small>${esc(t.button[1])}</small>`
    const mean = stats.average7(k), meanText = mean === null ? '–' : n1(mean)
    const line = t.judge === 'week' ? `${n1(judged)} / ${n1(t.limit)} in 7 days`
      : t.judge === 'average' ? `7-day average ${meanText} / ${n1(t.limit)} g`
      : `7-day average ${meanText}${k === 'water' && mean !== null ? ' l' : ''}`
    const badge = over ? '<em>Over limit</em>' : k === 'water' && judged >= t.limit ? '<em class="good">Goal met</em>' : ''
    const of = t.judge === 'today' ? `/ ${n1(t.limit)} ${t.shown}` : unit(k, v, trackers)
    card.querySelector('.info')!.innerHTML = `<b>${icon(k)}${t.name}${badge}</b><strong>${val(k, v)} <small>${of} today</small></strong><span class="${stats.exceeds(k, judged) && t.judge !== 'today' ? 'over' : ''}">${line}</span>`
  }
}

function drawBar() {
  nav.innerHTML = (['home', 'graphs'] as const).map((v) => `<button data-a="tab" data-v="${v}" aria-label="${v === 'home' ? 'Home' : 'Graphs'}"${v === tab ? ' aria-current="page"' : ''}>${icon(v)}</button>`).join('')
  const group = removed ?? last, e = group[0]
  $('lastT').innerHTML = rewrite
    ? `<small>Today changed to</small>${esc(`${amount(rewrite.k, rewrite.made?.amount ?? 0)} ${rewrite.k === 'nicotine' ? '' : trackers[rewrite.k].name.toLowerCase()}`)}`
    : e
    ? `<small>${removed ? 'Removed' : `Added ${e.day === today() ? hm(e.ts) : nameDay(e.day).replace('Yesterday', 'yesterday')}`}</small>${group.length > 1 && !isHabit(e.tracker) ? `${group.length} × ` : ''}${esc(entryName(e, trackers))}`
    : 'Nothing logged yet'
  $('undo').hidden = !e && !rewrite
  $('undo').textContent = removed ? 'Restore' : 'Undo'
  const state = sync.state(), n = sync.waiting(), el = $('sync')
  el.className = state
  el.textContent = state === 'off' ? 'Not connected' : state === 'synced' ? 'Synced' : state === 'error' && !n ? 'Check sheet' : `${n} waiting`
}

// ---------- Graphs and one tracker ----------

const RANGES: [Range, string][] = [[7, '7 days'], [30, '30 days'], [90, '90 days'], ['year', 'Year']]

function rangePicker() {
  const buttons = RANGES.map(([v, l]) => `<button data-a="range" data-v="${v}" aria-pressed="${v === range}">${l}</button>`).join('')
  const years = range !== 'year' ? '' : `<div class="yr"><button class="round" data-a="year" data-v="-1" aria-label="Previous year"${year <= yearOf(stats.first) ? ' disabled' : ''}>${icon('back')}</button>${year}<button class="round" data-a="year" data-v="1" aria-label="Next year"${year >= yearOf(today()) ? ' disabled' : ''}>${icon('next')}</button></div>`
  return `<div class="seg">${buttons}</div>${years}<div class="key"><span><i class="k-bar"></i>${range === 'year' ? 'Daily average per month' : 'Per day'}</span>${range === 30 || range === 90 ? '<span><i class="k-line"></i>7-day average</span>' : ''}<span><i class="k-limit"></i>Limit</span></div>`
}

function summary(k: Key) {
  const mean = stats.average(k, ...stats.span(range, year))
  return mean === null ? 'no finished days yet' : `average ${n1(mean)} ${trackers[k].shown} a day`
}

const chartCard = (k: Key, link: boolean) =>
  `<section class="chart ${k}">${link ? `<button class="hd" data-a="detail" data-k="${k}"><b>${icon(k)}${trackers[k].name}</b>` : '<div class="hd"><b>History</b>'}<span>${summary(k)}</span>${link ? '</button>' : '</div>'}<svg data-chart="${k}" role="img" aria-label="${trackers[k].name} over time, ${limitText(k, trackers[k])}"></svg></section>`

function drawCharts() {
  document.querySelectorAll<SVGSVGElement>('.view:not([hidden]) svg[data-chart]').forEach((svg) => drawChart(svg))
}
function drawChart(svg: SVGSVGElement, active = -1) {
  const k = svg.dataset.chart as Key
  if (svg.clientWidth) svg.innerHTML = chart(k, points(k, stats, range, year), stats, trackers, range, svg.clientWidth, active)
}

function habitCard(h: Habit) {
  const s = habitStats(entries.values(), h), now = today()
  const from = Math.max(s.first, range === 'year' ? monthStart(year) : now - range + 1), end = range === 'year' ? Math.min(now, monthStart(year + 1) - 1) : now
  let done = 0
  for (let n = from; n <= end; n++) if (s.done.has(n)) done++
  // Today counts only once it is done, as on the habit's own page.
  const all = Math.max(0, end - from + 1) - (end === now && !s.done.has(now) ? 1 : 0), empty = !s.done.size || end < from
  return `<section class="chart free ${h}"><button class="hd" data-a="detail" data-k="${h}"><b>${icon(h)}${HABITS[h].name}</b><span>${empty ? 'nothing logged' : `${done} of ${all} ${all === 1 ? 'day' : 'days'}`}</span></button>${
    empty ? '' : calendar(range, [from, end], (n) => (s.done.has(n) ? 'full' : n === now ? 'open' : 'empty'), (n) => (s.done.has(n) ? 'done' : 'not done')) + '<p>Coloured days were done, grey days missed.</p>'
  }</section>`
}

function drawGraphs() {
  $('graphs').innerHTML = `<header><h1>Graphs</h1></header><div class="pad16">${rangePicker()}${KEYS.map((k) => chartCard(k, true)).join('')}${HABIT_KEYS.map(habitCard).join('')}</div>`
}

function freeCard(k: Key) {
  const span = stats.span(range, year), f = stats.free(k, span)
  if (!f.allDays) return ''
  const thisYear = range !== 'year' || year === yearOf(today())
  return `<section class="chart free ${k}"><div class="hd"><b>${trackers[k].name}-free</b><span>${range === 'year' ? year : `last ${range} days`}</span></div><div class="n"><div><b>${f.days} <small>of ${f.allDays}</small></b>days</div><div><b>${f.weeks} <small>of ${f.allWeeks}</small></b>full weeks</div><div><b>${f.streak}</b>in a row now</div></div>${calendar(range, [span[0], thisYear ? today() : span[1]], (n) => (!f.none(n) ? 'empty' : n === today() ? 'open' : 'full'), (n) => `${val(k, stats.sum(k, n))} ${unit(k, stats.sum(k, n), trackers)}`)}<p>Coloured days had none. Weeks run Monday to Sunday.</p></section>`
}

const rowHtml = (e: Entry) =>
  `<button class="row" data-a="edit" data-id="${esc(e.id)}"><span>${hm(e.ts)}</span><span>${esc(e.preset || 'Custom amount')}</span><span>${isHabit(e.tracker) || (e.tracker === 'water' && e.preset) ? '' : amount(e.tracker, e.amount)}</span></button>`

function drawHabit(h: Habit) {
  const s = habitStats(entries.values(), h), week = s.last(7), month = s.last(30), now = today()
  const [y, m] = isoDay(now).split('-').map(Number), at = new Date(Date.UTC(y, m - 1 - monthsBack, 1))
  const from = monthStart(at.getUTCFullYear(), at.getUTCMonth()), next = new Date(Date.UTC(y, m - monthsBack, 1)), to = monthStart(next.getUTCFullYear(), next.getUTCMonth()) - 1
  const of = (x: { days: number; all: number }) => `<b>${x.days} <small>of ${x.all}</small></b>`
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span>${d}</span>`).join('') + '<span></span>'.repeat(weekday(from))
  for (let n = from; n <= to; n++) {
    const done = s.done.has(n), missed = !done && n >= s.first && n < now
    cells += `<button data-a="toggle" data-k="${h}" data-day="${n}" class="${missed ? 'missed' : ''}${n === now ? ' now' : ''}" aria-pressed="${done}" aria-label="${nameDay(n)}, ${done ? 'done' : 'not done'}"${n > now ? ' disabled' : ''}>${n - from + 1}</button>`
  }
  $('detail').innerHTML = `<header><button class="round" data-a="back" aria-label="Back">${icon('back')}</button><h1>${HABITS[h].name}</h1><span class="round ghost"></span></header>
<div class="stats"><div>${of(week)}${week.all < 7 ? 'so far' : 'last 7 days'}</div><div>${of(month)}${month.all < 30 ? 'since you started' : 'last 30 days'}</div><div><b>${s.streak}</b>in a row</div></div>
<div class="pad16"><section class="chart ${h}"><div class="yr"><button class="round" data-a="month" data-v="1" aria-label="Previous month">${icon('back')}</button>${fmtDay(from, { month: 'long', year: 'numeric' })}<button class="round" data-a="month" data-v="-1" aria-label="Next month"${monthsBack ? '' : ' disabled'}>${icon('next')}</button></div><div class="month">${cells}</div></section><p class="sub">${HABITS[h].note}. Tap a day to change it. Grey days were missed.</p></div>`
}

function drawDetail() {
  if (isHabit(current)) return drawHabit(current)
  const k = current, t = trackers[k], v = stats.sum(k, today()), mean = stats.average7(k), byDay = new Map<number, Entry[]>()
  for (const e of [...entries.values()].filter((x) => x.tracker === k && !x.deleted).sort((a, b) => b.ts - a.ts)) {
    if (!byDay.has(e.day)) byDay.set(e.day, [])
    byDay.get(e.day)!.push(e)
  }
  const days = [...byDay.keys()].sort((a, b) => b - a), limit = limitText(k, t).replace(' a week', '').replaceAll(' ', '\u00a0')
  const list = days.slice(0, shownDays).map((d) => `<div class="day"><span>${nameDay(d)}</span><span>${val(k, stats.sum(k, d))} ${unit(k, stats.sum(k, d), trackers)}</span></div><div class="list">${byDay.get(d)!.map((e) => rowHtml(e)).join('')}</div>`).join('')
  $('detail').innerHTML = `<header><button class="round" data-a="back" aria-label="Back">${icon('back')}</button><h1>${t.name}</h1><button class="round" data-a="more" data-k="${k}" aria-label="Add">${icon('plus')}</button></header>
<div class="stats"><div><b>${val(k, v)}</b>${unit(k, v, trackers)} today${t.judge === 'today' ? `, ${limit}` : ''}</div><div><b>${mean === null ? '–' : n1(mean)}</b>7-day average${t.judge === 'average' ? `, ${limit}` : ''}</div>${t.judge === 'week' ? `<div><b>${n1(stats.week(k))}</b>in 7 days, ${limit}</div>` : ''}</div>
<div class="pad16">${rangePicker()}${chartCard(k, false)}${t.free ? freeCard(k) : ''}${list || '<p class="empty">Nothing logged yet</p>'}${days.length > shownDays ? '<button class="txt older" data-a="older">Show older</button>' : ''}</div>`
}

function refresh() {
  if (!removed && !rewrite && !last.length) last = [...entries.values()].filter((e) => !e.deleted).sort((a, b) => b.updated - a.updated).slice(0, 1)
  drawnDay = today()
  stats = new Stats(entries.values(), trackers)
  drawHome()
  drawBar()
  const el = $(view), top = el.scrollTop
  if (view === 'graphs') drawGraphs()
  if (view === 'detail') drawDetail()
  el.scrollTop = top
  drawCharts()
}

function show(v: typeof view) {
  view = v
  for (const id of ['home', 'graphs', 'detail']) $(id).hidden = id !== v
  $(v).scrollTop = 0
  refresh()
}

// ---------- Pop-up panel ----------

function openSheet(s: Sheet) {
  opener = document.activeElement
  sheet = s
  $('scrim').hidden = sheetEl.hidden = false
  $('main').inert = true
  drawSheet()
  sheetEl.scrollTop = 0
}
function closeSheet() {
  sheet = null
  $('scrim').hidden = sheetEl.hidden = true
  $('main').inert = false
  setTimeout(reload)
  if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
}

const newPad = (k: Key): Field[] => k === 'alcohol'
  ? [{ unit: 'ml', value: '40', fresh: true }, { unit: '%', value: '40', fresh: true }]
  : [{ unit: trackers[k].typed, value: '', fresh: true }]

/** Today's amount is typed in the unit on the card, except water, which is easier in ml. */
const totalUnit = (k: Key) => (k === 'water' ? { unit: 'ml', per: 1 } : { unit: trackers[k].shown, per: trackers[k].per })

/** What the pad holds, in the stored unit. */
function padAmount(k: Key, pad: Field[], per = trackers[k].typedPer) {
  const n = pad.map((f) => parseFloat(f.value) || 0)
  return pad.length > 1 ? alcohol(n[0], n[1]) : Math.round(n[0] * per * 100) / 100
}

function padHtml(s: Extract<Sheet, { k: Key }>) {
  const pad = s.pad!, total = s.kind === 'total', a = padAmount(s.k, pad, total ? totalUnit(s.k).per : undefined), edit = s.kind === 'edit'
  const fields = pad.map((f, i) => `<button class="fld" data-a="field" data-i="${i}" aria-pressed="${i === s.at}"><span class="${f.value ? '' : 'e'}">${f.value || 0}</span> <small>${f.unit}</small></button>`).join('')
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((x) => `<button data-a="key" data-v="${x}"${x === '⌫' ? ' aria-label="Delete digit"' : ''}>${x}</button>`).join('')
  const when = s.kind === 'edit' ? `<div class="dt"><label>Day<input type="date" id="edit-day" value="${s.day}" max="${isoDay(today())}"></label><label>Time<input type="time" id="edit-time" value="${s.time}"></label></div>` : ''
  return `<div class="flds${pad.length > 1 ? ' two' : ''}">${fields}</div><div class="keys">${keys}</div>${when}<button class="go" data-a="save"${a > 0 || (total && pad[0].value) ? '' : ' disabled'}>${edit || total ? 'Save' : 'Add'}${s.kind === 'log' && s.count > 1 ? ` ${s.count} ×` : ''}${pad.length > 1 && a ? ` ${amount(s.k, a)}` : ''}</button>${edit ? '<button class="del" data-a="delete">Delete entry</button>' : ''}`
}

const top = (title: string) => `<div class="top"><h2>${esc(title)}</h2><button class="round" data-a="close" aria-label="Close">${icon('close')}</button></div>`

function drawSheet() {
  const s = sheet
  if (!s) return
  if (s.kind === 'connection') {
    sheetEl.className = 'form'
    sheetEl.setAttribute('aria-label', 'Google Sheet')
    const on = !!sync.connection
    sheetEl.innerHTML = `${top('Google Sheet')}<p>${on ? 'Connected. Entries are saved on this phone first, then in your sheet.' : 'Without a sheet, entries exist only on this phone.'}</p>
<label>Script address<input id="c-url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="https://script.google.com/…/exec" value="${esc(s.url)}"></label>
<label>Key<input id="c-key" type="password" autocapitalize="off" autocorrect="off" autocomplete="off" value="${esc(s.key)}"></label>
${s.message ? `<p class="bad" role="alert">${esc(s.message)}</p>` : ''}
<button class="go" data-a="connect"${s.busy ? ' disabled' : ''}>${s.busy ? 'Connecting…' : on ? 'Save and reload from sheet' : 'Connect'}</button>`
    return
  }
  const { k } = s, t = trackers[k]
  if (s.kind === 'total') {
    sheetEl.className = k
    sheetEl.setAttribute('aria-label', `Change ${t.name.toLowerCase()} today`)
    const list = todays(k)
    sheetEl.innerHTML = `${top(`${t.name} today`)}<p class="sub">Type the right amount for the whole day. 0 clears it.</p>${padHtml(s)}${list.length ? `<p class="sub">Or fix one entry</p><div class="list">${list.map((e) => rowHtml(e)).join('')}</div>` : ''}`
    return
  }
  sheetEl.className = k
  const title = s.kind === 'edit' ? `Edit ${s.entry.preset || t.name.toLowerCase()}` : t.name
  sheetEl.setAttribute('aria-label', title)
  if (s.kind === 'edit') { sheetEl.innerHTML = top(title) + padHtml(s); return }
  const when = `<div class="seg"><button data-a="when" data-v="0" aria-pressed="${s.ago === 0}">Now</button><button data-a="when" data-v="1" aria-pressed="${s.ago === 1}">${isLate() ? fmtDay(today() - 1, { weekday: 'short', day: 'numeric' }) : 'Yesterday'}</button><label aria-pressed="${s.ago > 1}">${s.ago > 1 ? fmtDay(today() - s.ago, { day: 'numeric', month: 'short' }) : 'Other day'}<input type="date" id="other-day" aria-label="Other day" max="${isoDay(today())}" value="${isoDay(today() - s.ago)}"></label></div>`
  // Sugar and fat are typed, so they skip this and keep the number pad in reach.
  const many = t.pad ? '' : `<div class="many" role="group" aria-label="How many"><span>How many</span>${[1, 2, 3, 4, 5, 6].map((n) => `<button data-a="count" data-v="${n}" aria-pressed="${n === s.count}">${n}</button>`).join('')}</div>`
  if (s.pad && !t.pad) { sheetEl.innerHTML = top(title) + when + many + padHtml(s); return }
  const tiles = t.presets.map((p, i) => `<button class="tile${i || t.pad ? '' : ' def'}" data-a="preset" data-i="${i}">${s.count > 1 ? `${s.count} × ` : ''}${esc(p.name)}${p.note ? `<small>${esc(p.note)}</small>` : ''}</button>`).join('')
  const other = t.pad ? '' : `<button class="tile oth${t.columns === 3 ? ' wide' : ''}" data-a="other">Other amount</button>`
  sheetEl.innerHTML = `${top(title)}${when}${many}<div class="grid${t.columns === 3 ? ' three' : ''}">${tiles}${other}</div>${t.pad ? padHtml(s) : ''}`
}

function press(v: string) {
  if (!sheet || sheet.kind === 'connection' || !sheet.pad) return
  const f = sheet.pad[sheet.at]
  if (sheet.kind === 'edit') sheet.typed = true
  if (v === '⌫') f.value = f.value.slice(0, -1)
  else {
    if (f.fresh) f.value = ''
    if (!(v === '.' && f.value.includes('.')) && f.value.length < 5) f.value = v === '.' && !f.value ? '0.' : f.value === '0' && v !== '.' ? v : f.value + v
  }
  f.fresh = false
  drawSheet()
}

async function connect() {
  if (sheet?.kind !== 'connection' || sheet.busy) return
  const s = sheet, c: Connection = { url: s.url.trim(), key: s.key.trim() }
  if (!/^https?:\/\/\S+$/.test(c.url) || !c.key) { s.message = 'Both the script address and the key are needed'; drawSheet(); return }
  s.busy = true
  s.message = ''
  drawSheet()
  try {
    await sync.connect(c)
    await setValue('connection', c)
    if (sheet === s) closeSheet()
  } catch (e) {
    s.message = e instanceof Error ? e.message : String(e)
    s.busy = false
    if (sheet === s) drawSheet()
  }
  buildHome()
  refresh()
}

// ---------- Input ----------

const actions: Record<string, (d: DOMStringMap) => void> = {
  tab(d) { tab = d.v === 'graphs' ? 'graphs' : 'home'; show(tab) },
  back() { show(tab) },
  toggle(d) { if (isHabit(d.k!)) toggle(d.k, d.day ? Number(d.day) : undefined) },
  month(d) { monthsBack = Math.max(0, monthsBack + Number(d.v)); refresh() },
  detail(d) { if (isKey(d.k!) || isHabit(d.k!)) { monthsBack = 0; current = d.k; shownDays = 14; show('detail') } },
  older() { shownDays += 30; refresh() },
  add(d) {
    const k = d.k as Key, p = trackers[k].presets[0]
    if (trackers[k].pad) actions.more(d)
    else log(k, p.name, p.amount)
  },
  more(d) { const k = d.k as Key; openSheet({ kind: 'log', k, ago: 0, count: 1, pad: trackers[k].pad ? newPad(k) : null, at: 0 }) },
  change(d) {
    const k = d.k as Key, { unit, per } = totalUnit(k), sum = todays(k).reduce((n, e) => n + e.amount, 0)
    openSheet({ kind: 'total', k, at: 0, pad: [{ unit, value: n1(sum / per), fresh: true }] })
  },
  range(d) { range = d.v === 'year' ? 'year' : (Number(d.v) as Range); year = yearOf(today()); refresh() },
  year(d) { year += Number(d.v); refresh() },
  undo() {
    if (rewrite) undoRewrite()
    else if (removed) { last = removed; removed = null; last.forEach((e) => { e.deleted = false }); save(...last) }
    else if (last.length) remove(...last)
  },
  close: closeSheet,
  when(d) { if (sheet?.kind === 'log') { sheet.ago = Number(d.v); drawSheet() } },
  count(d) { if (sheet?.kind === 'log') { sheet.count = Number(d.v); drawSheet() } },
  other() { if (sheet?.kind === 'log') { sheet.pad = newPad(sheet.k); drawSheet() } },
  preset(d) {
    if (sheet?.kind !== 'log') return
    const { k, ago, count } = sheet, p = trackers[k].presets[Number(d.i)]
    closeSheet()
    log(k, p.name, p.amount, ago, count)
  },
  field(d) { if (sheet && sheet.kind !== 'connection' && sheet.pad) { sheet.at = Number(d.i); sheet.pad[sheet.at].fresh = true; drawSheet() } },
  key(d) { press(d.v!) },
  save() {
    if (!sheet || sheet.kind === 'connection' || !sheet.pad) return
    const s = sheet, a = padAmount(s.k, sheet.pad, s.kind === 'total' ? totalUnit(s.k).per : undefined)
    if (s.kind === 'total') {
      if (!s.pad[0].value) return
      const { per } = totalUnit(s.k), before = todays(s.k).reduce((n, e) => n + e.amount, 0)
      closeSheet()
      if (n1(a / per) !== n1(before / per)) setToday(s.k, a)
      return
    }
    if (!(a > 0)) return
    closeSheet()
    if (s.kind === 'log') return log(s.k, '', a, s.ago, s.count)
    const e = s.entry
    if (s.typed && a !== e.amount) { e.amount = a; e.preset = '' }
    if (s.day && s.time && (s.day !== isoDay(e.day) || s.time !== hm(e.ts))) {
      const [h, m] = s.time.split(':').map(Number)
      e.ts = Math.min(Date.now(), toTs(parseDay(s.day), h, m))
      e.day = dayOf(e.ts)
    }
    save(e)
  },
  delete() { if (sheet?.kind === 'edit') { const e = sheet.entry; closeSheet(); remove(e) } },
  edit(d) {
    const e = entries.get(d.id!)
    if (!e || isHabit(e.tracker)) return
    const t = trackers[e.tracker]
    openSheet({ kind: 'edit', k: e.tracker, entry: e, typed: false, at: 0, day: isoDay(e.day), time: hm(e.ts), pad: [{ unit: t.typed, value: n1(e.amount / t.typedPer), fresh: true }] })
  },
  connection() { openSheet({ kind: 'connection', url: sync.connection?.url ?? '', key: sync.connection?.key ?? '', message: sync.error, busy: false }) },
  connect: () => void connect(),
}

document.addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest<HTMLElement>('[data-a]')
  if (b) actions[b.dataset.a!]?.(b.dataset)
})
document.addEventListener('input', (ev) => {
  const i = ev.target as HTMLInputElement
  if (sheet?.kind === 'connection') { if (i.id === 'c-url') sheet.url = i.value; if (i.id === 'c-key') sheet.key = i.value }
  if (sheet?.kind === 'edit') { if (i.id === 'edit-day') sheet.day = i.value; if (i.id === 'edit-time') sheet.time = i.value }
})
document.addEventListener('change', (ev) => {
  const i = ev.target as HTMLInputElement
  if (sheet?.kind === 'log' && i.id === 'other-day' && i.value) { sheet.ago = Math.max(0, today() - parseDay(i.value)); drawSheet() }
})
document.addEventListener('keydown', (ev) => {
  if (!sheet) return
  if (ev.key === 'Escape') return closeSheet()
  if ((ev.target as Element).tagName === 'INPUT') { if (ev.key === 'Enter' && sheet.kind === 'connection') void connect(); return }
  const v = ev.key === 'Backspace' ? '⌫' : ev.key === ',' ? '.' : ev.key
  if (/^[0-9.⌫]$/.test(v)) { ev.preventDefault(); press(v) }
})
const point = (ev: PointerEvent) => {
  const svg = (ev.target as Element).closest?.<SVGSVGElement>('svg[data-chart]')
  if (!svg) return
  const k = svg.dataset.chart as Key, p = points(k, stats, range, year), box = svg.getBoundingClientRect(), i = hit(ev.clientX - box.left, box.width, p.length), q = p[i]
  drawChart(svg, i)
  svg.parentElement!.querySelector('.hd span')!.innerHTML = `${q.label}: <b class="now">${val(k, q.value)} ${unit(k, q.value, trackers)}</b>${q.mean === null ? '' : `, average ${n1(q.mean)}`}`
}
document.addEventListener('pointerdown', point)
document.addEventListener('pointermove', point)

// iOS has no background sync, so waiting entries go out whenever the app is open.
const wake = () => {
  if (document.visibilityState !== 'visible') return
  if (today() !== drawnDay) refresh()
  void sync.push()
  void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {})
}
// A new version takes over by itself, but never while something is being typed.
let outdated = false
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { outdated = true; reload() })
const reload = () => { if (outdated && !sheet) { outdated = false; void saving.finally(() => location.reload()) } }
document.addEventListener('visibilitychange', wake)
window.addEventListener('online', wake)
setInterval(() => { if (today() !== drawnDay) refresh(); if (sync.waiting()) wake() }, 30_000)
new ResizeObserver(drawCharts).observe($('phone'))

// ---------- Start ----------

async function start() {
  const [saved, rows, connection, dayEnd] = await Promise.all([loadEntries(), getValue<SettingRow[]>('settings'), getValue<Connection>('connection'), getValue<number>('dayEnd')])
  if (dayEnd !== 5) {
    await writeEntries(endDayAtFive(saved))
    await setValue('dayEnd', 5)
  }
  for (const e of saved) if (!entries.has(e.id)) entries.set(e.id, e)
  if (rows) trackers = applySettings(rows)
  sync.connection = connection ?? null
  refresh()
  void sync.push()
  void navigator.storage?.persist?.()
}
buildHome()
refresh()
start().catch((e) => alert(`Could not open the saved data: ${e}`))
