import { DEFAULTS, KEYS, type Key, type Tracker } from './trackers'

/** One row of the sheet's Settings tab. */
export type SettingRow = { type: string; tracker: string; name: string; amount: number; unit: string; note: string }
export type Trackers = Record<Key, Tracker>

export const defaultRows = (): SettingRow[] =>
  KEYS.flatMap((k) => {
    const t = DEFAULTS[k]
    return [
      { type: 'limit', tracker: k, name: '', amount: t.limit, unit: t.shown, note: t.judge === 'week' ? 'per 7 days' : t.judge === 'average' ? 'a day, 7-day average' : 'a day' },
      ...t.presets.map((p) => ({ type: 'preset', tracker: k, name: p.name, amount: p.amount, unit: t.unit, note: p.note })),
    ]
  })

/** Defaults overridden by whatever valid rows the sheet has. Bad rows are ignored. */
export function applySettings(rows: SettingRow[]): Trackers {
  const out = structuredClone(DEFAULTS)
  for (const k of KEYS) {
    const mine = rows.filter((r) => String(r.tracker).trim().toLowerCase() === k && Number(r.amount) > 0)
    const limit = mine.find((r) => r.type === 'limit')
    if (limit) out[k].limit = Number(limit.amount)
    const presets = mine
      .filter((r) => r.type === 'preset' && String(r.name).trim())
      .map((r) => ({ name: String(r.name).trim(), amount: Number(r.amount), note: String(r.note ?? '') }))
    if (!presets.length) continue
    const first = presets[0]
    // The button names the default, so it follows when the sheet changes it.
    if (!out[k].pad && first.name !== DEFAULTS[k].presets[0].name) {
      out[k].button = k === 'water' ? [`+${first.amount}`, 'ml'] : ['+1', first.name.split(' ')[0]]
    }
    out[k].presets = presets
  }
  return out
}
