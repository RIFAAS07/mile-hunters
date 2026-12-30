import { Router } from 'express';
import { queryAll, queryOne } from '../db';
import { AppError } from '../middleware/errorHandler';
import type { DailyGoalsRow, UserRow, WorkoutRow } from '../types';
import { buildPredictionReport } from '../utils/predictor';

const router = Router();

// GET /api/predictions?days=30 (supports 7 to 30 days)
router.get('/', (req, res, next) => {
  try {
    const rawDays = Number(req.query.days ?? 30);
    const windowDays = Number.isFinite(rawDays)
      ? Math.max(7, Math.min(30, Math.round(rawDays)))
      : 30;

    const user = queryOne<UserRow>('SELECT * FROM users WHERE id = 1');
    const goals = queryOne<DailyGoalsRow>('SELECT * FROM daily_goals WHERE user_id = 1');
    if (!user || !goals) {
      throw new AppError('User profile or goals missing.', 500);
    }

    const allWorkouts = queryAll<WorkoutRow>(
      'SELECT * FROM workouts WHERE user_id = 1 ORDER BY date ASC, id ASC'
    );

    const report = buildPredictionReport({
      allWorkouts,
      goals,
      weightKg: user.weight_kg,
      windowDays,
    });

    res.json(report);
  } catch (err) {
    next(err);
  }
});

export default router;
