import { useState } from 'react';
import {
  Activity,
  Brain,
  CalendarCheck,
  Flame,
  Minus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PredictionReport, UserProfile } from '../types';
import { buildBodyPrescription } from '../utils/fitnessEngine';
import { formatDisplayDate, formatPace } from '../utils/format';
import { WaterCard } from './WaterCard';

interface PredictionsViewProps {
  report: PredictionReport | null;
  user: UserProfile;
  walkMinsToday: number;
  runMinsToday: number;
  loading: boolean;
  windowDays: number;
  onChangeWindowDays: (days: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function PredictionsView({
  report,
  user,
  walkMinsToday,
  runMinsToday,
  loading,
  windowDays,
  onChangeWindowDays,
  onNotify,
}: PredictionsViewProps) {
  const [chartMetric, setChartMetric] = useState<'distance' | 'pace'>('distance');
  const prescription = buildBodyPrescription(user);

  if (loading && !report) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((k) => (
          <div key={k} className="card-surface p-6 h-36 animate-pulse bg-slate-200/60 dark:bg-slate-800/60" />
        ))}
      </div>
    );
  }

  if (!report) {
    return (
      <div className="card-surface p-8 text-center text-sm text-slate-500">
        Prediction engine unavailable. Make sure the SQLite API is running or switch to Offline Mode in Settings.
      </div>
    );
  }

  const { tomorrow, routine_suggestion: routine, goal_eta: eta, forecast_14_days, insights } = report;

  const trendBadge = (trend: 'up' | 'down' | 'steady' | 'faster' | 'slower') => {
    if (trend === 'up' || trend === 'faster') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
          <TrendingUp className="w-3.5 h-3.5" /> {trend}
        </span>
      );
    }
    if (trend === 'down' || trend === 'slower') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
          <TrendingDown className="w-3.5 h-3.5" /> {trend}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400">
        <Minus className="w-3.5 h-3.5" /> steady
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header + Window Selector */}
      <section className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            Smart Predictor
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Based on {report.data_points} SQLite sessions • Confidence:{' '}
            <strong className="uppercase text-indigo-600 dark:text-indigo-400">
              {report.confidence}
            </strong>
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              onClick={() => onChangeWindowDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                windowDays === d
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </section>

      {/* Body-Profile Personal Walk / Run / Steps Prescription */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-[#1B2235] to-slate-950 text-white p-5 space-y-3.5 shadow-xl border border-amber-400/25">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              {user.name}'s Body Analysis • {user.height_cm ?? 170}cm • {user.weight_kg}kg
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">{prescription.activityPlanTitle}</h2>
            <p className="text-xs text-slate-300 mt-1">{prescription.activityPlanNote}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-xs font-extrabold">
            BMI {prescription.bmi} • {prescription.bmiCategory}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-2xl bg-white/10 p-3 text-center">
            <div className="text-[10px] uppercase text-slate-300">Daily Steps</div>
            <div className="text-base font-extrabold tabular-nums text-amber-300">
              {prescription.dailyStepTarget.toLocaleString()}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 text-center">
            <div className="text-[10px] uppercase text-slate-300">Walk / Day</div>
            <div className="text-base font-extrabold tabular-nums text-emerald-300">
              {prescription.recommendedWalkMins}m ({prescription.recommendedWalkKm}k)
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 text-center">
            <div className="text-[10px] uppercase text-slate-300">Run / Day</div>
            <div className="text-base font-extrabold tabular-nums text-orange-300">
              {prescription.recommendedRunMins}m ({prescription.recommendedRunKm}k)
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 text-center">
            <div className="text-[10px] uppercase text-slate-300">Burn Target</div>
            <div className="text-base font-extrabold tabular-nums text-white">
              {prescription.dailyCalorieBurnTarget} kcal
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 pt-1">
          <span>Goal: <strong className="text-white">{prescription.goalLabel}</strong></span>
          {prescription.estimatedWeeks > 0 && (
            <span className="text-emerald-300 font-bold">
              ETA: ~{prescription.estimatedWeeks} weeks
            </span>
          )}
        </div>
      </section>

      {/* Temperature-Aware Smart Water Goal & Alerts */}
      <WaterCard
        weightKg={user.weight_kg}
        walkMinsToday={walkMinsToday}
        runMinsToday={runMinsToday}
        onNotify={onNotify}
      />

      {/* Routine Suggestion Engine Card */}
      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 text-white p-5 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-44 h-44 rounded-full bg-white/10 blur-2xl pointer-events-none" />

        <div className="flex flex-wrap items-start justify-between gap-3 relative">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-full">
              <Brain className="w-3.5 h-3.5" />
              Routine Engine • {formatDisplayDate(tomorrow.date)}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-2">{routine.title}</h2>
            <p className="text-xs sm:text-sm text-indigo-100 mt-1">{routine.intensity_label}</p>
          </div>

          {/* Fatigue Meter */}
          <div className="bg-white/15 backdrop-blur-md rounded-2xl px-4 py-2.5 text-center min-w-[100px]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-100">
              Fatigue Score
            </div>
            <div className="text-2xl font-extrabold tabular-nums mt-0.5">
              {routine.fatigue_score}
              <span className="text-xs font-normal text-indigo-200">/100</span>
            </div>
          </div>
        </div>

        <div className="relative grid grid-cols-3 gap-2.5 mt-4">
          <div className="rounded-2xl bg-white/15 p-3 text-center">
            <div className="text-[10px] uppercase font-semibold text-indigo-100">Target Dist</div>
            <div className="text-lg font-extrabold tabular-nums mt-0.5">
              {routine.target_distance_km} km
            </div>
          </div>
          <div className="rounded-2xl bg-white/15 p-3 text-center">
            <div className="text-[10px] uppercase font-semibold text-indigo-100">Target Pace</div>
            <div className="text-lg font-extrabold tabular-nums mt-0.5">
              {formatPace(routine.target_pace_min_per_km)}
            </div>
          </div>
          <div className="rounded-2xl bg-white/15 p-3 text-center">
            <div className="text-[10px] uppercase font-semibold text-indigo-100">Duration</div>
            <div className="text-lg font-extrabold tabular-nums mt-0.5">
              {Math.round(routine.target_duration_mins)} min
            </div>
          </div>
        </div>

        <ul className="relative mt-4 space-y-1.5 text-xs text-indigo-50">
          {routine.reasons.map((r, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Tomorrow Walk vs Run Predictions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <section className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <span className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center">
                🚶
              </span>
              Tomorrow Walk Forecast
            </span>
            {trendBadge(tomorrow.walk_prediction.distance_trend)}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
              <div className="text-[11px] text-slate-400">Expected Distance</div>
              <div className="text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {tomorrow.walk_prediction.expected_distance_km} km
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Avg Pace</span>
                {trendBadge(tomorrow.walk_prediction.pace_trend)}
              </div>
              <div className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {formatPace(tomorrow.walk_prediction.expected_pace_min_per_km)}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 flex justify-between pt-1">
            <span>Est. {Math.round(tomorrow.walk_prediction.expected_duration_mins)} min</span>
            <span>~{tomorrow.walk_prediction.expected_calories} kcal</span>
          </div>
        </section>

        <section className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <span className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-500/15 flex items-center justify-center">
                🏃
              </span>
              Tomorrow Run Forecast
            </span>
            {trendBadge(tomorrow.run_prediction.distance_trend)}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
              <div className="text-[11px] text-slate-400">Expected Distance</div>
              <div className="text-xl font-extrabold tabular-nums text-orange-600 dark:text-orange-400">
                {tomorrow.run_prediction.expected_distance_km} km
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Avg Pace</span>
                {trendBadge(tomorrow.run_prediction.pace_trend)}
              </div>
              <div className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {formatPace(tomorrow.run_prediction.expected_pace_min_per_km)}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 flex justify-between pt-1">
            <span>Est. {Math.round(tomorrow.run_prediction.expected_duration_mins)} min</span>
            <span>~{tomorrow.run_prediction.expected_calories} kcal</span>
          </div>
        </section>
      </div>

      {/* 14-Day Actual vs Predicted Chart */}
      <section className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-indigo-500" />
              Actual vs. 14-Day Predicted Trend
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Solid line = logged SQLite data • Dashed line = predicted next 14 days
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              onClick={() => setChartMetric('distance')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                chartMetric === 'distance'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Distance (km)
            </button>
            <button
              onClick={() => setChartMetric('pace')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                chartMetric === 'pace'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Pace (min/km)
            </button>
          </div>
        </div>

        <div className="h-72 -ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={forecast_14_days} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                interval={3}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                axisLine={false}
                tickLine={false}
                width={38}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: 'none',
                  backgroundColor: '#0F172A',
                  color: '#F8FAFC',
                  fontSize: 12,
                }}
                formatter={(value: number, name: string) => {
                  const isActual = name.includes('actual');
                  if (chartMetric === 'pace') {
                    return [`${formatPace(Number(value))} /km`, isActual ? 'Actual Pace' : 'Predicted Pace'];
                  }
                  return [`${Number(value).toFixed(2)} km`, isActual ? 'Actual Distance' : 'Predicted Distance'];
                }}
              />
              <ReferenceLine
                x={forecast_14_days.find((d) => !d.is_future && d.predicted_distance_km !== null)?.label}
                stroke="#6366F1"
                strokeDasharray="4 4"
                label={{ value: 'Today', position: 'top', fill: '#6366F1', fontSize: 10 }}
              />
              <Line
                type="monotone"
                dataKey={chartMetric === 'distance' ? 'actual_distance_km' : 'actual_pace'}
                stroke="#F97316"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#F97316' }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey={chartMetric === 'distance' ? 'predicted_distance_km' : 'predicted_pace'}
                stroke="#6366F1"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={{ r: 2.5, fill: '#6366F1' }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Monthly Goal Completion ETA Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <section className="card-surface p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-slate-500">
              <CalendarCheck className="w-4 h-4 text-emerald-500" />
              Distance Goal ETA
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                eta.monthly_distance_on_track
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
              }`}
            >
              {eta.monthly_distance_remaining_km === 0
                ? 'Achieved!'
                : eta.monthly_distance_on_track
                  ? 'On Track'
                  : 'Pace Up'}
            </span>
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white">
            {eta.monthly_distance_remaining_km === 0
              ? 'Goal Completed 🎉'
              : eta.estimated_distance_completion_date
                ? formatDisplayDate(eta.estimated_distance_completion_date)
                : 'Log more sessions'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {eta.monthly_distance_remaining_km.toFixed(1)} km left of {eta.monthly_distance_goal_km} km • Avg {eta.avg_daily_distance_km} km/day
          </p>
        </section>

        <section className="card-surface p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-slate-500">
              <Flame className="w-4 h-4 text-orange-500" />
              Calorie Goal ETA
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                eta.monthly_calories_on_track
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
              }`}
            >
              {eta.monthly_calories_remaining === 0
                ? 'Achieved!'
                : eta.monthly_calories_on_track
                  ? 'On Track'
                  : 'Pace Up'}
            </span>
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white">
            {eta.monthly_calories_remaining === 0
              ? 'Goal Completed 🎉'
              : eta.estimated_calories_completion_date
                ? formatDisplayDate(eta.estimated_calories_completion_date)
                : 'Log more sessions'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {eta.monthly_calories_remaining.toLocaleString()} kcal left of {eta.monthly_calories_goal.toLocaleString()} kcal • Avg {eta.avg_daily_calories} kcal/day
          </p>
        </section>
      </div>

      {/* Key Insights */}
      <section className="card-surface p-5 space-y-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Coaching Insights</h3>
        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
          {insights.map((line, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
