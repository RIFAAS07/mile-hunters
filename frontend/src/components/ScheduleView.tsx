import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ScheduleActivityType,
  ScheduleInput,
  ScheduleMonthlySummary,
  ScheduledWorkout,
} from '../types';
import { formatDisplayDate, formatMonthTitle, todayIso } from '../utils/format';
import { EmptyState } from './EmptyState';

interface ScheduleViewProps {
  items: ScheduledWorkout[];
  summary: ScheduleMonthlySummary | null;
  weightKg: number;
  onCreate: (input: ScheduleInput) => Promise<void>;
  onToggleComplete: (item: ScheduledWorkout) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

const ACTIVITY_META: Record<
  ScheduleActivityType,
  { label: string; emoji: string; kcalPerMin: number; badge: string }
> = {
  walk: { label: 'Morning Walk', emoji: '🚶', kcalPerMin: 4.5, badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  run: { label: 'Running', emoji: '🏃', kcalPerMin: 10, badge: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' },
  workout: { label: 'Workout / Gym', emoji: '💪', kcalPerMin: 7, badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
  cycling: { label: 'Cycling', emoji: '🚴', kcalPerMin: 8, badge: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  yoga: { label: 'Yoga / Stretch', emoji: '🧘', kcalPerMin: 3.5, badge: 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300' },
};

export function ScheduleView({
  items,
  summary,
  weightKg,
  onCreate,
  onToggleComplete,
  onDelete,
}: ScheduleViewProps) {
  const [filterScope, setFilterScope] = useState<'today' | 'month'>('today');
  const [openModal, setOpenModal] = useState(false);

  const [title, setTitle] = useState('Morning Walk');
  const [activityType, setActivityType] = useState<ScheduleActivityType>('walk');
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState('06:00');
  const [duration, setDuration] = useState('35');
  const [distance, setDistance] = useState('3.5');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const today = todayIso();
  const visibleItems = filterScope === 'today' ? items.filter((i) => i.date === today) : items;

  const estCaloriesAuto = Math.round(
    (Number(duration) || 30) *
      ACTIVITY_META[activityType].kcalPerMin *
      ((weightKg || 70) / 70)
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreate({
        title: title.trim() || ACTIVITY_META[activityType].label,
        activity_type: activityType,
        date,
        time_hhmm: time,
        duration_mins: Number(duration) || 30,
        distance_km: Number(distance) || 0,
        est_calories: estCaloriesAuto,
        location: location.trim(),
        notes: notes.trim(),
      });
      setOpenModal(false);
      setLocation('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Monthly Update Summary Banner */}
      {summary && (
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 space-y-4 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Monthly Update • {formatMonthTitle(summary.month)}
              </div>
              <h2 className="text-xl font-extrabold mt-0.5">
                {summary.completed_count} / {summary.total_scheduled} Scheduled Done
              </h2>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-extrabold tabular-nums">
              {summary.completion_pct}%
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-all duration-500"
              style={{ width: `${summary.completion_pct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/10 p-3 text-center">
              <div className="text-[10px] uppercase font-semibold text-slate-300">Cal Burned</div>
              <div className="text-base font-extrabold text-orange-300 tabular-nums mt-0.5">
                {summary.calories_burned_completed.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 p-3 text-center">
              <div className="text-[10px] uppercase font-semibold text-slate-300">Planned</div>
              <div className="text-base font-extrabold text-white tabular-nums mt-0.5">
                {summary.calories_planned_total.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 p-3 text-center">
              <div className="text-[10px] uppercase font-semibold text-slate-300">Done Dist</div>
              <div className="text-base font-extrabold text-emerald-300 tabular-nums mt-0.5">
                {summary.total_distance_completed_km} km
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Controls */}
      <div className="card-surface p-3.5 flex items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            onClick={() => setFilterScope('today')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              filterScope === 'today'
                ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Today
          </button>
          <button
            onClick={() => setFilterScope('month')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              filterScope === 'month'
                ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Full Month
          </button>
        </div>

        <button
          onClick={() => setOpenModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold shadow-glow"
        >
          <Plus className="w-4 h-4" /> Add Plan
        </button>
      </div>

      {/* Scheduled List */}
      {visibleItems.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-6 h-6" />}
          title={filterScope === 'today' ? 'No workout scheduled today' : 'No monthly plans yet'}
          description="Plan your Morning Walk, Running, Workout, or Yoga sessions with location and calorie burn estimates."
          action={
            <button
              onClick={() => setOpenModal(true)}
              className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold"
            >
              Schedule Workout
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const meta = ACTIVITY_META[item.activity_type] ?? ACTIVITY_META.walk;
            const done = item.status === 'completed';
            return (
              <article
                key={item.id}
                className={`card-surface p-4 flex items-start gap-3 transition ${
                  done ? 'opacity-75' : ''
                }`}
              >
                <button
                  onClick={() => onToggleComplete(item)}
                  aria-label="Toggle completed"
                  className="mt-0.5 shrink-0 transition active:scale-90"
                >
                  {done ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  ) : (
                    <Circle className="w-6 h-6 text-slate-300 dark:text-slate-600 hover:text-orange-500" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-sm font-bold ${
                        done
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {meta.emoji} {item.title}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${meta.badge}`}>
                      {meta.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {item.time_hhmm} • {formatDisplayDate(item.date)}
                    </span>
                    <span>{item.duration_mins}m</span>
                    {item.distance_km > 0 && <span>{item.distance_km} km</span>}
                    <span className="inline-flex items-center gap-0.5 font-bold text-orange-600 dark:text-orange-400">
                      <Flame className="w-3 h-3" /> ~{item.est_calories} kcal
                    </span>
                  </div>

                  {item.location && (
                    <div className="text-[11px] text-slate-500 mt-1 inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-emerald-500" /> {item.location}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => onDelete(item.id)}
                  aria-label="Delete schedule item"
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Schedule Modal */}
      {openModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#131C31] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Schedule Workout / Run
              </h3>
              <button onClick={() => setOpenModal(false)} className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-3.5">
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(Object.keys(ACTIVITY_META) as ScheduleActivityType[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setActivityType(key);
                      setTitle(ACTIVITY_META[key].label);
                    }}
                    className={`py-2 px-1 rounded-xl border text-center text-[10px] font-bold transition ${
                      activityType === key
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'
                    }`}
                  >
                    <div className="text-base">{ACTIVITY_META[key].emoji}</div>
                    <div>{key}</div>
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Time</label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Duration (mins)</label>
                  <input
                    type="number"
                    min="5"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Distance (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={distance}
                    onChange={(e) => setDistance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Location (optional)</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Marina beach, park, gym..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="rounded-xl bg-orange-50 dark:bg-orange-500/10 px-3.5 py-2.5 text-xs font-bold text-orange-700 dark:text-orange-300 flex items-center justify-between">
                <span>Estimated Calories Burn</span>
                <span className="tabular-nums">~{estCaloriesAuto} kcal</span>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm shadow-glow disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save to Schedule'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
