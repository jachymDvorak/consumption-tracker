import { KEYS } from './trackers'
import { defaultRows, type SettingRow } from './settings'
import { DEFAULTS } from './trackers'
import { isHabit } from './habits'
import type { Entry } from './store'
import { isoDay, isoTime, parseDay } from './day'

// The sheet is the master copy, the phone keeps a full copy and a queue of changes.
// Every change is sent as the entry's latest state, so a retry can never duplicate it.

export type Connection = { url: string; key: string }
export type Row = { id: string; time: string; day: string; tracker: string; preset: string; amount: number; unit: string; updated: number }
type Reply = { ok: true; settings: SettingRow[]; entries?: Row[] } | { ok: false; error: string }

export type State = 'off' | 'synced' | 'waiting' | 'sending' | 'error'

export type Host = {
  entries: Map<string, Entry>
  /** Saves to the phone. */
  save(put: Entry[], drop: string[]): Promise<void>
  settings(rows: SettingRow[]): void
  changed(): void
}

const BATCH = 200
const TIMEOUT = 25_000

export const toRow = (e: Entry): Row => ({
  id: e.id, time: isoTime(e.ts), day: isoDay(e.day), tracker: e.tracker, preset: e.preset || 'Custom',
  amount: e.amount, unit: isHabit(e.tracker) ? 'done' : DEFAULTS[e.tracker].unit, updated: e.updated,
})

export const fromRow = (r: Row): Entry | null => {
  const ts = Date.parse(r.time), day = parseDay(String(r.day)), amount = Number(r.amount)
  if (!r.id || !((KEYS as string[]).includes(r.tracker) || isHabit(r.tracker)) || !Number.isFinite(ts) || !Number.isFinite(day) || !(amount > 0)) return null
  return {
    id: String(r.id), ts, day, tracker: r.tracker as Entry['tracker'], preset: r.preset === 'Custom' ? '' : String(r.preset).replace(/^'(?=[=+\-@])/, ''),
    amount, updated: Number(r.updated) || ts, dirty: false, deleted: false,
  }
}

export class Sync {
  connection: Connection | null = null
  error = ''
  private busy: Promise<void> | null = null
  private again = false

  constructor(private host: Host, private send: typeof fetch = (...a) => fetch(...a)) {}

  waiting() {
    let n = 0
    for (const e of this.host.entries.values()) if (e.dirty) n++
    return n
  }

  state(): State {
    if (!this.connection) return 'off'
    if (this.error) return 'error'
    return this.waiting() ? (this.busy ? 'sending' : 'waiting') : 'synced'
  }

  private async call(body: object): Promise<Extract<Reply, { ok: true }>> {
    const c = this.connection!
    // Plain text keeps this a "simple" request: Apps Script cannot answer a CORS preflight.
    const r = await this.send(c.url, {
      method: 'POST', body: JSON.stringify({ key: c.key, ...body }),
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: AbortSignal.timeout(TIMEOUT),
    })
    const reply = (await r.json()) as Reply
    if (!reply.ok) throw new Error(reply.error)
    if (!reply.settings.length) return this.call({ ...body, seed: defaultRows() })
    this.host.settings(reply.settings)
    return reply
  }

  /** Sends everything that is waiting. Safe to call at any time. */
  push(): Promise<void> {
    if (!this.connection) return Promise.resolve()
    if (this.busy) { this.again = true; return this.busy }
    this.busy = this.sendAll()
      .then(() => { this.error = '' }, (e: unknown) => { this.error = explain(e) })
      .finally(() => {
        this.busy = null
        this.host.changed()
        if (this.again) { this.again = false; if (!this.error) void this.push() }
      })
    this.host.changed()
    return this.busy
  }

  private async sendAll() {
    do {
      const batch = [...this.host.entries.values()].filter((e) => e.dirty).slice(0, BATCH).map((e) => ({ ...e }))
      await this.call({ put: batch.filter((e) => !e.deleted).map(toRow), remove: batch.filter((e) => e.deleted).map((e) => e.id) })
      const keep: Entry[] = [], drop: string[] = []
      for (const sent of batch) {
        const now = this.host.entries.get(sent.id)
        if (!now || now.updated !== sent.updated) continue // edited meanwhile: send again
        now.dirty = false
        if (now.deleted) { this.host.entries.delete(now.id); drop.push(now.id) } else keep.push(now)
      }
      await this.host.save(keep, drop)
    } while (this.waiting())
  }

  /** Replaces the phone's copy with the sheet, keeping changes that are still waiting. */
  async pull() {
    await this.push()
    if (this.error) throw new Error(this.error)
    const { entries } = await this.call({ put: [], remove: [], load: true })
    if (!entries) throw new Error('The sheet sent no entries')
    const fresh = entries.map(fromRow).filter((e): e is Entry => !!e)
    const ids = new Set(fresh.map((e) => e.id)), drop: string[] = [], put: Entry[] = []
    for (const e of this.host.entries.values()) if (!e.dirty && !ids.has(e.id)) drop.push(e.id)
    drop.forEach((id) => this.host.entries.delete(id))
    for (const e of fresh) if (!this.host.entries.get(e.id)?.dirty) { this.host.entries.set(e.id, e); put.push(e) }
    await this.host.save(put, drop)
    this.host.changed()
    return fresh.length
  }

  /** A different sheet gets everything on this phone, so switching never loses entries. */
  async connect(c: Connection) {
    const before = this.connection
    this.connection = c
    this.error = ''
    try {
      await this.call({ put: [], remove: [] })
    } catch (e) {
      this.connection = before
      throw new Error(explain(e))
    }
    if (before?.url !== c.url) {
      const all = [...this.host.entries.values()]
      all.forEach((e) => { e.dirty = true })
      await this.host.save(all, [])
    }
    return this.pull()
  }
}

const explain = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e)
  if (m === 'wrong key') return 'The key does not match the sheet'
  if (e instanceof SyntaxError) return 'That address did not answer like the tracker script'
  if (e instanceof TypeError || (e instanceof DOMException && e.name !== 'QuotaExceededError')) return 'No connection to the sheet'
  return m
}
