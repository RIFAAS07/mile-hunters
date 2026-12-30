import { useCallback, useEffect, useState } from 'react';
import type { WorkoutType } from '../types';

const TIMER_KEY = 'morning_stride_live_timer_v1';

interface TimerState {
  type: WorkoutType;
  status: 'idle' | 'running' | 'paused';
  startedAtMs: number | null;
  accumulatedSeconds: number;
  sessionStartedIso: string | null;
}

const DEFAULT_STATE: TimerState = {
  type: 'walk',
  status: 'idle',
  startedAtMs: null,
  accumulatedSeconds: 0,
  sessionStartedIso: null,
};

function loadTimer(): TimerState {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<TimerState>) };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useTimer() {
  const [state, setState] = useState<TimerState>(loadTimer);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    localStorage.setItem(TIMER_KEY, JSON.stringify(state));
  }, [state]);

  useEffect(() => {
    if (state.status !== 'running') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state.status]);

  const elapsedSeconds =
    state.status === 'running' && state.startedAtMs
      ? state.accumulatedSeconds + Math.max(0, (nowMs - state.startedAtMs) / 1000)
      : state.accumulatedSeconds;

  const setType = useCallback((type: WorkoutType) => {
    setState((prev) => ({ ...prev, type }));
  }, []);

  const start = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => ({
      ...prev,
      status: 'running',
      startedAtMs: now,
      sessionStartedIso: prev.sessionStartedIso ?? new Date(now).toISOString(),
    }));
  }, []);

  const pause = useCallback(() => {
    const now = Date.now();
    setState((prev) => {
      if (prev.status !== 'running' || !prev.startedAtMs) return prev;
      const added = Math.max(0, (now - prev.startedAtMs) / 1000);
      return {
        ...prev,
        status: 'paused',
        startedAtMs: null,
        accumulatedSeconds: prev.accumulatedSeconds + added,
      };
    });
  }, []);

  const reset = useCallback(() => {
    setState((prev) => ({
      ...DEFAULT_STATE,
      type: prev.type,
    }));
  }, []);

  return {
    type: state.type,
    status: state.status,
    elapsedSeconds,
    sessionStartedIso: state.sessionStartedIso,
    setType,
    start,
    pause,
    reset,
  };
}
