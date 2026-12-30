import type {
  Alarm,
  AlarmInput,
  DailyGoals,
  DashboardSummary,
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
  WorkoutType,
} from '../types';
import { estimateCalories, estimatePace, todayIso } from './format';
import { getActiveOfflineAccount, getUserStorageKey, updateActiveAccountProfile } from './accountStore';
import { calculateAgeFromDob } from './dietPlan';

/**
 * Local Offline Phone Store — ONLY used when the user explicitly selects
 * "Offline Phone Mode" (for example, inside the standalone Android APK
 * before deploying their SQLite backend server online).
 *
 * Exports/Imports the exact same JSON/CSV schema as the SQLite REST API
 * so sessions stay 100% portable.
 */

const STORAGE_KEY = 'morning_stride_offline_db_v1';

function activeKey(): string {
  return getUserStorageKey() || STORAGE_KEY;
}

interface OfflinePayload {
  user: UserProfile;
  goals: DailyGoals;
  workouts: Workout[];
  alarms?: Alarm[];
  schedule?: ScheduledWorkout[];
  meals?: MealEntry[];
  waterLogs?: WaterLog[];
  nextId: number;
  nextAlarmId?: number;
  nextScheduleId?: number;
  nextMealId?: number;
  nextWaterId?: number;
}

function defaultSchedule(): ScheduledWorkout[] {
  const today = todayIso();
  return [
    {
      id: 1,
      title: 'Morning Brisk Walk',
      activity_type: 'walk',
      date: today,
      time_hhmm: '06:00',
      duration_mins: 40,
      distance_km: 3.5,
      est_calories: 185,
      location: 'Park / Beach Road',
      notes: 'Steady breathing',
      status: 'scheduled',
    },
    {
      id: 2,
      title: 'Evening Light Core & Stretch',
      activity_type: 'yoga',
      date: today,
      time_hhmm: '18:30',
      duration_mins: 25,
      distance_km: 0,
      est_calories: 110,
      location: 'Home',
      notes: 'Post-walk recovery stretch',
      status: 'scheduled',
    },
  ];
}

function defaultOfflineAlarms(): Alarm[] {
  return [
    {
      id: 1,
      label: 'Morning Walk',
      workout_type: 'walk',
      time_hhmm: '06:00',
      days: [1, 2, 3, 4, 5],
      enabled: true,
      ring_mode: 'tone',
      tone_id: 'sunrise_chime',
      custom_audio_name: '',
      tts_message: 'Good morning! Time for your refreshing morning walk.',
      tts_lang: 'en-IN',
      volume: 0.9,
      vibrate: true,
      snooze_mins: 5,
      loop_ring: true,
    },
    {
      id: 2,
      label: 'Weekend Run',
      workout_type: 'run',
      time_hhmm: '06:30',
      days: [0, 6],
      enabled: false,
      ring_mode: 'tts',
      tone_id: 'energetic_pulse',
      custom_audio_name: '',
      tts_message: 'Kaalai vanakkam! Time for your weekend morning run!',
      tts_lang: 'en-IN',
      volume: 0.95,
      vibrate: true,
      snooze_mins: 10,
      loop_ring: true,
    },
  ];
}

function round(v: number, d = 2): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

function diffDays(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86_400_000);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createSeededState(): OfflinePayload {
  const today = new Date();
  const sample: Array<{ d: number; type: WorkoutType; km: number; mins: number; mood: number; route: string; weather: string }> = [
    { d: 14, type: 'walk', km: 3.5, mins: 40, mood: 4, route: 'Park outer trail', weather: 'Clear 22°C' },
    { d: 12, type: 'run', km: 4.5, mins: 29.2, mood: 4, route: 'Lakefront 5K loop', weather: 'Breezy 21°C' },
    { d: 10, type: 'walk', km: 4.0, mins: 44, mood: 4, route: 'Morning garden walk', weather: 'Sunny 23°C' },
    { d: 8, type: 'run', km: 5.0, mins: 31.5, mood: 5, route: 'Beach promenade run', weather: 'Crisp 20°C' },
    { d: 5, type: 'walk', km: 4.2, mins: 46, mood: 4, route: 'Neighborhood loop', weather: 'Mild 24°C' },
    { d: 4, type: 'run', km: 5.3, mins: 33.1, mood: 5, route: 'Track steady tempo', weather: 'Golden hour 21°C' },
    { d: 2, type: 'walk', km: 4.4, mins: 47.5, mood: 4, route: 'Riverbank boardwalk', weather: 'Cool 22°C' },
    { d: 1, type: 'run', km: 5.6, mins: 34.4, mood: 4, route: 'Coastal highway run', weather: 'Fresh 21°C' },
  ];

  const workouts: Workout[] = sample.map((s, idx) => {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - s.d);
    const date = toIso(dt);
    return {
      id: idx + 1,
      type: s.type,
      date,
      started_at: `${date}T06:05:00`,
      duration_mins: s.mins,
      distance_km: s.km,
      calories: estimateCalories(s.type, s.km, s.mins, 70),
      avg_pace: estimatePace(s.mins, s.km),
      energy_mood: s.mood,
      route_notes: s.route,
      weather_notes: s.weather,
    };
  });

  return {
    user: {
      id: 1,
      name: 'Morning Athlete',
      email: 'offline@morningstride.local',
      preferred_unit: 'km',
      weight_kg: 72,
      height_cm: 170,
      age: 26,
      gender: 'male',
      activity_level: 'moderate',
      target_weight_kg: 66,
    },
    goals: {
      daily_distance_km: 4,
      daily_duration_mins: 40,
      daily_calories: 280,
      weekly_distance_km: 25,
      monthly_distance_km: 100,
      monthly_calories: 8000,
      preferred_start_time: '06:00',
    },
    workouts,
    alarms: defaultOfflineAlarms(),
    nextId: workouts.length + 1,
    nextAlarmId: 3,
  };
}

function load(): OfflinePayload {
  const key = activeKey();
  const activeAcct = getActiveOfflineAccount();
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as OfflinePayload;
      if (activeAcct) {
        parsed.user = { ...parsed.user, ...activeAcct.profile };
      }
      return parsed;
    }
  } catch {
    // fallback to seed
  }
  const initial = createSeededState();
  if (activeAcct) {
    initial.user = { ...activeAcct.profile };
    // Start brand-new family accounts with clean personal empty workouts so data stays 100% personal!
    initial.workouts = [];
    initial.nextId = 1;
  }
  save(initial);
  return initial;
}

function save(data: OfflinePayload): void {
  localStorage.setItem(activeKey(), JSON.stringify(data));
}

export const offlineStore = {
  getSummary(): DashboardSummary {
    const db = load();
    const today = todayIso();
    const sorted = [...db.workouts].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

    const todayItems = sorted.filter((w) => w.date === today);
    const todayDist = round(todayItems.reduce((s, w) => s + w.distance_km, 0));
    const todayDur = round(todayItems.reduce((s, w) => s + w.duration_mins, 0), 1);
    const todayCals = todayItems.reduce((s, w) => s + w.calories, 0);

    // Streak
    const uniqueDates = Array.from(new Set(sorted.map((w) => w.date))).sort();
    const dateSet = new Set(uniqueDates);
    const activeToday = dateSet.has(today);
    let longest = uniqueDates.length ? 1 : 0;
    let running = 1;
    for (let i = 1; i < uniqueDates.length; i++) {
      if (diffDays(uniqueDates[i - 1], uniqueDates[i]) === 1) {
        running++;
        longest = Math.max(longest, running);
      } else {
        running = 1;
      }
    }
    let current = 0;
    let cursor = activeToday ? today : addDays(today, -1);
    while (dateSet.has(cursor)) {
      current++;
      cursor = addDays(cursor, -1);
    }

    // Weekly Mon-Sun
    const tDate = parseIso(today);
    const dow = tDate.getDay();
    const weekStart = addDays(today, dow === 0 ? -6 : 1 - dow);
    const days = [];
    let weeklyDist = 0;
    let weeklyCals = 0;
    let weeklyCount = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      const items = sorted.filter((w) => w.date === d);
      const walk_km = round(items.filter((w) => w.type === 'walk').reduce((s, w) => s + w.distance_km, 0));
      const run_km = round(items.filter((w) => w.type === 'run').reduce((s, w) => s + w.distance_km, 0));
      const total_km = round(walk_km + run_km);
      const calories = items.reduce((s, w) => s + w.calories, 0);
      weeklyDist += total_km;
      weeklyCals += calories;
      weeklyCount += items.length;
      days.push({
        date: d,
        day_label: parseIso(d).toLocaleDateString('en-US', { weekday: 'short' }),
        walk_km,
        run_km,
        total_km,
        calories,
      });
    }
    weeklyDist = round(weeklyDist);

    const monthKey = today.slice(0, 7);
    const monthItems = sorted.filter((w) => w.date.startsWith(monthKey));
    const monthlyDist = round(monthItems.reduce((s, w) => s + w.distance_km, 0));
    const monthlyCals = monthItems.reduce((s, w) => s + w.calories, 0);

    return {
      today: {
        date: today,
        total_distance_km: todayDist,
        total_duration_mins: todayDur,
        total_calories: todayCals,
        sessions_count: todayItems.length,
        avg_pace: estimatePace(todayDur, todayDist),
        walk_distance_km: round(todayItems.filter((w) => w.type === 'walk').reduce((s, w) => s + w.distance_km, 0)),
        run_distance_km: round(todayItems.filter((w) => w.type === 'run').reduce((s, w) => s + w.distance_km, 0)),
      },
      streak: { current, longest, active_today: activeToday },
      weekly: {
        start_date: weekStart,
        end_date: addDays(weekStart, 6),
        distance_km: weeklyDist,
        goal_km: db.goals.weekly_distance_km,
        progress_pct: Math.min(100, Math.round((weeklyDist / Math.max(0.1, db.goals.weekly_distance_km)) * 100)),
        calories: weeklyCals,
        sessions_count: weeklyCount,
        days,
      },
      monthly: {
        month: monthKey,
        distance_km: monthlyDist,
        goal_km: db.goals.monthly_distance_km,
        distance_pct: Math.min(100, Math.round((monthlyDist / Math.max(0.1, db.goals.monthly_distance_km)) * 100)),
        calories: monthlyCals,
        calories_goal: db.goals.monthly_calories,
        calories_pct: Math.min(100, Math.round((monthlyCals / Math.max(1, db.goals.monthly_calories)) * 100)),
        sessions_count: monthItems.length,
      },
      totals: {
        all_time_sessions: sorted.length,
        all_time_distance_km: round(sorted.reduce((s, w) => s + w.distance_km, 0)),
        all_time_calories: sorted.reduce((s, w) => s + w.calories, 0),
        walk_sessions: sorted.filter((w) => w.type === 'walk').length,
        run_sessions: sorted.filter((w) => w.type === 'run').length,
      },
      goals: db.goals,
      user: db.user,
    };
  },

  listWorkouts(filters: { type?: string; search?: string; month?: string } = {}): Workout[] {
    const db = load();
    let list = [...db.workouts].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    if (filters.type === 'walk' || filters.type === 'run') {
      list = list.filter((w) => w.type === filters.type);
    }
    if (filters.month) {
      list = list.filter((w) => w.date.startsWith(filters.month!));
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (w) =>
          w.route_notes.toLowerCase().includes(q) ||
          w.weather_notes.toLowerCase().includes(q) ||
          w.date.includes(q) ||
          w.type.includes(q)
      );
    }
    return list;
  },

  createWorkout(input: WorkoutInput): Workout {
    const db = load();
    const workout: Workout = {
      id: db.nextId++,
      type: input.type,
      date: input.date,
      started_at: input.started_at ?? new Date().toISOString(),
      duration_mins: round(input.duration_mins),
      distance_km: round(input.distance_km),
      calories:
        input.calories && input.calories > 0
          ? Math.round(input.calories)
          : estimateCalories(input.type, input.distance_km, input.duration_mins, db.user.weight_kg),
      avg_pace:
        input.avg_pace && input.avg_pace > 0
          ? round(input.avg_pace)
          : estimatePace(input.duration_mins, input.distance_km),
      energy_mood: input.energy_mood,
      route_notes: input.route_notes ?? '',
      weather_notes: input.weather_notes ?? '',
    };
    db.workouts.push(workout);
    save(db);
    return workout;
  },

  updateWorkout(id: number, patch: Partial<WorkoutInput>): Workout {
    const db = load();
    const idx = db.workouts.findIndex((w) => w.id === id);
    if (idx === -1) throw new Error('Workout not found.');
    const cur = db.workouts[idx];
    const type = patch.type ?? cur.type;
    const duration_mins = patch.duration_mins !== undefined ? round(patch.duration_mins) : cur.duration_mins;
    const distance_km = patch.distance_km !== undefined ? round(patch.distance_km) : cur.distance_km;
    const updated: Workout = {
      ...cur,
      ...patch,
      type,
      duration_mins,
      distance_km,
      avg_pace:
        patch.avg_pace !== undefined && patch.avg_pace > 0
          ? round(patch.avg_pace)
          : estimatePace(duration_mins, distance_km),
      calories:
        patch.calories !== undefined && patch.calories > 0
          ? Math.round(patch.calories)
          : estimateCalories(type, distance_km, duration_mins, db.user.weight_kg),
    };
    db.workouts[idx] = updated;
    save(db);
    return updated;
  },

  deleteWorkout(id: number): void {
    const db = load();
    db.workouts = db.workouts.filter((w) => w.id !== id);
    save(db);
  },

  updateGoals(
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
  ) {
    const db = load();
    const {
      name,
      weight_kg,
      height_cm,
      age,
      dob,
      gender,
      activity_level,
      target_weight_kg,
      goal_type,
      ...goalPatch
    } = patch;
    db.goals = { ...db.goals, ...goalPatch };
    if (name !== undefined) db.user.name = name;
    if (weight_kg !== undefined) db.user.weight_kg = weight_kg;
    if (height_cm !== undefined) db.user.height_cm = height_cm;
    if (dob !== undefined) {
      db.user.dob = dob;
      db.user.age = calculateAgeFromDob(dob);
    } else if (age !== undefined) {
      db.user.age = age;
    }
    if (gender !== undefined) db.user.gender = gender;
    if (activity_level !== undefined) db.user.activity_level = activity_level;
    if (target_weight_kg !== undefined) db.user.target_weight_kg = target_weight_kg;
    if (goal_type !== undefined) db.user.goal_type = goal_type;
    save(db);
    updateActiveAccountProfile(db.user);
    return { goals: db.goals, user: db.user };
  },

  getPredictions(windowDays = 30): PredictionReport {
    const db = load();
    const today = todayIso();
    const startIso = addDays(today, -(windowDays - 1));
    const windowItems = db.workouts
      .filter((w) => w.date >= startIso && w.date <= today)
      .sort((a, b) => a.date.localeCompare(b.date));

    const avgFor = (type: WorkoutType) => {
      const sub = windowItems.filter((w) => w.type === type && w.distance_km > 0);
      if (sub.length === 0) {
        return type === 'run'
          ? { dist: 4.5, pace: 6.4, trendD: 'steady' as const, trendP: 'steady' as const }
          : { dist: 3.5, pace: 11.2, trendD: 'steady' as const, trendP: 'steady' as const };
      }
      const dist = round(sub.reduce((s, w) => s + w.distance_km, 0) / sub.length);
      const pace = round(sub.reduce((s, w) => s + w.avg_pace, 0) / sub.length);
      const first = sub[0];
      const last = sub[sub.length - 1];
      return {
        dist,
        pace,
        trendD: last.distance_km > first.distance_km + 0.2 ? ('up' as const) : last.distance_km < first.distance_km - 0.2 ? ('down' as const) : ('steady' as const),
        trendP: last.avg_pace < first.avg_pace - 0.15 ? ('faster' as const) : last.avg_pace > first.avg_pace + 0.15 ? ('slower' as const) : ('steady' as const),
      };
    };

    const wAvg = avgFor('walk');
    const rAvg = avgFor('run');
    const lastWorkout = [...db.workouts].sort((a, b) => b.date.localeCompare(a.date))[0];
    const recType: WorkoutType = lastWorkout?.type === 'run' ? 'walk' : 'run';
    const rec = recType === 'run' ? rAvg : wAvg;

    const monthKey = today.slice(0, 7);
    const mItems = db.workouts.filter((w) => w.date.startsWith(monthKey));
    const mDist = round(mItems.reduce((s, w) => s + w.distance_km, 0));
    const mCals = mItems.reduce((s, w) => s + w.calories, 0);
    const avgDailyDist = round(windowItems.reduce((s, w) => s + w.distance_km, 0) / Math.max(7, Math.min(windowDays, 14)));
    const avgDailyCals = Math.round(windowItems.reduce((s, w) => s + w.calories, 0) / Math.max(7, Math.min(windowDays, 14)));

    const remDist = Math.max(0, round(db.goals.monthly_distance_km - mDist));
    const daysToDist = remDist === 0 ? 0 : avgDailyDist > 0 ? Math.ceil(remDist / avgDailyDist) : null;
    const remCals = Math.max(0, db.goals.monthly_calories - mCals);
    const daysToCals = remCals === 0 ? 0 : avgDailyCals > 0 ? Math.ceil(remCals / avgDailyCals) : null;

    const tDate = parseIso(today);
    const daysLeft = new Date(tDate.getFullYear(), tDate.getMonth() + 1, 0).getDate() - tDate.getDate();

    const forecast: PredictionReport['forecast_14_days'] = [];
    for (let i = -9; i <= 0; i++) {
      const d = addDays(today, i);
      const items = db.workouts.filter((w) => w.date === d);
      const totalD = round(items.reduce((s, w) => s + w.distance_km, 0));
      const totalT = items.reduce((s, w) => s + w.duration_mins, 0);
      const pace = totalD > 0 ? round(totalT / totalD) : null;
      forecast.push({
        date: d,
        label: parseIso(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        is_future: false,
        actual_distance_km: totalD,
        predicted_distance_km: i === 0 ? totalD : null,
        actual_pace: pace,
        predicted_pace: i === 0 ? pace : null,
        type: items.some((w) => w.type === 'run') ? 'run' : 'walk',
      });
    }

    let nextType: WorkoutType = recType;
    for (let i = 1; i <= 14; i++) {
      const d = addDays(today, i);
      const base = nextType === 'run' ? rAvg : wAvg;
      forecast.push({
        date: d,
        label: parseIso(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        is_future: true,
        actual_distance_km: null,
        predicted_distance_km: round(clamp(base.dist + i * 0.03, 1.5, 18)),
        actual_pace: null,
        predicted_pace: round(clamp(base.pace - i * 0.015, 4, 15)),
        type: nextType,
      });
      nextType = nextType === 'run' ? 'walk' : 'run';
    }

    return {
      generated_at: new Date().toISOString(),
      window_days: windowDays,
      data_points: windowItems.length,
      confidence: windowItems.length >= 10 ? 'high' : windowItems.length >= 4 ? 'medium' : 'low',
      tomorrow: {
        date: addDays(today, 1),
        recommended_type: recType,
        walk_prediction: {
          expected_distance_km: wAvg.dist,
          expected_pace_min_per_km: wAvg.pace,
          expected_duration_mins: round(wAvg.dist * wAvg.pace, 1),
          expected_calories: estimateCalories('walk', wAvg.dist, wAvg.dist * wAvg.pace, db.user.weight_kg),
          distance_trend: wAvg.trendD,
          pace_trend: wAvg.trendP,
        },
        run_prediction: {
          expected_distance_km: rAvg.dist,
          expected_pace_min_per_km: rAvg.pace,
          expected_duration_mins: round(rAvg.dist * rAvg.pace, 1),
          expected_calories: estimateCalories('run', rAvg.dist, rAvg.dist * rAvg.pace, db.user.weight_kg),
          distance_trend: rAvg.trendD,
          pace_trend: rAvg.trendP,
        },
      },
      routine_suggestion: {
        category: recType === 'run' ? 'steady_jog' : 'light_recovery_walk',
        title: recType === 'run' ? 'Steady Aerobic Jog' : 'Light Recovery Walk',
        type: recType,
        target_distance_km: rec.dist,
        target_pace_min_per_km: rec.pace,
        target_duration_mins: round(rec.dist * rec.pace, 1),
        intensity_label: recType === 'run' ? 'Moderate Intensity' : 'Low Intensity',
        reasons: [
          'Running in Offline Phone Mode using local device storage.',
          'Connect your SQLite backend URL anytime in Settings and export/import your backup.',
        ],
        fatigue_score: 48,
        consecutive_active_days: 2,
        days_since_last_workout: lastWorkout ? Math.max(0, diffDays(lastWorkout.date, today)) : 0,
      },
      goal_eta: {
        monthly_distance_goal_km: db.goals.monthly_distance_km,
        monthly_distance_completed_km: mDist,
        monthly_distance_remaining_km: remDist,
        avg_daily_distance_km: avgDailyDist,
        estimated_distance_completion_date: daysToDist !== null ? addDays(today, daysToDist) : null,
        days_to_distance_goal: daysToDist,
        monthly_distance_on_track: daysToDist !== null && daysToDist <= daysLeft,
        monthly_calories_goal: db.goals.monthly_calories,
        monthly_calories_completed: mCals,
        monthly_calories_remaining: remCals,
        avg_daily_calories: avgDailyCals,
        estimated_calories_completion_date: daysToCals !== null ? addDays(today, daysToCals) : null,
        days_to_calories_goal: daysToCals,
        monthly_calories_on_track: daysToCals !== null && daysToCals <= daysLeft,
      },
      forecast_14_days: forecast,
      insights: [
        'Offline Phone Mode is active — sessions are saved directly on your phone.',
        'Export JSON/CSV regularly or connect your Render/Railway SQLite API URL in Settings.',
      ],
    };
  },

  exportJson(): string {
    const db = load();
    return JSON.stringify(
      {
        app: 'Morning Stride',
        version: '1.0.0',
        exported_at: new Date().toISOString(),
        user: db.user,
        goals: db.goals,
        workouts: db.workouts,
      },
      null,
      2
    );
  },

  exportCsv(): string {
    const db = load();
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = 'id,date,type,duration_mins,distance_km,calories,avg_pace,energy_mood,route_notes,weather_notes,started_at';
    const lines = db.workouts.map((w) =>
      [w.id, w.date, w.type, w.duration_mins, w.distance_km, w.calories, w.avg_pace, w.energy_mood, w.route_notes, w.weather_notes, w.started_at ?? '']
        .map(esc)
        .join(',')
    );
    return [header, ...lines].join('\n');
  },

  importData(workouts: WorkoutInput[], mode: 'merge' | 'replace', goals?: Partial<DailyGoals>): number {
    const db = load();
    if (mode === 'replace') db.workouts = [];
    if (goals) db.goals = { ...db.goals, ...goals };
    for (const w of workouts) {
      db.workouts.push({
        id: db.nextId++,
        type: w.type,
        date: w.date,
        started_at: w.started_at ?? null,
        duration_mins: round(w.duration_mins),
        distance_km: round(w.distance_km),
        calories: w.calories && w.calories > 0 ? Math.round(w.calories) : estimateCalories(w.type, w.distance_km, w.duration_mins, db.user.weight_kg),
        avg_pace: w.avg_pace && w.avg_pace > 0 ? round(w.avg_pace) : estimatePace(w.duration_mins, w.distance_km),
        energy_mood: w.energy_mood ?? 4,
        route_notes: w.route_notes ?? '',
        weather_notes: w.weather_notes ?? '',
      });
    }
    save(db);
    return workouts.length;
  },

  resetDemo(action: 'seed' | 'clear') {
    if (action === 'clear') {
      const db = load();
      db.workouts = [];
      save(db);
      return 0;
    }
    const fresh = createSeededState();
    save(fresh);
    return fresh.workouts.length;
  },

  listAlarms(): Alarm[] {
    const db = load();
    if (!db.alarms) {
      db.alarms = defaultOfflineAlarms();
      db.nextAlarmId = 3;
      save(db);
    }
    return [...db.alarms].sort((a, b) => a.time_hhmm.localeCompare(b.time_hhmm) || a.id - b.id);
  },

  createAlarm(input: AlarmInput): Alarm {
    const db = load();
    if (!db.alarms) db.alarms = defaultOfflineAlarms();
    const nextId = db.nextAlarmId ?? Math.max(0, ...db.alarms.map((a) => a.id)) + 1;
    const alarm: Alarm = {
      id: nextId,
      label: input.label,
      workout_type: input.workout_type,
      time_hhmm: input.time_hhmm,
      days: input.days,
      enabled: input.enabled,
      ring_mode: input.ring_mode,
      tone_id: input.tone_id,
      custom_audio_name: input.custom_audio_name ?? '',
      tts_message: input.tts_message ?? '',
      tts_lang: input.tts_lang ?? 'en-IN',
      volume: input.volume,
      vibrate: input.vibrate,
      snooze_mins: input.snooze_mins,
      loop_ring: input.loop_ring,
    };
    db.alarms.push(alarm);
    db.nextAlarmId = nextId + 1;
    save(db);
    return alarm;
  },

  updateAlarm(id: number, patch: Partial<AlarmInput>): Alarm {
    const db = load();
    if (!db.alarms) db.alarms = defaultOfflineAlarms();
    const idx = db.alarms.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Alarm not found.');
    const updated: Alarm = { ...db.alarms[idx], ...patch };
    db.alarms[idx] = updated;
    save(db);
    return updated;
  },

  deleteAlarm(id: number): void {
    const db = load();
    if (!db.alarms) return;
    db.alarms = db.alarms.filter((a) => a.id !== id);
    save(db);
  },

  listSchedule(params: { date?: string; month?: string } = {}): {
    items: ScheduledWorkout[];
    summary: ScheduleMonthlySummary;
  } {
    const db = load();
    if (!db.schedule) {
      db.schedule = defaultSchedule();
      db.nextScheduleId = 3;
      save(db);
    }
    const month = params.month || todayIso().slice(0, 7);
    const items = params.date
      ? db.schedule
          .filter((i) => i.date === params.date)
          .sort((a, b) => a.time_hhmm.localeCompare(b.time_hhmm))
      : db.schedule
          .filter((i) => i.date.startsWith(month))
          .sort((a, b) => a.date.localeCompare(b.date) || a.time_hhmm.localeCompare(b.time_hhmm));

    const monthItems = db.schedule.filter((i) => i.date.startsWith(month));
    const completed = monthItems.filter((i) => i.status === 'completed');
    return {
      items,
      summary: {
        month,
        total_scheduled: monthItems.length,
        completed_count: completed.length,
        skipped_count: monthItems.filter((i) => i.status === 'skipped').length,
        pending_count: monthItems.filter((i) => i.status === 'scheduled').length,
        completion_pct:
          monthItems.length > 0 ? Math.round((completed.length / monthItems.length) * 100) : 0,
        calories_burned_completed: completed.reduce((s, i) => s + i.est_calories, 0),
        calories_planned_total: monthItems.reduce((s, i) => s + i.est_calories, 0),
        total_distance_completed_km: round(completed.reduce((s, i) => s + i.distance_km, 0)),
      },
    };
  },

  createSchedule(input: ScheduleInput): ScheduledWorkout {
    const db = load();
    if (!db.schedule) db.schedule = defaultSchedule();
    const id = db.nextScheduleId ?? Math.max(0, ...db.schedule.map((i) => i.id)) + 1;
    const item: ScheduledWorkout = {
      id,
      title: input.title,
      activity_type: input.activity_type,
      date: input.date,
      time_hhmm: input.time_hhmm,
      duration_mins: input.duration_mins,
      distance_km: input.distance_km,
      est_calories: input.est_calories,
      location: input.location ?? '',
      notes: input.notes ?? '',
      status: input.status ?? 'scheduled',
    };
    db.schedule.push(item);
    db.nextScheduleId = id + 1;
    save(db);
    return item;
  },

  updateSchedule(id: number, patch: Partial<ScheduleInput>): ScheduledWorkout {
    const db = load();
    if (!db.schedule) db.schedule = defaultSchedule();
    const idx = db.schedule.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Schedule item not found.');
    db.schedule[idx] = { ...db.schedule[idx], ...patch };
    save(db);
    return db.schedule[idx];
  },

  deleteSchedule(id: number): void {
    const db = load();
    if (!db.schedule) return;
    db.schedule = db.schedule.filter((i) => i.id !== id);
    save(db);
  },

  getNutrition(date: string): NutritionDayData {
    const db = load();
    const meals = (db.meals ?? []).filter((m) => m.date === date);
    const waterLogs = (db.waterLogs ?? []).filter((w) => w.date === date).reverse();
    return {
      date,
      meals,
      total_calories_eaten: meals.reduce((s, m) => s + m.calories, 0),
      water_logs: waterLogs,
      water_total_ml: waterLogs.reduce((s, w) => s + w.amount_ml, 0),
    };
  },

  addMeal(input: MealInput): MealEntry {
    const db = load();
    if (!db.meals) db.meals = [];
    const id = db.nextMealId ?? Math.max(0, ...db.meals.map((m) => m.id)) + 1;
    const meal: MealEntry = {
      id,
      date: input.date,
      meal_slot: input.meal_slot,
      food_name: input.food_name,
      calories: input.calories,
      protein_g: input.protein_g ?? 0,
      carbs_g: input.carbs_g ?? 0,
      fat_g: input.fat_g ?? 0,
      quantity: input.quantity ?? '1 serving',
    };
    db.meals.push(meal);
    db.nextMealId = id + 1;
    save(db);
    return meal;
  },

  deleteMeal(id: number): void {
    const db = load();
    db.meals = (db.meals ?? []).filter((m) => m.id !== id);
    save(db);
  },

  addWater(date: string, amount_ml: number): WaterLog {
    const db = load();
    if (!db.waterLogs) db.waterLogs = [];
    const id = db.nextWaterId ?? Math.max(0, ...db.waterLogs.map((w) => w.id)) + 1;
    const log: WaterLog = { id, date, amount_ml, logged_at: new Date().toISOString() };
    db.waterLogs.push(log);
    db.nextWaterId = id + 1;
    save(db);
    return log;
  },

  removeLastWater(date: string): void {
    const db = load();
    const list = db.waterLogs ?? [];
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].date === date) {
        list.splice(i, 1);
        break;
      }
    }
    db.waterLogs = list;
    save(db);
  },
};
