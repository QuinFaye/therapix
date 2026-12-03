// Helpers for turning timestamps into the labels used on the home screen.
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayLabel(ts: number, now = new Date()) {
  const days = Math.round((startOfDay(now) - startOfDay(new Date(ts))) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(ts).toLocaleDateString('en-GB', { weekday: 'long' });
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}

export const monthLabel = (now = new Date()) => now.toLocaleDateString('en-GB', { month: 'long' });

export const timeLabel = (ts: number) =>
  new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

export const fullDate = (ts: number) =>
  `${new Date(ts).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${timeLabel(ts)}`;

export function clock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Groups entries (already sorted newest first) into [label, entries] pairs.
export function groupByDay<T extends { createdAt: number }>(items: T[]) {
  const groups: [string, T[]][] = [];
  for (const item of items) {
    const label = dayLabel(item.createdAt);
    const last = groups[groups.length - 1];
    if (last && last[0] === label) last[1].push(item);
    else groups.push([label, [item]]);
  }
  return groups;
}
