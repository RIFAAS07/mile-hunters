import type { WorkoutRow, WorkoutType } from '../types';

export function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(isoDate: string, days: number): string {
  const d = parseISODate(isoDate);
  d.setDate(d.getDate() + days);
  return formatISODate(d);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseISODate(fromIso);
  const b = parseISODate(toIso);
  const msPerDay = 86_400_000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function calculatePace(durationMins: number, distanceKm: number): number {
  if (distanceKm <= 0 || durationMins <= 0) return 0;
  return round(durationMins / distanceKm, 2);
}

/**
 * Estimates calories burned using standard distance/weight formulas:
 * - Running: ~1.036 kcal * kg * km (speed-adjusted)
 * - Walking: ~0.68 kcal * kg * km (or MET fallback if distance is 0)
 */
export function calculateCalories(
  type: WorkoutType,
  distanceKm: number,
  durationMins: number,
  weightKg = 70
): number {
  if (distanceKm > 0) {
    const kcalPerKmPerKg = type === 'run' ? 1.036 : 0.72;
    return Math.max(10, Math.round(distanceKm * weightKg * kcalPerKmPerKg));
  }
  const met = type === 'run' ? 8.5 : 3.5;
  return Math.max(10, Math.round((met * 3.5 * weightKg) / 200 * durationMins));
}

export function computeStreaks(workouts: Pick<WorkoutRow, 'date'>[], todayIso: string): {
  current: number;
  longest: number;
  activeToday: boolean;
} {
  const uniqueDates = Array.from(new Set(workouts.map((w) => w.date))).sort();
  if (uniqueDates.length === 0) {
    return { current: 0, longest: 0, activeToday: false };
  }

  const dateSet = new Set(uniqueDates);
  const activeToday = dateSet.has(todayIso);

  // Longest streak across all history
  let longest = 1;
  let running = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    const gap = diffDays(uniqueDates[i - 1], uniqueDates[i]);
    if (gap === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else if (gap > 1) {
      running = 1;
    }
  }

  // Current active streak (continues if logged today OR yesterday)
  let current = 0;
  let cursor = activeToday ? todayIso : addDays(todayIso, -1);
  if (dateSet.has(cursor)) {
    while (dateSet.has(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }
  }

  return { current, longest, activeToday };
}

export function getStartOfWeekIso(todayIso: string): string {
  const d = parseISODate(todayIso);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return formatISODate(d);
}

export function getShortDayLabel(isoDate: string): string {
  const d = parseISODate(isoDate);
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function getShortDateLabel(isoDate: string): string {
  const d = parseISODate(isoDate);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
