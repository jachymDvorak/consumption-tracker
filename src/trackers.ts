// What is tracked. Presets and limits are only the starting values: once a sheet
// is connected, its Settings tab wins (see settings.ts).

export type Key = 'water' | 'caffeine' | 'sugar' | 'fat' | 'alcohol' | 'nicotine'
export type Preset = { name: string; amount: number; note: string }

export type Tracker = {
  name: string
  /** Unit stored in the sheet. */
  unit: string
  /** Unit shown in the app, and how many stored units make one of it. */
  shown: string
  per: number
  /** Limit in the shown unit, and the period it applies to. Water is a minimum. */
  limit: number
  judge: 'today' | 'average' | 'week'
  /** Leave days when nothing at all was logged out of averages. */
  skipEmpty: boolean
  /** The main button opens the number pad instead of logging the first preset. */
  pad: boolean
  /** Show zero days and weeks on the tracker's page. */
  free: boolean
  button: [string, string]
  /** Unit typed on the number pad, and how many stored units make one of it. */
  typed: string
  typedPer: number
  columns: 2 | 3
  presets: Preset[]
}

export const KEYS: Key[] = ['water', 'caffeine', 'sugar', 'fat', 'alcohol', 'nicotine']
export const NICOTINE_MG = 10.9

/** Grams of pure alcohol. */
export const alcohol = (ml: number, percent: number) => Math.round(ml * percent * 0.0789) / 10

export const DEFAULTS: Record<Key, Tracker> = {
  water: {
    name: 'Water', unit: 'ml', shown: 'l', per: 1000, limit: 2, judge: 'today', skipEmpty: true,
    pad: false, free: false, button: ['+300', 'ml'], typed: 'ml', typedPer: 1, columns: 3,
    presets: [300, 150, 200, 500, 1000, 1500].map((ml) => ({ name: `${ml.toLocaleString('en-US')} ml`, amount: ml, note: '' })),
  },
  caffeine: {
    name: 'Caffeine', unit: 'mg', shown: 'shots', per: 80, limit: 3, judge: 'today', skipEmpty: false,
    pad: false, free: true, button: ['+1', 'espresso'], typed: 'mg', typedPer: 1, columns: 2,
    presets: [
      { name: 'Espresso', amount: 80, note: '80 mg' },
      { name: 'Batch brew', amount: 70, note: '150 ml, 70 mg' },
      { name: 'Red Bull Sugarfree', amount: 80, note: '250 ml, 80 mg' },
      { name: 'Club Mate', amount: 66, note: '330 ml, 66 mg' },
      { name: 'Osmička', amount: 110, note: '250 ml, 110 mg' },
    ],
  },
  sugar: {
    name: 'Sugar', unit: 'g', shown: 'g', per: 1, limit: 62, judge: 'average', skipEmpty: true,
    pad: true, free: false, button: ['+', 'grams'], typed: 'g', typedPer: 1, columns: 3,
    presets: [
      { name: 'Soda', amount: 17, note: '330 ml, 17 g' },
      { name: 'Coke', amount: 35, note: '330 ml, 35 g' },
      { name: 'Club Mate', amount: 17, note: '330 ml, 17 g' },
    ],
  },
  fat: {
    name: 'Saturated fat', unit: 'g', shown: 'g', per: 1, limit: 28, judge: 'average', skipEmpty: true,
    pad: true, free: false, button: ['+', 'grams'], typed: 'g', typedPer: 1, columns: 3,
    presets: [
      { name: 'Leerdammer + Lučina', amount: 16, note: '16 g' },
      { name: 'Tvaroh', amount: 7, note: '250 g, 7 g' },
      { name: 'Croissant', amount: 7, note: '7 g' },
      { name: 'Leerdammer', amount: 3.7, note: '1 slice, 3.7 g' },
      { name: 'Butter', amount: 5, note: '10 g, 5 g' },
      { name: 'Fried egg', amount: 2, note: '2 g' },
    ],
  },
  alcohol: {
    name: 'Alcohol', unit: 'g', shown: 'units', per: 10, limit: 8.33, judge: 'week', skipEmpty: false,
    pad: false, free: true, button: ['+1', 'Pilsner'], typed: 'units', typedPer: 10, columns: 2,
    presets: [
      { name: 'Pilsner Urquell', amount: alcohol(500, 4.4), note: '500 ml, 1.7 units' },
      { name: 'Stronger beer 6%', amount: alcohol(500, 6), note: '500 ml, 2.4 units' },
      { name: 'Big shot 40%', amount: alcohol(40, 40), note: '40 ml, 1.3 units' },
      { name: 'Small shot 40%', amount: alcohol(20, 40), note: '20 ml, 0.6 units' },
      { name: 'Small slivovice 53%', amount: alcohol(20, 53), note: '20 ml, 0.8 units' },
      { name: 'Aperol spritz', amount: alcohol(150, 11), note: '1.3 units' },
      { name: 'White wine', amount: alcohol(150, 12), note: '150 ml, 1.4 units' },
    ],
  },
  nicotine: {
    name: 'Nicotine', unit: 'mg', shown: 'pouches', per: NICOTINE_MG, limit: 20, judge: 'week', skipEmpty: false,
    pad: false, free: true, button: ['+1', 'pouch'], typed: 'pouches', typedPer: NICOTINE_MG, columns: 2,
    presets: [
      { name: 'One pouch', amount: NICOTINE_MG, note: '10.9 mg' },
      { name: 'Whole puck', amount: 20 * NICOTINE_MG, note: '20 pouches' },
    ],
  },
}
