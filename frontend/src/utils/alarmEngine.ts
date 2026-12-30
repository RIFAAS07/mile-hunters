import type { Alarm } from '../types';
import { alarmAudioKey, getAudioClip } from './alarmAudioStore';

export interface BuiltInTone {
  id: string;
  name: string;
  subtitle: string;
  playOnce: (ctx: AudioContext, volume: number) => number; // returns duration in ms
}

function playNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine'
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);

  const peak = Math.max(0.01, Math.min(1, volume) * 0.45);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + startOffset + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.03);
}

export const BUILT_IN_TONES: BuiltInTone[] = [
  {
    id: 'sunrise_chime',
    name: 'Sunrise Chime',
    subtitle: 'Warm uplifting morning melody',
    playOnce: (ctx, vol) => {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      notes.forEach((f, idx) => playNote(ctx, f, idx * 0.24, 0.45, vol, 'triangle'));
      return 2200;
    },
  },
  {
    id: 'energetic_pulse',
    name: 'Energetic Pulse',
    subtitle: 'Punchy workout wake-up beat',
    playOnce: (ctx, vol) => {
      const seq = [440, 554.37, 659.25, 880, 659.25, 880];
      seq.forEach((f, idx) => playNote(ctx, f, idx * 0.16, 0.14, vol, 'square'));
      return 1450;
    },
  },
  {
    id: 'morning_bells',
    name: 'Morning Bells',
    subtitle: 'Gentle harmonic bell cadence',
    playOnce: (ctx, vol) => {
      playNote(ctx, 587.33, 0, 0.9, vol, 'sine');
      playNote(ctx, 880, 0.3, 0.9, vol * 0.85, 'sine');
      playNote(ctx, 1174.66, 0.65, 1.1, vol * 0.75, 'sine');
      return 2300;
    },
  },
  {
    id: 'classic_beep',
    name: 'Classic Beep',
    subtitle: 'Sharp traditional alarm tone',
    playOnce: (ctx, vol) => {
      [0, 0.22, 0.44, 0.66].forEach((offset) => {
        playNote(ctx, 980, offset, 0.14, vol, 'sawtooth');
      });
      return 1500;
    },
  },
  {
    id: 'victory_fanfare',
    name: 'Victory Fanfare',
    subtitle: 'Bold morning sprint cue',
    playOnce: (ctx, vol) => {
      playNote(ctx, 523.25, 0, 0.18, vol, 'triangle');
      playNote(ctx, 659.25, 0.19, 0.18, vol, 'triangle');
      playNote(ctx, 783.99, 0.38, 0.18, vol, 'triangle');
      playNote(ctx, 1046.5, 0.58, 0.65, vol, 'triangle');
      return 1900;
    },
  },
];

let activeAudioCtx: AudioContext | null = null;
let activeTimer: number | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeVibInterval: number | null = null;
let stoppedFlag = true;

function ensureAudioContext(): AudioContext {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!activeAudioCtx || activeAudioCtx.state === 'closed') {
    activeAudioCtx = new Ctx();
  }
  if (activeAudioCtx.state === 'suspended') {
    activeAudioCtx.resume().catch(() => undefined);
  }
  return activeAudioCtx;
}

export function stopAlarmPlayback(): void {
  stoppedFlag = true;
  if (activeTimer !== null) {
    window.clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (activeVibInterval !== null) {
    window.clearInterval(activeVibInterval);
    activeVibInterval = null;
  }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(0);
  }
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
    activeAudioEl = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function startVibrationLoop(enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  navigator.vibrate([450, 200, 450, 200]);
  activeVibInterval = window.setInterval(() => {
    if (stoppedFlag) return;
    navigator.vibrate([450, 200, 450, 200]);
  }, 1800);
}

function playToneLoop(toneId: string, volume: number, loop: boolean) {
  const tone = BUILT_IN_TONES.find((t) => t.id === toneId) ?? BUILT_IN_TONES[0];
  const ctx = ensureAudioContext();

  const tick = () => {
    if (stoppedFlag) return;
    const durMs = tone.playOnce(ctx, volume);
    if (loop) {
      activeTimer = window.setTimeout(tick, durMs);
    }
  };
  tick();
}

function playTtsLoop(message: string, lang: string, toneId: string, volume: number, loop: boolean) {
  const text = message.trim() || 'Good morning! Time for your morning walk.';
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    playToneLoop(toneId, volume, loop);
    return;
  }

  const speakCycle = () => {
    if (stoppedFlag) return;
    const ctx = ensureAudioContext();
    playNote(ctx, 659.25, 0, 0.25, volume * 0.7, 'triangle');
    playNote(ctx, 987.77, 0.22, 0.3, volume * 0.7, 'triangle');

    activeTimer = window.setTimeout(() => {
      if (stoppedFlag) return;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang || 'en-IN';
      utter.volume = Math.max(0.1, Math.min(1, volume));
      utter.rate = 0.96;
      utter.pitch = 1.02;

      // Pick matching voice if installed on device
      const voices = window.speechSynthesis.getVoices();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === utter.lang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(utter.lang.slice(0, 2).toLowerCase()));
      if (matched) utter.voice = matched;

      utter.onend = () => {
        if (!stoppedFlag && loop) {
          activeTimer = window.setTimeout(speakCycle, 1200);
        }
      };
      utter.onerror = () => {
        if (!stoppedFlag && loop) {
          playToneLoop(toneId, volume, true);
        }
      };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    }, 550);
  };

  speakCycle();
}

export async function startAlarmPlayback(
  alarm: Pick<
    Alarm,
    'id' | 'ring_mode' | 'tone_id' | 'tts_message' | 'tts_lang' | 'volume' | 'vibrate' | 'loop_ring'
  >,
  options?: { overrideBlob?: Blob; loopOverride?: boolean }
): Promise<void> {
  stopAlarmPlayback();
  stoppedFlag = false;

  const loop = options?.loopOverride ?? alarm.loop_ring;
  startVibrationLoop(alarm.vibrate);

  if (alarm.ring_mode === 'custom_audio' || alarm.ring_mode === 'recorded_voice') {
    let blob = options?.overrideBlob ?? null;
    if (!blob && alarm.id > 0) {
      const clip = await getAudioClip(alarmAudioKey(alarm.id, alarm.ring_mode));
      blob = clip?.blob ?? null;
    }

    if (blob) {
      activeObjectUrl = URL.createObjectURL(blob);
      const audio = new Audio(activeObjectUrl);
      audio.volume = Math.max(0.05, Math.min(1, alarm.volume));
      audio.loop = loop;
      activeAudioEl = audio;
      try {
        await audio.play();
        return;
      } catch {
        // Fallback to synthesized tone if autoplay blocked
      }
    }
    // No custom audio saved yet — fallback gracefully to selected chime
    playToneLoop(alarm.tone_id, alarm.volume, loop);
    return;
  }

  if (alarm.ring_mode === 'tts') {
    playTtsLoop(alarm.tts_message, alarm.tts_lang, alarm.tone_id, alarm.volume, loop);
    return;
  }

  playToneLoop(alarm.tone_id, alarm.volume, loop);
}

export function formatTime12h(hhmm: string): { time: string; meridiem: string } {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  const meridiem = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return {
    time: `${hour12}:${String(m).padStart(2, '0')}`,
    meridiem,
  };
}

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatDaysSummary(days: number[]): string {
  if (!days || days.length === 0) return 'Once';
  const unique = Array.from(new Set(days)).sort();
  if (unique.length === 7) return 'Every day';
  if (unique.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (unique.join(',') === '0,6') return 'Weekends';
  return unique.map((d) => DAY_LABELS[d]).join(', ');
}
