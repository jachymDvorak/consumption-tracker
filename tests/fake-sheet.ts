import { readFileSync } from 'node:fs'
import vm from 'node:vm'

/** Runs the real apps-script/Code.gs against an in-memory spreadsheet. */
export function fakeSheet() {
  class Sheet {
    rows: unknown[][] = []
    max = 1000
    getLastRow() { return this.rows.length }
    getMaxRows() { return this.max }
    insertRowsAfter(_: number, n: number) { this.max += n }
    setFrozenRows() {}
    deleteRow(n: number) { this.rows.splice(n - 1, 1) }
    getRange(row: number | string, col = 1, h = 1, w = 1) {
      const range = {
        setNumberFormat: () => range, setFontWeight: () => range,
        getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => this.rows[(row as number) - 1 + i]?.[col - 1 + j] ?? '')),
        setValues: (v: unknown[][]) => {
          if (v.length !== h || v[0].length !== w) throw new Error('Range size mismatch')
          if ((row as number) + h - 1 > this.max) throw new Error('Out of bounds')
          v.forEach((r, i) => { this.rows[(row as number) - 1 + i] = [...r] })
          return range
        },
      }
      return range
    }
  }
  const tabs: Record<string, Sheet> = {}, props: Record<string, string> = {}
  const file = { getId: () => 'id', getSheetByName: (n: string) => tabs[n] ?? null, insertSheet: (n: string) => (tabs[n] = new Sheet()) }
  const output = (text: string) => ({ text, setMimeType() { return this } })
  const g = vm.createContext({
    console: { log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => file, openById: () => file, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => 'test-key' },
    ContentService: { createTextOutput: output, MimeType: { JSON: 'json' } },
  })
  vm.runInContext(readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), g)
  g.setup()
  return {
    tabs, key: 'test-key',
    post: (body: string): string => g.doPost({ postData: { contents: body } }).text,
    entries: () => tabs.Entries.rows.slice(1),
  }
}
