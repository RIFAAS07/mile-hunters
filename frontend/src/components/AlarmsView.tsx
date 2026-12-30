import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Edit3,
  MessageSquare,
  Mic,
  Music,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { Alarm, AlarmInput, AlarmRingMode, WorkoutType } from '../types';
import { alarmAudioKey, deleteAudioClip, saveAudioClip } from '../utils/alarmAudioStore';
import {
  BUILT_IN_TONES,
  DAY_LABELS,
  formatDaysSummary,
  formatTime12h,
  startAlarmPlayback,
  stopAlarmPlayback,
} from '../utils/alarmEngine';
import { EmptyState } from './EmptyState';

interface AlarmsViewProps {
  alarms: Alarm[];
  loading: boolean;
  onCreate: (input: AlarmInput, pendingClip?: { blob: Blob; name: string; kind: 'custom_audio' | 'recorded_voice' }) => Promise<void>;
  onUpdate: (id: number, patch: Partial<AlarmInput>, pendingClip?: { blob: Blob; name: string; kind: 'custom_audio' | 'recorded_voice' }) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onTestAlarm: (alarm: Alarm) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const DEFAULT_FORM: AlarmInput = {
  label: 'Morning Walk',
  workout_type: 'walk',
  time_hhmm: '05:45',
  days: [1, 2, 3, 4, 5, 6],
  enabled: true,
  ring_mode: 'tone',
  tone_id: 'sunrise_chime',
  custom_audio_name: '',
  tts_message: 'Good morning! Time for your morning walk. Let us go!',
  tts_lang: 'en-IN',
  volume: 0.9,
  vibrate: true,
  snooze_mins: 5,
  loop_ring: true,
};

const TTS_PRESETS = [
  { label: 'Tamil + English', lang: 'en-IN', text: 'Kaalai vanakkam! Ezhundhiri, morning walk kelambunga!' },
  { label: 'Tamil Voice', lang: 'ta-IN', text: 'காலை வணக்கம்! நடைபயிற்சி செல்ல நேரம் ஆகிவிட்டது!' },
  { label: 'Run Motivation', lang: 'en-IN', text: 'Wake up champion! Time for your morning run!' },
  { label: 'Calm Walk', lang: 'en-US', text: 'Good morning. Fresh air is waiting. Let us take a healthy walk.' },
];

export function AlarmsView({
  alarms,
  loading,
  onCreate,
  onUpdate,
  onDelete,
  onTestAlarm,
  onNotify,
}: AlarmsViewProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAlarm, setEditingAlarm] = useState<Alarm | null>(null);
  const [form, setForm] = useState<AlarmInput>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  // Pending audio upload / voice recording before saving
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingName, setPendingName] = useState('');
  const [pendingKind, setPendingKind] = useState<'custom_audio' | 'recorded_voice' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Voice Recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      stopAlarmPlayback();
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const openCreate = (defaultRingMode: AlarmRingMode = 'recorded_voice') => {
    stopAlarmPlayback();
    setPreviewing(false);
    setEditingAlarm(null);
    setForm({ ...DEFAULT_FORM, ring_mode: defaultRingMode });
    setPendingBlob(null);
    setPendingName('');
    setPendingKind(null);
    setEditorOpen(true);
  };

  const openEdit = (alarm: Alarm) => {
    stopAlarmPlayback();
    setPreviewing(false);
    setEditingAlarm(alarm);
    setForm({
      label: alarm.label,
      workout_type: alarm.workout_type,
      time_hhmm: alarm.time_hhmm,
      days: [...alarm.days],
      enabled: alarm.enabled,
      ring_mode: alarm.ring_mode,
      tone_id: alarm.tone_id,
      custom_audio_name: alarm.custom_audio_name,
      tts_message: alarm.tts_message,
      tts_lang: alarm.tts_lang || 'en-IN',
      volume: alarm.volume,
      vibrate: alarm.vibrate,
      snooze_mins: alarm.snooze_mins,
      loop_ring: alarm.loop_ring,
    });
    setPendingBlob(null);
    setPendingName(alarm.custom_audio_name || '');
    setPendingKind(null);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    stopAlarmPlayback();
    setPreviewing(false);
    if (isRecording) stopRecording();
    setEditorOpen(false);
  };

  const toggleDay = (day: number) => {
    setForm((prev) => ({
      ...prev,
      days: prev.days.includes(day)
        ? prev.days.filter((d) => d !== day)
        : [...prev.days, day].sort(),
    }));
  };

  const handleUploadAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      onNotify('error', 'Please choose an audio file smaller than 15 MB.');
      return;
    }
    setPendingBlob(file);
    setPendingName(file.name);
    setPendingKind('custom_audio');
    setForm((prev) => ({
      ...prev,
      ring_mode: 'custom_audio',
      custom_audio_name: file.name,
    }));
    onNotify('success', `Loaded ringtone: ${file.name}`);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify('error', 'Microphone recording is not supported on this device/browser.');
      return;
    }
    try {
      stopAlarmPlayback();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const clipName = `My Voice Ring (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
        setPendingBlob(blob);
        setPendingName(clipName);
        setPendingKind('recorded_voice');
        setForm((prev) => ({
          ...prev,
          ring_mode: 'recorded_voice',
          custom_audio_name: clipName,
        }));
        onNotify('success', 'Voice recording saved! Tap Preview to hear it.');
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      onNotify('error', 'Microphone permission denied. Please allow mic access to record.');
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleTogglePreview = async () => {
    if (previewing) {
      stopAlarmPlayback();
      setPreviewing(false);
      return;
    }
    setPreviewing(true);
    await startAlarmPlayback(
      {
        id: editingAlarm?.id ?? 0,
        ring_mode: form.ring_mode,
        tone_id: form.tone_id,
        tts_message: form.tts_message ?? '',
        tts_lang: form.tts_lang ?? 'en-IN',
        volume: form.volume,
        vibrate: form.vibrate,
        loop_ring: false,
      },
      {
        overrideBlob: pendingBlob && pendingKind === form.ring_mode ? pendingBlob : undefined,
        loopOverride: false,
      }
    );
    window.setTimeout(() => setPreviewing(false), 3800);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      stopAlarmPlayback();
      const clipPayload =
        pendingBlob && pendingKind ? { blob: pendingBlob, name: pendingName, kind: pendingKind } : undefined;
      if (editingAlarm) {
        await onUpdate(editingAlarm.id, form, clipPayload);
      } else {
        await onCreate(form, clipPayload);
      }
      setEditorOpen(false);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save alarm.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAlarm = async (alarm: Alarm) => {
    await deleteAudioClip(alarmAudioKey(alarm.id, 'custom_audio'));
    await deleteAudioClip(alarmAudioKey(alarm.id, 'recorded_voice'));
    await onDelete(alarm.id);
  };

  const ringModeLabel = (alarm: Alarm) => {
    switch (alarm.ring_mode) {
      case 'tts':
        return '🗣️ Voice Message';
      case 'custom_audio':
        return `🎵 ${alarm.custom_audio_name || 'Custom Song'}`;
      case 'recorded_voice':
        return '🎙️ My Recorded Voice';
      default: {
        const t = BUILT_IN_TONES.find((b) => b.id === alarm.tone_id);
        return `🔔 ${t?.name ?? 'Sunrise Chime'}`;
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-orange-500" />
              Morning Alarms &amp; Voice Ring
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record your own voice, pick a song MP3, or use Tamil/English spoken alarms!
            </p>
          </div>
          <button
            onClick={() => openCreate('tone')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold shadow-glow shrink-0"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>

        {/* Big Prominent Quick Record My Voice Alarm Button */}
        <button
          onClick={() => openCreate('recorded_voice')}
          className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-glow-emerald active:scale-[0.99] transition"
        >
          <Mic className="w-4 h-4" />
          Record My Voice Alarm (என் குரல் அலாரம்)
        </button>
      </section>

      {/* Alarm List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((k) => (
            <div key={k} className="card-surface h-28 animate-pulse bg-slate-200/60 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : alarms.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="No alarms set yet"
          description="Create a morning alarm with your favorite ringtone, custom spoken message, or recorded voice."
          action={
            <button
              onClick={() => openCreate('recorded_voice')}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-glow-emerald"
            >
              Record First Voice Alarm
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {alarms.map((alarm) => {
            const { time, meridiem } = formatTime12h(alarm.time_hhmm);
            const isRun = alarm.workout_type === 'run';
            return (
              <article
                key={alarm.id}
                className={`card-surface p-4 sm:p-5 transition ${
                  alarm.enabled ? '' : 'opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white">
                        {time}
                      </span>
                      <span className="text-sm font-bold text-slate-400">{meridiem}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        {alarm.label}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isRun
                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {isRun ? '🏃 Run' : '🚶 Walk'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {formatDaysSummary(alarm.days)} • Snooze {alarm.snooze_mins}m
                    </div>
                  </div>

                  {/* Enable / Disable Toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={alarm.enabled}
                    onClick={() => onUpdate(alarm.id, { enabled: !alarm.enabled })}
                    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 mt-1 ${
                      alarm.enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        alarm.enabled ? 'translate-x-5' : ''
                      }`}
                    />
                  </button>
                </div>

                {/* Custom Ring Summary & Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 truncate max-w-[220px]">
                    {ringModeLabel(alarm)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onTestAlarm(alarm)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold hover:brightness-95 transition"
                    >
                      <Play className="w-3 h-3 fill-current" /> Test Ring
                    </button>
                    <button
                      onClick={() => openEdit(alarm)}
                      aria-label="Edit alarm"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-orange-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteAlarm(alarm)}
                      aria-label="Delete alarm"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Handy tip */}
      <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 p-3.5 text-[11px] text-indigo-800 dark:text-indigo-200 leading-relaxed">
        <strong>Tip:</strong> In the Android APK, alarms automatically schedule native OS notifications too. Keep your favorite song or recorded voice clip saved inside the app for custom ring playback!
      </div>

      {/* Alarm Editor Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#131C31] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-md px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingAlarm ? 'Edit Alarm & Ring' : 'New Morning Alarm'}
              </h2>
              <button
                onClick={closeEditor}
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {/* Time Picker & Label */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Alarm Time
                  </label>
                  <input
                    type="time"
                    required
                    value={form.time_hhmm}
                    onChange={(e) => setForm((p) => ({ ...p, time_hhmm: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-lg font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Label
                  </label>
                  <input
                    type="text"
                    required
                    value={form.label}
                    onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                    placeholder="Morning Walk"
                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              {/* Workout Type */}
              <div className="grid grid-cols-2 gap-2">
                {(['walk', 'run'] as WorkoutType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, workout_type: t }))}
                    className={`py-2 rounded-xl font-bold text-xs border transition ${
                      form.workout_type === t
                        ? t === 'run'
                          ? 'bg-orange-500 border-orange-500 text-white'
                          : 'bg-emerald-500 border-emerald-500 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t === 'run' ? '🏃 Morning Run' : '🚶 Morning Walk'}
                  </button>
                ))}
              </div>

              {/* Repeat Days */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Repeat Days
                  </label>
                  <div className="flex gap-1.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, days: [1, 2, 3, 4, 5] }))}
                      className="text-orange-600 dark:text-orange-400 hover:underline"
                    >
                      Weekdays
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, days: [0, 1, 2, 3, 4, 5, 6] }))}
                      className="text-orange-600 dark:text-orange-400 hover:underline"
                    >
                      Daily
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAY_LABELS.map((label, idx) => {
                    const active = form.days.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleDay(idx)}
                        className={`py-2 rounded-xl text-[11px] font-bold border transition ${
                          active
                            ? 'bg-slate-900 dark:bg-orange-500 text-white border-transparent'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-500 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {label.slice(0, 2)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Ring Mode Selector */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                    Customize Ring Sound
                  </label>
                  <button
                    type="button"
                    onClick={handleTogglePreview}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      previewing
                        ? 'bg-rose-500 text-white'
                        : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                    }`}
                  >
                    {previewing ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                    {previewing ? 'Stop' : 'Preview Ring'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'tone' as AlarmRingMode, label: 'Built-in Tone', icon: Bell },
                    { id: 'tts' as AlarmRingMode, label: 'Spoken Message', icon: MessageSquare },
                    { id: 'custom_audio' as AlarmRingMode, label: 'Upload Song/MP3', icon: Music },
                    { id: 'recorded_voice' as AlarmRingMode, label: 'Record My Voice', icon: Mic },
                  ].map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, ring_mode: id }))}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition ${
                        form.ring_mode === id
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>

                {/* Mode 1: Built-in synthesized tones */}
                {form.ring_mode === 'tone' && (
                  <div className="space-y-1.5">
                    {BUILT_IN_TONES.map((tone) => {
                      const active = form.tone_id === tone.id;
                      return (
                        <button
                          key={tone.id}
                          type="button"
                          onClick={async () => {
                            setForm((p) => ({ ...p, tone_id: tone.id }));
                            setPreviewing(true);
                            await startAlarmPlayback(
                              {
                                id: 0,
                                ring_mode: 'tone',
                                tone_id: tone.id,
                                tts_message: '',
                                tts_lang: 'en-IN',
                                volume: form.volume,
                                vibrate: false,
                                loop_ring: false,
                              },
                              { loopOverride: false }
                            );
                            window.setTimeout(() => setPreviewing(false), 2400);
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-left transition ${
                            active
                              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {tone.name}
                            </div>
                            <div className="text-[11px] text-slate-500">{tone.subtitle}</div>
                          </div>
                          <Play className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Mode 2: Custom Spoken Voice Message (TTS in Tamil/English) */}
                {form.ring_mode === 'tts' && (
                  <div className="space-y-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3.5 border border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Voice Language
                      </label>
                      <select
                        value={form.tts_lang}
                        onChange={(e) => setForm((p) => ({ ...p, tts_lang: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        <option value="en-IN">English (India) / Tanglish</option>
                        <option value="ta-IN">Tamil (தமிழ்)</option>
                        <option value="en-US">English (US)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        What should the alarm say?
                      </label>
                      <textarea
                        rows={2}
                        value={form.tts_message}
                        onChange={(e) => setForm((p) => ({ ...p, tts_message: e.target.value }))}
                        placeholder="Type your wake-up message..."
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {TTS_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              tts_lang: preset.lang,
                              tts_message: preset.text,
                            }))
                          }
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mode 3: Upload custom MP3/WAV/M4A ringtone */}
                {form.ring_mode === 'custom_audio' && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 border border-dashed border-slate-300 dark:border-slate-600 text-center space-y-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleUploadAudio}
                      className="hidden"
                    />
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {pendingName || form.custom_audio_name
                        ? `Selected: ${pendingName || form.custom_audio_name}`
                        : 'Pick any MP3, WAV, M4A, or OGG song from your device'}
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500"
                    >
                      <Upload className="w-3.5 h-3.5" /> Choose Audio File
                    </button>
                  </div>
                )}

                {/* Mode 4: Record your own voice clip */}
                {form.ring_mode === 'recorded_voice' && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 border border-slate-200 dark:border-slate-700 text-center space-y-2.5">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {isRecording
                        ? `Recording your voice… ${recordSeconds}s`
                        : pendingName || form.custom_audio_name
                          ? `Ready: ${pendingName || form.custom_audio_name}`
                          : 'Tap Record and say your custom wake-up message!'}
                    </p>
                    {isRecording ? (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-500 text-white text-xs font-bold animate-pulse"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" /> Stop Recording
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500"
                      >
                        <Mic className="w-4 h-4" /> Record Voice Clip
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Volume, Snooze, Vibrate, Loop */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span className="flex items-center gap-1">
                      <Volume2 className="w-3.5 h-3.5" /> Ring Volume
                    </span>
                    <span className="tabular-nums">{Math.round(form.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={form.volume}
                    onChange={(e) => setForm((p) => ({ ...p, volume: Number(e.target.value) }))}
                    className="w-full accent-orange-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={form.vibrate}
                      onChange={(e) => setForm((p) => ({ ...p, vibrate: e.target.checked }))}
                      className="accent-orange-500 rounded"
                    />
                    Vibrate
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={form.loop_ring}
                      onChange={(e) => setForm((p) => ({ ...p, loop_ring: e.target.checked }))}
                      className="accent-orange-500 rounded"
                    />
                    Loop Ring
                  </label>
                  <select
                    value={form.snooze_mins}
                    onChange={(e) => setForm((p) => ({ ...p, snooze_mins: Number(e.target.value) }))}
                    className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    <option value={5}>Snooze 5m</option>
                    <option value={10}>Snooze 10m</option>
                    <option value={15}>Snooze 15m</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2 safe-bottom">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-[1.5] py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm shadow-glow disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editingAlarm ? 'Save Alarm Changes' : 'Create Alarm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Re-export helper to save pending audio clip once the alarm ID is known
export { saveAudioClip, alarmAudioKey };
