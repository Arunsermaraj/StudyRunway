'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Save,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { StudyTopic } from '@/types/study';
import { getTopicRemainingHours } from '@/lib/pacingEngine';

export type FocusTimerMode = 'pomodoro_25' | 'pomodoro_50' | 'stopwatch';
export type TimerPhase = 'focus' | 'break';

export interface FocusSessionLog {
  topicId: string | null;
  hoursLogged: number;
  durationMinutes: number;
  mode: FocusTimerMode;
}

interface FocusTimerProps {
  topics: StudyTopic[];
  activeTopicId: string | null;
  onSelectTopic: (topicId: string | null) => void;
  onLogSession: (session: FocusSessionLog) => void;
  todayLoggedHours?: number;
  dailyTargetHours?: number;
  onClose?: () => void;
}

interface PresetConfig {
  id: FocusTimerMode;
  label: string;
  shortLabel: string;
  focusMinutes: number;
  breakMinutes: number;
  description: string;
}

const PRESETS: Record<FocusTimerMode, PresetConfig> = {
  pomodoro_25: {
    id: 'pomodoro_25',
    label: '25 / 5 Pomodoro',
    shortLabel: '25/5',
    focusMinutes: 25,
    breakMinutes: 5,
    description: '25m focus • 5m break',
  },
  pomodoro_50: {
    id: 'pomodoro_50',
    label: '50 / 10 Deep Work',
    shortLabel: '50/10',
    focusMinutes: 50,
    breakMinutes: 10,
    description: '50m focus • 10m break',
  },
  stopwatch: {
    id: 'stopwatch',
    label: 'Stopwatch',
    shortLabel: 'Open',
    focusMinutes: 0,
    breakMinutes: 0,
    description: 'Count up freely & log anytime',
  },
};

const PRESET_LIST: PresetConfig[] = [
  PRESETS.pomodoro_25,
  PRESETS.pomodoro_50,
  PRESETS.stopwatch,
];

function formatClock(totalSeconds: number, showHours = false): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (showHours || hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(
      2,
      '0'
    )}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

function getPhaseDurationMs(mode: FocusTimerMode, phase: TimerPhase): number {
  if (mode === 'stopwatch') return 0;
  const preset = PRESETS[mode];
  const minutes = phase === 'focus' ? preset.focusMinutes : preset.breakMinutes;
  return minutes * 60 * 1000;
}

export function FocusTimer({
  topics,
  activeTopicId,
  onSelectTopic,
  onLogSession,
  todayLoggedHours = 0,
  dailyTargetHours = 0,
  onClose,
}: FocusTimerProps) {
  const [mode, setMode] = useState<FocusTimerMode>('pomodoro_25');
  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(
    getPhaseDurationMs('pomodoro_25', 'focus')
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoLog, setAutoLog] = useState(true);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'info';
    text: string;
  } | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);
  const targetEndRef = useRef<number | null>(null);
  const segmentStartRef = useRef<number | null>(null);
  const accumulatedElapsedRef = useRef(0);
  const completedGuardRef = useRef(false);
  const originalTitleRef = useRef<string | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const activeTopic = useMemo(
    () => topics.find((t) => t.id === activeTopicId) ?? null,
    [topics, activeTopicId]
  );

  const selectableTopics = useMemo(
    () => topics.filter((t) => t.status !== 'done'),
    [topics]
  );

  // Keep latest callbacks/flags accessible inside the timer interval
  const latestRef = useRef({
    mode,
    phase,
    soundEnabled,
    autoLog,
    activeTopicId,
    activeTopicTitle: activeTopic?.title ?? null,
    onLogSession,
  });

  useEffect(() => {
    latestRef.current = {
      mode,
      phase,
      soundEnabled,
      autoLog,
      activeTopicId,
      activeTopicTitle: activeTopic?.title ?? null,
      onLogSession,
    };
  }, [
    mode,
    phase,
    soundEnabled,
    autoLog,
    activeTopicId,
    activeTopic?.title,
    onLogSession,
  ]);

  const showBanner = useCallback(
    (tone: 'success' | 'info', text: string, durationMs = 5500) => {
      setStatusBanner({ tone, text });
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      bannerTimerRef.current = window.setTimeout(() => {
        setStatusBanner(null);
        bannerTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const playChime = useCallback(() => {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.16;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.7);
      });
    } catch {
      // Ignore audio errors on restricted browsers
    }
  }, []);

  const stopInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const restoreTitle = useCallback(() => {
    if (typeof document !== 'undefined' && originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
      originalTitleRef.current = null;
    }
  }, []);

  const commitSessionLog = useCallback(
    (rawMs: number, triggerMode: FocusTimerMode) => {
      const durationMinutes = Math.max(1, Math.round(rawMs / 60000));
      const hoursLogged = Number((durationMinutes / 60).toFixed(2));
      const { activeTopicId: tid, activeTopicTitle, onLogSession: logFn } =
        latestRef.current;

      logFn({
        topicId: tid,
        hoursLogged,
        durationMinutes,
        mode: triggerMode,
      });

      const targetLabel = activeTopicTitle ? ` to "${activeTopicTitle}"` : '';
      showBanner(
        'success',
        `Logged ${durationMinutes} min (${hoursLogged.toFixed(2)}h)${targetLabel}.`
      );
    },
    [showBanner]
  );

  // Sync browser tab title while running
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!isRunning) {
      restoreTitle();
      return;
    }

    if (originalTitleRef.current === null) {
      originalTitleRef.current = document.title;
    }

    const displaySeconds =
      mode === 'stopwatch'
        ? Math.floor(elapsedMs / 1000)
        : Math.ceil(remainingMs / 1000);
    const label =
      mode === 'stopwatch'
        ? 'Study'
        : phase === 'focus'
          ? 'Focus'
          : 'Break';

    document.title = `${formatClock(displaySeconds)} • ${label} — StudyRunway`;
  }, [isRunning, mode, phase, elapsedMs, remainingMs, restoreTitle]);

  // Cleanup timers and audio context on unmount
  useEffect(() => {
    return () => {
      stopInterval();
      restoreTitle();
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopInterval, restoreTitle]);

  const startTimer = useCallback(() => {
    if (isRunning) return;

    const totalMs = getPhaseDurationMs(mode, phase);
    const now = Date.now();

    if (mode === 'stopwatch') {
      segmentStartRef.current = now;
      completedGuardRef.current = false;
    } else {
      const startRemaining = remainingMs <= 0 ? totalMs : remainingMs;
      if (remainingMs <= 0) {
        setRemainingMs(totalMs);
        setElapsedMs(0);
        accumulatedElapsedRef.current = 0;
      }
      completedGuardRef.current = false;
      targetEndRef.current = now + startRemaining;
      segmentStartRef.current = now;
    }

    setIsRunning(true);

    stopInterval();
    intervalRef.current = window.setInterval(() => {
      const current = latestRef.current;
      const tickNow = Date.now();

      if (current.mode === 'stopwatch') {
        const start = segmentStartRef.current ?? tickNow;
        const totalElapsed = accumulatedElapsedRef.current + (tickNow - start);
        setElapsedMs(totalElapsed);
        return;
      }

      const end = targetEndRef.current ?? tickNow;
      const nextRemaining = Math.max(0, end - tickNow);
      const start = segmentStartRef.current ?? tickNow;
      const totalElapsed = accumulatedElapsedRef.current + (tickNow - start);

      setRemainingMs(nextRemaining);
      setElapsedMs(totalElapsed);

      if (nextRemaining <= 0 && !completedGuardRef.current) {
        completedGuardRef.current = true;
        stopInterval();
        targetEndRef.current = null;
        segmentStartRef.current = null;
        accumulatedElapsedRef.current = 0;
        setIsRunning(false);

        if (current.soundEnabled) {
          playChime();
        }

        if (current.phase === 'focus') {
          const fullFocusMs = getPhaseDurationMs(current.mode, 'focus');
          if (current.autoLog) {
            commitSessionLog(fullFocusMs, current.mode);
          } else {
            showBanner(
              'info',
              `Focus block complete! Switch to break or click Log Session.`
            );
          }
          setPhase('break');
          const nextBreakMs = getPhaseDurationMs(current.mode, 'break');
          setRemainingMs(nextBreakMs);
          setElapsedMs(0);
        } else {
          showBanner('info', 'Break finished — ready for your next focus block.');
          setPhase('focus');
          const nextFocusMs = getPhaseDurationMs(current.mode, 'focus');
          setRemainingMs(nextFocusMs);
          setElapsedMs(0);
        }
      }
    }, 250);
  }, [
    isRunning,
    mode,
    phase,
    remainingMs,
    stopInterval,
    playChime,
    commitSessionLog,
    showBanner,
  ]);

  const pauseTimer = useCallback(() => {
    if (!isRunning) return;
    stopInterval();
    const now = Date.now();

    if (segmentStartRef.current !== null) {
      accumulatedElapsedRef.current += now - segmentStartRef.current;
      segmentStartRef.current = null;
    }

    if (mode !== 'stopwatch' && targetEndRef.current !== null) {
      setRemainingMs(Math.max(0, targetEndRef.current - now));
      targetEndRef.current = null;
    }

    setElapsedMs(accumulatedElapsedRef.current);
    setIsRunning(false);
  }, [isRunning, mode, stopInterval]);

  const resetTimer = useCallback(() => {
    stopInterval();
    targetEndRef.current = null;
    segmentStartRef.current = null;
    accumulatedElapsedRef.current = 0;
    completedGuardRef.current = false;
    setIsRunning(false);
    setElapsedMs(0);
    setRemainingMs(getPhaseDurationMs(mode, phase));
  }, [mode, phase, stopInterval]);

  const handleSelectMode = (nextMode: FocusTimerMode) => {
    if (nextMode === mode) return;
    stopInterval();
    targetEndRef.current = null;
    segmentStartRef.current = null;
    accumulatedElapsedRef.current = 0;
    completedGuardRef.current = false;
    setIsRunning(false);
    setMode(nextMode);
    setPhase('focus');
    setElapsedMs(0);
    setRemainingMs(getPhaseDurationMs(nextMode, 'focus'));
    setStatusBanner(null);
  };

  const handleSelectPhase = (nextPhase: TimerPhase) => {
    if (mode === 'stopwatch' || nextPhase === phase) return;
    stopInterval();
    targetEndRef.current = null;
    segmentStartRef.current = null;
    accumulatedElapsedRef.current = 0;
    completedGuardRef.current = false;
    setIsRunning(false);
    setPhase(nextPhase);
    setElapsedMs(0);
    setRemainingMs(getPhaseDurationMs(mode, nextPhase));
  };

  const handleManualLog = () => {
    if (elapsedMs < 60000) return;
    const msToLog = elapsedMs;

    stopInterval();
    targetEndRef.current = null;
    segmentStartRef.current = null;
    accumulatedElapsedRef.current = 0;
    completedGuardRef.current = false;
    setIsRunning(false);
    setElapsedMs(0);
    setRemainingMs(getPhaseDurationMs(mode, phase));

    commitSessionLog(msToLog, mode);
  };

  const totalPhaseMs = getPhaseDurationMs(mode, phase);
  const displaySeconds =
    mode === 'stopwatch'
      ? Math.floor(elapsedMs / 1000)
      : Math.ceil(remainingMs / 1000);

  const canManualLog =
    (mode === 'stopwatch' || phase === 'focus') && elapsedMs >= 60000;
  const pendingMinutes = Math.round(elapsedMs / 60000);

  // SVG Ring Math
  const size = 192;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio =
    mode === 'stopwatch'
      ? (Math.floor(elapsedMs / 1000) % 60) / 60
      : totalPhaseMs > 0
        ? Math.max(0, Math.min(1, remainingMs / totalPhaseMs))
        : 0;
  const dashOffset =
    mode === 'stopwatch'
      ? circumference * (1 - ratio)
      : circumference * (1 - ratio);

  const isBreakPhase = mode !== 'stopwatch' && phase === 'break';
  const strokeClass = isBreakPhase
    ? 'text-emerald-500 dark:text-emerald-400'
    : 'text-[#4F46E5] dark:text-indigo-400';

  const todayTargetPercent =
    dailyTargetHours > 0
      ? Math.min(100, Math.round((todayLoggedHours / dailyTargetHours) * 100))
      : 0;

  return (
    <section
      aria-label="Study focus timer"
      className="no-print rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            <Timer className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            <span>Focus Timer</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            {PRESETS[mode].description}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={playChime}
            title="Test completion chime"
            aria-label="Test completion chime"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
          >
            <Bell className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Mute chime' : 'Unmute chime'}
            aria-label={soundEnabled ? 'Mute completion chime' : 'Unmute completion chime'}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
              soundEnabled
                ? 'border-indigo-200 bg-indigo-50 text-[#4F46E5] dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {soundEnabled ? 'Chime On' : 'Muted'}
            </span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close focus timer"
              aria-label="Close focus timer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:border-rose-300 hover:text-rose-600 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:text-rose-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div
        role="group"
        aria-label="Focus timer preset"
        className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 dark:border-[#1E293B] dark:bg-[#0B1120]"
      >
        {PRESET_LIST.map((preset) => {
          const active = mode === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectMode(preset.id)}
              className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-white text-[#4F46E5] shadow-xs dark:bg-[#1E293B] dark:text-indigo-300'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <span className="sm:hidden">{preset.shortLabel}</span>
              <span className="hidden sm:inline">{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Layout: Clock Ring + Topic Controls */}
      <div className="mt-5 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
        {/* Left: Circular Timer Display */}
        <div className="flex flex-col items-center md:col-span-5">
          {mode !== 'stopwatch' && (
            <div
              role="group"
              aria-label="Session phase"
              className="mb-3 inline-flex rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#1E293B]"
            >
              <button
                type="button"
                aria-pressed={phase === 'focus'}
                onClick={() => handleSelectPhase('focus')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  phase === 'focus'
                    ? 'bg-[#4F46E5] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Timer className="h-3 w-3" />
                <span>Focus</span>
              </button>
              <button
                type="button"
                aria-pressed={phase === 'break'}
                onClick={() => handleSelectPhase('break')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  phase === 'break'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Coffee className="h-3 w-3" />
                <span>Break ({PRESETS[mode].breakMinutes}m)</span>
              </button>
            </div>
          )}

          {/* SVG Ring */}
          <div className="relative flex items-center justify-center">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                strokeWidth={strokeWidth}
                className="stroke-[#E2E8F0] dark:stroke-[#1E293B]"
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className={`stroke-current transition-[stroke-dashoffset] duration-300 ${strokeClass}`}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                className={`text-[10px] font-bold tracking-widest uppercase ${
                  isBreakPhase
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[#64748B] dark:text-slate-400'
                }`}
              >
                {mode === 'stopwatch'
                  ? isRunning
                    ? 'Elapsed'
                    : elapsedMs > 0
                      ? 'Paused'
                      : 'Ready'
                  : phase === 'break'
                    ? 'Rest Break'
                    : isRunning
                      ? 'Focusing'
                      : 'Ready'}
              </span>

              <span className="mt-1 font-mono text-4xl font-bold tracking-tight tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
                {formatClock(displaySeconds, mode === 'stopwatch')}
              </span>

              {mode !== 'stopwatch' && elapsedMs >= 60000 && (
                <span className="mt-1 font-mono text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  {pendingMinutes}m elapsed
                </span>
              )}
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={pauseTimer}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-600 active:scale-[0.99]"
              >
                <Pause className="h-4 w-4" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startTimer}
                className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition active:scale-[0.99] ${
                  isBreakPhase
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-[#4F46E5] hover:bg-indigo-700'
                }`}
              >
                <Play className="h-4 w-4" />
                <span>{elapsedMs > 0 ? 'Resume' : 'Start'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={resetTimer}
              disabled={!isRunning && elapsedMs === 0}
              title="Reset timer"
              aria-label="Reset timer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold text-[#475569] transition hover:border-[#CBD5E1] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Right: Linked Topic & Logging Controls */}
        <div className="space-y-4 md:col-span-7">
          {/* Active Topic Selector */}
          <div>
            <label
              htmlFor="focus-timer-topic"
              className="mb-1.5 block text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Linked Syllabus Topic
            </label>
            <select
              id="focus-timer-topic"
              value={activeTopicId ?? ''}
              onChange={(e) => onSelectTopic(e.target.value || null)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-sm font-medium text-[#0F172A] transition focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
            >
              <option value="">General study (no specific topic)</option>
              {selectableTopics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  [{topic.subject || 'General'}] {topic.title} —{' '}
                  {formatHours(getTopicRemainingHours(topic))}h left
                </option>
              ))}
            </select>

            {activeTopic && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs dark:border-indigo-500/30 dark:bg-indigo-950/35">
                <span className="rounded bg-white px-2 py-0.5 font-semibold text-[#4F46E5] dark:bg-[#0B1120] dark:text-indigo-300">
                  {activeTopic.subject || 'General'}
                </span>
                <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                  {activeTopic.status === 'done'
                    ? 'Topic marked complete'
                    : `${formatHours(
                        getTopicRemainingHours(activeTopic)
                      )}h remaining of ${formatHours(
                        activeTopic.estimatedHours
                      )}h`}
                </span>
              </div>
            )}
          </div>

          {/* Logging Options */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
            {mode !== 'stopwatch' && (
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <div>
                  <span className="block text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Auto-log hours when focus block ends
                  </span>
                  <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Deducts elapsed time from the linked topic&apos;s remaining hours.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={autoLog}
                  onChange={(e) => setAutoLog(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded border-[#CBD5E1] accent-[#4F46E5]"
                />
              </label>
            )}

            <div
              className={`flex flex-wrap items-center justify-between gap-2 ${
                mode !== 'stopwatch'
                  ? 'mt-3 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]'
                  : ''
              }`}
            >
              <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                {canManualLog ? (
                  <span>
                    Ready to log{' '}
                    <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {pendingMinutes}m ({(pendingMinutes / 60).toFixed(2)}h)
                    </span>
                  </span>
                ) : (
                  <span>Run for at least 1 min to log a partial session.</span>
                )}
              </div>

              <button
                type="button"
                onClick={handleManualLog}
                disabled={!canManualLog}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Log Session</span>
              </button>
            </div>
          </div>

          {/* Today's Pacing Context */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]/40">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[#64748B] dark:text-slate-400">
                Today&apos;s Logged Time
              </span>
              <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {formatHours(todayLoggedHours)}h
                {dailyTargetHours > 0
                  ? ` / ${formatHours(dailyTargetHours)}h target`
                  : ''}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={todayTargetPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Today's logged time against daily pace"
              className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  todayTargetPercent >= 100
                    ? 'bg-emerald-500'
                    : 'bg-[#4F46E5] dark:bg-indigo-400'
                }`}
                style={{ width: `${todayTargetPercent}%` }}
              />
            </div>
          </div>

          {/* Completion / Logging Feedback Banner */}
          {statusBanner && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
                statusBanner.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-indigo-200 bg-indigo-50 text-[#4F46E5] dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusBanner.text}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}