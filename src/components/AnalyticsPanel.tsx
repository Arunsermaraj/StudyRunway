'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  CalendarCheck2,
  Check,
  Download,
  Flame,
  Layers,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { RevisionStage, StudyTopic } from '@/types/study';
import {
  PacingMetrics,
  getTopicCompletedHours,
  getTopicRemainingHours,
} from '@/lib/pacingEngine';

export type AnalyticsWindow = 7 | 14 | 30;
type ManualLogMode = 'add' | 'set';

interface AnalyticsPanelProps {
  topics: StudyTopic[];
  metrics: PacingMetrics;
  /** Map of local date keys (YYYY-MM-DD) to logged study hours */
  dailyLogs?: Record<string, number>;
  /** Called with the updated total hours for a given YYYY-MM-DD key */
  onUpdateDailyLog?: (dateKey: string, totalHours: number) => void;
  dailyTargetHours?: number;
  examDate?: string;
  examTitle?: string;
  restDays?: number[];
}

interface DayDataPoint {
  dateKey: string;
  date: Date;
  weekdayShort: string;
  shortLabel: string;
  hours: number;
  isToday: boolean;
  isRestDay: boolean;
  metTarget: boolean;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const QUICK_ADD_OPTIONS = [0.5, 1, 2] as const;

const STAGE_META: {
  id: RevisionStage;
  label: string;
  barClass: string;
  badgeClass: string;
}[] = [
  {
    id: 'first_pass',
    label: '1st Pass',
    barClass: 'bg-slate-400 dark:bg-slate-500',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600/50 dark:bg-slate-800 dark:text-slate-300',
  },
  {
    id: 'rev_1',
    label: 'Rev 1',
    barClass: 'bg-[#4F46E5] dark:bg-indigo-400',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-[#4F46E5] dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  {
    id: 'rev_2',
    label: 'Rev 2',
    barClass: 'bg-emerald-500 dark:bg-emerald-400',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
];

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, roundTwo(value)) : 0;
  if (Number.isInteger(safe)) return String(safe);
  const oneDecimal = Math.round(safe * 10) / 10;
  if (Math.abs(safe - oneDecimal) < 0.01) return oneDecimal.toFixed(1);
  return safe.toFixed(2);
}

function getLocalTodayNoon(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
}

function parseIsoDateNoon(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  const parsed = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
}

function addDays(base: Date, delta: number): Date {
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + delta,
    12,
    0,
    0,
    0
  );
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getSanitizedHours(raw: number | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return roundTwo(Math.min(24, raw));
}

function computeStreaks(
  logs: Record<string, number>,
  today: Date
): { currentStreak: number; bestStreak: number } {
  const todayKey = toDateKey(today);
  const startOffset = getSanitizedHours(logs[todayKey]) > 0 ? 0 : -1;

  let currentStreak = 0;
  for (let offset = startOffset; offset >= -3650; offset -= 1) {
    const key = toDateKey(addDays(today, offset));
    if (getSanitizedHours(logs[key]) > 0) {
      currentStreak += 1;
    } else {
      break;
    }
  }

  const activeDates = Object.entries(logs)
    .filter(([, hrs]) => getSanitizedHours(hrs) > 0)
    .map(([key]) => parseIsoDateNoon(key))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());

  let bestStreak = 0;
  let running = 0;
  let prevDate: Date | null = null;

  for (const date of activeDates) {
    if (prevDate === null) {
      running = 1;
    } else {
      const diffDays = Math.round((date.getTime() - prevDate.getTime()) / 86_400_000);
      if (diffDays === 1) {
        running += 1;
      } else if (diffDays > 1) {
        running = 1;
      }
    }
    if (running > bestStreak) bestStreak = running;
    prevDate = date;
  }

  return { currentStreak, bestStreak };
}

function getHeatClass(hours: number, target: number): string {
  if (hours <= 0) return 'bg-[#E2E8F0]/70 dark:bg-[#1E293B]';
  if (target > 0 && hours >= target) {
    return 'bg-emerald-500 dark:bg-emerald-400';
  }
  const ratio = target > 0 ? hours / target : hours / 4;
  if (ratio >= 0.65) return 'bg-[#4F46E5] dark:bg-indigo-400';
  if (ratio >= 0.3) return 'bg-indigo-300 dark:bg-indigo-600/80';
  return 'bg-indigo-200 dark:bg-indigo-800/80';
}

export function AnalyticsPanel({
  topics,
  metrics,
  dailyLogs = {},
  onUpdateDailyLog,
  dailyTargetHours,
  examDate,
  examTitle = 'StudyRunway',
  restDays = [],
}: AnalyticsPanelProps) {
  const [mounted, setMounted] = useState(false);
  const [windowDays, setWindowDays] = useState<AnalyticsWindow>(14);
  const [selectedDateKey, setSelectedDateKey] = useState('');
  const [logMode, setLogMode] = useState<ManualLogMode>('add');
  const [hoursInput, setHoursInput] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [exportedCsv, setExportedCsv] = useState(false);

  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    setSelectedDateKey(toDateKey(getLocalTodayNoon()));
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (text: string) => {
    setFeedback(text);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 3200);
  };

  const effectiveTarget = useMemo(() => {
    const raw =
      typeof dailyTargetHours === 'number' && Number.isFinite(dailyTargetHours)
        ? dailyTargetHours
        : metrics.hoursPerDayNeeded;
    return raw > 0 ? roundTwo(raw) : 0;
  }, [dailyTargetHours, metrics.hoursPerDayNeeded]);

  const restDaySet = useMemo(
    () => new Set(restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
    [restDays]
  );

  const analytics = useMemo(() => {
    if (!mounted) return null;

    const today = getLocalTodayNoon();
    const buildSeries = (days: number): DayDataPoint[] => {
      const points: DayDataPoint[] = [];
      for (let offset = -(days - 1); offset <= 0; offset += 1) {
        const date = addDays(today, offset);
        const key = toDateKey(date);
        const hours = getSanitizedHours(dailyLogs[key]);
        points.push({
          dateKey: key,
          date,
          weekdayShort: WEEKDAY_SHORT[date.getDay()],
          shortLabel: formatShortDate(date),
          hours,
          isToday: offset === 0,
          isRestDay: restDaySet.has(date.getDay()),
          metTarget: effectiveTarget > 0 && hours >= effectiveTarget,
        });
      }
      return points;
    };

    const last30 = buildSeries(30);
    const visibleSeries = last30.slice(30 - windowDays);
    const last7 = last30.slice(23);

    const windowTotal = roundTwo(
      visibleSeries.reduce((sum, pt) => sum + pt.hours, 0)
    );
    const windowAverage = roundTwo(windowTotal / windowDays);
    const windowActiveDays = visibleSeries.filter((pt) => pt.hours > 0).length;
    const windowTargetEligible = visibleSeries.filter(
      (pt) => !pt.isRestDay || pt.hours > 0
    );
    const windowTargetHits = windowTargetEligible.filter((pt) => pt.metTarget).length;

    const last7Total = roundTwo(last7.reduce((sum, pt) => sum + pt.hours, 0));
    const last7Avg = roundTwo(last7Total / 7);

    const maxLoggedInWindow = visibleSeries.reduce(
      (max, pt) => Math.max(max, pt.hours),
      0
    );
    const chartMax = Math.max(
      2,
      Math.ceil(Math.max(effectiveTarget * 1.25, maxLoggedInWindow))
    );
    const targetLinePct =
      effectiveTarget > 0
        ? Math.min(95, Math.max(5, (effectiveTarget / chartMax) * 100))
        : null;

    const { currentStreak, bestStreak } = computeStreaks(dailyLogs, today);

    // Projected completion date based on 7-day rolling average
    const parsedExam = parseIsoDateNoon(examDate);
    let projectedHeadline = '—';
    let projectedSub = 'Log hours to forecast completion';
    let projectedTone: 'neutral' | 'good' | 'warn' | 'bad' = 'neutral';

    if (metrics.totalHours > 0 && metrics.remainingHours === 0) {
      projectedHeadline = 'Done';
      projectedSub = 'All syllabus topics completed';
      projectedTone = 'good';
    } else if (last7Avg > 0) {
      const daysNeeded = Math.ceil(metrics.remainingHours / last7Avg);
      if (daysNeeded > 365) {
        projectedHeadline = '1+ yr';
        projectedSub = `At ${formatHours(last7Avg)}h/day 7-day average`;
        projectedTone = 'bad';
      } else {
        const projectedDate = addDays(today, Math.max(0, daysNeeded - 1));
        projectedHeadline = formatShortDate(projectedDate);
        if (parsedExam) {
          const bufferDays = Math.round(
            (parsedExam.getTime() - projectedDate.getTime()) / 86_400_000
          );
          if (bufferDays > 0) {
            projectedSub = `${bufferDays}d before exam at ${formatHours(last7Avg)}h/day`;
            projectedTone = 'good';
          } else if (bufferDays === 0) {
            projectedSub = `Finishes on exam day at ${formatHours(last7Avg)}h/day`;
            projectedTone = 'warn';
          } else {
            projectedSub = `${Math.abs(bufferDays)}d past exam at ${formatHours(last7Avg)}h/day`;
            projectedTone = 'bad';
          }
        } else {
          projectedSub = `~${daysNeeded}d left at ${formatHours(last7Avg)}h/day`;
          projectedTone = 'neutral';
        }
      }
    }

    // Revision stage readiness summary
    const stageCounts: Record<
      RevisionStage,
      { topics: number; done: number; completedHours: number; remainingHours: number }
    > = {
      first_pass: { topics: 0, done: 0, completedHours: 0, remainingHours: 0 },
      rev_1: { topics: 0, done: 0, completedHours: 0, remainingHours: 0 },
      rev_2: { topics: 0, done: 0, completedHours: 0, remainingHours: 0 },
    };

    for (const topic of topics) {
      const stage: RevisionStage = topic.revisionStage ?? 'first_pass';
      const bucket = stageCounts[stage];
      bucket.topics += 1;
      if (topic.status === 'done') bucket.done += 1;
      bucket.completedHours += getTopicCompletedHours(topic);
      bucket.remainingHours += getTopicRemainingHours(topic);
    }

    const totalLoggedAllTime = roundTwo(
      Math.max(
        metrics.totalLoggedHours,
        Object.values(dailyLogs).reduce((sum, val) => sum + getSanitizedHours(val), 0)
      )
    );

    return {
      todayKey: toDateKey(today),
      last30,
      visibleSeries,
      windowTotal,
      windowAverage,
      windowActiveDays,
      windowTargetHits,
      windowTargetDenominator: windowTargetEligible.length,
      chartMax,
      targetLinePct,
      currentStreak: Math.max(currentStreak, metrics.streakDays),
      bestStreak: Math.max(bestStreak, metrics.streakDays),
      totalLoggedAllTime,
      projectedHeadline,
      projectedSub,
      projectedTone,
      stageCounts,
    };
  }, [mounted, dailyLogs, windowDays, effectiveTarget, restDaySet, examDate, metrics, topics]);

  const selectedDateHours = selectedDateKey
    ? getSanitizedHours(dailyLogs[selectedDateKey])
    : 0;

  const commitManualUpdate = (targetHours: number, description: string) => {
    if (!onUpdateDailyLog || !selectedDateKey) return;
    const clamped = roundTwo(Math.max(0, Math.min(24, targetHours)));
    onUpdateDailyLog(selectedDateKey, clamped);
    setError(null);
    showFeedback(description);
  };

  const handleManualSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!onUpdateDailyLog) return;

    if (!parseIsoDateNoon(selectedDateKey)) {
      setError('Pick a valid date to log study hours.');
      return;
    }

    const parsed = Number.parseFloat(hoursInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Enter a valid number of hours (0 or greater).');
      return;
    }
    if (logMode === 'add' && parsed === 0) {
      setError('Enter more than 0 hours to add.');
      return;
    }

    const nextTotal =
      logMode === 'add'
        ? roundTwo(Math.min(24, selectedDateHours + parsed))
        : roundTwo(Math.min(24, parsed));

    commitManualUpdate(
      nextTotal,
      logMode === 'add'
        ? `Added ${formatHours(parsed)}h on ${selectedDateKey} (total ${formatHours(nextTotal)}h).`
        : `Set ${selectedDateKey} to ${formatHours(nextTotal)}h.`
    );
  };

  const handleQuickAdd = (delta: number) => {
    if (!onUpdateDailyLog || !selectedDateKey) return;
    const nextTotal = roundTwo(Math.min(24, selectedDateHours + delta));
    commitManualUpdate(
      nextTotal,
      `Added ${formatHours(delta)}h on ${selectedDateKey} (total ${formatHours(nextTotal)}h).`
    );
  };

  const handleClearSelectedDay = () => {
    if (!onUpdateDailyLog || !selectedDateKey) return;
    commitManualUpdate(0, `Cleared logged hours for ${selectedDateKey}.`);
  };

  const handleExportCsv = () => {
    const entries = Object.entries(dailyLogs)
      .filter(([key, hrs]) => Boolean(parseIsoDateNoon(key)) && getSanitizedHours(hrs) > 0)
      .sort(([a], [b]) => a.localeCompare(b));

    const lines = ['date,hours_logged,daily_target,met_target'];
    for (const [dateKey, hrs] of entries) {
      const clean = getSanitizedHours(hrs);
      const met = effectiveTarget > 0 ? (clean >= effectiveTarget ? 'yes' : 'no') : '';
      lines.push(`${dateKey},${clean},${effectiveTarget || ''},${met}`);
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = examTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'study-log';
    link.href = url;
    link.download = `${safeName}-study-log.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportedCsv(true);
    window.setTimeout(() => setExportedCsv(false), 2000);
  };

  if (!mounted || !analytics) {
    return (
      <section
        aria-label="Study analytics"
        className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-[#64748B] dark:text-slate-400">
          <BarChart3 className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
          <span>Loading study analytics...</span>
        </div>
      </section>
    );
  }

  const totalLoggedEntries = Object.values(dailyLogs).filter(
    (hrs) => getSanitizedHours(hrs) > 0
  ).length;
  const hitRatePct =
    analytics.windowTargetDenominator > 0
      ? Math.round(
          (analytics.windowTargetHits / analytics.windowTargetDenominator) * 100
        )
      : 0;

  const projectionColor =
    analytics.projectedTone === 'good'
      ? 'text-emerald-600 dark:text-emerald-400'
      : analytics.projectedTone === 'bad'
        ? 'text-rose-600 dark:text-rose-400'
        : analytics.projectedTone === 'warn'
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-[#0F172A] dark:text-[#F1F5F9]';

  return (
    <section
      aria-label="Study analytics and logging"
      className="print-card space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            <BarChart3 className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            <span>Study Analytics</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Track daily consistency, compare logged hours against pace, and forecast your finish date.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Analytics time range"
            className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#1E293B]"
          >
            {([7, 14, 30] as const).map((days) => {
              const active = windowDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWindowDays(days)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-[#4F46E5] shadow-xs dark:bg-[#0F172A] dark:text-indigo-300'
                      : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {days}d
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={totalLoggedEntries === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
          >
            {exportedCsv ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Saved CSV</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Flame
                className={`h-3.5 w-3.5 ${
                  analytics.currentStreak > 0
                    ? 'text-orange-500 dark:text-orange-400'
                    : 'text-[#64748B] dark:text-slate-400'
                }`}
              />
              <span>Streak</span>
            </span>
            <span className="font-mono text-[10px] normal-case">
              Best: {analytics.bestStreak}d
            </span>
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              analytics.currentStreak > 0
                ? 'text-orange-600 dark:text-orange-400'
                : 'text-[#0F172A] dark:text-[#F1F5F9]'
            }`}
          >
            {analytics.currentStreak}d
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            {formatHours(analytics.totalLoggedAllTime)}h logged overall
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
              <span>Last {windowDays}d</span>
            </span>
            <span className="font-mono text-[10px] normal-case">
              {analytics.windowActiveDays} active
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {formatHours(analytics.windowTotal)}h
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            Avg {formatHours(analytics.windowAverage)}h / day
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <CalendarCheck2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Target Hit</span>
            </span>
            <span className="font-mono text-[10px] normal-case">
              {effectiveTarget > 0 ? `${formatHours(effectiveTarget)}h goal` : 'No goal'}
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A] dark:text-[#F1F5F9]">
            {effectiveTarget > 0
              ? `${analytics.windowTargetHits} / ${analytics.windowTargetDenominator}`
              : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            {effectiveTarget > 0
              ? `${hitRatePct}% of scheduled study days`
              : 'Add syllabus topics to set a target'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Projected</span>
            </span>
            <span className="text-[10px] normal-case">7d pace</span>
          </div>
          <p className={`mt-2 font-mono text-2xl font-bold tabular-nums ${projectionColor}`}>
            {analytics.projectedHeadline}
          </p>
          <p className="mt-1 truncate text-[11px] text-[#64748B] dark:text-slate-400">
            {analytics.projectedSub}
          </p>
        </div>
      </div>

      {/* Daily Hours Bar Chart */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 dark:border-[#1E293B] dark:bg-[#0B1120]/60">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Daily Study Hours ({windowDays}-Day View)
          </span>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B] dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              <span>Met goal</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#4F46E5] dark:bg-indigo-400" />
              <span>Logged</span>
            </span>
            {effectiveTarget > 0 && (
              <span className="inline-flex items-center gap-1">
                <Target className="h-3 w-3 text-amber-500" />
                <span>Goal: {formatHours(effectiveTarget)}h</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          {/* Y-Axis labels */}
          <div className="flex h-44 shrink-0 flex-col justify-between pb-6 text-right font-mono text-[10px] text-[#64748B] dark:text-slate-400">
            <span>{analytics.chartMax}h</span>
            <span>{formatHours(analytics.chartMax / 2)}h</span>
            <span>0h</span>
          </div>

          {/* Chart Bars Area */}
          <div className="relative min-w-0 flex-1">
            <div className="relative h-44 pb-6">
              {/* Grid lines */}
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
                <div className="border-t border-[#E2E8F0] dark:border-[#1E293B]" />
                <div className="border-t border-[#E2E8F0]/70 dark:border-[#1E293B]/80" />
                <div className="border-t border-[#CBD5E1] dark:border-[#334155]" />
              </div>

              {/* Target reference line */}
              {analytics.targetLinePct !== null && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-amber-500/80"
                  style={{
                    bottom: `calc(1.5rem + (100% - 1.5rem) * ${analytics.targetLinePct / 100})`,
                  }}
                />
              )}

              {/* Bars */}
              <div className="relative z-20 flex h-full items-end gap-1 sm:gap-1.5">
                {analytics.visibleSeries.map((pt, idx) => {
                  const heightPct =
                    pt.hours > 0
                      ? Math.max(4, Math.min(100, (pt.hours / analytics.chartMax) * 100))
                      : 0;
                  const isSelected = selectedDateKey === pt.dateKey;
                  const showLabel =
                    windowDays === 7 ||
                    (windowDays === 14 && (idx % 2 === 0 || pt.isToday)) ||
                    (windowDays === 30 && (idx % 5 === 0 || pt.isToday));

                  const barColorClass = pt.metTarget
                    ? 'bg-emerald-500 hover:bg-emerald-600 dark:bg-emerald-400 dark:hover:bg-emerald-300'
                    : pt.hours > 0
                      ? 'bg-[#4F46E5] hover:bg-indigo-600 dark:bg-indigo-400 dark:hover:bg-indigo-300'
                      : pt.isRestDay
                        ? 'border border-dashed border-amber-300 bg-amber-100/50 dark:border-amber-500/40 dark:bg-amber-950/30'
                        : 'bg-[#E2E8F0]/70 hover:bg-[#CBD5E1] dark:bg-[#1E293B] dark:hover:bg-[#334155]';

                  return (
                    <button
                      key={pt.dateKey}
                      type="button"
                      onClick={() => {
                        setSelectedDateKey(pt.dateKey);
                        setError(null);
                      }}
                      title={`${pt.weekdayShort}, ${pt.shortLabel}: ${formatHours(pt.hours)}h logged${
                        pt.isRestDay ? ' (Rest day)' : ''
                      }`}
                      aria-label={`${pt.weekdayShort}, ${pt.shortLabel}: ${formatHours(pt.hours)} hours logged. Click to select date.`}
                      className="group flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                    >
                      <div className="relative flex w-full flex-1 items-end justify-center">
                        <div
                          className={`w-full max-w-[34px] rounded-t-md transition-all duration-200 ${barColorClass} ${
                            isSelected
                              ? 'ring-2 ring-[#4F46E5] ring-offset-1 ring-offset-[#F8FAFC] dark:ring-indigo-300 dark:ring-offset-[#0B1120]'
                              : ''
                          }`}
                          style={{
                            height: pt.hours > 0 ? `${heightPct}%` : '4px',
                          }}
                        />
                        {pt.hours > 0 && windowDays <= 14 && (
                          <span className="pointer-events-none absolute -top-5 hidden font-mono text-[10px] font-semibold text-[#0F172A] group-hover:block sm:block dark:text-[#F1F5F9]">
                            {formatHours(pt.hours)}
                          </span>
                        )}
                      </div>

                      <span
                        className={`mt-1.5 h-4 font-mono text-[9px] leading-4 sm:text-[10px] ${
                          pt.isToday
                            ? 'font-bold text-[#4F46E5] dark:text-indigo-300'
                            : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        {showLabel
                          ? windowDays === 7
                            ? pt.weekdayShort
                            : pt.shortLabel.replace(' ', '\u00A0')
                          : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <p className="no-print mt-2 text-[11px] text-[#64748B] dark:text-slate-400">
          Tip: Click any bar to select that date below and add or edit logged study hours.
        </p>
      </div>

      {/* Manual Study Hours Logger */}
      <div className="no-print rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold tracking-wider text-[#0F172A] uppercase dark:text-[#F1F5F9]">
              Manual Study Log
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              {selectedDateKey ? (
                <>
                  Logged on <span className="font-mono font-semibold">{selectedDateKey}</span>:{' '}
                  <span className="font-mono font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    {formatHours(selectedDateHours)}h
                  </span>
                </>
              ) : (
                'Pick a date to log offline study time.'
              )}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 dark:border-[#334155] dark:bg-[#1E293B]">
            <button
              type="button"
              aria-pressed={logMode === 'add'}
              onClick={() => setLogMode('add')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                logMode === 'add'
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Add To Day
            </button>
            <button
              type="button"
              aria-pressed={logMode === 'set'}
              onClick={() => setLogMode('set')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                logMode === 'set'
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Set Exact
            </button>
          </div>
        </div>

        <form
          onSubmit={handleManualSubmit}
          noValidate
          className="mt-3 flex flex-wrap items-end gap-2.5"
        >
          <div>
            <label
              htmlFor="analytics-log-date"
              className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300"
            >
              Date
            </label>
            <input
              id="analytics-log-date"
              type="date"
              value={selectedDateKey}
              max={analytics.todayKey}
              onChange={(e) => {
                setSelectedDateKey(e.target.value);
                setError(null);
              }}
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400"
            />
          </div>

          <div className="w-28">
            <label
              htmlFor="analytics-log-hours"
              className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300"
            >
              Hours
            </label>
            <input
              id="analytics-log-hours"
              type="number"
              min={logMode === 'add' ? '0.25' : '0'}
              max="24"
              step="0.25"
              value={hoursInput}
              onChange={(e) => {
                setHoursInput(e.target.value);
                if (error) setError(null);
              }}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400"
            />
          </div>

          <button
            type="submit"
            disabled={!onUpdateDailyLog}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{logMode === 'add' ? 'Add Hours' : 'Save Total'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            {QUICK_ADD_OPTIONS.map((delta) => (
              <button
                key={delta}
                type="button"
                disabled={!onUpdateDailyLog}
                onClick={() => handleQuickAdd(delta)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 font-mono text-xs font-semibold text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
              >
                +{delta}h
              </button>
            ))}
          </div>

          {selectedDateHours > 0 && onUpdateDailyLog && (
            <button
              type="button"
              onClick={handleClearSelectedDay}
              title={`Clear hours for ${selectedDateKey}`}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </form>

        {!onUpdateDailyLog && (
          <p className="mt-2 text-[11px] text-[#64748B] dark:text-slate-400">
            Manual logging activates once connected to <code className="font-mono">onUpdateDailyLog</code> in <code className="font-mono">page.tsx</code>.
          </p>
        )}

        {error && (
          <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{feedback}</span>
          </p>
        )}
      </div>

      {/* Bottom Row: 30-Day Consistency Strip + Revision Stage Readiness */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 30-Day Mini Heatmap */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 lg:col-span-6 dark:border-[#1E293B] dark:bg-[#0B1120]/60">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold tracking-wider text-[#0F172A] uppercase dark:text-[#F1F5F9]">
              30-Day Consistency Strip
            </h3>
            <div className="flex items-center gap-1 text-[10px] text-[#64748B] dark:text-slate-400">
              <span>Less</span>
              <span className="h-2.5 w-2.5 rounded-xs bg-[#E2E8F0]/70 dark:bg-[#1E293B]" />
              <span className="h-2.5 w-2.5 rounded-xs bg-indigo-300 dark:bg-indigo-600/80" />
              <span className="h-2.5 w-2.5 rounded-xs bg-[#4F46E5] dark:bg-indigo-400" />
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500 dark:bg-emerald-400" />
              <span>More</span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-10 gap-1.5">
            {analytics.last30.map((pt) => (
              <button
                key={`heat-${pt.dateKey}`}
                type="button"
                onClick={() => {
                  setSelectedDateKey(pt.dateKey);
                  setError(null);
                }}
                title={`${pt.weekdayShort}, ${pt.shortLabel}: ${formatHours(pt.hours)}h`}
                aria-label={`${pt.shortLabel}: ${formatHours(pt.hours)} hours`}
                className={`h-6 w-full rounded-md transition ${getHeatClass(
                  pt.hours,
                  effectiveTarget
                )} ${
                  pt.isToday
                    ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[#F8FAFC] dark:ring-offset-[#0B1120]'
                    : selectedDateKey === pt.dateKey
                      ? 'ring-2 ring-[#4F46E5] ring-offset-1 ring-offset-[#F8FAFC] dark:ring-indigo-300 dark:ring-offset-[#0B1120]'
                      : ''
                }`}
              />
            ))}
          </div>
          <p className="mt-2.5 text-[11px] text-[#64748B] dark:text-slate-400">
            Amber ring marks today. Click any tile to jump to that date.
          </p>
        </div>

        {/* Revision Stage Readiness */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 lg:col-span-6 dark:border-[#1E293B] dark:bg-[#0B1120]/60">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#0F172A] uppercase dark:text-[#F1F5F9]">
            <Layers className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
            <span>Revision Stage Readiness</span>
          </h3>

          {topics.length === 0 ? (
            <p className="mt-3 text-xs italic text-[#64748B] dark:text-slate-400">
              Add syllabus topics to track how many chapters reached Rev 1 and Rev 2.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {/* Segmented distribution bar */}
              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]"
                role="img"
                aria-label="Distribution of topics across revision stages"
              >
                {STAGE_META.map((stage) => {
                  const count = analytics.stageCounts[stage.id].topics;
                  if (count === 0) return null;
                  const pct = (count / topics.length) * 100;
                  return (
                    <div
                      key={`seg-${stage.id}`}
                      title={`${stage.label}: ${count} topic(s) (${Math.round(pct)}%)`}
                      className={`h-full transition-all duration-300 ${stage.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {STAGE_META.map((stage) => {
                  const stats = analytics.stageCounts[stage.id];
                  const pct =
                    topics.length > 0
                      ? Math.round((stats.topics / topics.length) * 100)
                      : 0;
                  return (
                    <div
                      key={stage.id}
                      className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]"
                    >
                      <span
                        className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${stage.badgeClass}`}
                      >
                        {stage.label}
                      </span>
                      <p className="mt-1.5 font-mono text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                        {stats.topics}
                        <span className="ml-1 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                          ({pct}%)
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#64748B] dark:text-slate-400">
                        {formatHours(stats.remainingHours)}h left
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}