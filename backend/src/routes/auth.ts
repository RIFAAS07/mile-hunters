import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { execute, queryAll, queryOne } from '../db';
import { AppError } from '../middleware/errorHandler';
import type { UserRow } from '../types';

const router = Router();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function ageFromDob(dob: string): number {
  const [y, m, d] = dob.split('-').map(Number);
  if (!y || !m || !d) return 26;
  const now = new Date();
  let age = now.getFullYear() - y;
  const diffM = now.getMonth() + 1 - m;
  if (diffM < 0 || (diffM === 0 && now.getDate() < d)) age -= 1;
  return Math.max(10, Math.min(120, age));
}

function sanitizeUser(user: UserRow) {
  const { password_hash: _hidden, ...safe } = user as UserRow & { password_hash?: string | null };
  return safe;
}

const registerSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/, 'User ID may only contain letters, numbers, _, ., -'),
  password: z.string().min(4).max(100),
  name: z.string().trim().min(1).max(80),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  height_cm: z.number().min(100).max(250),
  weight_kg: z.number().min(25).max(300),
  target_weight_kg: z.number().min(25).max(250),
  goal_type: z.enum(['lose', 'gain', 'maintain']),
  gender: z.enum(['male', 'female', 'other']).default('male'),
  activity_level: z.enum(['sedentary', 'light', 'moderate', 'active']).default('moderate'),
});

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

// GET /api/auth/users — List registered user IDs & names for quick account switcher (no passwords)
router.get('/users', (_req, res, next) => {
  try {
    const users = queryAll<Pick<UserRow, 'id' | 'username' | 'name' | 'goal_type'>>(
      'SELECT id, username, name, goal_type FROM users WHERE username IS NOT NULL ORDER BY id ASC'
    );
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/register
router.post('/register', (req, res, next) => {
  try {
    const d = registerSchema.parse(req.body);
    const lowerUser = d.username.toLowerCase();
    const existing = queryOne<{ id: number }>('SELECT id FROM users WHERE LOWER(username) = ?', [
      lowerUser,
    ]);
    if (existing) {
      throw new AppError('This User ID already exists. Please choose another ID or Login.', 409);
    }

    const pwHash = hashPassword(d.password);
    const age = ageFromDob(d.dob);

    const r = execute(
      `INSERT INTO users (
        username, password_hash, name, preferred_unit, weight_kg, height_cm,
        age, dob, gender, activity_level, target_weight_kg, goal_type
      ) VALUES (?, ?, ?, 'km', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        lowerUser,
        pwHash,
        d.name,
        d.weight_kg,
        d.height_cm,
        age,
        d.dob,
        d.gender,
        d.activity_level,
        d.target_weight_kg,
        d.goal_type,
      ]
    );

    const userId = r.lastInsertRowid;
    execute(
      `INSERT OR IGNORE INTO daily_goals (user_id, daily_distance_km, daily_duration_mins, daily_calories, weekly_distance_km, monthly_distance_km, monthly_calories, preferred_start_time)
       VALUES (?, 4.0, 40, 280, 25.0, 100.0, 8000, '06:00')`,
      [userId]
    );

    const token = crypto.randomBytes(32).toString('hex');
    execute('INSERT INTO sessions (token, user_id) VALUES (?, ?)', [token, userId]);

    const user = queryOne<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
    res.status(201).json({ token, user: user ? sanitizeUser(user) : null });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', (req, res, next) => {
  try {
    const d = loginSchema.parse(req.body);
    const user = queryOne<UserRow & { password_hash: string | null }>(
      'SELECT * FROM users WHERE LOWER(username) = ?',
      [d.username.toLowerCase()]
    );
    if (!user || !verifyPassword(d.password, user.password_hash)) {
      throw new AppError('Invalid User ID or Password.', 401);
    }

    const token = crypto.randomBytes(32).toString('hex');
    execute('INSERT INTO sessions (token, user_id) VALUES (?, ?)', [token, user.id]);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res, next) => {
  try {
    const auth = req.headers.authorization;
    const token = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (token) {
      execute('DELETE FROM sessions WHERE token = ?', [token]);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
