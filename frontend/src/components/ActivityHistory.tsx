import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Edit3,
  List,
  MapPin,
  Search,
  Trash2,
} from 'lucide-react';
import type { Workout } from '../types';
import {
  formatDisplayDate,
  formatDuration,
  formatMonthTitle,
  formatPace,
  moodMeta,
  todayIso,
} from '../utils/format';
import { EmptyState } from './EmptyState';

interface ActivityHistoryProps {
  workouts: Workout[];
  loading: boolean;
  filterType: 'all' | 'walk' | 'run';
  searchQuery: string;
  onFilterTypeChange: (type: 'all' | 'walk' | 'run') => void;
  onSearchChange: (q: string) => void;
  onEditWorkout: (workout: Workout) => void;
  onDeleteWorkout: (id: number) => Promise<void>;
  onAddNew: () => void;
}

export function ActivityHistory({
  workouts,
  loading,
  filterType,
  searchQuery,
  onFilterTypeChange,
  onSearchChange,
  onEditWorkout,
  onDeleteWorkout,
  onAddNew,
}: ActivityHistoryProps) {
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [monthKey, setMonthKey] = useState(() => todayIso().slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const shiftMonth = (delta: number) => {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonthKey(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setSelectedDay(null);
  };

  // Calendar grid for active month
  const calendarCells = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday first
    const daysInMonth = new Date(y, m, 0).getDate();

    const byDate = new Map<string, Workout[]>();
    for (const w of workouts) {
      if (!w.date.startsWith(monthKey)) continue;
      const list = byDate.get(w.date) ?? [];
      list.push(w);
      byDate.set(w.date, list);
    }

    const cells: Array<{ iso: string | null; day: number | null; items: Workout[] }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ iso: null, day: null, items: [] });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
      cells.push({ iso, day, items: byDate.get(iso) ?? [] });
    }
    return cells;
  }, [workouts, monthKey]);

  const visibleList = useMemo(() => {
    if (viewMode === 'calendar' && selectedDay) {
      return workouts.filter((w) => w.date === selectedDay);
    }
    if (viewMode === 'calendar') {
      return workouts.filter((w) => w.date.startsWith(monthKey));
    }
    return workouts;
  }, [workouts, viewMode, selectedDay, monthKey]);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await onDeleteWorkout(id);
    } finally {
      setDeletingId(null);
    }
  };

  const totals = useMemo(() => {
    const km = visibleList.reduce((s, w) => s + w.distance_km, 0);
    const cals = visibleList.reduce((s, w) => s + w.calories, 0);
    return { km: Math.round(km * 100) / 100, cals, count: visibleList.length };
  }, [visibleList]);

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Activity History</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {totals.count} sessions • {totals.km.toFixed(1)} km • {totals.cals.toLocaleString()} kcal
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Calendar
            </button>
          </div>
        </div>

        {/* Search + Walk/Run Filters */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search route, weather, or date…"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'walk' as const, label: '🚶 Walk' },
              { id: 'run' as const, label: '🏃 Run' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => onFilterTypeChange(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filterType === f.id
                    ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Calendar Grid View */}
      {viewMode === 'calendar' && (
        <section className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <button
              onClick={() => shiftMonth(-1)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {formatMonthTitle(monthKey)}
            </div>
            <button
              onClick={() => shiftMonth(1)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, i) => {
              if (!cell.iso || !cell.day) {
                return <div key={`empty-${i}`} className="h-12" />;
              }
              const hasWalk = cell.items.some((w) => w.type === 'walk');
              const hasRun = cell.items.some((w) => w.type === 'run');
              const isSelected = selectedDay === cell.iso;
              const isToday = cell.iso === todayIso();
              const dayKm = cell.items.reduce((s, w) => s + w.distance_km, 0);

              return (
                <button
                  key={cell.iso}
                  onClick={() => setSelectedDay(isSelected ? null : cell.iso)}
                  className={`h-14 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition ${
                    isSelected
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15'
                      : isToday
                        ? 'border-emerald-400/70 bg-emerald-50/40 dark:bg-emerald-500/10'
                        : cell.items.length > 0
                          ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70'
                          : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      cell.items.length > 0
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {cell.items.length > 0 && (
                    <>
                      <div className="flex items-center gap-1">
                        {hasWalk && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                        {hasRun && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                      </div>
                      <span className="text-[9px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                        {dayKm.toFixed(1)}k
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Walk
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-orange-500" /> Run
              </span>
            </span>
            {selectedDay && (
              <button
                onClick={() => setSelectedDay(null)}
                className="font-semibold text-orange-600 dark:text-orange-400"
              >
                Show full month
              </button>
            )}
          </div>
        </section>
      )}

      {/* Sessions Feed */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="card-surface p-4 h-24 animate-pulse bg-slate-200/60 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : visibleList.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-6 h-6" />}
          title="No matching sessions"
          description={
            searchQuery || filterType !== 'all'
              ? 'Try clearing your search or switching back to All activities.'
              : 'Log your first morning walk or run to build your SQLite activity timeline.'
          }
          action={
            <button
              onClick={onAddNew}
              className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold shadow-glow"
            >
              Add Session
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {visibleList.map((w) => {
            const isRun = w.type === 'run';
            const mood = moodMeta(w.energy_mood);
            return (
              <article
                key={w.id}
                className="card-surface p-4 flex flex-col gap-2.5 hover:border-orange-300 dark:hover:border-orange-500/40 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center text-lg shrink-0 ${
                        isRun
                          ? 'bg-orange-100 dark:bg-orange-500/15'
                          : 'bg-emerald-100 dark:bg-emerald-500/15'
                      }`}
                    >
                      {isRun ? '🏃' : '🚶'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {isRun ? 'Morning Run' : 'Morning Walk'}
                        </h3>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            isRun
                              ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          }`}
                        >
                          {formatDisplayDate(w.date)}
                        </span>
                        <span className="text-sm" title={mood.label}>
                          {mood.emoji}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {w.distance_km.toFixed(2)} km
                        </span>
                        <span>{formatDuration(w.duration_mins)}</span>
                        <span>{formatPace(w.avg_pace)} /km</span>
                        <span>{w.calories} kcal</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onEditWorkout(w)}
                      aria-label="Edit session"
                      className="p-2 rounded-xl text-slate-400 hover:text-orange-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(w.id)}
                      disabled={deletingId === w.id}
                      aria-label="Delete session"
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {(w.route_notes || w.weather_notes) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    {w.route_notes && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                        {w.route_notes}
                      </span>
                    )}
                    {w.weather_notes && (
                      <span className="inline-flex items-center gap-1">
                        <CloudSun className="w-3 h-3 text-amber-500 shrink-0" />
                        {w.weather_notes}
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
