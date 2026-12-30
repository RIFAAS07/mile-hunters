export type WorkoutType = 'walk' | 'run';

export type DataSourceMode = 'api' | 'offline';

export type AlarmRingMode = 'tone' | 'tts' | 'custom_audio' | 'recorded_voice';

export interface Alarm {
  id: number;
  label: string;
  workout_type: WorkoutType;
  time_hhmm: string; // 'HH:MM' 24h
  days: number[]; // 0=Sun..6=Sat
  enabled: boolean;
  ring_mode: AlarmRingMode;
  tone_id: string;
  custom_audio_name: string;
  tts_message: string;
  tts_lang: string;
  volume: number; // 0..1
  vibrate: boolean;
  snooze_mins: number;
  loop_ring: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AlarmInput {
  label: string;
  workout_type: WorkoutType;
  time_hhmm: string;
  days: number[];
  enabled: boolean;
  ring_mode: AlarmRingMode;
  tone_id: string;
  custom_audio_name?: string;
  tts_message?: string;
  tts_lang?: string;
  volume: number;
  vibrate: boolean;
  snooze_mins: number;
  loop_ring: boolean;
}

export type NavTab = 'dashboard' | 'timer' | 'schedule' | 'health' | 'music' | 'alarms' | 'history' | 'predictions' | 'settings';

export type ScheduleActivityType = 'walk' | 'run' | 'workout' | 'cycling' | 'yoga';
export type ScheduleStatus = 'scheduled' | 'completed' | 'skipped';

export interface ScheduledWorkout {
  id: number;
  title: string;
  activity_type: ScheduleActivityType;
  date: string; // YYYY-MM-DD
  time_hhmm: string;
  duration_mins: number;
  distance_km: number;
  est_calories: number;
  location: string;
  notes: string;
  status: ScheduleStatus;
  created_at?: string;
}

export interface ScheduleInput {
  title: string;
  activity_type: ScheduleActivityType;
  date: string;
  time_hhmm: string;
  duration_mins: number;
  distance_km: number;
  est_calories: number;
  location?: string;
  notes?: string;
  status?: ScheduleStatus;
}

export interface ScheduleMonthlySummary {
  month: string;
  total_scheduled: number;
  completed_count: number;
  skipped_count: number;
  pending_count: number;
  completion_pct: number;
  calories_burned_completed: number;
  calories_planned_total: number;
  total_distance_completed_km: number;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface MealEntry {
  id: number;
  date: string;
  meal_slot: MealSlot;
  food_name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  quantity: string;
}

export interface MealInput {
  date: string;
  meal_slot: MealSlot;
  food_name: string;
  calories: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  quantity?: string;
}

export interface WaterLog {
  id: number;
  date: string;
  amount_ml: number;
  logged_at?: string;
}

export interface NutritionDayData {
  date: string;
  meals: MealEntry[];
  total_calories_eaten: number;
  water_logs: WaterLog[];
  water_total_ml: number;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  artwork?: string;
  streamUrl: string;
  source: 'online' | 'local';
  externalUrl?: string;
}

export type GoalType = 'lose' | 'gain' | 'maintain';

export interface UserProfile {
  id: number;
  username?: string;
  name: string;
  email: string | null;
  preferred_unit: 'km' | 'mi';
  weight_kg: number;
  height_cm?: number;
  age?: number;
  dob?: string;
  gender?: 'male' | 'female' | 'other';
  activity_level?: 'sedentary' | 'light' | 'moderate' | 'active';
  target_weight_kg?: number;
  goal_type?: GoalType;
  created_at?: string;
  updated_at?: string;
}

export interface DailyGoals {
  id?: number;
  user_id?: number;
  daily_distance_km: number;
  daily_duration_mins: number;
  daily_calories: number;
  weekly_distance_km: number;
  monthly_distance_km: number;
  monthly_calories: number;
  preferred_start_time: string;
  updated_at?: string;
}

export interface Workout {
  id: number;
  user_id?: number;
  type: WorkoutType;
  date: string; // YYYY-MM-DD
  started_at: string | null;
  duration_mins: number;
  distance_km: number;
  calories: number;
  avg_pace: number; // min/km
  energy_mood: number; // 1..5
  route_notes: string;
  weather_notes: string;
  created_at?: string;
  updated_at?: string;
}

export interface WorkoutInput {
  type: WorkoutType;
  date: string;
  started_at?: string | null;
  duration_mins: number;
  distance_km: number;
  calories?: number;
  avg_pace?: number;
  energy_mood: number;
  route_notes?: string;
  weather_notes?: string;
}

export interface DashboardSummary {
  today: {
    date: string;
    total_distance_km: number;
    total_duration_mins: number;
    total_calories: number;
    sessions_count: number;
    avg_pace: number;
    walk_distance_km: number;
    run_distance_km: number;
  };
  streak: {
    current: number;
    longest: number;
    active_today: boolean;
  };
  weekly: {
    start_date: string;
    end_date: string;
    distance_km: number;
    goal_km: number;
    progress_pct: number;
    calories: number;
    sessions_count: number;
    days: Array<{
      date: string;
      day_label: string;
      walk_km: number;
      run_km: number;
      total_km: number;
      calories: number;
    }>;
  };
  monthly: {
    month: string;
    distance_km: number;
    goal_km: number;
    distance_pct: number;
    calories: number;
    calories_goal: number;
    calories_pct: number;
    sessions_count: number;
  };
  totals: {
    all_time_sessions: number;
    all_time_distance_km: number;
    all_time_calories: number;
    walk_sessions: number;
    run_sessions: number;
  };
  goals: DailyGoals;
  user: UserProfile;
}

export interface PredictionReport {
  generated_at: string;
  window_days: number;
  data_points: number;
  confidence: 'low' | 'medium' | 'high';
  tomorrow: {
    date: string;
    recommended_type: WorkoutType;
    walk_prediction: {
      expected_distance_km: number;
      expected_pace_min_per_km: number;
      expected_duration_mins: number;
      expected_calories: number;
      distance_trend: 'up' | 'steady' | 'down';
      pace_trend: 'faster' | 'steady' | 'slower';
    };
    run_prediction: {
      expected_distance_km: number;
      expected_pace_min_per_km: number;
      expected_duration_mins: number;
      expected_calories: number;
      distance_trend: 'up' | 'steady' | 'down';
      pace_trend: 'faster' | 'steady' | 'slower';
    };
  };
  routine_suggestion: {
    category: 'light_recovery_walk' | 'steady_jog' | 'fast_run' | 'rest_or_stretch';
    title: string;
    type: WorkoutType;
    target_distance_km: number;
    target_pace_min_per_km: number;
    target_duration_mins: number;
    intensity_label: string;
    reasons: string[];
    fatigue_score: number;
    consecutive_active_days: number;
    days_since_last_workout: number;
  };
  goal_eta: {
    monthly_distance_goal_km: number;
    monthly_distance_completed_km: number;
    monthly_distance_remaining_km: number;
    avg_daily_distance_km: number;
    estimated_distance_completion_date: string | null;
    days_to_distance_goal: number | null;
    monthly_distance_on_track: boolean;
    monthly_calories_goal: number;
    monthly_calories_completed: number;
    monthly_calories_remaining: number;
    avg_daily_calories: number;
    estimated_calories_completion_date: string | null;
    days_to_calories_goal: number | null;
    monthly_calories_on_track: boolean;
  };
  forecast_14_days: Array<{
    date: string;
    label: string;
    is_future: boolean;
    actual_distance_km: number | null;
    predicted_distance_km: number | null;
    actual_pace: number | null;
    predicted_pace: number | null;
    type: WorkoutType;
  }>;
  insights: string[];
}
