-- =============================================================================
-- Morning Stride — Complete SQLite Schema
-- Compatible with: sql.js, better-sqlite3, and Turso (libSQL)
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. Users table (single local profile by default; ready for multi-user auth)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE,
  password_hash TEXT,
  name TEXT NOT NULL DEFAULT 'Morning Athlete',
  email TEXT UNIQUE,
  preferred_unit TEXT NOT NULL DEFAULT 'km' CHECK (preferred_unit IN ('km', 'mi')),
  weight_kg REAL NOT NULL DEFAULT 70.0 CHECK (weight_kg > 0),
  height_cm REAL NOT NULL DEFAULT 170.0 CHECK (height_cm > 0),
  age INTEGER NOT NULL DEFAULT 26 CHECK (age BETWEEN 10 AND 120),
  dob TEXT DEFAULT '2000-01-01',
  gender TEXT NOT NULL DEFAULT 'male' CHECK (gender IN ('male', 'female', 'other')),
  activity_level TEXT NOT NULL DEFAULT 'moderate' CHECK (activity_level IN ('sedentary', 'light', 'moderate', 'active')),
  target_weight_kg REAL NOT NULL DEFAULT 65.0 CHECK (target_weight_kg > 0),
  goal_type TEXT NOT NULL DEFAULT 'lose' CHECK (goal_type IN ('lose', 'gain', 'maintain')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 2. Daily, weekly & monthly fitness goals per user
CREATE TABLE IF NOT EXISTS daily_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  daily_distance_km REAL NOT NULL DEFAULT 4.0 CHECK (daily_distance_km > 0),
  daily_duration_mins INTEGER NOT NULL DEFAULT 40 CHECK (daily_duration_mins > 0),
  daily_calories INTEGER NOT NULL DEFAULT 280 CHECK (daily_calories > 0),
  weekly_distance_km REAL NOT NULL DEFAULT 25.0 CHECK (weekly_distance_km > 0),
  monthly_distance_km REAL NOT NULL DEFAULT 100.0 CHECK (monthly_distance_km > 0),
  monthly_calories INTEGER NOT NULL DEFAULT 8000 CHECK (monthly_calories > 0),
  preferred_start_time TEXT NOT NULL DEFAULT '06:00',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Morning Walking & Running workout sessions
CREATE TABLE IF NOT EXISTS workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL DEFAULT 1,
  type TEXT NOT NULL CHECK (type IN ('walk', 'run')),
  date TEXT NOT NULL,                              -- ISO YYYY-MM-DD
  started_at TEXT,                                 -- Optional ISO timestamp
  duration_mins REAL NOT NULL CHECK (duration_mins > 0),
  distance_km REAL NOT NULL CHECK (distance_km >= 0),
  calories INTEGER NOT NULL DEFAULT 0 CHECK (calories >= 0),
  avg_pace REAL NOT NULL DEFAULT 0 CHECK (avg_pace >= 0), -- min per km
  energy_mood INTEGER NOT NULL DEFAULT 4 CHECK (energy_mood BETWEEN 1 AND 5),
  route_notes TEXT DEFAULT '',
  weather_notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Indexes for fast filtering, history queries, and 7-30 day prediction scans
CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workouts(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_workouts_type_date ON workouts(type, date DESC);

-- 4. Morning Walk / Run Alarms with customizable ringtone, voice & TTS message
CREATE TABLE IF NOT EXISTS alarms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL DEFAULT 'Morning Walk',
  workout_type TEXT NOT NULL DEFAULT 'walk' CHECK (workout_type IN ('walk', 'run')),
  time_hhmm TEXT NOT NULL,                         -- 24-hour HH:MM
  days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]', -- JSON array: 0=Sun..6=Sat
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  ring_mode TEXT NOT NULL DEFAULT 'tone' CHECK (ring_mode IN ('tone', 'tts', 'custom_audio', 'recorded_voice')),
  tone_id TEXT NOT NULL DEFAULT 'sunrise_chime',
  custom_audio_name TEXT DEFAULT '',
  tts_message TEXT DEFAULT 'Good morning! Time for your morning walk. Let us go!',
  tts_lang TEXT DEFAULT 'en-IN',
  volume REAL NOT NULL DEFAULT 0.9 CHECK (volume BETWEEN 0 AND 1),
  vibrate INTEGER NOT NULL DEFAULT 1 CHECK (vibrate IN (0, 1)),
  snooze_mins INTEGER NOT NULL DEFAULT 5 CHECK (snooze_mins BETWEEN 1 AND 30),
  loop_ring INTEGER NOT NULL DEFAULT 1 CHECK (loop_ring IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_alarms_user ON alarms(user_id, time_hhmm ASC);

-- 5. Daily & Monthly Workout Schedule Planner
CREATE TABLE IF NOT EXISTS scheduled_workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  activity_type TEXT NOT NULL DEFAULT 'walk' CHECK (activity_type IN ('walk', 'run', 'workout', 'cycling', 'yoga')),
  date TEXT NOT NULL,                              -- ISO YYYY-MM-DD
  time_hhmm TEXT NOT NULL DEFAULT '06:00',
  duration_mins INTEGER NOT NULL DEFAULT 30 CHECK (duration_mins > 0),
  distance_km REAL NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
  est_calories INTEGER NOT NULL DEFAULT 180 CHECK (est_calories >= 0),
  location TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'skipped')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_schedule_user_date ON scheduled_workouts(user_id, date ASC, time_hhmm ASC);

-- 6. Daily 3-Meal Food & Calorie Tracking (Breakfast / Lunch / Dinner / Snack)
CREATE TABLE IF NOT EXISTS meals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL DEFAULT 1,
  date TEXT NOT NULL,                              -- ISO YYYY-MM-DD
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack')),
  food_name TEXT NOT NULL,
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_g REAL NOT NULL DEFAULT 0,
  carbs_g REAL NOT NULL DEFAULT 0,
  fat_g REAL NOT NULL DEFAULT 0,
  quantity TEXT DEFAULT '1 serving',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals(user_id, date DESC);

-- 7. Daily Water Intake Logs (ml)
CREATE TABLE IF NOT EXISTS water_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL DEFAULT 1,
  date TEXT NOT NULL,                              -- ISO YYYY-MM-DD
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_water_user_date ON water_logs(user_id, date DESC);


