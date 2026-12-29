import type { Habit } from './habits'
import type { Key } from './trackers'

export type Entry = {
  id: string
  /** Time in ms. `day` is fixed when logging, so travelling never moves old entries. */
  ts: number
  day: number
  tracker: Key | Habit
  /** Preset name, or '' for a typed amount. */
  preset: string
  /** In the tracker's stored unit. */
  amount: number
  /** Changes on every edit; also tells the sync whether an entry changed while it was being sent. */
  updated: number
  /** Not in the sheet yet. */
  dirty: boolean
  deleted: boolean
}

const DB = 'tracker'
let db: Promise<IDBDatabase> | undefined
const open = () =>
  (db ??= new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('entries', { keyPath: 'id' })
      r.result.createObjectStore('kv')
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  }))

const run = async <T>(store: 'entries' | 'kv', mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void) => {
  const d = await open()
  return new Promise<T>((ok, fail) => {
    const tx = d.transaction(store, mode)
    const req = work(tx.objectStore(store))
    tx.oncomplete = () => ok((req ? req.result : undefined) as T)
    tx.onerror = tx.onabort = () => fail(tx.error)
  })
}

export const loadEntries = () => run<Entry[]>('entries', 'readonly', (s) => s.getAll())
export const writeEntries = (put: Entry[], drop: string[] = []) =>
  run<void>('entries', 'readwrite', (s) => {
    put.forEach((e) => s.put(e))
    drop.forEach((id) => s.delete(id))
  })
export const getValue = <T>(key: string) => run<T | undefined>('kv', 'readonly', (s) => s.get(key))
export const setValue = (key: string, value: unknown) => run('kv', 'readwrite', (s) => { s.put(value, key) })
