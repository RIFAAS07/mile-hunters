import { useEffect, useRef, useState } from 'react';
import {
  CloudSun,
  ExternalLink,
  Flame,
  Footprints,
  Gauge,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Save,
  Square,
} from 'lucide-react';
import type { WorkoutInput, WorkoutType } from '../types';
import {
  analyzeCalories,
  distanceFromSteps,
  haversineKm,
  reverseGeocodePlace,
  stepsFromDistance,
  type RoutePoint,
} from '../utils/fitnessEngine';
import {
  estimatePace,
  formatPace,
  formatTimerClock,
  moodMeta,
  todayIso,
} from '../utils/format';

interface LiveTimerProps {
  type: WorkoutType;
  status: 'idle' | 'running' | 'paused';
  elapsedSeconds: number;
  sessionStartedIso: string | null;
  weightKg: number;
  heightCm: number;
  dailyStepTarget: number;
  stepsTodayBase: number;
  onChangeType: (type: WorkoutType) => void;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onSaveSession: (input: WorkoutInput) => Promise<void>;
}

/** Mini SVG route path preview drawn from real GPS points */
function RoutePolyline({ points }: { points: RoutePoint[] }) {
  if (points.length < 2) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = Math.max(0.0002, maxLat - minLat);
  const lngSpan = Math.max(0.0002, maxLng - minLng);

  const coords = points
    .map((p) => {
      const x = 14 + ((p.lng - minLng) / lngSpan) * 232;
      const y = 76 - ((p.lat - minLat) / latSpan) * 62;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const first = coords.split(' ')[0].split(',');
  const last = coords.split(' ').slice(-1)[0].split(',');

  return (
    <svg viewBox="0 0 260 90" className="w-full h-24 rounded-xl bg-slate-900/90 border border-slate-700/60">
      <polyline fill="none" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" points={coords} />
      <circle cx={first[0]} cy={first[1]} r="5" fill="#10B981" />
      <circle cx={last[0]} cy={last[1]} r="5" fill="#F97316" />
    </svg>
  );
}

export function LiveTimer({
  type,
  status,
  elapsedSeconds,
  sessionStartedIso,
  weightKg,
  heightCm,
  dailyStepTarget,
  stepsTodayBase,
  onChangeType,
  onStart,
  onPause,
  onReset,
  onSaveSession,
}: LiveTimerProps) {
  const [autoMode, setAutoMode] = useState(true);
  const [steps, setSteps] = useState(0);
  const [cadence, setCadence] = useState(0); // steps/min
  const stepTimestampsRef = useRef<number[]>([]);
  const lastPeakRef = useRef<number>(0);

  // Live GPS & Location Place Tracking
  const [gpsEnabled, setGpsEnabled] = useState(true);
  const [gpsKm, setGpsKm] = useState(0);
  const [gpsPos, setGpsPos] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [startPlace, setStartPlace] = useState('');
  const [currentPlace, setCurrentPlace] = useState('');
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([]);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const lastCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const lastGeocodeRef = useRef<number>(0);
  const watchIdRef = useRef<number | null>(null);

  const [showSaveForm, setShowSaveForm] = useState(false);
  const [distanceKm, setDistanceKm] = useState('');
  const [energyMood, setEnergyMood] = useState(4);
  const [routeNotes, setRouteNotes] = useState('');
  const [weatherNotes, setWeatherNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Real Hardware Step Counter using Phone Accelerometer (`devicemotion`)
  useEffect(() => {
    if (status !== 'running') return;
    const onMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const magnitude = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      const now = Date.now();
      // Peak threshold tuned for walking (11.8+) and running (13.5+) with 280ms debounce
      if (magnitude > 12.2 && now - lastPeakRef.current > 280) {
        lastPeakRef.current = now;
        setSteps((prev) => prev + 1);
        const recent = [...stepTimestampsRef.current, now].filter((t) => now - t < 15000);
        stepTimestampsRef.current = recent;
        if (recent.length >= 3) {
          const spanMins = Math.max(0.05, (now - recent[0]) / 60000);
          const spm = Math.round((recent.length - 1) / spanMins);
          setCadence(spm);
          if (autoMode) {
            if (spm >= 132 && type !== 'run') onChangeType('run');
            else if (spm < 118 && spm > 40 && type !== 'walk') onChangeType('walk');
          }
        }
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [status, autoMode, type, onChangeType]);

  // Live GPS Tracking + Reverse Geocoded Place Name
  useEffect(() => {
    if (!gpsEnabled || !('geolocation' in navigator)) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    setGpsError(null);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        setGpsPos({ lat, lng, acc: Math.round(accuracy) });

        const now = Date.now();
        if (now - lastGeocodeRef.current > 25000) {
          lastGeocodeRef.current = now;
          reverseGeocodePlace(lat, lng).then((place) => {
            setCurrentPlace(place);
            setStartPlace((prev) => prev || place);
          });
        }

        if (status === 'running' && accuracy <= 60) {
          if (lastCoordsRef.current) {
            const step = haversineKm(lastCoordsRef.current.lat, lastCoordsRef.current.lng, lat, lng);
            if (step > 0.005 && step < 0.5) {
              setGpsKm((prev) => Math.round((prev + step) * 1000) / 1000);
              setRoutePoints((prev) => [...prev.slice(-120), { lat, lng, ts: now }]);
            }
          } else {
            setRoutePoints([{ lat, lng, ts: now }]);
          }
          lastCoordsRef.current = { lat, lng };
        }
      },
      (err) => {
        setGpsError(err.message || 'Please turn ON Location / GPS permission on your phone.');
        setGpsEnabled(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [gpsEnabled, status]);

  const isRun = type === 'run';
  const durationMins = Math.max(0.1, elapsedSeconds / 60);
  const stepDistKm = distanceFromSteps(steps, heightCm, isRun);
  const bestLiveKm = Number(distanceKm) || Math.max(gpsKm, stepDistKm);
  const displaySteps =
    steps > 0 ? steps : bestLiveKm > 0 ? stepsFromDistance(bestLiveKm, heightCm, isRun) : 0;

  const livePace = bestLiveKm > 0 ? estimatePace(durationMins, bestLiveKm) : 0;
  const liveCalories = analyzeCalories({
    weightKg,
    distanceKm: bestLiveKm,
    durationMins,
    steps: displaySteps,
    isRunning: isRun,
  });

  const totalStepsToday = stepsTodayBase + displaySteps;
  const stepGoalPct = Math.min(100, Math.round((totalStepsToday / Math.max(1000, dailyStepTarget)) * 100));

  const handleStopAndSave = () => {
    if (status === 'running') onPause();
    if (!distanceKm && bestLiveKm > 0.01) {
      setDistanceKm(bestLiveKm.toFixed(2));
    }
    if (!routeNotes) {
      const label =
        startPlace && currentPlace && startPlace !== currentPlace
          ? `${startPlace} → ${currentPlace}`
          : currentPlace || (gpsPos ? `GPS ${gpsPos.lat.toFixed(4)}, ${gpsPos.lng.toFixed(4)}` : '');
      if (label) setRouteNotes(label);
    }
    setError(null);
    setShowSaveForm(true);
  };

  const handleFullReset = () => {
    setShowSaveForm(false);
    setSteps(0);
    setCadence(0);
    setGpsKm(0);
    setRoutePoints([]);
    setStartPlace('');
    lastCoordsRef.current = null;
    stepTimestampsRef.current = [];
    onReset();
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(0.5, Math.round((elapsedSeconds / 60) * 100) / 100);
    const dist = Math.max(0.01, Number(distanceKm) || bestLiveKm || 0);
    if (dist <= 0) {
      setError('Enter distance in km to save accurately.');
      return;
    }

    const finalSteps = steps > 0 ? steps : stepsFromDistance(dist, heightCm, isRun);
    const finalCalories = analyzeCalories({
      weightKg,
      distanceKm: dist,
      durationMins: mins,
      steps: finalSteps,
      isRunning: isRun,
    });

    setSaving(true);
    setError(null);
    try {
      await onSaveSession({
        type,
        date: todayIso(),
        started_at: sessionStartedIso ?? new Date().toISOString(),
        duration_mins: mins,
        distance_km: Math.round(dist * 100) / 100,
        calories: finalCalories,
        avg_pace: estimatePace(mins, dist),
        energy_mood: energyMood,
        route_notes: `${routeNotes.trim()}${finalSteps ? ` • ${finalSteps.toLocaleString()} steps` : ''}`.trim(),
        weather_notes: weatherNotes.trim(),
      });
      handleFullReset();
      setDistanceKm('');
      setRouteNotes('');
      setWeatherNotes('');
      setEnergyMood(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save session.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* Walk / Run Switcher + Auto Detect */}
      <div className="card-surface p-2 space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          {(['walk', 'run'] as WorkoutType[]).map((t) => {
            const active = type === t;
            const runMode = t === 'run';
            return (
              <button
                key={t}
                onClick={() => onChangeType(t)}
                className={`py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                  active
                    ? runMode
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-glow'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-glow-emerald'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{runMode ? '🏃' : '🚶'}</span>
                <span>{runMode ? 'Running' : 'Walking'}</span>
              </button>
            );
          })}
        </div>
        <label className="flex items-center justify-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer">
          <input
            type="checkbox"
            checked={autoMode}
            onChange={(e) => setAutoMode(e.target.checked)}
            className="accent-orange-500 rounded"
          />
          Auto-switch Walk ↔ Run by step speed ({cadence > 0 ? `${cadence} spm` : 'sensor ready'})
        </label>
      </div>

      {/* Main Live Step & Timer Dial */}
      <section className="card-surface p-6 flex flex-col items-center justify-center text-center relative overflow-hidden">
        <div
          className={`relative w-60 h-60 rounded-full flex flex-col items-center justify-center border-[6px] transition-colors ${
            isRun
              ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/5'
              : 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-500/5'
          }`}
        >
          {status === 'running' && (
            <span
              className={`absolute inset-0 rounded-full border-4 animate-pulse-ring pointer-events-none ${
                isRun ? 'border-orange-500' : 'border-emerald-500'
              }`}
            />
          )}

          <div className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Footprints className={`w-3.5 h-3.5 ${isRun ? 'text-orange-500' : 'text-emerald-500'}`} />
            {isRun ? 'Run Steps' : 'Walk Steps'}
          </div>

          <div className="text-4xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {displaySteps.toLocaleString()}
          </div>

          <div className="text-xl font-bold tabular-nums text-orange-600 dark:text-amber-400 mt-1">
            {formatTimerClock(elapsedSeconds)}
          </div>

          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
            Daily Goal: {totalStepsToday.toLocaleString()} / {dailyStepTarget.toLocaleString()} ({stepGoalPct}%)
          </div>
        </div>

        {/* Live Metrics Strip */}
        <div className="w-full grid grid-cols-3 gap-2 mt-5">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 text-center">
            <div className="text-[10px] font-semibold uppercase text-slate-400">Distance</div>
            <div className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
              {bestLiveKm.toFixed(2)} km
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 text-center">
            <div className="text-[10px] font-semibold uppercase text-slate-400 flex items-center justify-center gap-0.5">
              <Flame className="w-3 h-3 text-orange-500" /> Burn
            </div>
            <div className="text-sm font-extrabold tabular-nums text-orange-600 dark:text-orange-400">
              {elapsedSeconds > 3 || displaySteps > 0 ? `${liveCalories}` : '0'} kcal
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 text-center">
            <div className="text-[10px] font-semibold uppercase text-slate-400 flex items-center justify-center gap-0.5">
              <Gauge className="w-3 h-3 text-emerald-500" /> Pace
            </div>
            <div className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
              {livePace > 0 ? `${formatPace(livePace)}` : '--:--'}
            </div>
          </div>
        </div>

        {/* One-tap Controls */}
        <div className="flex items-center justify-center gap-4 mt-6">
          {elapsedSeconds > 0 && (
            <button
              onClick={handleFullReset}
              aria-label="Reset"
              className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center active:scale-95 transition"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          )}
          {status === 'running' ? (
            <button
              onClick={onPause}
              aria-label="Pause"
              className="w-20 h-20 rounded-3xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg active:scale-95 transition"
            >
              <Pause className="w-9 h-9 fill-current" />
            </button>
          ) : (
            <button
              onClick={onStart}
              aria-label="Start"
              className={`w-20 h-20 rounded-3xl text-white flex items-center justify-center active:scale-95 transition ${
                isRun
                  ? 'bg-gradient-to-br from-orange-500 to-amber-500 shadow-glow'
                  : 'bg-gradient-to-br from-emerald-500 to-teal-500 shadow-glow-emerald'
              }`}
            >
              <Play className="w-9 h-9 fill-current ml-1" />
            </button>
          )}
          {elapsedSeconds > 0 && (
            <button
              onClick={handleStopAndSave}
              aria-label="Stop and save"
              className="w-14 h-14 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-md active:scale-95 transition"
            >
              <Square className="w-5 h-5 fill-current" />
            </button>
          )}
        </div>
      </section>

      {/* Live GPS Location & Route Card */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${gpsEnabled ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
              <Navigation className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Live GPS Location &amp; Route
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {gpsEnabled
                  ? currentPlace || (gpsPos ? `${gpsPos.lat.toFixed(4)}, ${gpsPos.lng.toFixed(4)} (±${gpsPos.acc}m)` : 'Finding your location…')
                  : 'GPS paused'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!gpsEnabled) lastCoordsRef.current = null;
              setGpsEnabled((p) => !p);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 ${gpsEnabled ? 'bg-emerald-500 text-white' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'}`}
          >
            {gpsEnabled ? 'GPS ON' : 'GPS OFF'}
          </button>
        </div>

        {gpsError && (
          <div className="text-[11px] text-rose-600 bg-rose-50 dark:bg-rose-500/10 dark:text-rose-300 px-3 py-2 rounded-xl">
            {gpsError}
          </div>
        )}

        {routePoints.length >= 2 && <RoutePolyline points={routePoints} />}

        {gpsPos && (
          <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="truncate text-slate-500 dark:text-slate-400">
              {startPlace ? `From: ${startPlace}` : `GPS km: ${gpsKm.toFixed(2)}`}
            </span>
            <a
              href={`https://www.google.com/maps?q=${gpsPos.lat},${gpsPos.lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 shrink-0"
            >
              View Map <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </section>

      {/* Post-Session Save Drawer */}
      {showSaveForm && (
        <form onSubmit={handleConfirmSave} className="card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Save {isRun ? 'Morning Run' : 'Morning Walk'}
            </h3>
            <span className="text-xs font-bold text-orange-600 dark:text-amber-400 tabular-nums">
              {displaySteps.toLocaleString()} steps • ~{liveCalories} kcal
            </span>
          </div>

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 rounded-xl">{error}</div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Distance Covered (km) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.05"
              required
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              placeholder={bestLiveKm > 0 ? bestLiveKm.toFixed(2) : 'e.g. 3.5'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums"
            />
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((rating) => {
              const m = moodMeta(rating);
              return (
                <button
                  key={rating}
                  type="button"
                  onClick={() => setEnergyMood(rating)}
                  className={`py-2 rounded-xl border text-center ${energyMood === rating ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  <div className="text-lg">{m.emoji}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <MapPin className="w-3 h-3" /> Route / Place Name
              </label>
              <input type="text" value={routeNotes} onChange={(e) => setRouteNotes(e.target.value)} placeholder="Auto-filled from GPS..." className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <CloudSun className="w-3 h-3" /> Weather
              </label>
              <input type="text" value={weatherNotes} onChange={(e) => setWeatherNotes(e.target.value)} placeholder="Warm / Cool..." className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm" />
            </div>
          </div>

          <div className="flex gap-2.5">
            <button type="button" onClick={() => setShowSaveForm(false)} className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm shadow-glow">
              <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
