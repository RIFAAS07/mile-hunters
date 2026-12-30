import { Router } from 'express';
import { z } from 'zod';
import { execute, queryAll, queryOne } from '../db';
import { AppError } from '../middleware/errorHandler';
import type { DashboardSummary, DailyGoalsRow, UserRow, WorkoutRow } from '../types';
import {
  addDays,
  calculateCalories,
  calculatePace,
  computeStreaks,
  formatISODate,
  getShortDayLabel,
  getStartOfWeekIso,
  round,
} from '../utils/metrics';

const router = Router();

const workoutSchema = z.object({
  type: z.enum(['walk', 'run']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  started_at: z.string().nullable().optional(),
  duration_mins: z.number().positive('Duration must be greater than 0').max(1440),
  distance_km: z.number().min(0).max(250),
  calories: z.number().min(0).max(15000).optional(),
  avg_pace: z.number().min(0).max(60).optional(),
  energy_mood: z.number().int().min(1).max(5).optional().default(4),
  route_notes: z.string().max(400).optional().default(''),
  weather_notes: z.string().max(300).optional().default(''),
});

const workoutPatchSchema = workoutSchema.partial();

// GET /api/workouts/summary — Dashboard stats
router.get('/summary', (_req, res, next) => {
  try {
    const todayIso = formatISODate(new Date());
    const user = queryOne<UserRow>('SELECT * FROM users WHERE id = 1');
    const goals = queryOne<DailyGoalsRow>('SELECT * FROM daily_goals WHERE user_id = 1');

    if (!user || !goals) {
      throw new AppError('Default user profile not initialized.', 500);
    }

    const allWorkouts = queryAll<WorkoutRow>(
      'SELECT * FROM workouts WHERE user_id = 1 ORDER BY date DESC, id DESC'
    );

    // Today's breakdown
    const todayItems = allWorkouts.filter((w) => w.date === todayIso);
    const todayDist = round(todayItems.reduce((s, w) => s + w.distance_km, 0), 2);
    const todayDur = round(todayItems.reduce((s, w) => s + w.duration_mins, 0), 1);
    const todayCals = todayItems.reduce((s, w) => s + w.calories, 0);
    const todayWalkDist = round(
      todayItems.filter((w) => w.type === 'walk').reduce((s, w) => s + w.distance_km, 0),
      2
    );
    const todayRunDist = round(
      todayItems.filter((w) => w.type === 'run').reduce((s, w) => s + w.distance_km, 0),
      2
    );

    // Streak
    const streak = computeStreaks(allWorkouts, todayIso);

    // Current week (Mon–Sun)
    const weekStart = getStartOfWeekIso(todayIso);
    const weekEnd = addDays(weekStart, 6);
    const weekDays: DashboardSummary['weekly']['days'] = [];
    let weeklyDist = 0;
    let weeklyCals = 0;
    let weeklyCount = 0;

    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      const dayItems = allWorkouts.filter((w) => w.date === d);
      const walkKm = round(
        dayItems.filter((w) => w.type === 'walk').reduce((s, w) => s + w.distance_km, 0),
        2
      );
      const runKm = round(
        dayItems.filter((w) => w.type === 'run').reduce((s, w) => s + w.distance_km, 0),
        2
      );
      const totalKm = round(walkKm + runKm, 2);
      const cals = dayItems.reduce((s, w) => s + w.calories, 0);
      weeklyDist += totalKm;
      weeklyCals += cals;
      weeklyCount += dayItems.length;
      weekDays.push({
        date: d,
        day_label: getShortDayLabel(d),
        walk_km: walkKm,
        run_km: runKm,
        total_km: totalKm,
        calories: cals,
      });
    }

    weeklyDist = round(weeklyDist, 2);

    // Current month
    const monthKey = todayIso.slice(0, 7);
    const monthItems = allWorkouts.filter((w) => w.date.startsWith(monthKey));
    const monthlyDist = round(monthItems.reduce((s, w) => s + w.distance_km, 0), 2);
    const monthlyCals = monthItems.reduce((s, w) => s + w.calories, 0);

    const summary: DashboardSummary = {
      today: {
        date: todayIso,
        total_distance_km: todayDist,
        total_duration_mins: todayDur,
        total_calories: todayCals,
        sessions_count: todayItems.length,
        avg_pace: calculatePace(todayDur, todayDist),
        walk_distance_km: todayWalkDist,
        run_distance_km: todayRunDist,
      },
      streak: {
        current: streak.current,
        longest: streak.longest,
        active_today: streak.activeToday,
      },
      weekly: {
        start_date: weekStart,
        end_date: weekEnd,
        distance_km: weeklyDist,
        goal_km: goals.weekly_distance_km,
        progress_pct: Math.min(100, Math.round((weeklyDist / Math.max(0.1, goals.weekly_distance_km)) * 100)),
        calories: weeklyCals,
        sessions_count: weeklyCount,
        days: weekDays,
      },
      monthly: {
        month: monthKey,
        distance_km: monthlyDist,
        goal_km: goals.monthly_distance_km,
        distance_pct: Math.min(100, Math.round((monthlyDist / Math.max(0.1, goals.monthly_distance_km)) * 100)),
        calories: monthlyCals,
        calories_goal: goals.monthly_calories,
        calories_pct: Math.min(100, Math.round((monthlyCals / Math.max(1, goals.monthly_calories)) * 100)),
        sessions_count: monthItems.length,
      },
      totals: {
        all_time_sessions: allWorkouts.length,
        all_time_distance_km: round(allWorkouts.reduce((s, w) => s + w.distance_km, 0), 2),
        all_time_calories: allWorkouts.reduce((s, w) => s + w.calories, 0),
        walk_sessions: allWorkouts.filter((w) => w.type === 'walk').length,
        run_sessions: allWorkouts.filter((w) => w.type === 'run').length,
      },
      goals,
      user,
    };

    res.json(summary);
  } catch (err) {
    next(err);
  }
});

// GET /api/workouts — Filterable & searchable history
router.get('/', (req, res, next) => {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';

    const conditions: string[] = ['user_id = 1'];
    const params: Array<string | number> = [];

    if (type === 'walk' || type === 'run') {
      conditions.push('type = ?');
      params.push(type);
    }
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      conditions.push('date LIKE ?');
      params.push(`${month}%`);
    }
    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      conditions.push('date >= ?');
      params.push(startDate);
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      conditions.push('date <= ?');
      params.push(endDate);
    }
    if (search) {
      conditions.push('(route_notes LIKE ? OR weather_notes LIKE ? OR date LIKE ? OR type LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const workouts = queryAll<WorkoutRow>(
      `SELECT * FROM workouts WHERE ${conditions.join(' AND ')} ORDER BY date DESC, id DESC`,
      params
    );

    res.json({ workouts, count: workouts.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/workouts/:id
router.get('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid workout ID.', 400);
    }
    const workout = queryOne<WorkoutRow>('SELECT * FROM workouts WHERE id = ? AND user_id = 1', [id]);
    if (!workout) {
      throw new AppError('Workout session not found.', 404);
    }
    res.json({ workout });
  } catch (err) {
    next(err);
  }
});

// POST /api/workouts — Create session
router.post('/', (req, res, next) => {
  try {
    const data = workoutSchema.parse(req.body);
    const user = queryOne<UserRow>('SELECT weight_kg FROM users WHERE id = 1');
    const weightKg = user?.weight_kg ?? 70;

    const avgPace =
      data.avg_pace && data.avg_pace > 0
        ? round(data.avg_pace, 2)
        : calculatePace(data.duration_mins, data.distance_km);

    const calories =
      data.calories !== undefined && data.calories > 0
        ? Math.round(data.calories)
        : calculateCalories(data.type, data.distance_km, data.duration_mins, weightKg);

    const result = execute(
      `INSERT INTO workouts (
        user_id, type, date, started_at, duration_mins, distance_km,
        calories, avg_pace, energy_mood, route_notes, weather_notes
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.type,
        data.date,
        data.started_at ?? new Date().toISOString(),
        round(data.duration_mins, 2),
        round(data.distance_km, 2),
        calories,
        avgPace,
        data.energy_mood,
        data.route_notes ?? '',
        data.weather_notes ?? '',
      ]
    );

    const created = queryOne<WorkoutRow>('SELECT * FROM workouts WHERE id = ?', [
      result.lastInsertRowid,
    ]);
    res.status(201).json({ workout: created });
  } catch (err) {
    next(err);
  }
});

// PUT /api/workouts/:id — Update session
router.put('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid workout ID.', 400);
    }
    const existing = queryOne<WorkoutRow>('SELECT * FROM workouts WHERE id = ? AND user_id = 1', [
      id,
    ]);
    if (!existing) {
      throw new AppError('Workout session not found.', 404);
    }

    const patch = workoutPatchSchema.parse(req.body);
    const user = queryOne<UserRow>('SELECT weight_kg FROM users WHERE id = 1');
    const weightKg = user?.weight_kg ?? 70;

    const nextType = patch.type ?? existing.type;
    const nextDate = patch.date ?? existing.date;
    const nextDuration = patch.duration_mins !== undefined ? round(patch.duration_mins, 2) : existing.duration_mins;
    const nextDistance = patch.distance_km !== undefined ? round(patch.distance_km, 2) : existing.distance_km;
    const nextPace =
      patch.avg_pace !== undefined && patch.avg_pace > 0
        ? round(patch.avg_pace, 2)
        : calculatePace(nextDuration, nextDistance);
    const nextCalories =
      patch.calories !== undefined && patch.calories > 0
        ? Math.round(patch.calories)
        : patch.distance_km !== undefined || patch.duration_mins !== undefined || patch.type !== undefined
          ? calculateCalories(nextType, nextDistance, nextDuration, weightKg)
          : existing.calories;

    execute(
      `UPDATE workouts
       SET type = ?, date = ?, started_at = ?, duration_mins = ?, distance_km = ?,
           calories = ?, avg_pace = ?, energy_mood = ?, route_notes = ?, weather_notes = ?,
           updated_at = datetime('now')
       WHERE id = ? AND user_id = 1`,
      [
        nextType,
        nextDate,
        patch.started_at !== undefined ? patch.started_at : existing.started_at,
        nextDuration,
        nextDistance,
        nextCalories,
        nextPace,
        patch.energy_mood ?? existing.energy_mood,
        patch.route_notes ?? existing.route_notes,
        patch.weather_notes ?? existing.weather_notes,
        id,
      ]
    );

    const updated = queryOne<WorkoutRow>('SELECT * FROM workouts WHERE id = ?', [id]);
    res.json({ workout: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/workouts/:id
router.delete('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid workout ID.', 400);
    }
    const result = execute('DELETE FROM workouts WHERE id = ? AND user_id = 1', [id]);
    if (result.changes === 0) {
      throw new AppError('Workout session not found.', 404);
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

export default router;
