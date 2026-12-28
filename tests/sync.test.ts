import { beforeEach, describe, expect, it } from 'vitest'
import { Sync } from '../src/sync'
import type { Entry } from '../src/store'
import { fakeSheet } from './fake-sheet'

let sheet: ReturnType<typeof fakeSheet>, online: boolean, during: (() => void) | null
const url = 'https://script.example/exec'

function phone() {
  const entries = new Map<string, Entry>(), saved = new Map<string, Entry>()
  const host = {
    entries,
    async save(put: Entry[], drop: string[]) { put.forEach((e) => saved.set(e.id, { ...e })); drop.forEach((id) => saved.delete(id)) },
    settings() {}, changed() {},
  }
  const sync = new Sync(host, (async (_: string, init: RequestInit) => {
    if (!online) throw new TypeError('offline')
    const text = sheet.post(init.body as string)
    during?.()
    return new Response(text)
  }) as typeof fetch)
  const add = (id: string, amount = 300) => {
    const e: Entry = { id, ts: Date.parse('2026-12-28T10:00:00Z'), day: 20815, tracker: 'water', preset: '300 ml', amount, updated: 1, dirty: true, deleted: false }
    entries.set(id, e)
    return e
  }
  return { entries, saved, sync, add }
}

beforeEach(() => { sheet = fakeSheet(); online = true; during = null })

describe('sync', () => {
  it('sends entries once and fills the Settings tab', async () => {
    const p = phone()
    p.add('a'); p.add('b')
    await p.sync.connect({ url, key: sheet.key })
    await p.sync.push()
    expect(sheet.entries().map((r) => r[0])).toEqual(['a', 'b'])
    expect(sheet.tabs.Settings.rows.length).toBeGreaterThan(20)
    expect(p.sync.state()).toBe('synced')
  })
  it('keeps entries waiting offline, then sends them without duplicates', async () => {
    const p = phone()
    await p.sync.connect({ url, key: sheet.key })
    online = false
    p.add('a')
    await p.sync.push()
    expect([p.sync.waiting(), p.sync.state()]).toEqual([1, 'error'])
    online = true
    await p.sync.push()
    p.entries.get('a')!.dirty = true // as if the reply had been lost
    await p.sync.push()
    expect(sheet.entries()).toHaveLength(1)
  })
  it('edits, deletes and restores rows', async () => {
    const p = phone()
    for (const id of ['a', 'b', 'c', 'd']) p.add(id)
    await p.sync.connect({ url, key: sheet.key })
    Object.assign(p.entries.get('b')!, { amount: 500, updated: 2, dirty: true })
    const gone = p.entries.get('a')!
    for (const id of ['a', 'c']) Object.assign(p.entries.get(id)!, { deleted: true, updated: 2, dirty: true })
    await p.sync.push()
    expect(sheet.entries().map((r) => [r[0], r[5]])).toEqual([['b', 500], ['d', 300]])
    expect(p.entries.size).toBe(2)
    p.entries.set('a', Object.assign(gone, { deleted: false, updated: 3, dirty: true }))
    await p.sync.push()
    expect(sheet.entries().map((r) => r[0])).toEqual(['b', 'd', 'a'])
  })
  it('sends again when an entry changes while it is being sent', async () => {
    const p = phone()
    await p.sync.connect({ url, key: sheet.key })
    const e = p.add('a')
    during = () => { during = null; Object.assign(e, { amount: 500, updated: 2 }) }
    await p.sync.push()
    expect(sheet.entries()[0][5]).toBe(500)
    expect(p.sync.waiting()).toBe(0)
  })
  it('restores everything on a new phone', async () => {
    const old = phone()
    old.add('a'); old.add('b', 500)
    await old.sync.connect({ url, key: sheet.key })
    const fresh = phone()
    await fresh.sync.connect({ url, key: sheet.key })
    expect(fresh.saved).toEqual(old.saved)
  })
  it('moves everything to a different sheet', async () => {
    const p = phone()
    p.add('a')
    await p.sync.connect({ url, key: sheet.key })
    sheet = fakeSheet()
    await p.sync.connect({ url: url + '2', key: sheet.key })
    expect(sheet.entries()).toHaveLength(1)
    expect(p.entries.size).toBe(1)
  })
  it('rejects a wrong key and keeps the entries', async () => {
    const p = phone()
    p.add('a')
    await expect(p.sync.connect({ url, key: 'nope' })).rejects.toThrow('key does not match')
    expect([sheet.entries().length, p.sync.connection, p.entries.size]).toEqual([0, null, 1])
  })
  it('handles more entries than one request and than the empty sheet has rows', async () => {
    const p = phone()
    for (let i = 0; i < 1100; i++) p.add(`e${i}`)
    await p.sync.connect({ url, key: sheet.key })
    expect(sheet.entries()).toHaveLength(1100)
  })
})
