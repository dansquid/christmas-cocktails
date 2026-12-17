// Anything personal to this phone. Swap this file out to sync between phones later.
const KEY = 'cocktails.ticked';

export function loadTicks() {
  try { return new Set(JSON.parse(localStorage.getItem(KEY)) ?? []); } catch { return new Set(); }
}
export function saveTicks(ticks) {
  try { localStorage.setItem(KEY, JSON.stringify([...ticks])); } catch { /* private browsing: ticks last until the page closes */ }
}
