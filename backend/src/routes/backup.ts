import { Router } from 'express';
import { z } from 'zod';
import { execute, queryAll, queryOne, runTransaction } from '../db';
import { AppError } from '../middleware/errorHandler';
import type { DailyGoalsRow, UserRow, WorkoutRow } from '../types';
import { calculateCalories, calculatePace, formatISODate, round } from '../utils/metrics';

const router = Router();

const importWorkoutSchema = z.object({
  type: z.enum(['walk', 'run']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  started_at: z.string().nullable().optional(),
  duration_mins: z.number().positive().max(1440),
  distance_km: z.number().min(0).max(250),
  calories: z.number().min(0).max(15000).optional(),
  avg_pace: z.number().min(0).max(60).optional(),
  energy_mood: z.number().int().min(1).max(5).optional().default(4),
  route_notes: z.string().max(400).optional().default(''),
  weather_notes: z.string().max(300).optional().default(''),
});

const importPayloadSchema = z.object({
  mode: z.enum(['merge', 'replace']).optional().default('merge'),
  workouts: z.array(importWorkoutSchema),
  goals: z
    .object({
      daily_distance_km: z.number().positive().optional(),
      daily_duration_mins: z.number().int().positive().optional(),
      daily_calories: z.number().int().positive().optional(),
      weekly_distance_km: z.number().positive().optional(),
      monthly_distance_km: z.number().positive().optional(),
      monthly_calories: z.number().int().positive().optional(),
      preferred_start_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    })
    .optional(),
});

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// GET /api/backup/export?format=json|csv
router.get('/export', (req, res, next) => {
  try {
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const user = queryOne<UserRow>('SELECT * FROM users WHERE id = 1');
    const goals = queryOne<DailyGoalsRow>('SELECT * FROM daily_goals WHERE user_id = 1');
    const workouts = queryAll<WorkoutRow>(
      'SELECT * FROM workouts WHERE user_id = 1 ORDER BY date DESC, id DESC'
    );
    const stamp = formatISODate(new Date());

    if (format === 'csv') {
      const headers = [
        'id',
        'date',
        'type',
        'duration_mins',
        'distance_km',
        'calories',
        'avg_pace',
        'energy_mood',
        'route_notes',
        'weather_notes',
        'started_at',
      ];
      const lines = [headers.join(',')];
      for (const w of workouts) {
        lines.push(
          [
            w.id,
            w.date,
            w.type,
            w.duration_mins,
            w.distance_km,
            w.calories,
            w.avg_pace,
            w.energy_mood,
            w.route_notes,
            w.weather_notes,
            w.started_at ?? '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="morning-stride-backup-${stamp}.csv"`
      );
      res.send(lines.join('\n'));
      return;
    }

    const payload = {
      app: 'Morning Stride',
      version: '1.0.0',
      exported_at: new Date().toISOString(),
      user,
      goals,
      workouts,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="morning-stride-backup-${stamp}.json"`
    );
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    next(err);
  }
});

// POST /api/backup/import — Import JSON payload into SQLite
router.post('/import', (req, res, next) => {
  try {
    const parsed = importPayloadSchema.parse(req.body);
    if (parsed.workouts.length > 5000) {
      throw new AppError('Import limit is 5,000 sessions per file.', 400);
    }

    const user = queryOne<UserRow>('SELECT weight_kg FROM users WHERE id = 1');
    const weightKg = user?.weight_kg ?? 70;

    const imported = runTransaction(() => {
      if (parsed.mode === 'replace') {
        execute('DELETE FROM workouts WHERE user_id = 1');
      }

      if (parsed.goals) {
        const g = queryOne<DailyGoalsRow>('SELECT * FROM daily_goals WHERE user_id = 1');
        if (g) {
          execute(
            `UPDATE daily_goals
             SET daily_distance_km = ?, daily_duration_mins = ?, daily_calories = ?,
                 weekly_distance_km = ?, monthly_distance_km = ?, monthly_calories = ?,
                 preferred_start_time = ?, updated_at = datetime('now')
             WHERE user_id = 1`,
            [
              parsed.goals.daily_distance_km ?? g.daily_distance_km,
              parsed.goals.daily_duration_mins ?? g.daily_duration_mins,
              parsed.goals.daily_calories ?? g.daily_calories,
              parsed.goals.weekly_distance_km ?? g.weekly_distance_km,
              parsed.goals.monthly_distance_km ?? g.monthly_distance_km,
              parsed.goals.monthly_calories ?? g.monthly_calories,
              parsed.goals.preferred_start_time ?? g.preferred_start_time,
            ]
          );
        }
      }

      let count = 0;
      for (const w of parsed.workouts) {
        const pace =
          w.avg_pace && w.avg_pace > 0
            ? round(w.avg_pace, 2)
            : calculatePace(w.duration_mins, w.distance_km);
        const calories =
          w.calories && w.calories > 0
            ? Math.round(w.calories)
            : calculateCalories(w.type, w.distance_km, w.duration_mins, weightKg);

        execute(
          `INSERT INTO workouts (
            user_id, type, date, started_at, duration_mins, distance_km,
            calories, avg_pace, energy_mood, route_notes, weather_notes
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            w.type,
            w.date,
            w.started_at ?? null,
            round(w.duration_mins, 2),
            round(w.distance_km, 2),
            calories,
            pace,
            w.energy_mood ?? 4,
            w.route_notes ?? '',
            w.weather_notes ?? '',
          ]
        );
        count += 1;
      }
      return count;
    });

    res.json({ imported, mode: parsed.mode });
  } catch (err) {
    next(err);
  }
});

// POST /api/backup/reset-demo — Helpful option to clear or reload sample rows
router.post('/reset-demo', async (req, res, next) => {
  try {
    const action = req.body?.action === 'clear' ? 'clear' : 'seed';
    if (action === 'clear') {
      execute('DELETE FROM workouts WHERE user_id = 1');
      res.json({ ok: true, action: 'clear', count: 0 });
      return;
    }
    const { seedDemoWorkoutsIfEmpty } = await import('../db/seed');
    execute('DELETE FROM workouts WHERE user_id = 1');
    const count = seedDemoWorkoutsIfEmpty(true);
    res.json({ ok: true, action: 'seed', count });
  } catch (err) {
    next(err);
  }
});

export default router;
