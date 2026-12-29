import type { Habit } from './habits'
import type { Key } from './trackers'

const paths = {
  water: '<path d="M12 3.5c3.5 4 6 7 6 10.2a6 6 0 0 1-12 0C6 10.5 8.5 7.5 12 3.5z"/>',
  caffeine: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2.5M12.5 3v2.5"/>',
  sugar: '<path d="M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7zM4.5 7.7L12 12l7.5-4.3M12 12v8.5"/>',
  fat: '<path d="M3.5 14.5l3-5.5h14l-3 5.5zM3.5 14.5V18h14v-3.5M20.5 9v3.5l-3 5.5M11 9l-3 5.5"/>',
  alcohol: '<path d="M6 8h10v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM16 10.5h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2M6 8a2.5 2.5 0 0 1 2-4 3.5 3.5 0 0 1 6 0 2.5 2.5 0 0 1 2 4M9.5 12v4M12.5 12v4"/>',
  nicotine: '<rect x="3.5" y="7.5" width="17" height="9" rx="4.5"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  stretching: '<circle cx="12" cy="4.6" r="1.8"/><path d="M12 9.5v5M12 14.5L8.5 20.500M12 14.5l3.5 6M5.5 6.500L12 9.500l6.5-3"/>',
  supplements: '<g transform="rotate(-45 12 12)"><rect x="3.5" y="7.8" width="17" height="8.4" rx="4.2"/><path d="M12 7.8v8.4"/></g>',
  check: '<path stroke-width="2.6" d="M6 12.5l4 4 8-9"/>',
  dots: '<path stroke-width="2.6" d="M6 12h.01M12 12h.01M18 12h.01"/>',
  pencil: '<path d="M5 19l.9-3.8L16.2 4.9a1.6 1.6 0 0 1 2.3 0l.6.6a1.6 1.6 0 0 1 0 2.3L8.8 18.1z"/>',
  close: '<path d="M7 7l10 10M17 7L7 17"/>',
  back: '<path d="M14.5 6l-6 6 6 6"/>',
  next: '<path d="M9.5 6l6 6-6 6"/>',
  plus: '<path d="M12 6v12M6 12h12"/>',
  home: '<path d="M4 11.2l8-6.7 8 6.7V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  graphs: '<path d="M6 19v-6M12 19V5M18 19v-9"/>',
} satisfies Record<Key | Habit | string, string>

export const icon = (name: keyof typeof paths) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`
