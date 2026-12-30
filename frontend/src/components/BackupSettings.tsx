import { useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  RefreshCw,
  Target,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../api/client';
import type { DailyGoals, UserProfile } from '../types';

interface BackupSettingsProps {
  goals: DailyGoals;
  user: UserProfile;
  onRefreshAll: () => Promise<void>;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function BackupSettings({
  goals,
  user,
  onRefreshAll,
  onLogout,
  onNotify,
}: BackupSettingsProps) {
  const [name, setName] = useState(user.name);
  const [weightKg, setWeightKg] = useState(String(user.weight_kg));
  const [heightCm, setHeightCm] = useState(String(user.height_cm ?? 170));
  const [targetWeightKg, setTargetWeightKg] = useState(String(user.target_weight_kg ?? 65));
  const [weeklyKm, setWeeklyKm] = useState(String(goals.weekly_distance_km));
  const [monthlyKm, setMonthlyKm] = useState(String(goals.monthly_distance_km));
  const [monthlyCals, setMonthlyCals] = useState(String(goals.monthly_calories));
  const [dailyKm, setDailyKm] = useState(String(goals.daily_distance_km));
  const [savingGoals, setSavingGoals] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoals(true);
    try {
      await api.updateGoals({
        name: name.trim() || user.name,
        weight_kg: Number(weightKg) || 70,
        height_cm: Number(heightCm) || 170,
        target_weight_kg: Number(targetWeightKg) || 65,
        daily_distance_km: Number(dailyKm) || 4,
        weekly_distance_km: Number(weeklyKm) || 25,
        monthly_distance_km: Number(monthlyKm) || 100,
        monthly_calories: Math.round(Number(monthlyCals) || 8000),
      });
      await onRefreshAll();
      onNotify('success', 'Profile & goals saved!');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save goals.');
    } finally {
      setSavingGoals(false);
    }
  };

  const handleResetDemo = async (action: 'seed' | 'clear') => {
    setBusy(true);
    try {
      const res = await api.resetDemo(action);
      await onRefreshAll();
      onNotify('info', action === 'clear' ? 'All sessions cleared.' : `Loaded ${res.count} sample sessions.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Account Card */}
      <section className="card-surface p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {user.name} {user.username ? `(@${user.username})` : ''}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Mile Hunters Personal Profile
            </div>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-xs font-bold shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" /> Switch / Logout
        </button>
      </section>

      {/* Goals Editor */}
      <form onSubmit={handleSaveGoals} className="card-surface p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Target className="w-4 h-4 text-orange-500" />
          Profile &amp; Running Goals
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Display Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Weight (kg)</label>
            <input type="number" step="0.5" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Height (cm)</label>
            <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Target Weight (kg)</label>
            <input type="number" step="0.5" value={targetWeightKg} onChange={(e) => setTargetWeightKg(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Daily Distance Goal (km)</label>
            <input type="number" step="0.5" value={dailyKm} onChange={(e) => setDailyKm(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Weekly Distance Goal (km)</label>
            <input type="number" step="1" value={weeklyKm} onChange={(e) => setWeeklyKm(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Monthly Distance Goal (km)</label>
            <input type="number" step="5" value={monthlyKm} onChange={(e) => setMonthlyKm(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Monthly Calorie Goal (kcal)</label>
            <input type="number" step="250" value={monthlyCals} onChange={(e) => setMonthlyCals(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm tabular-nums" />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingGoals}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold shadow-glow disabled:opacity-60"
        >
          <CheckCircle2 className="w-4 h-4" />
          {savingGoals ? 'Saving…' : 'Save Goals'}
        </button>
      </form>

      {/* Quick Session Reset */}
      <section className="card-surface p-4 flex flex-wrap gap-2">
        <button
          onClick={() => handleResetDemo('seed')}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Load Sample Data
        </button>
        <button
          onClick={() => handleResetDemo('clear')}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-xs font-semibold text-rose-600 dark:text-rose-400"
        >
          <Trash2 className="w-3.5 h-3.5" /> Clear All Sessions
        </button>
      </section>
    </div>
  );
}
