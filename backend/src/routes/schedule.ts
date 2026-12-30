import { Router } from 'express';
import { z } from 'zod';
import { execute, queryAll, queryOne } from '../db';
import { AppError } from '../middleware/errorHandler';
import { formatISODate } from '../utils/metrics';

const router = Router();

const scheduleSchema = z.object({
  title: z.string().trim().min(1).max(100),
  activity_type: z.enum(['walk', 'run', 'workout', 'cycling', 'yoga']).default('walk'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time_hhmm: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default('06:00'),
  duration_mins: z.number().int().min(5).max(480).default(30),
  distance_km: z.number().min(0).max(200).optional().default(0),
  est_calories: z.number().int().min(0).max(10000).optional().default(180),
  location: z.string().max(180).optional().default(''),
  notes: z.string().max(300).optional().default(''),
  status: z.enum(['scheduled', 'completed', 'skipped']).optional().default('scheduled'),
});

const patchSchema = scheduleSchema.partial();

interface ScheduleRow {
  id: number;
  title: string;
  activity_type: string;
  date: string;
  time_hhmm: string;
  duration_mins: number;
  distance_km: number;
  est_calories: number;
  location: string;
  notes: string;
  status: string;
  created_at: string;
}

// GET /api/schedule?date=YYYY-MM-DD OR ?month=YYYY-MM
router.get('/', (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : '';
    const month = typeof req.query.month === 'string' ? req.query.month : formatISODate(new Date()).slice(0, 7);

    const items = date
      ? queryAll<ScheduleRow>(
          'SELECT * FROM scheduled_workouts WHERE user_id = 1 AND date = ? ORDER BY time_hhmm ASC, id ASC',
          [date]
        )
      : queryAll<ScheduleRow>(
          'SELECT * FROM scheduled_workouts WHERE user_id = 1 AND date LIKE ? ORDER BY date ASC, time_hhmm ASC',
          [`${month}%`]
        );

    const monthItems = queryAll<ScheduleRow>(
      'SELECT * FROM scheduled_workouts WHERE user_id = 1 AND date LIKE ?',
      [`${month}%`]
    );

    const completed = monthItems.filter((i) => i.status === 'completed');
    const summary = {
      month,
      total_scheduled: monthItems.length,
      completed_count: completed.length,
      skipped_count: monthItems.filter((i) => i.status === 'skipped').length,
      pending_count: monthItems.filter((i) => i.status === 'scheduled').length,
      completion_pct: monthItems.length > 0 ? Math.round((completed.length / monthItems.length) * 100) : 0,
      calories_burned_completed: completed.reduce((s, i) => s + i.est_calories, 0),
      calories_planned_total: monthItems.reduce((s, i) => s + i.est_calories, 0),
      total_distance_completed_km: Math.round(completed.reduce((s, i) => s + i.distance_km, 0) * 100) / 100,
    };

    res.json({ items, summary });
  } catch (err) {
    next(err);
  }
});

// POST /api/schedule
router.post('/', (req, res, next) => {
  try {
    const data = scheduleSchema.parse(req.body);
    const result = execute(
      `INSERT INTO scheduled_workouts (
        user_id, title, activity_type, date, time_hhmm, duration_mins,
        distance_km, est_calories, location, notes, status
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.title,
        data.activity_type,
        data.date,
        data.time_hhmm,
        data.duration_mins,
        data.distance_km ?? 0,
        data.est_calories ?? 180,
        data.location ?? '',
        data.notes ?? '',
        data.status ?? 'scheduled',
      ]
    );
    const created = queryOne<ScheduleRow>('SELECT * FROM scheduled_workouts WHERE id = ?', [
      result.lastInsertRowid,
    ]);
    res.status(201).json({ item: created });
  } catch (err) {
    next(err);
  }
});

// PUT /api/schedule/:id
router.put('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid schedule ID.', 400);
    const existing = queryOne<ScheduleRow>(
      'SELECT * FROM scheduled_workouts WHERE id = ? AND user_id = 1',
      [id]
    );
    if (!existing) throw new AppError('Scheduled workout not found.', 404);

    const p = patchSchema.parse(req.body);
    execute(
      `UPDATE scheduled_workouts
       SET title = ?, activity_type = ?, date = ?, time_hhmm = ?, duration_mins = ?,
           distance_km = ?, est_calories = ?, location = ?, notes = ?, status = ?,
           updated_at = datetime('now')
       WHERE id = ? AND user_id = 1`,
      [
        p.title ?? existing.title,
        p.activity_type ?? existing.activity_type,
        p.date ?? existing.date,
        p.time_hhmm ?? existing.time_hhmm,
        p.duration_mins ?? existing.duration_mins,
        p.distance_km ?? existing.distance_km,
        p.est_calories ?? existing.est_calories,
        p.location ?? existing.location,
        p.notes ?? existing.notes,
        p.status ?? existing.status,
        id,
      ]
    );
    const updated = queryOne<ScheduleRow>('SELECT * FROM scheduled_workouts WHERE id = ?', [id]);
    res.json({ item: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/schedule/:id
router.delete('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid schedule ID.', 400);
    const r = execute('DELETE FROM scheduled_workouts WHERE id = ? AND user_id = 1', [id]);
    if (r.changes === 0) throw new AppError('Scheduled workout not found.', 404);
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

export default router;
