import { Router } from 'express';
import { z } from 'zod';
import { execute, queryAll, queryOne } from '../db';
import { AppError } from '../middleware/errorHandler';
import { formatISODate } from '../utils/metrics';

const router = Router();

const mealSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meal_slot: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
  food_name: z.string().trim().min(1).max(120),
  calories: z.number().int().min(0).max(5000),
  protein_g: z.number().min(0).max(300).optional().default(0),
  carbs_g: z.number().min(0).max(500).optional().default(0),
  fat_g: z.number().min(0).max(300).optional().default(0),
  quantity: z.string().max(60).optional().default('1 serving'),
});

const waterSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount_ml: z.number().int().min(50).max(5000),
});

// GET /api/nutrition?date=YYYY-MM-DD
router.get('/', (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : formatISODate(new Date());
    const meals = queryAll<{
      id: number;
      date: string;
      meal_slot: string;
      food_name: string;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      quantity: string;
    }>('SELECT * FROM meals WHERE user_id = 1 AND date = ? ORDER BY id ASC', [date]);

    const waterLogs = queryAll<{ id: number; date: string; amount_ml: number; logged_at: string }>(
      'SELECT * FROM water_logs WHERE user_id = 1 AND date = ? ORDER BY id DESC',
      [date]
    );

    const waterTotalMl = waterLogs.reduce((s, w) => s + w.amount_ml, 0);
    const totalCaloriesEaten = meals.reduce((s, m) => s + m.calories, 0);

    res.json({ date, meals, total_calories_eaten: totalCaloriesEaten, water_logs: waterLogs, water_total_ml: waterTotalMl });
  } catch (err) {
    next(err);
  }
});

// POST /api/nutrition/meals
router.post('/meals', (req, res, next) => {
  try {
    const d = mealSchema.parse(req.body);
    const r = execute(
      `INSERT INTO meals (user_id, date, meal_slot, food_name, calories, protein_g, carbs_g, fat_g, quantity)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.date, d.meal_slot, d.food_name, d.calories, d.protein_g, d.carbs_g, d.fat_g, d.quantity]
    );
    const meal = queryOne('SELECT * FROM meals WHERE id = ?', [r.lastInsertRowid]);
    res.status(201).json({ meal });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/nutrition/meals/:id
router.delete('/meals/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid meal ID.', 400);
    execute('DELETE FROM meals WHERE id = ? AND user_id = 1', [id]);
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

// POST /api/nutrition/water
router.post('/water', (req, res, next) => {
  try {
    const d = waterSchema.parse(req.body);
    const r = execute('INSERT INTO water_logs (user_id, date, amount_ml) VALUES (1, ?, ?)', [
      d.date,
      d.amount_ml,
    ]);
    const log = queryOne('SELECT * FROM water_logs WHERE id = ?', [r.lastInsertRowid]);
    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/nutrition/water/last?date=YYYY-MM-DD
router.delete('/water/last', (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : formatISODate(new Date());
    const last = queryOne<{ id: number }>(
      'SELECT id FROM water_logs WHERE user_id = 1 AND date = ? ORDER BY id DESC LIMIT 1',
      [date]
    );
    if (last) {
      execute('DELETE FROM water_logs WHERE id = ?', [last.id]);
    }
    res.json({ deleted: Boolean(last) });
  } catch (err) {
    next(err);
  }
});

export default router;
