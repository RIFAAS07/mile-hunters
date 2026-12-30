import { useEffect, useState } from 'react';
import { CloudSun, MapPin, Trash2, X } from 'lucide-react';
import type { Workout, WorkoutInput, WorkoutType } from '../types';
import { estimateCalories, estimatePace, formatPace, moodMeta, todayIso } from '../utils/format';

interface WorkoutFormModalProps {
  open: boolean;
  initialWorkout: Workout | null;
  weightKg: number;
  onClose: () => void;
  onSubmit: (data: WorkoutInput, existingId?: number) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export function WorkoutFormModal({
  open,
  initialWorkout,
  weightKg,
  onClose,
  onSubmit,
  onDelete,
}: WorkoutFormModalProps) {
  const [type, setType] = useState<WorkoutType>('walk');
  const [date, setDate] = useState(todayIso());
  const [durationMins, setDurationMins] = useState('35');
  const [distanceKm, setDistanceKm] = useState('3.5');
  const [calories, setCalories] = useState('');
  const [paceOverride, setPaceOverride] = useState('');
  const [mood, setMood] = useState(4);
  const [routeNotes, setRouteNotes] = useState('');
  const [weatherNotes, setWeatherNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialWorkout) {
      setType(initialWorkout.type);
      setDate(initialWorkout.date);
      setDurationMins(String(initialWorkout.duration_mins));
      setDistanceKm(String(initialWorkout.distance_km));
      setCalories(String(initialWorkout.calories));
      setPaceOverride(initialWorkout.avg_pace > 0 ? String(initialWorkout.avg_pace) : '');
      setMood(initialWorkout.energy_mood);
      setRouteNotes(initialWorkout.route_notes ?? '');
      setWeatherNotes(initialWorkout.weather_notes ?? '');
    } else {
      setType('walk');
      setDate(todayIso());
      setDurationMins('35');
      setDistanceKm('3.5');
      setCalories('');
      setPaceOverride('');
      setMood(4);
      setRouteNotes('');
      setWeatherNotes('');
    }
  }, [open, initialWorkout]);

  if (!open) return null;

  const numDur = Number(durationMins) || 0;
  const numDist = Number(distanceKm) || 0;
  const autoPace = estimatePace(numDur, numDist);
  const autoCalories = estimateCalories(type, numDist, numDur, weightKg);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numDur <= 0) {
      setError('Duration must be greater than 0 minutes.');
      return;
    }
    if (numDist < 0) {
      setError('Distance cannot be negative.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(
        {
          type,
          date,
          duration_mins: numDur,
          distance_km: numDist,
          calories: calories ? Number(calories) : autoCalories,
          avg_pace: paceOverride ? Number(paceOverride) : autoPace,
          energy_mood: mood,
          route_notes: routeNotes.trim(),
          weather_notes: weatherNotes.trim(),
        },
        initialWorkout?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save workout.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!initialWorkout || !onDelete) return;
    setSubmitting(true);
    try {
      await onDelete(initialWorkout.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete session.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#131C31] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-md px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between z-10">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {initialWorkout ? 'Edit Session' : 'Log Morning Session'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-500/10 dark:text-rose-300 border border-rose-200 dark:border-rose-500/20 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          {/* Type Selector */}
          <div className="grid grid-cols-2 gap-2">
            {(['walk', 'run'] as WorkoutType[]).map((t) => {
              const active = type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`py-2.5 rounded-xl font-bold text-sm border transition flex items-center justify-center gap-2 ${
                    active
                      ? t === 'run'
                        ? 'bg-orange-500 border-orange-500 text-white shadow-glow'
                        : 'bg-emerald-500 border-emerald-500 text-white shadow-glow-emerald'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span>{t === 'run' ? '🏃' : '🚶'}</span>
                  <span>{t === 'run' ? 'Running' : 'Morning Walk'}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Duration (minutes)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                required
                value={durationMins}
                onChange={(e) => setDurationMins(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Distance (km)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Calories Burned (auto: {autoCalories})
              </label>
              <input
                type="number"
                min="0"
                placeholder={`${autoCalories} kcal`}
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Average Pace in min/km (auto: {formatPace(autoPace)}/km)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder={autoPace > 0 ? autoPace.toFixed(2) : 'e.g. 6.25'}
              value={paceOverride}
              onChange={(e) => setPaceOverride(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {/* Mood Rating */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Energy &amp; Mood Rating
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((r) => {
                const m = moodMeta(r);
                const selected = mood === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setMood(r)}
                    className={`py-2 rounded-xl border text-center transition ${
                      selected
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="text-lg">{m.emoji}</div>
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {m.label.split(' ')[0]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Route & Weather Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <MapPin className="w-3 h-3" /> Route Notes
              </label>
              <input
                type="text"
                value={routeNotes}
                onChange={(e) => setRouteNotes(e.target.value)}
                placeholder="Lake trail, stadium..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <CloudSun className="w-3 h-3" /> Weather Notes
              </label>
              <input
                type="text"
                value={weatherNotes}
                onChange={(e) => setWeatherNotes(e.target.value)}
                placeholder="Cool 21°C, sunrise..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5 pt-2 safe-bottom">
            {initialWorkout && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25 transition"
                aria-label="Delete session"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-[1.6] py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm shadow-glow hover:brightness-105 disabled:opacity-60 transition"
            >
              {submitting ? 'Saving…' : initialWorkout ? 'Update Session' : 'Save Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
