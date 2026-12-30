import { Router } from 'express';
import { z } from 'zod';
import { execute, queryOne } from '../db';
import { AppError } from '../middleware/errorHandler';
import type { DailyGoalsRow, UserRow } from '../types';

const router = Router();

const goalsSchema = z.object({
  daily_distance_km: z.number().positive().max(100).optional(),
  daily_duration_mins: z.number().int().positive().max(600).optional(),
  daily_calories: z.number().int().positive().max(10000).optional(),
  weekly_distance_km: z.number().positive().max(500).optional(),
  monthly_distance_km: z.number().positive().max(2000).optional(),
  monthly_calories: z.number().int().positive().max(150000).optional(),
  preferred_start_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Use HH:MM format')
    .optional(),
  name: z.string().min(1).max(80).optional(),
  weight_kg: z.number().min(25).max(300).optional(),
  height_cm: z.number().min(100).max(250).optional(),
  age: z.number().int().min(10).max(120).optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  activity_level: z.enum(['sedentary', 'light', 'moderate', 'active']).optional(),
  target_weight_kg: z.number().min(25).max(250).optional(),
});

router.get('/', (_req, res, next) => {
  try {
    const goals = queryOne<DailyGoalsRow>('SELECT * FROM daily_goals WHERE user_id = 1');
    const user = queryOne<UserRow>('SELECT * FROM users WHERE id = 1');
    if (!goals || !user) {
      throw new AppError('Goals not initialized.', 500);
    }
    res.json({ goals, user });
  } catch (err) {
    next(err);
  }
});

router.put('/', (req, res, next) => {
  try {
    const data = goalsSchema.parse(req.body);
    const existingGoals = queryOne<DailyGoalsRow>('SELECT * FROM daily_goals WHERE user_id = 1');
    const existingUser = queryOne<UserRow>('SELECT * FROM users WHERE id = 1');
    if (!existingGoals || !existingUser) {
      throw new AppError('Goals not initialized.', 500);
    }

    execute(
      `UPDATE daily_goals
       SET daily_distance_km = ?, daily_duration_mins = ?, daily_calories = ?,
           weekly_distance_km = ?, monthly_distance_km = ?, monthly_calories = ?,
           preferred_start_time = ?, updated_at = datetime('now')
       WHERE user_id = 1`,
      [
        data.daily_distance_km ?? existingGoals.daily_distance_km,
        data.daily_duration_mins ?? existingGoals.daily_duration_mins,
        data.daily_calories ?? existingGoals.daily_calories,
        data.weekly_distance_km ?? existingGoals.weekly_distance_km,
        data.monthly_distance_km ?? existingGoals.monthly_distance_km,
        data.monthly_calories ?? existingGoals.monthly_calories,
        data.preferred_start_time ?? existingGoals.preferred_start_time,
      ]
    );

    if (
      data.name !== undefined ||
      data.weight_kg !== undefined ||
      data.height_cm !== undefined ||
      data.age !== undefined ||
      data.gender !== undefined ||
      data.activity_level !== undefined ||
      data.target_weight_kg !== undefined
    ) {
      execute(
        `UPDATE users
         SET name = ?, weight_kg = ?, height_cm = ?, age = ?, gender = ?,
             activity_level = ?, target_weight_kg = ?, updated_at = datetime('now')
         WHERE id = 1`,
        [
          data.name ?? existingUser.name,
          data.weight_kg ?? existingUser.weight_kg,
          data.height_cm ?? existingUser.height_cm ?? 170,
          data.age ?? existingUser.age ?? 26,
          data.gender ?? existingUser.gender ?? 'male',
          data.activity_level ?? existingUser.activity_level ?? 'moderate',
          data.target_weight_kg ?? existingUser.target_weight_kg ?? 65,
        ]
      );
    }

    const updatedGoals = queryOne<DailyGoalsRow>('SELECT * FROM daily_goals WHERE user_id = 1');
    const updatedUser = queryOne<UserRow>('SELECT * FROM users WHERE id = 1');
    res.json({ goals: updatedGoals, user: updatedUser });
  } catch (err) {
    next(err);
  }
});

export default router;
