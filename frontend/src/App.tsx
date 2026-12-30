import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getDataMode } from './api/client';
import { ActivityHistory } from './components/ActivityHistory';
import { AlarmRingingModal } from './components/AlarmRingingModal';
import { AlarmsView, alarmAudioKey, saveAudioClip } from './components/AlarmsView';
import { AuthScreen } from './components/AuthScreen';
import { BackupSettings } from './components/BackupSettings';
import { Dashboard } from './components/Dashboard';
import { Layout } from './components/Layout';
import { LiveTimer } from './components/LiveTimer';
import { MusicView } from './components/MusicView';
import { PredictionsView } from './components/PredictionsView';
import { ToastContainer, type ToastMessage } from './components/Toast';
import { WorkoutFormModal } from './components/WorkoutFormModal';
import { useTheme } from './hooks/useTheme';
import { useTimer } from './hooks/useTimer';
import type {
  Alarm,
  AlarmInput,
  DashboardSummary,
  MusicTrack,
  NavTab,
  PredictionReport,
  Workout,
  WorkoutInput,
  WorkoutType,
} from './types';
import {
  getActiveOfflineAccount,
  setActiveUserId,
  type StoredAccount,
} from './utils/accountStore';
import { buildBodyPrescription, stepsFromDistance } from './utils/fitnessEngine';
import { startAlarmPlayback, stopAlarmPlayback } from './utils/alarmEngine';
import { todayIso } from './utils/format';
import { syncNativeAlarms } from './utils/nativeAlarms';

export function App() {
  const { isDark, toggleTheme } = useTheme();
  const timer = useTimer();
  const dataMode = getDataMode();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [activeAccount, setActiveAccount] = useState<StoredAccount | null>(() =>
    dataMode === 'offline' ? getActiveOfflineAccount() : null
  );

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [predictions, setPredictions] = useState<PredictionReport | null>(null);
  const [predictionDays, setPredictionDays] = useState(30);
  const [ringingAlarm, setRingingAlarm] = useState<Alarm | null>(null);

  // Persistent Music Player (local attached MP3s + online search)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [localTracks, setLocalTracks] = useState<MusicTrack[]>([]);
  const [musicQueue, setMusicQueue] = useState<MusicTrack[]>([]);
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [isPlayingMusic, setIsPlayingMusic] = useState(false);

  const lastTriggeredRef = useRef<string>('');
  const snoozeTimeoutRef = useRef<number | null>(null);

  const [filterType, setFilterType] = useState<'all' | 'walk' | 'run'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadingWorkouts, setLoadingWorkouts] = useState(false);
  const [loadingAlarms, setLoadingAlarms] = useState(false);
  const [loadingPredictions, setLoadingPredictions] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  const fetchWorkouts = useCallback(
    async (type = filterType, search = searchQuery) => {
      setLoadingWorkouts(true);
      try {
        const list = await api.listWorkouts({ type, search });
        setWorkouts(list);
      } finally {
        setLoadingWorkouts(false);
      }
    },
    [filterType, searchQuery]
  );

  const fetchPredictions = useCallback(
    async (days = predictionDays) => {
      setLoadingPredictions(true);
      try {
        const report = await api.getPredictions(days);
        setPredictions(report);
      } finally {
        setLoadingPredictions(false);
      }
    },
    [predictionDays]
  );

  const refreshAll = useCallback(async () => {
    setLoadingAlarms(true);
    try {
      const [sumData, listData, predData, alarmData] = await Promise.all([
        api.getSummary(),
        api.listWorkouts({ type: filterType, search: searchQuery }),
        api.getPredictions(predictionDays),
        api.listAlarms().catch(() => [] as Alarm[]),
      ]);
      setSummary(sumData);
      setWorkouts(listData);
      setPredictions(predData);
      setAlarms(alarmData);
      syncNativeAlarms(alarmData).catch(() => undefined);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load data.');
    } finally {
      setLoading(false);
      setLoadingAlarms(false);
    }
  }, [filterType, searchQuery, predictionDays, notify]);

  useEffect(() => {
    if (dataMode === 'offline' && !activeAccount) return;
    refreshAll();
  }, [dataMode, activeAccount?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!summary) return;
    const t = window.setTimeout(() => {
      fetchWorkouts(filterType, searchQuery).catch(() => undefined);
    }, 180);
    return () => window.clearTimeout(t);
  }, [filterType, searchQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  // Minute-precision alarm scheduler
  useEffect(() => {
    if (alarms.length === 0) return;
    const check = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const day = now.getDay();
      const stamp = `${now.toDateString()}-${hhmm}`;
      if (lastTriggeredRef.current === stamp) return;

      const match = alarms.find(
        (a) => a.enabled && a.time_hhmm === hhmm && (a.days.length === 0 || a.days.includes(day))
      );
      if (match) {
        lastTriggeredRef.current = stamp;
        setRingingAlarm(match);
        startAlarmPlayback(match).catch(() => undefined);
      }
    };
    const id = window.setInterval(check, 5000);
    return () => window.clearInterval(id);
  }, [alarms]);

  const handleSaveWorkout = async (input: WorkoutInput, existingId?: number) => {
    if (existingId) {
      await api.updateWorkout(existingId, input);
      notify('success', 'Session updated!');
    } else {
      await api.createWorkout(input);
      notify('success', `${input.type === 'run' ? 'Run' : 'Morning Walk'} logged!`);
    }
    await refreshAll();
  };

  const handleDeleteWorkout = async (id: number) => {
    await api.deleteWorkout(id);
    notify('info', 'Session deleted.');
    await refreshAll();
  };

  const handleStartTimerType = (type: WorkoutType) => {
    timer.setType(type);
    setActiveTab('timer');
    if (timer.status === 'idle') timer.start();
  };

  const handleCreateAlarm = async (
    input: AlarmInput,
    pendingClip?: { blob: Blob; name: string; kind: 'custom_audio' | 'recorded_voice' }
  ) => {
    const created = await api.createAlarm(input);
    if (pendingClip && created?.id) {
      await saveAudioClip(alarmAudioKey(created.id, pendingClip.kind), pendingClip.blob, pendingClip.name);
    }
    const next = await api.listAlarms();
    setAlarms(next);
    syncNativeAlarms(next).catch(() => undefined);
    notify('success', `Alarm "${input.label}" set for ${input.time_hhmm}!`);
  };

  const handleUpdateAlarm = async (
    id: number,
    patch: Partial<AlarmInput>,
    pendingClip?: { blob: Blob; name: string; kind: 'custom_audio' | 'recorded_voice' }
  ) => {
    await api.updateAlarm(id, patch);
    if (pendingClip) {
      await saveAudioClip(alarmAudioKey(id, pendingClip.kind), pendingClip.blob, pendingClip.name);
    }
    const next = await api.listAlarms();
    setAlarms(next);
    syncNativeAlarms(next).catch(() => undefined);
    notify('success', 'Alarm updated!');
  };

  const handleDeleteAlarm = async (id: number) => {
    await api.deleteAlarm(id);
    const next = await api.listAlarms();
    setAlarms(next);
    syncNativeAlarms(next).catch(() => undefined);
    notify('info', 'Alarm deleted.');
  };

  const handleTestAlarm = (alarm: Alarm) => {
    setRingingAlarm(alarm);
    startAlarmPlayback(alarm).catch(() => undefined);
  };

  const handleStopRinging = () => {
    stopAlarmPlayback();
    setRingingAlarm(null);
  };

  const handleSnoozeRinging = (mins: number) => {
    if (!ringingAlarm) return;
    const target = ringingAlarm;
    stopAlarmPlayback();
    setRingingAlarm(null);
    if (snoozeTimeoutRef.current) window.clearTimeout(snoozeTimeoutRef.current);
    notify('info', `Snoozed for ${mins} minutes.`);
    snoozeTimeoutRef.current = window.setTimeout(() => {
      setRingingAlarm(target);
      startAlarmPlayback(target).catch(() => undefined);
    }, mins * 60 * 1000);
  };

  // Persistent Music Player
  const playTrack = useCallback((track: MusicTrack, queue?: MusicTrack[]) => {
    if (queue && queue.length > 0) setMusicQueue(queue);
    setCurrentTrack(track);
    if (!audioRef.current) audioRef.current = new Audio();
    audioRef.current.src = track.streamUrl;
    audioRef.current.play().then(() => setIsPlayingMusic(true)).catch(() => {
      setIsPlayingMusic(false);
      notify('error', 'Could not play audio.');
    });
  }, [notify]);

  const toggleMusicPlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlayingMusic) {
      audio.pause();
      setIsPlayingMusic(false);
    } else {
      audio.play().then(() => setIsPlayingMusic(true)).catch(() => undefined);
    }
  };

  const skipNextMusic = useCallback(() => {
    if (musicQueue.length === 0 || !currentTrack) return;
    const idx = musicQueue.findIndex((t) => t.id === currentTrack.id);
    const next = musicQueue[(idx + 1) % musicQueue.length];
    if (next) playTrack(next);
  }, [musicQueue, currentTrack, playTrack]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => skipNextMusic();
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [skipNextMusic]);

  const closeMusic = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    setCurrentTrack(null);
    setIsPlayingMusic(false);
  };

  const handleAddLocalTrack = (file: File) => {
    const url = URL.createObjectURL(file);
    setLocalTracks((prev) => [
      { id: `local-${Date.now()}-${Math.random()}`, title: file.name.replace(/\.[^.]+$/, ''), artist: 'Phone Storage', streamUrl: url, source: 'local' },
      ...prev,
    ]);
  };

  const handleAuthenticated = (account: StoredAccount) => {
    setActiveAccount(account);
    setSummary(null);
    setLoading(true);
    setActiveTab('dashboard');
    notify('success', `Welcome, ${account.profile.name}!`);
  };

  const handleLogout = () => {
    stopAlarmPlayback();
    setActiveUserId(null);
    setActiveAccount(null);
    setSummary(null);
    setWorkouts([]);
    setAlarms([]);
  };

  if (dataMode === 'offline' && !activeAccount) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AuthScreen onAuthenticated={handleAuthenticated} />
      </>
    );
  }

  const weightKg = summary?.user.weight_kg ?? 70;
  const heightCm = summary?.user.height_cm ?? 170;
  const todayStr = todayIso();
  const todayItems = workouts.filter((w) => w.date === todayStr);
  const walkMinsToday = todayItems.filter((w) => w.type === 'walk').reduce((s, w) => s + w.duration_mins, 0);
  const runMinsToday = todayItems.filter((w) => w.type === 'run').reduce((s, w) => s + w.duration_mins, 0);
  const stepsTodayBase =
    stepsFromDistance(summary?.today.walk_distance_km ?? 0, heightCm, false) +
    stepsFromDistance(summary?.today.run_distance_km ?? 0, heightCm, true);
  const dailyStepTarget = summary ? buildBodyPrescription(summary.user).dailyStepTarget : 8500;

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onQuickAdd={() => {
        setEditingWorkout(null);
        setModalOpen(true);
      }}
      isDark={isDark}
      onToggleTheme={toggleTheme}
      timerRunning={timer.status === 'running'}
      currentTrack={currentTrack}
      isPlayingMusic={isPlayingMusic}
      onToggleMusicPlay={toggleMusicPlay}
      onSkipMusic={skipNextMusic}
      onCloseMusic={closeMusic}
    >
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {loading && !summary && (
        <div className="space-y-4">
          <div className="h-56 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      )}

      {summary && (
        <>
          {activeTab === 'dashboard' && (
            <Dashboard
              summary={summary}
              predictions={predictions}
              recentWorkouts={workouts}
              onNavigate={setActiveTab}
              onStartTimerType={handleStartTimerType}
              onEditWorkout={(w) => {
                setEditingWorkout(w);
                setModalOpen(true);
              }}
            />
          )}

          {activeTab === 'timer' && (
            <LiveTimer
              type={timer.type}
              status={timer.status}
              elapsedSeconds={timer.elapsedSeconds}
              sessionStartedIso={timer.sessionStartedIso}
              weightKg={weightKg}
              heightCm={heightCm}
              dailyStepTarget={dailyStepTarget}
              stepsTodayBase={stepsTodayBase}
              onChangeType={timer.setType}
              onStart={timer.start}
              onPause={timer.pause}
              onReset={timer.reset}
              onSaveSession={async (input) => {
                await handleSaveWorkout(input);
                setActiveTab('dashboard');
              }}
            />
          )}

          {activeTab === 'alarms' && (
            <AlarmsView
              alarms={alarms}
              loading={loadingAlarms}
              onCreate={handleCreateAlarm}
              onUpdate={handleUpdateAlarm}
              onDelete={handleDeleteAlarm}
              onTestAlarm={handleTestAlarm}
              onNotify={notify}
            />
          )}

          {activeTab === 'music' && (
            <MusicView
              currentTrack={currentTrack}
              isPlaying={isPlayingMusic}
              localTracks={localTracks}
              onPlayTrack={playTrack}
              onTogglePlay={toggleMusicPlay}
              onSkipNext={skipNextMusic}
              onAddLocalTrack={handleAddLocalTrack}
              onNotify={notify}
            />
          )}

          {activeTab === 'history' && (
            <ActivityHistory
              workouts={workouts}
              loading={loadingWorkouts}
              filterType={filterType}
              searchQuery={searchQuery}
              onFilterTypeChange={setFilterType}
              onSearchChange={setSearchQuery}
              onEditWorkout={(w) => {
                setEditingWorkout(w);
                setModalOpen(true);
              }}
              onDeleteWorkout={handleDeleteWorkout}
              onAddNew={() => {
                setEditingWorkout(null);
                setModalOpen(true);
              }}
            />
          )}

          {activeTab === 'predictions' && (
            <PredictionsView
              report={predictions}
              user={summary.user}
              walkMinsToday={walkMinsToday}
              runMinsToday={runMinsToday}
              loading={loadingPredictions}
              windowDays={predictionDays}
              onChangeWindowDays={(days) => {
                setPredictionDays(days);
                fetchPredictions(days).catch(() => undefined);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <BackupSettings
              goals={summary.goals}
              user={summary.user}
              onRefreshAll={refreshAll}
              onLogout={handleLogout}
              onNotify={notify}
            />
          )}
        </>
      )}

      <WorkoutFormModal
        open={modalOpen}
        initialWorkout={editingWorkout}
        weightKg={weightKg}
        onClose={() => {
          setModalOpen(false);
          setEditingWorkout(null);
        }}
        onSubmit={handleSaveWorkout}
        onDelete={handleDeleteWorkout}
      />

      <AlarmRingingModal
        alarm={ringingAlarm}
        onStop={handleStopRinging}
        onSnooze={handleSnoozeRinging}
        onStartWorkout={(type) => {
          handleStopRinging();
          handleStartTimerType(type);
        }}
      />
    </Layout>
  );
}

export default App;
