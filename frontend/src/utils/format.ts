import type { WorkoutType } from '../types';

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatPace(minPerKm: number): string {
  if (!Number.isFinite(minPerKm) || minPerKm <= 0) return '--:--';
  const totalSeconds = Math.round(minPerKm * 60);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(mins: number): string {
  if (!Number.isFinite(mins) || mins <= 0) return '0m';
  const totalSeconds = Math.round(mins * 60);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (s > 0 && m < 10) return `${m}m ${s}s`;
  return `${m}m`;
}

export function formatTimerClock(elapsedSeconds: number): string {
  const hrs = Math.floor(elapsedSeconds / 3600);
  const mins = Math.floor((elapsedSeconds % 3600) / 60);
  const secs = Math.floor(elapsedSeconds % 60);
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatMonthTitle(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function estimatePace(durationMins: number, distanceKm: number): number {
  if (durationMins <= 0 || distanceKm <= 0) return 0;
  return Math.round((durationMins / distanceKm) * 100) / 100;
}

export function estimateCalories(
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

export function moodMeta(rating: number): { emoji: string; label: string } {
  switch (rating) {
    case 1:
      return { emoji: '😫', label: 'Exhausted' };
    case 2:
      return { emoji: '😕', label: 'Sluggish' };
    case 3:
      return { emoji: '🙂', label: 'Steady' };
    case 4:
      return { emoji: '😄', label: 'Energized' };
    case 5:
      return { emoji: '🔥', label: 'Peak Flow' };
    default:
      return { emoji: '😄', label: 'Energized' };
  }
}

export function parseCsvWorkouts(csvText: string): Array<Omit<import('../types').Workout, 'id'>> {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(current);
      current = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(current);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      current = '';
    } else {
      current += ch;
    }
  }
  if (current || currentRow.length > 0) {
    currentRow.push(current);
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);

  const parsed: Array<Omit<import('../types').Workout, 'id'>> = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const date = (cols[idx('date')] ?? '').trim();
    const rawType = (cols[idx('type')] ?? '').trim().toLowerCase();
    const type: WorkoutType = rawType === 'run' ? 'run' : 'walk';
    const duration_mins = Number(cols[idx('duration_mins')] ?? 0);
    const distance_km = Number(cols[idx('distance_km')] ?? 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || duration_mins <= 0) continue;

    parsed.push({
      date,
      type,
      duration_mins,
      distance_km: Number.isFinite(distance_km) ? distance_km : 0,
      calories: Number(cols[idx('calories')] ?? 0) || estimateCalories(type, distance_km, duration_mins),
      avg_pace: Number(cols[idx('avg_pace')] ?? 0) || estimatePace(duration_mins, distance_km),
      energy_mood: Math.min(5, Math.max(1, Math.round(Number(cols[idx('energy_mood')] ?? 4) || 4))),
      route_notes: (cols[idx('route_notes')] ?? '').trim(),
      weather_notes: (cols[idx('weather_notes')] ?? '').trim(),
      started_at: (cols[idx('started_at')] ?? '').trim() || null,
    });
  }
  return parsed;
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
