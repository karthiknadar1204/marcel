import { categories, type Category } from '../validators/world';

export const weekDuration = 7 * 86400000;
export const plotsPerTheme = 20;
export const capacity = categories.length * plotsPerTheme;

export function weekStart(time: Date) {
  const start = new Date(time);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

export function categoryFor(value: string): Category {
  return categories.find(category => category === value) ?? 'saas';
}

export function place(occupied: Set<number>, category: string) {
  const first = categories.indexOf(categoryFor(category)) * plotsPerTheme;
  for (let i = 0; i < capacity; i++) {
    const slot = (first + i) % capacity;
    if (occupied.has(slot)) continue;
    occupied.add(slot);
    return slot;
  }
  return null;
}
