import { BellOff, Clock, Play, Volume2 } from 'lucide-react';
import type { Alarm } from '../types';
import { formatTime12h } from '../utils/alarmEngine';

interface AlarmRingingModalProps {
  alarm: Alarm | null;
  onStop: () => void;
  onSnooze: (mins: number) => void;
  onStartWorkout: (type: 'walk' | 'run') => void;
}

export function AlarmRingingModal({
  alarm,
  onStop,
  onSnooze,
  onStartWorkout,
}: AlarmRingingModalProps) {
  if (!alarm) return null;

  const { time, meridiem } = formatTime12h(alarm.time_hhmm);
  const isRun = alarm.workout_type === 'run';

  return (
    <div className="fixed inset-0 z-[120] flex flex-col items-center justify-between bg-gradient-to-b from-slate-950 via-[#131C31] to-slate-950 text-white px-6 py-12 safe-top safe-bottom">
      {/* Top Badge */}
      <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-bold tracking-wider uppercase text-orange-300">
        <Volume2 className="w-4 h-4 animate-pulse" />
        Mile Hunters Alarm
      </div>

      {/* Center Pulsing Clock */}
      <div className="relative flex flex-col items-center text-center">
        <div
          className={`relative w-56 h-56 rounded-full flex flex-col items-center justify-center border-4 ${
            isRun ? 'border-orange-500/80 bg-orange-500/10' : 'border-emerald-500/80 bg-emerald-500/10'
          }`}
        >
          <span
            className={`absolute inset-0 rounded-full border-4 animate-pulse-ring pointer-events-none ${
              isRun ? 'border-orange-500' : 'border-emerald-500'
            }`}
          />
          <span className="text-4xl mb-1">{isRun ? '🏃' : '🚶'}</span>
          <div className="text-5xl font-extrabold tabular-nums tracking-tight">{time}</div>
          <div className="text-sm font-bold text-slate-300 uppercase">{meridiem}</div>
        </div>

        <h2 className="text-2xl font-extrabold mt-6">{alarm.label}</h2>
        {alarm.ring_mode === 'tts' && alarm.tts_message && (
          <p className="text-sm text-indigo-200 max-w-xs mt-2 leading-relaxed">
            “{alarm.tts_message}”
          </p>
        )}
        {alarm.ring_mode === 'custom_audio' && alarm.custom_audio_name && (
          <p className="text-xs text-slate-400 mt-1.5">🎵 {alarm.custom_audio_name}</p>
        )}
        {alarm.ring_mode === 'recorded_voice' && (
          <p className="text-xs text-emerald-300 mt-1.5">🎙️ Playing your recorded voice</p>
        )}
      </div>

      {/* Bottom Action Controls */}
      <div className="w-full max-w-sm space-y-3">
        <button
          onClick={() => onStartWorkout(alarm.workout_type)}
          className={`w-full py-4 rounded-2xl font-extrabold text-base flex items-center justify-center gap-2 shadow-xl active:scale-[0.98] transition ${
            isRun
              ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-glow'
              : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shadow-glow-emerald'
          }`}
        >
          <Play className="w-5 h-5 fill-current" />
          Stop &amp; Start {isRun ? 'Run' : 'Morning Walk'}
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => onSnooze(alarm.snooze_mins)}
            className="py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-sm font-bold flex items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            <Clock className="w-4 h-4 text-amber-300" />
            Snooze {alarm.snooze_mins}m
          </button>
          <button
            onClick={onStop}
            className="py-3.5 rounded-2xl bg-rose-500/90 hover:bg-rose-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            <BellOff className="w-4 h-4" />
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
