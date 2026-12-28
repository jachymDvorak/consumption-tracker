import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// The repository is public. The sheet's key and script address belong only on the phone.
const SECRETS: [string, RegExp][] = [
  ['Apps Script address', /script\.google\.com\/(a\/)?macros\/(s\/)?[\w-]{20,}/],
  ['spreadsheet address', /docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}/],
  ['key (UUID)', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
  ['API key or token', /\b(AIza[\w-]{30,}|sk-[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|ya29\.[\w-]{20,}|AKIA[0-9A-Z]{16})/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
]

it('has no secrets in any file git would commit', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f))
  expect(files.length).toBeGreaterThan(5)
  const found = files.flatMap((f) => { const text = readFileSync(f, 'utf8'); return SECRETS.filter(([, re]) => re.test(text)).map(([name]) => `${f}: ${name}`) })
  expect(found).toEqual([])
})
