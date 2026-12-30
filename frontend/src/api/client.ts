import { Capacitor } from '@capacitor/core';
import type {
  Alarm,
  AlarmInput,
  DailyGoals,
  DashboardSummary,
  DataSourceMode,
  MealEntry,
  MealInput,
  NutritionDayData,
  PredictionReport,
  ScheduleInput,
  ScheduleMonthlySummary,
  ScheduledWorkout,
  UserProfile,
  WaterLog,
  Workout,
  WorkoutInput,
} from '../types';
import { offlineStore } from '../utils/localStore';

const API_URL_STORAGE_KEY = 'morning_stride_api_url';
const MODE_STORAGE_KEY = 'morning_stride_data_mode';

export function getStoredApiUrl(): string {
  const fromStorage = localStorage.getItem(API_URL_STORAGE_KEY);
  if (fromStorage !== null) return fromStorage.replace(/\/+$/, '');
  const fromEnv = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  return fromEnv.replace(/\/+$/, '');
}

export function setStoredApiUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '');
  if (clean) {
    localStorage.setItem(API_URL_STORAGE_KEY, clean);
  } else {
    localStorage.removeItem(API_URL_STORAGE_KEY);
  }
}

export function getDataMode(): DataSourceMode {
  const saved = localStorage.getItem(MODE_STORAGE_KEY);
  if (saved === 'offline' || saved === 'api') return saved;
  // Inside the standalone Android APK, default to offline device storage when no
  // remote SQLite server URL is configured so the app opens ready to use instantly.
  if (Capacitor.isNativePlatform() && !getStoredApiUrl()) {
    return 'offline';
  }
  return 'api';
}

export function setDataMode(mode: DataSourceMode): void {
  localStorage.setItem(MODE_STORAGE_KEY, mode);
}

function buildUrl(path: string): string {
  const base = getStoredApiUrl();
  return `${base}${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(buildUrl(path), {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const errBody = (await res.json()) as { message?: string };
        if (errBody.message) msg = errBody.message;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Server request timed out. Check your SQLite API server URL.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

export const api = {
  async healthCheck(): Promise<{ status: string; database: string; dbFile: string }> {
    return requestJson('/api/health');
  },

  async getSummary(): Promise<DashboardSummary> {
    if (getDataMode() === 'offline') {
      return offlineStore.getSummary();
    }
    return requestJson<DashboardSummary>('/api/workouts/summary');
  },

  async listWorkouts(filters: { type?: string; search?: string; month?: string } = {}): Promise<Workout[]> {
    if (getDataMode() === 'offline') {
      return offlineStore.listWorkouts(filters);
    }
    const params = new URLSearchParams();
    if (filters.type && filters.type !== 'all') params.set('type', filters.type);
    if (filters.search?.trim()) params.set('search', filters.search.trim());
    if (filters.month) params.set('month', filters.month);
    const qs = params.toString();
    const data = await requestJson<{ workouts: Workout[] }>(`/api/workouts${qs ? `?${qs}` : ''}`);
    return data.workouts;
  },

  async createWorkout(input: WorkoutInput): Promise<Workout> {
    if (getDataMode() === 'offline') {
      return offlineStore.createWorkout(input);
    }
    const data = await requestJson<{ workout: Workout }>('/api/workouts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.workout;
  },

  async updateWorkout(id: number, patch: Partial<WorkoutInput>): Promise<Workout> {
    if (getDataMode() === 'offline') {
      return offlineStore.updateWorkout(id, patch);
    }
    const data = await requestJson<{ workout: Workout }>(`/api/workouts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return data.workout;
  },

  async deleteWorkout(id: number): Promise<void> {
    if (getDataMode() === 'offline') {
      offlineStore.deleteWorkout(id);
      return;
    }
    await requestJson(`/api/workouts/${id}`, { method: 'DELETE' });
  },

  async updateGoals(
    patch: Partial<DailyGoals> & {
      name?: string;
      weight_kg?: number;
      height_cm?: number;
      age?: number;
      dob?: string;
      gender?: 'male' | 'female' | 'other';
      activity_level?: 'sedentary' | 'light' | 'moderate' | 'active';
      target_weight_kg?: number;
      goal_type?: 'lose' | 'gain' | 'maintain';
    }
  ): Promise<{ goals: DailyGoals; user: UserProfile }> {
    if (getDataMode() === 'offline') {
      return offlineStore.updateGoals(patch);
    }
    return requestJson('/api/goals', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  async getPredictions(days = 30): Promise<PredictionReport> {
    if (getDataMode() === 'offline') {
      return offlineStore.getPredictions(days);
    }
    return requestJson<PredictionReport>(`/api/predictions?days=${days}`);
  },

  async exportBackup(format: 'json' | 'csv'): Promise<string> {
    if (getDataMode() === 'offline') {
      return format === 'csv' ? offlineStore.exportCsv() : offlineStore.exportJson();
    }
    const res = await fetch(buildUrl(`/api/backup/export?format=${format}`));
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.text();
  },

  async importBackup(
    workouts: WorkoutInput[],
    mode: 'merge' | 'replace',
    goals?: Partial<DailyGoals>
  ): Promise<{ imported: number }> {
    if (getDataMode() === 'offline') {
      const imported = offlineStore.importData(workouts, mode, goals);
      return { imported };
    }
    return requestJson('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify({ mode, workouts, goals }),
    });
  },

  async resetDemo(action: 'seed' | 'clear'): Promise<{ count: number }> {
    if (getDataMode() === 'offline') {
      return { count: offlineStore.resetDemo(action) };
    }
    return requestJson('/api/backup/reset-demo', {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  async listAlarms(): Promise<Alarm[]> {
    if (getDataMode() === 'offline') {
      return offlineStore.listAlarms();
    }
    const data = await requestJson<{ alarms: Alarm[] }>('/api/alarms');
    return data.alarms;
  },

  async createAlarm(input: AlarmInput): Promise<Alarm> {
    if (getDataMode() === 'offline') {
      return offlineStore.createAlarm(input);
    }
    const data = await requestJson<{ alarm: Alarm }>('/api/alarms', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.alarm;
  },

  async updateAlarm(id: number, patch: Partial<AlarmInput>): Promise<Alarm> {
    if (getDataMode() === 'offline') {
      return offlineStore.updateAlarm(id, patch);
    }
    const data = await requestJson<{ alarm: Alarm }>(`/api/alarms/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return data.alarm;
  },

  async deleteAlarm(id: number): Promise<void> {
    if (getDataMode() === 'offline') {
      offlineStore.deleteAlarm(id);
      return;
    }
    await requestJson(`/api/alarms/${id}`, { method: 'DELETE' });
  },

  async listSchedule(params: { date?: string; month?: string } = {}): Promise<{
    items: ScheduledWorkout[];
    summary: ScheduleMonthlySummary;
  }> {
    if (getDataMode() === 'offline') {
      return offlineStore.listSchedule(params);
    }
    const qs = new URLSearchParams();
    if (params.date) qs.set('date', params.date);
    if (params.month) qs.set('month', params.month);
    return requestJson(`/api/schedule${qs.toString() ? `?${qs.toString()}` : ''}`);
  },

  async createSchedule(input: ScheduleInput): Promise<ScheduledWorkout> {
    if (getDataMode() === 'offline') {
      return offlineStore.createSchedule(input);
    }
    const data = await requestJson<{ item: ScheduledWorkout }>('/api/schedule', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.item;
  },

  async updateSchedule(id: number, patch: Partial<ScheduleInput>): Promise<ScheduledWorkout> {
    if (getDataMode() === 'offline') {
      return offlineStore.updateSchedule(id, patch);
    }
    const data = await requestJson<{ item: ScheduledWorkout }>(`/api/schedule/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return data.item;
  },

  async deleteSchedule(id: number): Promise<void> {
    if (getDataMode() === 'offline') {
      offlineStore.deleteSchedule(id);
      return;
    }
    await requestJson(`/api/schedule/${id}`, { method: 'DELETE' });
  },

  async getNutrition(date: string): Promise<NutritionDayData> {
    if (getDataMode() === 'offline') {
      return offlineStore.getNutrition(date);
    }
    return requestJson(`/api/nutrition?date=${encodeURIComponent(date)}`);
  },

  async addMeal(input: MealInput): Promise<MealEntry> {
    if (getDataMode() === 'offline') {
      return offlineStore.addMeal(input);
    }
    const data = await requestJson<{ meal: MealEntry }>('/api/nutrition/meals', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.meal;
  },

  async deleteMeal(id: number): Promise<void> {
    if (getDataMode() === 'offline') {
      offlineStore.deleteMeal(id);
      return;
    }
    await requestJson(`/api/nutrition/meals/${id}`, { method: 'DELETE' });
  },

  async addWater(date: string, amount_ml: number): Promise<WaterLog> {
    if (getDataMode() === 'offline') {
      return offlineStore.addWater(date, amount_ml);
    }
    const data = await requestJson<{ log: WaterLog }>('/api/nutrition/water', {
      method: 'POST',
      body: JSON.stringify({ date, amount_ml }),
    });
    return data.log;
  },

  async removeLastWater(date: string): Promise<void> {
    if (getDataMode() === 'offline') {
      offlineStore.removeLastWater(date);
      return;
    }
    await requestJson(`/api/nutrition/water/last?date=${encodeURIComponent(date)}`, {
      method: 'DELETE',
    });
  },
};
