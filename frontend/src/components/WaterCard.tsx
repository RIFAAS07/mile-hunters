import { useState } from 'react';
import { Bell, Droplets, Minus, ThermometerSun } from 'lucide-react';
import { calculateTempWaterPlan, fetchLocalTemperatureC } from '../utils/fitnessEngine';
import { scheduleWaterReminders, sendTestWaterAlert } from '../utils/waterAlerts';

interface WaterCardProps {
  weightKg: number;
  walkMinsToday: number;
  runMinsToday: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const WATER_TODAY_KEY = 'mile_hunters_water_ml_';
const WATER_PREFS_KEY = 'mile_hunters_water_prefs_v1';

function todayKey(): string {
  const d = new Date();
  return `${WATER_TODAY_KEY}${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function WaterCard({ weightKg, walkMinsToday, runMinsToday, onNotify }: WaterCardProps) {
  const [consumedMl, setConsumedMl] = useState<number>(() => Number(localStorage.getItem(todayKey()) || 0));
  const [tempC, setTempC] = useState<number>(() => {
    try {
      return Number(JSON.parse(localStorage.getItem(WATER_PREFS_KEY) || '{}').tempC ?? 31);
    } catch {
      return 31;
    }
  });
  const [bodyHigh, setBodyHigh] = useState<boolean>(() => {
    try {
      return Boolean(JSON.parse(localStorage.getItem(WATER_PREFS_KEY) || '{}').bodyHigh ?? false);
    } catch {
      return false;
    }
  });
  const [alertsOn, setAlertsOn] = useState<boolean>(() => {
    try {
      return Boolean(JSON.parse(localStorage.getItem(WATER_PREFS_KEY) || '{}').alertsOn ?? false);
    } catch {
      return false;
    }
  });
  const [intervalMins, setIntervalMins] = useState<number>(() => {
    try {
      return Number(JSON.parse(localStorage.getItem(WATER_PREFS_KEY) || '{}').intervalMins ?? 60);
    } catch {
      return 60;
    }
  });
  const [checkingWeather, setCheckingWeather] = useState(false);

  const persistPrefs = (patch: Partial<{ tempC: number; bodyHigh: boolean; alertsOn: boolean; intervalMins: number }>) => {
    const next = { tempC, bodyHigh, alertsOn, intervalMins, ...patch };
    localStorage.setItem(WATER_PREFS_KEY, JSON.stringify(next));
  };

  const addWater = (delta: number) => {
    const next = Math.max(0, consumedMl + delta);
    setConsumedMl(next);
    localStorage.setItem(todayKey(), String(next));
    if (delta > 0) onNotify('success', `+${delta} ml water logged! 💧`);
  };

  const plan = calculateTempWaterPlan({
    weightKg,
    walkMinsToday,
    runMinsToday,
    ambientTempC: tempC,
    bodyFeverHigh: bodyHigh,
  });

  const pct = Math.min(100, Math.round((consumedMl / plan.totalGoalMl) * 100));
  const goalLiters = (plan.totalGoalMl / 1000).toFixed(2);

  const handleAutoWeather = () => {
    if (!('geolocation' in navigator)) {
      onNotify('error', 'Location not available.');
      return;
    }
    setCheckingWeather(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const fetched = await fetchLocalTemperatureC(pos.coords.latitude, pos.coords.longitude);
        setCheckingWeather(false);
        if (fetched !== null) {
          setTempC(fetched);
          persistPrefs({ tempC: fetched });
          onNotify('success', `Weather updated: ${fetched}°C! Water goal adjusted.`);
        } else {
          onNotify('info', 'Offline — adjust temperature slider manually.');
        }
      },
      () => {
        setCheckingWeather(false);
        onNotify('info', 'Enable GPS to auto-detect live temperature.');
      },
      { timeout: 10000 }
    );
  };

  const handleToggleAlerts = async () => {
    const next = !alertsOn;
    setAlertsOn(next);
    persistPrefs({ alertsOn: next });
    const ok = await scheduleWaterReminders({
      enabled: next,
      intervalMins,
      message: plan.reminderMessage,
      totalGoalLiters: goalLiters,
    });
    if (next) {
      onNotify(
        ok ? 'success' : 'info',
        ok
          ? `Water reminder messages scheduled every ${intervalMins} mins!`
          : 'Reminder saved! Install APK to receive Android notification alerts.'
      );
    } else {
      onNotify('info', 'Water reminder alerts turned off.');
    }
  };

  return (
    <section className="card-surface p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Droplets className="w-4 h-4 text-sky-500" />
            Smart Temperature Water Goal
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {plan.tempLabel} • {(consumedMl / 1000).toFixed(2)} / {goalLiters} L ({plan.glassCount} glasses)
          </p>
        </div>
        <button
          onClick={handleAutoWeather}
          disabled={checkingWeather}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold shrink-0"
        >
          <ThermometerSun className="w-3.5 h-3.5" />
          {checkingWeather ? '...' : `${tempC}°C Auto`}
        </button>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-500 to-blue-600 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Quick Drink Buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button onClick={() => addWater(250)} className="py-2.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 text-xs font-bold active:scale-95 transition">
          +250 ml
        </button>
        <button onClick={() => addWater(500)} className="py-2.5 rounded-xl bg-sky-500 text-white text-xs font-bold active:scale-95 transition">
          +500 ml
        </button>
        <button onClick={() => addWater(-250)} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition">
          <Minus className="w-3.5 h-3.5" /> 250
        </button>
      </div>

      {/* Temp & Body Heat Controls */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="text-slate-600 dark:text-slate-300">Outdoor Temp: <strong>{tempC}°C</strong></span>
          <span className="text-sky-600 dark:text-sky-400">Bonus: +{plan.tempBonusMl + plan.bodyFeverBonusMl + plan.activityBonusMl} ml</span>
        </div>
        <input
          type="range"
          min="18"
          max="44"
          value={tempC}
          onChange={(e) => {
            const v = Number(e.target.value);
            setTempC(v);
            persistPrefs({ tempC: v });
          }}
          className="w-full accent-sky-500"
        />
        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={bodyHigh}
            onChange={(e) => {
              setBodyHigh(e.target.checked);
              persistPrefs({ bodyHigh: e.target.checked });
            }}
            className="accent-sky-500 rounded"
          />
          Body feels hot / feverish (+500 ml extra water)
        </label>
      </div>

      {/* Water Reminder Message Alerts */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Bell className={`w-4 h-4 ${alertsOn ? 'text-sky-500' : 'text-slate-400'}`} />
          <select
            value={intervalMins}
            onChange={(e) => {
              const m = Number(e.target.value);
              setIntervalMins(m);
              persistPrefs({ intervalMins: m });
            }}
            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold"
          >
            <option value={45}>Every 45m</option>
            <option value={60}>Every 1h</option>
            <option value={90}>Every 1.5h</option>
            <option value={120}>Every 2h</option>
          </select>
        </div>

        <div className="flex gap-1.5">
          <button
            onClick={() =>
              sendTestWaterAlert(plan.reminderMessage, goalLiters).then((ok) =>
                onNotify(ok ? 'success' : 'info', ok ? 'Test water message sent!' : plan.reminderMessage)
              )
            }
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold"
          >
            Test Alert
          </button>
          <button
            onClick={handleToggleAlerts}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold ${
              alertsOn ? 'bg-sky-500 text-white' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
            }`}
          >
            {alertsOn ? 'Alerts ON' : 'Enable Alerts'}
          </button>
        </div>
      </div>
    </section>
  );
}
