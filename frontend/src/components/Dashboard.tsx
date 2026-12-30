import {
  ArrowRight,
  Clock,
  Flame,
  Footprints,
  Gauge,
  Play,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardSummary, NavTab, PredictionReport, Workout } from '../types';
import { buildBodyPrescription, stepsFromDistance } from '../utils/fitnessEngine';
import { formatDisplayDate, formatDuration, formatPace, moodMeta } from '../utils/format';

interface DashboardProps {
  summary: DashboardSummary;
  predictions: PredictionReport | null;
  recentWorkouts: Workout[];
  onNavigate: (tab: NavTab) => void;
  onStartTimerType: (type: 'walk' | 'run') => void;
  onEditWorkout: (workout: Workout) => void;
}

export function Dashboard({
  summary,
  predictions,
  recentWorkouts,
  onNavigate,
  onStartTimerType,
  onEditWorkout,
}: DashboardProps) {
  const { today, streak, weekly, monthly, user } = summary;
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const rx = buildBodyPrescription(user);
  const stepsToday =
    stepsFromDistance(today.walk_distance_km, user.height_cm ?? 170, false) +
    stepsFromDistance(today.run_distance_km, user.height_cm ?? 170, true);
  const stepPct = Math.min(100, Math.round((stepsToday / Math.max(1000, rx.dailyStepTarget)) * 100));

  return (
    <div className="space-y-4">
      {/* Hero Greeting & Today Summary Card */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 dark:from-[#131F38] dark:via-[#162441] dark:to-[#0F172A] text-white p-5 sm:p-6 shadow-xl">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-amber-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-16 w-48 h-48 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              {formatDisplayDate(today.date)} • {greeting}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              {user.name.split(' ')[0]}'s Mile Log
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              {today.sessions_count > 0
                ? `${today.sessions_count} session${today.sessions_count > 1 ? 's' : ''} logged today. Keep conquering every mile!`
                : 'No session yet today — tap below to start a walk or run.'}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-400 flex items-center justify-center shadow-glow">
              <Flame className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-2xl font-extrabold leading-none tabular-nums">
                {streak.current}
                <span className="text-xs font-semibold text-amber-200 ml-1">days</span>
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Best streak: {streak.longest}d
              </div>
            </div>
          </div>
        </div>

        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5">
          {[
            { label: 'Distance', value: `${today.total_distance_km.toFixed(2)} km`, icon: Footprints, color: 'text-emerald-300' },
            { label: 'Duration', value: formatDuration(today.total_duration_mins), icon: Clock, color: 'text-sky-300' },
            { label: 'Calories', value: `${today.total_calories} kcal`, icon: Zap, color: 'text-amber-300' },
            { label: 'Avg Pace', value: `${formatPace(today.avg_pace)} /km`, icon: Gauge, color: 'text-orange-300' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="rounded-2xl bg-white/[0.08] border border-white/10 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <Icon className={`w-3.5 h-3.5 ${color}`} />
                {label}
              </div>
              <div className="text-lg font-bold tabular-nums mt-1">{value}</div>
            </div>
          ))}
        </div>

        <div className="relative flex flex-wrap gap-2.5 mt-5">
          <button
            onClick={() => onStartTimerType('walk')}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-current" />
            Morning Walk
          </button>
          <button
            onClick={() => onStartTimerType('run')}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-white font-bold text-sm shadow-glow transition active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Run
          </button>
        </div>
      </section>

      {/* Today's Step Target + Body Walk/Run Prescription Strip */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Daily Steps Target • {rx.activityPlanTitle}
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {stepsToday.toLocaleString()}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                / {rx.dailyStepTarget.toLocaleString()} steps ({stepPct}%)
              </span>
            </div>
          </div>
          <button
            onClick={() => onNavigate('predictions')}
            className="px-3 py-1.5 rounded-xl bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold shrink-0"
          >
            Water &amp; Plan →
          </button>
        </div>

        <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-orange-500 transition-all duration-700"
            style={{ width: `${stepPct}%` }}
          />
        </div>

        <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>🚶 Walk: <strong className="text-emerald-600 dark:text-emerald-400">{rx.recommendedWalkMins}m</strong> • 🏃 Run: <strong className="text-orange-600 dark:text-orange-400">{rx.recommendedRunMins}m</strong></span>
          <span>Goal: <strong>{rx.goalLabel}</strong></span>
        </div>
      </section>

      {/* Weekly Goal + Smart Suggestion */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card-surface p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <Target className="w-3.5 h-3.5 text-orange-500" />
                Weekly Distance Goal
              </div>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {weekly.distance_km.toFixed(1)}
                </span>
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  / {weekly.goal_km} km
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 tabular-nums">
              {weekly.progress_pct}%
            </span>
          </div>

          <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-orange-500 transition-all duration-700"
              style={{ width: `${weekly.progress_pct}%` }}
            />
          </div>

          <div className="h-36 -mx-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly.days} barGap={2}>
                <XAxis dataKey="day_label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis hide />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.12)', radius: 8 }}
                  contentStyle={{ borderRadius: 12, border: 'none', backgroundColor: '#0F172A', color: '#F8FAFC', fontSize: 12 }}
                  formatter={(value: number, name: string) => [`${Number(value).toFixed(2)} km`, name === 'walk_km' ? 'Walk' : 'Run']}
                />
                <Bar dataKey="walk_km" stackId="a" fill="#10B981" radius={[0, 0, 6, 6]} maxBarSize={28} />
                <Bar dataKey="run_km" stackId="a" fill="#F97316" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Walk</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-orange-500" /> Run</span>
            </span>
            <span className="font-semibold tabular-nums">{weekly.calories.toLocaleString()} kcal this week</span>
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section className="card-surface p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                <Sparkles className="w-3.5 h-3.5" />
                Tomorrow's AI Suggestion
              </div>
              {predictions && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  {predictions.routine_suggestion.intensity_label}
                </span>
              )}
            </div>

            {predictions ? (
              <>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-2">
                  {predictions.routine_suggestion.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {predictions.routine_suggestion.reasons[0]}
                </p>
                <div className="grid grid-cols-3 gap-2 mt-4">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 text-center">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Target</div>
                    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">{predictions.routine_suggestion.target_distance_km} km</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 text-center">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Pace</div>
                    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">{formatPace(predictions.routine_suggestion.target_pace_min_per_km)}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 text-center">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Duration</div>
                    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">{Math.round(predictions.routine_suggestion.target_duration_mins)}m</div>
                  </div>
                </div>
                <button
                  onClick={() => onNavigate('predictions')}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open 14-day forecast &amp; goal ETA <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <div className="py-6 text-sm text-slate-400">Analyzing your trends…</div>
            )}
          </section>

          <section className="card-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                Monthly Milestones
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {monthly.sessions_count} sessions
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-700 dark:text-slate-300">Distance</span>
                <span className="tabular-nums text-slate-900 dark:text-white">{monthly.distance_km.toFixed(1)} / {monthly.goal_km} km ({monthly.distance_pct}%)</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${monthly.distance_pct}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-700 dark:text-slate-300">Calories</span>
                <span className="tabular-nums text-slate-900 dark:text-white">{monthly.calories.toLocaleString()} / {monthly.calories_goal.toLocaleString()} kcal ({monthly.calories_pct}%)</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-orange-500" style={{ width: `${monthly.calories_pct}%` }} />
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Recent Sessions */}
      <section className="card-surface p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent Sessions</h2>
          <button
            onClick={() => onNavigate('history')}
            className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline inline-flex items-center gap-1"
          >
            View all <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentWorkouts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
            No sessions yet. Start the live timer or tap + to log your first walk or run!
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {recentWorkouts.slice(0, 5).map((w) => {
              const isRun = w.type === 'run';
              const mood = moodMeta(w.energy_mood);
              return (
                <button
                  key={w.id}
                  onClick={() => onEditWorkout(w)}
                  className="w-full py-3 flex items-center gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-xl transition"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-sm font-bold ${isRun ? 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400' : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'}`}>
                    {isRun ? '🏃' : '🚶'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{isRun ? 'Morning Run' : 'Morning Walk'}</span>
                      <span className="text-xs" title={mood.label}>{mood.emoji}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {formatDisplayDate(w.date)}{w.route_notes ? ` • ${w.route_notes}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{w.distance_km.toFixed(2)} km</div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDuration(w.duration_mins)} • {formatPace(w.avg_pace)}/km
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
