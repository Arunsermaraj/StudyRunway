'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  addDays,
  format,
  isValid,
  parseISO,
  startOfDay,
  subDays,
} from 'date-fns';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Layers,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { RevisionStage, StudyTopic } from '@/types/study';
import { getTopicRemainingHours, PacingMetrics } from '@/lib/pacingEngine';
import { useSlidingIndicator } from '@/hooks/useSlidingIndicator';

interface AnalyticsPanelProps {
  topics: StudyTopic[];
  metrics: PacingMetrics;
  dailyLogs: Record<string, number>;
  onUpdateDailyLog: (dateKey: string, totalHours: number) => void;
  dailyTargetHours?: number;
  examDate?: string;
  examTitle?: string;
  restDays?: number[];
}

type WindowDays = 7 | 14 | 30;
type LogMode = 'add' | 'set';

interface DayPoint {
  dateKey: string;
  date: Date;
  shortLabel: string;
  axisLabel: string;
  hours: number;
  isRestDay: boolean;
  isToday: boolean;
  metTarget: boolean;
}

const WINDOW_OPTIONS: WindowDays[] = [7, 14, 30];

const STAGE_META: {
  id: RevisionStage;
  label: string;
  barClass: string;
  dotClass: string;
  badgeClass: string;
}[] = [
  {
    id: 'first_pass',
    label: '1st Pass',
    barClass: 'bg-slate-400 dark:bg-slate-500',
    dotClass: 'bg-slate-400 dark:bg-slate-500',
    badgeClass:
      'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-600/50 dark:bg-slate-800/70 dark:text-slate-300',
  },
  {
    id: 'rev_1',
    label: 'Rev 1',
    barClass: 'bg-indigo-500 dark:bg-indigo-400',
    dotClass: 'bg-indigo-500 dark:bg-indigo-400',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-[#4F46E5] dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  {
    id: 'rev_2',
    label: 'Rev 2',
    barClass: 'bg-emerald-500 dark:bg-emerald-400',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
];

function roundOne(value: number): number {
  return Number(value.toFixed(1));
}

function roundTwo(value: number): number {
  return Number(value.toFixed(2));
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

function csvCell(value: string | number | boolean): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export function AnalyticsPanel({
  topics,
  metrics,
  dailyLogs,
  onUpdateDailyLog,
  dailyTargetHours,
  examDate,
  examTitle = 'Study Plan',
  restDays = [],
}: AnalyticsPanelProps) {
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState<Date | null>(null);
  const [windowDays, setWindowDays] = useState<WindowDays>(14);
  const [selectedDate, setSelectedDate] = useState('');
  const [logHoursInput, setLogHoursInput] = useState('1');
  const [logMode, setLogMode] = useState<LogMode>('add');
  const [feedback, setFeedback] = useState<string | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const rangeTrack = useSlidingIndicator(windowDays);
  const modeTrack = useSlidingIndicator(logMode);

  useEffect(() => {
    const now = startOfDay(new Date());
    setToday(now);
    setSelectedDate(format(now, 'yyyy-MM-dd'));
    setMounted(true);

    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (message: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback(message);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 2600);
  };

  const restDaySet = useMemo(
    () =>
      new Set(
        restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      ),
    [restDays]
  );

  const effectiveTarget = useMemo(() => {
    const raw =
      typeof dailyTargetHours === 'number' && Number.isFinite(dailyTargetHours)
        ? dailyTargetHours
        : metrics.hoursPerDayNeeded;
    return raw > 0 ? roundOne(raw) : 2;
  }, [dailyTargetHours, metrics.hoursPerDayNeeded]);

  const analytics = useMemo(() => {
    const stageCounts: Record<
      RevisionStage,
      { topics: number; remainingHours: number }
    > = {
      first_pass: { topics: 0, remainingHours: 0 },
      rev_1: { topics: 0, remainingHours: 0 },
      rev_2: { topics: 0, remainingHours: 0 },
    };

    for (const topic of topics) {
      const stage = topic.revisionStage ?? 'first_pass';
      stageCounts[stage].topics += 1;
      stageCounts[stage].remainingHours = roundOne(
        stageCounts[stage].remainingHours + getTopicRemainingHours(topic)
      );
    }

    const totalLoggedAll = roundTwo(
      Object.values(dailyLogs).reduce(
        (sum, val) => sum + (Number.isFinite(val) && val > 0 ? val : 0),
        0
      )
    );

    if (!today) {
      return {
        last30: [] as DayPoint[],
        chartPoints: [] as DayPoint[],
        chartMax: Math.max(2, effectiveTarget * 1.25),
        windowHours: 0,
        activeDays30: 0,
        studyDaysInWindow: 0,
        targetHitsInWindow: 0,
        hitRatePct: 0,
        avgDaily7: 0,
        todayLogged: 0,
        todayMetTarget: false,
        totalLoggedAll,
        projectedLabel: 'Calculating...',
        projectedTone: 'neutral' as 'good' | 'warn' | 'neutral',
        projectedSub: 'Based on recent 7-day pace',
        stageCounts,
      };
    }

    const todayKey = format(today, 'yyyy-MM-dd');
    const last30: DayPoint[] = [];

    for (let i = 29; i >= 0; i -= 1) {
      const d = subDays(today, i);
      const dateKey = format(d, 'yyyy-MM-dd');
      const rawHours = dailyLogs[dateKey] ?? 0;
      const hours = Number.isFinite(rawHours) ? Math.max(0, roundTwo(rawHours)) : 0;
      const isRestDay = restDaySet.has(d.getDay());
      const metTarget = hours >= effectiveTarget && effectiveTarget > 0;

      last30.push({
        dateKey,
        date: d,
        shortLabel: format(d, 'EEE, MMM d'),
        axisLabel: format(d, 'MMM d'),
        hours,
        isRestDay,
        isToday: dateKey === todayKey,
        metTarget,
      });
    }

    const chartPoints = last30.slice(30 - windowDays);
    const maxHours = Math.max(...chartPoints.map((p) => p.hours), 0);
    const chartMax = Math.max(2, maxHours * 1.15, effectiveTarget * 1.25);
    const windowHours = roundTwo(
      chartPoints.reduce((sum, p) => sum + p.hours, 0)
    );

    const activeDays30 = last30.filter((p) => p.hours > 0).length;
    const studyDaysInWindow = chartPoints.filter(
      (p) => !p.isRestDay || p.hours > 0
    ).length;
    const targetHitsInWindow = chartPoints.filter((p) => p.metTarget).length;
    const hitRatePct =
      studyDaysInWindow > 0
        ? Math.min(100, Math.round((targetHitsInWindow / studyDaysInWindow) * 100))
        : 0;

    const last7 = last30.slice(23);
    const total7 = last7.reduce((sum, p) => sum + p.hours, 0);
    const avgDaily7 = roundTwo(total7 / 7);
    const todayPoint = last30[last30.length - 1];
    const todayLogged = todayPoint?.hours ?? 0;
    const todayMetTarget = Boolean(todayPoint?.metTarget);

    let projectedLabel = 'Log study hours';
    let projectedTone: 'good' | 'warn' | 'neutral' = 'neutral';
    let projectedSub = 'Add logs to forecast finish date';

    if (topics.length > 0 && metrics.remainingHours === 0) {
      projectedLabel = 'All Done!';
      projectedTone = 'good';
      projectedSub = 'Every syllabus topic is complete';
    } else if (avgDaily7 > 0) {
      const daysNeeded = Math.ceil(metrics.remainingHours / avgDaily7);
      const finishDate = addDays(today, daysNeeded);
      projectedLabel = format(finishDate, 'MMM d, yyyy');

      if (examDate && isValid(parseISO(examDate))) {
        const parsedExam = startOfDay(parseISO(examDate));
        if (finishDate <= parsedExam) {
          projectedTone = 'good';
          projectedSub = `At ${formatHours(avgDaily7)}h/day avg • before exam`;
        } else {
          projectedTone = 'warn';
          projectedSub = `At ${formatHours(avgDaily7)}h/day avg • after exam date`;
        }
      } else {
        projectedSub = `At ${formatHours(avgDaily7)}h/day 7-day average`;
      }
    }

    return {
      last30,
      chartPoints,
      chartMax,
      windowHours,
      activeDays30,
      studyDaysInWindow,
      targetHitsInWindow,
      hitRatePct,
      avgDaily7,
      todayLogged,
      todayMetTarget,
      totalLoggedAll,
      projectedLabel,
      projectedTone,
      projectedSub,
      stageCounts,
    };
  }, [topics, metrics.remainingHours, dailyLogs, today, restDaySet, effectiveTarget, windowDays, examDate]);

  const selectedDateCurrentHours = useMemo(() => {
    if (!selectedDate) return 0;
    const raw = dailyLogs[selectedDate] ?? 0;
    return Number.isFinite(raw) ? Math.max(0, roundTwo(raw)) : 0;
  }, [dailyLogs, selectedDate]);

  const selectedDateLabel = useMemo(() => {
    if (!selectedDate) return 'Selected day';
    const parsed = parseISO(selectedDate);
    return isValid(parsed) ? format(parsed, 'EEE, MMM d, yyyy') : selectedDate;
  }, [selectedDate]);

  const targetLineBottomPct = useMemo(() => {
    if (analytics.chartMax <= 0) return 0;
    return Math.max(4, Math.min(96, (effectiveTarget / analytics.chartMax) * 100));
  }, [effectiveTarget, analytics.chartMax]);

  const handleApplyManualLog = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDate || !isValid(parseISO(selectedDate))) {
      showFeedback('Pick a valid date first.');
      return;
    }

    const parsed = Number.parseFloat(logHoursInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showFeedback('Enter 0 or a positive number of hours.');
      return;
    }

    const nextTotal =
      logMode === 'add'
        ? Math.min(24, roundTwo(selectedDateCurrentHours + parsed))
        : Math.min(24, roundTwo(parsed));

    onUpdateDailyLog(selectedDate, nextTotal);
    showFeedback(
      logMode === 'add'
        ? `Added ${formatHours(parsed)}h (${formatHours(nextTotal)}h total).`
        : `Set ${selectedDateLabel} to ${formatHours(nextTotal)}h.`
    );
  };

  const handleQuickAdd = (delta: number) => {
    const targetDate =
      selectedDate && isValid(parseISO(selectedDate))
        ? selectedDate
        : format(new Date(), 'yyyy-MM-dd');
    const current = Number.isFinite(dailyLogs[targetDate])
      ? Math.max(0, dailyLogs[targetDate])
      : 0;
    const nextTotal = Math.min(24, roundTwo(current + delta));
    onUpdateDailyLog(targetDate, nextTotal);
    setSelectedDate(targetDate);
    showFeedback(`+${formatHours(delta)}h logged (${formatHours(nextTotal)}h total).`);
  };

  const handleClearDate = () => {
    if (!selectedDate) return;
    onUpdateDailyLog(selectedDate, 0);
    showFeedback(`Cleared hours for ${selectedDateLabel}.`);
  };

  const handleExportCsv = () => {
    const header = 'Date,Day,HoursLogged,DailyTarget,MetTarget,RestDay';
    const sortedKeys = Array.from(
      new Set([
        ...analytics.last30.map((p) => p.dateKey),
        ...Object.keys(dailyLogs).filter((k) => (dailyLogs[k] ?? 0) > 0),
      ])
    ).sort();

    const rows = sortedKeys.map((dateKey) => {
      const parsed = parseISO(dateKey);
      const dayLabel = isValid(parsed) ? format(parsed, 'EEEE') : '';
      const hours = Number.isFinite(dailyLogs[dateKey])
        ? Math.max(0, roundTwo(dailyLogs[dateKey]))
        : 0;
      const isRest = isValid(parsed) ? restDaySet.has(parsed.getDay()) : false;
      const met = hours >= effectiveTarget && effectiveTarget > 0;
      return [
        csvCell(dateKey),
        csvCell(dayLabel),
        hours,
        effectiveTarget,
        met ? 'Yes' : 'No',
        isRest ? 'Yes' : 'No',
      ].join(',');
    });

    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const slug =
      examTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'studyrunway';
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}-study-logs.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showFeedback('Exported study logs CSV.');
  };

  const getHeatmapClass = (point: DayPoint): string => {
    if (point.hours <= 0) {
      return point.isRestDay
        ? 'bg-slate-100/70 border-dashed border-slate-300 dark:bg-[#0B1120] dark:border-slate-700'
        : 'bg-[#F1F5F9] border-[#E2E8F0] dark:bg-[#1E293B]/60 dark:border-[#1E293B]';
    }
    const ratio = effectiveTarget > 0 ? point.hours / effectiveTarget : 1;
    if (ratio >= 1.25) {
      return 'bg-emerald-600 border-emerald-700 text-white dark:bg-emerald-500 dark:border-emerald-400';
    }
    if (ratio >= 1) {
      return 'bg-emerald-400 border-emerald-500 text-emerald-950 dark:bg-emerald-600/90 dark:border-emerald-500 dark:text-white';
    }
    if (ratio >= 0.5) {
      return 'bg-indigo-300 border-indigo-400 text-indigo-950 dark:bg-indigo-500/70 dark:border-indigo-400 dark:text-white';
    }
    return 'bg-indigo-100 border-indigo-200 text-indigo-900 dark:bg-indigo-950/90 dark:border-indigo-700 dark:text-indigo-200';
  };

  return (
    <section aria-label="Study analytics" className="space-y-4">
      {/* Top 4 Analytics KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <article className="print-card animate-stagger-in rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition-colors duration-[140ms] dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            <span>Study Streak</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A] dark:text-white">
            {mounted ? metrics.streakDays : 0}
            <span className="ml-1 font-sans text-xs font-medium text-[#64748B] dark:text-slate-400">
              {metrics.streakDays === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            {mounted ? `${analytics.activeDays30} active in last 30d` : 'Checking logs...'}
          </p>
        </article>

        <article
          className="print-card animate-stagger-in rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition-colors duration-[140ms] dark:border-[#1E293B] dark:bg-[#0F172A]"
          style={{ animationDelay: '28ms' }}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <Clock className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
            <span>Total Logged</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A] dark:text-white">
            {formatHours(analytics.totalLoggedAll)}
            <span className="ml-1 font-sans text-xs font-medium text-[#64748B] dark:text-slate-400">
              hrs
            </span>
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            {mounted ? `${formatHours(analytics.todayLogged)}h logged today` : 'Calculating...'}
          </p>
        </article>

        <article
          className={`print-card animate-stagger-in rounded-2xl border bg-white p-4 shadow-xs transition-colors duration-[140ms] dark:bg-[#0F172A] ${
            mounted && analytics.todayMetTarget
              ? 'animate-goal-pulse border-emerald-300 dark:border-emerald-500/50'
              : 'border-[#E2E8F0] dark:border-[#1E293B]'
          }`}
          style={{ animationDelay: '56ms' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
              <Target className="h-3.5 w-3.5 text-emerald-500" />
              <span>Target Hit</span>
            </span>
            {mounted && analytics.todayMetTarget && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                <span>Today hit</span>
              </span>
            )}
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A] dark:text-white">
            {mounted ? `${analytics.hitRatePct}%` : '0%'}
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            {mounted
              ? `${analytics.targetHitsInWindow}/${analytics.studyDaysInWindow} days ≥ ${formatHours(effectiveTarget)}h`
              : `Goal: ${formatHours(effectiveTarget)}h/day`}
          </p>
        </article>

        <article
          className="print-card animate-stagger-in rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition-colors duration-[140ms] dark:border-[#1E293B] dark:bg-[#0F172A]"
          style={{ animationDelay: '84ms' }}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <TrendingUp
              className={`h-3.5 w-3.5 ${
                analytics.projectedTone === 'good'
                  ? 'text-emerald-500'
                  : analytics.projectedTone === 'warn'
                    ? 'text-rose-500'
                    : 'text-[#4F46E5] dark:text-indigo-400'
              }`}
            />
            <span>Projected Finish</span>
          </div>
          <p className="mt-2 truncate font-mono text-xl font-bold text-[#0F172A] dark:text-white">
            {analytics.projectedLabel}
          </p>
          <p className="mt-1 truncate text-xs text-[#64748B] dark:text-slate-400">
            {analytics.projectedSub}
          </p>
        </article>
      </div>

      {/* Main Chart + Manual Entry Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Daily Study Hours Chart */}
        <article className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors duration-[140ms] lg:col-span-8 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-white">
                <BarChart3 className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
                <span>Daily Study Hours</span>
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                {formatHours(analytics.windowHours)}h logged over the last {windowDays} days • Click any bar to edit
              </p>
            </div>

            <div className="no-print flex items-center gap-2">
              <div
                ref={rangeTrack.containerRef}
                role="tablist"
                aria-label="Chart date range"
                className="relative inline-flex rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-0.5 dark:border-[#334155] dark:bg-[#0B1120]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 rounded-md bg-[#4F46E5] shadow-xs"
                  style={rangeTrack.indicatorStyle}
                />
                {WINDOW_OPTIONS.map((days) => {
                  const active = windowDays === days;
                  return (
                    <button
                      key={days}
                      ref={rangeTrack.registerRef(days)}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setWindowDays(days)}
                      className={`btn-press relative z-10 rounded-md px-2.5 py-1 text-xs font-semibold ${
                        active
                          ? rangeTrack.ready
                            ? 'text-white'
                            : 'bg-[#4F46E5] text-white shadow-xs'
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
                className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>
            </div>
          </div>

          {/* Bar Chart Stage */}
          <div className="relative mt-5 h-52 rounded-xl border border-[#E2E8F0]/70 bg-[#F8FAFC] px-3 pt-5 pb-3 dark:border-[#1E293B] dark:bg-[#0B1120]">
            {/* Target Dashed Line */}
            {mounted && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-3 left-3 z-10 border-t border-dashed border-emerald-500/70 dark:border-emerald-400/60"
                style={{ bottom: `calc(${targetLineBottomPct}% + 12px)` }}
              >
                <span className="absolute -top-2.5 right-0 rounded bg-[#F8FAFC] px-1 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-[#0B1120] dark:text-emerald-300">
                  Target {formatHours(effectiveTarget)}h
                </span>
              </div>
            )}

            <div
              key={`bars-${windowDays}`}
              className="relative z-20 flex h-full items-end gap-1 sm:gap-1.5"
            >
              {mounted &&
                analytics.chartPoints.map((pt, idx) => {
                  const scaleY =
                    pt.hours > 0
                      ? Math.max(0.04, Math.min(1, pt.hours / analytics.chartMax))
                      : 0.025;
                  const isSelected = selectedDate === pt.dateKey;
                  const barColorClass = pt.metTarget
                    ? 'bg-emerald-500 dark:bg-emerald-400'
                    : pt.hours > 0
                      ? 'bg-[#4F46E5] dark:bg-indigo-400'
                      : pt.isRestDay
                        ? 'bg-slate-300/70 dark:bg-slate-700/70'
                        : 'bg-slate-200 dark:bg-slate-700';

                  return (
                    <button
                      key={pt.dateKey}
                      type="button"
                      onClick={() => setSelectedDate(pt.dateKey)}
                      title={`${pt.shortLabel}: ${formatHours(pt.hours)}h${
                        pt.isRestDay ? ' (Rest day)' : ''
                      }`}
                      aria-label={`${pt.shortLabel}: ${formatHours(pt.hours)} hours`}
                      className={`group relative flex h-full flex-1 flex-col items-center justify-end rounded-md focus:outline-none ${
                        isSelected
                          ? 'ring-2 ring-[#4F46E5]/50 ring-offset-1 ring-offset-[#F8FAFC] dark:ring-indigo-300/60 dark:ring-offset-[#0B1120]'
                          : ''
                      }`}
                    >
                      <div
                        className={`animate-bar-rise h-full w-full max-w-[34px] origin-bottom rounded-t-md transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:brightness-110 ${barColorClass}`}
                        style={
                          {
                            transform: `scaleY(${scaleY})`,
                            '--bar-scale': scaleY,
                            animationDelay: `${Math.min(idx * 18, 180)}ms`,
                          } as CSSProperties
                        }
                      />
                    </button>
                  );
                })}
            </div>
          </div>

          {mounted && analytics.chartPoints.length > 0 && (
            <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#64748B] dark:text-slate-400">
              <span>{analytics.chartPoints[0].axisLabel}</span>
              <span>
                {analytics.chartPoints[Math.floor(analytics.chartPoints.length / 2)].axisLabel}
              </span>
              <span>Today</span>
            </div>
          )}
        </article>

        {/* Manual Daily Log Card */}
        <article className="no-print rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors duration-[140ms] lg:col-span-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-white">
            <Calendar className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            <span>Log Study Hours</span>
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            {selectedDateLabel} •{' '}
            <span className="font-mono font-semibold text-[#0F172A] dark:text-slate-200">
              {formatHours(selectedDateCurrentHours)}h
            </span>{' '}
            logged
          </p>

          <form onSubmit={handleApplyManualLog} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="analytics-log-date"
                className="mb-1 block text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400"
              >
                Date
              </label>
              <input
                id="analytics-log-date"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0F172A]"
              />
            </div>

            <div>
              <label
                htmlFor="analytics-log-hours"
                className="mb-1 block text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400"
              >
                Hours
              </label>
              <input
                id="analytics-log-hours"
                type="number"
                min="0"
                max="24"
                step="0.25"
                value={logHoursInput}
                onChange={(e) => setLogHoursInput(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0F172A]"
              />
            </div>

            {/* Sliding Add / Set Mode Switch */}
            <div
              ref={modeTrack.containerRef}
              role="tablist"
              aria-label="Log entry mode"
              className="relative grid grid-cols-2 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-0.5 dark:border-[#334155] dark:bg-[#0B1120]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 rounded-md bg-[#4F46E5] shadow-xs"
                style={modeTrack.indicatorStyle}
              />
              <button
                ref={modeTrack.registerRef('add')}
                type="button"
                role="tab"
                aria-selected={logMode === 'add'}
                onClick={() => setLogMode('add')}
                className={`btn-press relative z-10 rounded-md py-1.5 text-xs font-semibold ${
                  logMode === 'add'
                    ? modeTrack.ready
                      ? 'text-white'
                      : 'bg-[#4F46E5] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Add To Day
              </button>
              <button
                ref={modeTrack.registerRef('set')}
                type="button"
                role="tab"
                aria-selected={logMode === 'set'}
                onClick={() => setLogMode('set')}
                className={`btn-press relative z-10 rounded-md py-1.5 text-xs font-semibold ${
                  logMode === 'set'
                    ? modeTrack.ready
                      ? 'text-white'
                      : 'bg-[#4F46E5] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Set Exact
              </button>
            </div>

            {/* Quick Add Chips */}
            <div className="grid grid-cols-3 gap-1.5">
              {[0.5, 1, 2].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => handleQuickAdd(delta)}
                  className="btn-press rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 font-mono text-xs font-semibold text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                >
                  +{formatHours(delta)}h
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="btn-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{logMode === 'add' ? 'Add Hours' : 'Save Total'}</span>
              </button>
              <button
                type="button"
                onClick={handleClearDate}
                disabled={selectedDateCurrentHours === 0}
                title="Clear hours for this date"
                className="btn-press inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#64748B] hover:border-rose-300 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            </div>

            {feedback && (
              <p
                role="status"
                aria-live="polite"
                className="animate-stagger-in flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{feedback}</span>
              </p>
            )}
          </form>
        </article>
      </div>

      {/* Bottom Heatmap + Revision Stage Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 30-Day Consistency Heatmap */}
        <article className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors duration-[140ms] lg:col-span-6 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                30-Day Consistency Heatmap
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Each tile is one day • click to inspect or update
              </p>
            </div>
            <div className="hidden items-center gap-1 text-[10px] text-[#64748B] sm:flex dark:text-slate-400">
              <span>Less</span>
              <span className="h-2.5 w-2.5 rounded-[3px] border border-[#E2E8F0] bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#1E293B]" />
              <span className="h-2.5 w-2.5 rounded-[3px] bg-indigo-200 dark:bg-indigo-900" />
              <span className="h-2.5 w-2.5 rounded-[3px] bg-indigo-400 dark:bg-indigo-500" />
              <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-400 dark:bg-emerald-600" />
              <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-600 dark:bg-emerald-400" />
              <span>More</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-10 gap-1.5 sm:gap-2">
            {mounted &&
              analytics.last30.map((point, idx) => {
                const isSelected = selectedDate === point.dateKey;
                return (
                  <button
                    key={point.dateKey}
                    type="button"
                    onClick={() => setSelectedDate(point.dateKey)}
                    title={`${point.shortLabel}: ${formatHours(point.hours)}h${
                      point.isRestDay ? ' (Rest day)' : ''
                    }`}
                    aria-label={`${point.shortLabel}: ${formatHours(point.hours)} hours`}
                    className={`animate-stagger-in btn-press flex aspect-square items-center justify-center rounded-lg border font-mono text-[10px] font-semibold ${getHeatmapClass(
                      point
                    )} ${
                      isSelected
                        ? 'ring-2 ring-[#4F46E5] ring-offset-1 ring-offset-white dark:ring-indigo-300 dark:ring-offset-[#0F172A]'
                        : ''
                    }`}
                    style={{ animationDelay: `${Math.min(idx * 6, 160)}ms` }}
                  >
                    {format(point.date, 'd')}
                  </button>
                );
              })}
          </div>
        </article>

        {/* Revision Stage Readiness */}
        <article className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors duration-[140ms] lg:col-span-6 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-white">
                <Layers className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
                <span>Revision Stage Readiness</span>
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Distribution of {topics.length} {topics.length === 1 ? 'topic' : 'topics'} across study passes
              </p>
            </div>
          </div>

          <div
            className="relative mt-4 h-3 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]"
            role="img"
            aria-label="Distribution of topics across revision stages"
          >
            {(() => {
              let offsetPct = 0;
              return STAGE_META.map((stage) => {
                const count = analytics.stageCounts[stage.id].topics;
                const fraction = topics.length > 0 ? count / topics.length : 0;
                const currentOffset = offsetPct;
                offsetPct += fraction * 100;
                return (
                  <div
                    key={`seg-${stage.id}`}
                    title={`${stage.label}: ${count} topic(s) (${Math.round(fraction * 100)}%)`}
                    className={`absolute inset-y-0 left-0 w-full origin-left transition-transform duration-[260ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${stage.barClass}`}
                    style={{
                      transform: `translate3d(${currentOffset}%, 0, 0) scaleX(${fraction})`,
                    }}
                  />
                );
              });
            })()}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {STAGE_META.map((stage) => {
              const info = analytics.stageCounts[stage.id];
              const pct =
                topics.length > 0 ? Math.round((info.topics / topics.length) * 100) : 0;
              return (
                <div
                  key={stage.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#0B1120]"
                >
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${stage.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${stage.dotClass}`} />
                    {stage.label}
                  </span>
                  <p className="mt-2 font-mono text-lg font-bold text-[#0F172A] dark:text-white">
                    {info.topics}
                    <span className="ml-1 font-sans text-xs font-medium text-[#64748B] dark:text-slate-400">
                      ({pct}%)
                    </span>
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    {formatHours(info.remainingHours)}h left
                  </p>
                </div>
              );
            })}
          </div>
        </article>
      </div>
    </section>
  );
}