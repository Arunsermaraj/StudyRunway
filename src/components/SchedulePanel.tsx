'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format, isValid, parseISO, startOfDay } from 'date-fns';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Copy,
  Play,
  Printer,
  Sparkles,
  Timer,
} from 'lucide-react';
import {
  ExamPlan,
  RevisionStage,
  ScheduleDay,
  ScheduleItem,
  StudyTopic,
  TopicPriority,
} from '@/types/study';
import { getTopicRemainingHours, PacingMetrics } from '@/lib/pacingEngine';
import { formatScheduleIcs } from '@/lib/exportFormatter';
import { useSlidingIndicator } from '@/hooks/useSlidingIndicator';

interface SchedulePanelProps {
  topics: StudyTopic[];
  metrics: PacingMetrics;
  examDate: string;
  examTitle?: string;
  revisionBufferDays?: number;
  restDays?: number[];
  onStartTimer?: (topic: StudyTopic) => void;
  onCycleStatus?: (topicId: string) => void;
  activeTimerTopicId?: string | null;
}

type StrategyId = 'priority' | 'interleaved' | 'weightage' | 'shortest';
type CapacityMode = 'auto' | 'cap';
type RangeFilter = 'all' | '7d' | '14d';

const STRATEGIES: { id: StrategyId; label: string; hint: string }[] = [
  { id: 'priority', label: 'Priority First', hint: 'High-priority topics scheduled earliest' },
  { id: 'interleaved', label: 'Balanced Mix', hint: 'Alternates subjects to reduce fatigue' },
  { id: 'weightage', label: 'High Marks', hint: 'Heaviest exam weightage first' },
  { id: 'shortest', label: 'Quick Wins', hint: 'Shortest topics first to build momentum' },
];

const PRIORITY_RANK: Record<TopicPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const PRIORITY_META: Record<TopicPriority, { label: string; badgeClass: string }> = {
  high: {
    label: 'High',
    badgeClass:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300',
  },
  medium: {
    label: 'Medium',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300',
  },
  low: {
    label: 'Low',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600/50 dark:bg-slate-800 dark:text-slate-300',
  },
};

const STAGE_LABEL: Record<RevisionStage, string> = {
  first_pass: '1st Pass',
  rev_1: 'Rev 1',
  rev_2: 'Rev 2',
};

function roundOne(value: number): number {
  return Number(value.toFixed(1));
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

function makeFileSlug(title: string): string {
  const cleaned = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const trimmed = cleaned.replace(/^-+/, '').replace(/-+$/, '');
  return trimmed.length > 0 ? trimmed : 'studyrunway';
}

function orderTopics(topics: StudyTopic[], strategy: StrategyId): StudyTopic[] {
  const active = topics.filter(
    (t) => t.status !== 'done' && getTopicRemainingHours(t) > 0.04
  );

  const byPriority = (a: StudyTopic, b: StudyTopic) => {
    const pDiff =
      PRIORITY_RANK[a.priority ?? 'medium'] - PRIORITY_RANK[b.priority ?? 'medium'];
    if (pDiff !== 0) return pDiff;
    const wDiff = (b.weightage ?? 0) - (a.weightage ?? 0);
    if (wDiff !== 0) return wDiff;
    return getTopicRemainingHours(b) - getTopicRemainingHours(a);
  };

  if (strategy === 'weightage') {
    return [...active].sort((a, b) => {
      const wDiff = (b.weightage ?? 0) - (a.weightage ?? 0);
      return wDiff !== 0 ? wDiff : byPriority(a, b);
    });
  }

  if (strategy === 'shortest') {
    return [...active].sort((a, b) => {
      const hDiff = getTopicRemainingHours(a) - getTopicRemainingHours(b);
      return hDiff !== 0 ? hDiff : byPriority(a, b);
    });
  }

  if (strategy === 'interleaved') {
    const groups = new Map<string, StudyTopic[]>();
    const sorted = [...active].sort(byPriority);
    for (const topic of sorted) {
      const key = topic.subject.trim() || 'General';
      const list = groups.get(key) ?? [];
      list.push(topic);
      groups.set(key, list);
    }
    const buckets = Array.from(groups.values());
    const result: StudyTopic[] = [];
    let added = true;
    while (added) {
      added = false;
      for (const bucket of buckets) {
        const next = bucket.shift();
        if (next) {
          result.push(next);
          added = true;
        }
      }
    }
    return result;
  }

  return [...active].sort(byPriority);
}

export function SchedulePanel({
  topics,
  metrics,
  examDate,
  examTitle = 'Study Plan',
  revisionBufferDays = 2,
  restDays = [],
  onStartTimer,
  onCycleStatus,
  activeTimerTopicId = null,
}: SchedulePanelProps) {
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState<Date | null>(null);
  const [strategy, setStrategy] = useState<StrategyId>('priority');
  const [capacityMode, setCapacityMode] = useState<CapacityMode>('auto');
  const [maxCapHours, setMaxCapHours] = useState<number>(4);
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [collapsedDays, setCollapsedDays] = useState<Set<string>>(() => new Set());
  const [copied, setCopied] = useState(false);
  const [poppedTopicId, setPoppedTopicId] = useState<string | null>(null);

  const copiedTimerRef = useRef<number | null>(null);
  const popTimerRef = useRef<number | null>(null);
  const capTrack = useSlidingIndicator(capacityMode);

  useEffect(() => {
    setToday(startOfDay(new Date()));
    setMounted(true);

    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
    };
  }, []);

  const topicMap = useMemo(() => {
    const map = new Map<string, StudyTopic>();
    for (const topic of topics) {
      map.set(topic.id, topic);
    }
    return map;
  }, [topics]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const topic of topics) {
      if (topic.status !== 'done' && topic.subject.trim()) {
        set.add(topic.subject.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [topics]);

  const activeSubjectFilter =
    subjectFilter !== 'all' && subjects.includes(subjectFilter)
      ? subjectFilter
      : 'all';

  const plan = useMemo(() => {
    const ordered = orderTopics(topics, strategy);
    const totalRemainingHours = roundOne(
      ordered.reduce((sum, topic) => sum + getTopicRemainingHours(topic), 0)
    );

    if (!today || ordered.length === 0) {
      return {
        days: [] as ScheduleDay[],
        overflowItems: [] as ScheduleItem[],
        overflowHours: 0,
        totalRemainingHours,
        dailyTarget: 0,
        peakDayHours: 0,
        studyDateCount: 0,
      };
    }

    const todayStr = format(today, 'yyyy-MM-dd');
    let studyDates: string[] = [];

    if (metrics.studyDates.length > 0) {
      studyDates = metrics.studyDates;
    } else if (examDate && isValid(parseISO(examDate))) {
      const restSet = new Set(
        restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      );
      const target = startOfDay(parseISO(examDate));
      const buffer = Math.max(0, Math.floor(revisionBufferDays));
      let cursor = today;
      let safety = 0;
      const maxEnd = addDays(target, -buffer);
      while (cursor < maxEnd && safety < 365) {
        if (!restSet.has(cursor.getDay())) {
          studyDates.push(format(cursor, 'yyyy-MM-dd'));
        }
        cursor = addDays(cursor, 1);
        safety += 1;
      }
    }

    if (studyDates.length === 0) {
      studyDates = [todayStr];
    }

    const autoDaily = Math.max(
      0.5,
      Math.ceil((totalRemainingHours / Math.max(1, studyDates.length)) * 10) / 10
    );
    const dailyTarget = capacityMode === 'cap' ? maxCapHours : autoDaily;

    const days: ScheduleDay[] = studyDates.map((date) => ({
      date,
      items: [],
      totalHours: 0,
    }));

    const overflowItems: ScheduleItem[] = [];
    let dayIdx = 0;

    for (const topic of ordered) {
      let rem = getTopicRemainingHours(topic);
      const priority = topic.priority ?? 'medium';
      const revisionStage = topic.revisionStage ?? 'first_pass';
      const subject = topic.subject.trim() || 'General';

      while (rem > 0.04) {
        if (dayIdx >= days.length) {
          if (capacityMode === 'auto') {
            const lastDay = days[days.length - 1];
            const chunk = roundOne(rem);
            lastDay.items.push({
              topicId: topic.id,
              title: topic.title,
              subject,
              hours: chunk,
              priority,
              revisionStage,
            });
            lastDay.totalHours = roundOne(lastDay.totalHours + chunk);
            rem = 0;
            break;
          }

          overflowItems.push({
            topicId: topic.id,
            title: topic.title,
            subject,
            hours: roundOne(rem),
            priority,
            revisionStage,
          });
          break;
        }

        const day = days[dayIdx];
        const available = roundOne(dailyTarget - day.totalHours);

        if (available < 0.25) {
          dayIdx += 1;
          continue;
        }

        const chunk = roundOne(Math.min(rem, available));
        day.items.push({
          topicId: topic.id,
          title: topic.title,
          subject,
          hours: chunk,
          priority,
          revisionStage,
        });
        day.totalHours = roundOne(day.totalHours + chunk);
        rem = roundOne(rem - chunk);

        if (day.totalHours >= dailyTarget - 0.05) {
          dayIdx += 1;
        }
      }
    }

    const activeDays = days.filter((d) => d.items.length > 0);
    const overflowHours = roundOne(
      overflowItems.reduce((sum, item) => sum + item.hours, 0)
    );
    const peakDayHours = activeDays.reduce(
      (max, d) => Math.max(max, d.totalHours),
      0
    );

    return {
      days: activeDays,
      overflowItems,
      overflowHours,
      totalRemainingHours,
      dailyTarget: roundOne(dailyTarget),
      peakDayHours: roundOne(peakDayHours),
      studyDateCount: studyDates.length,
    };
  }, [
    topics,
    strategy,
    today,
    metrics.studyDates,
    examDate,
    restDays,
    revisionBufferDays,
    capacityMode,
    maxCapHours,
  ]);

  const visibleDays = useMemo(() => {
    const sliced =
      rangeFilter === '7d'
        ? plan.days.slice(0, 7)
        : rangeFilter === '14d'
          ? plan.days.slice(0, 14)
          : plan.days;

    if (activeSubjectFilter === 'all') return sliced;

    return sliced
      .map((day) => {
        const filteredItems = day.items.filter(
          (item) => item.subject === activeSubjectFilter
        );
        return {
          ...day,
          items: filteredItems,
          totalHours: roundOne(
            filteredItems.reduce((sum, item) => sum + item.hours, 0)
          ),
        };
      })
      .filter((day) => day.items.length > 0);
  }, [plan.days, rangeFilter, activeSubjectFilter]);

  const allCollapsed =
    visibleDays.length > 0 &&
    visibleDays.every((day) => collapsedDays.has(day.date));

  const toggleDay = (dateKey: string) => {
    setCollapsedDays((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) {
        next.delete(dateKey);
      } else {
        next.add(dateKey);
      }
      return next;
    });
  };

  const handleToggleAllDays = () => {
    if (allCollapsed) {
      setCollapsedDays(new Set());
    } else {
      setCollapsedDays(new Set(visibleDays.map((d) => d.date)));
    }
  };

  const handleCycleClick = (topicId: string) => {
    if (!onCycleStatus) return;
    setPoppedTopicId(topicId);
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
    }
    popTimerRef.current = window.setTimeout(() => {
      setPoppedTopicId(null);
      popTimerRef.current = null;
    }, 300);
    onCycleStatus(topicId);
  };

  const handleCopySchedule = async () => {
    const lines: string[] = [
      '# ' + examTitle + ' — Day-by-Day Schedule',
      'Remaining: ' +
        formatHours(plan.totalRemainingHours) +
        'h across ' +
        plan.days.length +
        ' study days (target ' +
        formatHours(plan.dailyTarget) +
        'h/day)',
      '',
    ];

    for (const day of plan.days) {
      const parsed = parseISO(day.date);
      const label = isValid(parsed) ? format(parsed, 'EEE, MMM d') : day.date;
      lines.push('## ' + label + ' (' + formatHours(day.totalHours) + 'h)');
      for (const item of day.items) {
        lines.push(
          '- ' +
            item.title +
            ' (' +
            item.subject +
            ') — ' +
            formatHours(item.hours) +
            'h [' +
            PRIORITY_META[item.priority].label +
            ', ' +
            STAGE_LABEL[item.revisionStage] +
            ']'
        );
      }
      lines.push('');
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(lines.join('\n'));
    }

    setCopied(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copiedTimerRef.current = null;
    }, 2200);
  };

  const handleDownloadIcs = () => {
    const exportExam: ExamPlan = {
      id: 'schedule-export',
      name: examTitle,
      examDate,
      revisionBufferDays,
      restDaysOfWeek: restDays,
      topics,
    };
    const ics = formatScheduleIcs(exportExam, plan.days);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const slug = makeFileSlug(examTitle);
    const link = document.createElement('a');
    link.href = url;
    link.download = slug + '-schedule.ics';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const todayKey = today ? format(today, 'yyyy-MM-dd') : '';

  return (
    <section aria-label="Study schedule" className="space-y-4">
      {/* Controls Card */}
      <article className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors duration-[140ms] dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[#0F172A] dark:text-white">
              <CalendarDays className="h-4.5 w-4.5 text-[#4F46E5] dark:text-indigo-400" />
              <span>Day-by-Day Study Schedule</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              {mounted && plan.totalRemainingHours > 0
                ? formatHours(plan.totalRemainingHours) +
                  'h remaining across ' +
                  plan.days.length +
                  ' scheduled ' +
                  (plan.days.length === 1 ? 'day' : 'days') +
                  ' • target ' +
                  formatHours(plan.dailyTarget) +
                  'h/day'
                : 'Auto-distributes remaining topics before your revision buffer.'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySchedule}
              disabled={plan.days.length === 0}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy Plan'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadIcs}
              disabled={plan.days.length === 0}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Export .ics</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Strategy & Capacity Controls */}
        <div className="no-print mt-4 flex flex-col gap-3 border-t border-[#E2E8F0] pt-4 lg:flex-row lg:items-center lg:justify-between dark:border-[#1E293B]">
          {/* Strategy Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
              <Sparkles className="h-3 w-3 text-[#4F46E5] dark:text-indigo-400" />
              <span>Order</span>
            </span>
            {STRATEGIES.map((opt) => {
              const active = strategy === opt.id;
              const chipClass = active
                ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#4F46E5]/60 hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1120] dark:text-slate-300 dark:hover:border-indigo-400/60 dark:hover:text-white';
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.hint}
                  aria-pressed={active}
                  onClick={() => setStrategy(opt.id)}
                  className={
                    'btn-press rounded-lg border px-2.5 py-1.5 text-xs font-semibold ' +
                    chipClass
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Sliding Auto / Max Cap Toggle + Slider */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              ref={capTrack.containerRef}
              role="tablist"
              aria-label="Daily capacity mode"
              className="relative inline-flex rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-0.5 dark:border-[#334155] dark:bg-[#0B1120]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 rounded-md bg-[#4F46E5] shadow-xs"
                style={capTrack.indicatorStyle}
              />
              <button
                ref={capTrack.registerRef('auto')}
                type="button"
                role="tab"
                aria-selected={capacityMode === 'auto'}
                onClick={() => setCapacityMode('auto')}
                className={
                  'btn-press relative z-10 rounded-md px-2.5 py-1 text-xs font-semibold ' +
                  (capacityMode === 'auto'
                    ? capTrack.ready
                      ? 'text-white'
                      : 'bg-[#4F46E5] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white')
                }
              >
                Auto
              </button>
              <button
                ref={capTrack.registerRef('cap')}
                type="button"
                role="tab"
                aria-selected={capacityMode === 'cap'}
                onClick={() => setCapacityMode('cap')}
                className={
                  'btn-press relative z-10 rounded-md px-2.5 py-1 text-xs font-semibold ' +
                  (capacityMode === 'cap'
                    ? capTrack.ready
                      ? 'text-white'
                      : 'bg-[#4F46E5] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white')
                }
              >
                Max Cap
              </button>
            </div>

            {capacityMode === 'cap' && (
              <div className="animate-stagger-in flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 dark:border-[#334155] dark:bg-[#0B1120]">
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={maxCapHours}
                  onChange={(e) => setMaxCapHours(Number.parseFloat(e.target.value))}
                  aria-label="Maximum study hours per day"
                  className="w-24 accent-[#4F46E5]"
                />
                <span className="min-w-[3.4rem] text-right font-mono text-xs font-semibold text-[#0F172A] dark:text-white">
                  {formatHours(maxCapHours)}h/d
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Range & Subject Filter Strip */}
        {plan.days.length > 0 && (
          <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0]/70 pt-3 dark:border-[#1E293B]">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Days' },
                  { id: '7d', label: 'Next 7 Days' },
                  { id: '14d', label: 'Next 14 Days' },
                ] as { id: RangeFilter; label: string }[]
              ).map((opt) => {
                const active = rangeFilter === opt.id;
                const pillClass = active
                  ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRangeFilter(opt.id)}
                    className={
                      'btn-press rounded-full border px-2.5 py-1 text-[11px] font-semibold ' +
                      pillClass
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}

              {subjects.length > 1 && (
                <select
                  value={activeSubjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  aria-label="Filter schedule by subject"
                  className="ml-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition-colors focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:focus:border-indigo-400"
                >
                  <option value="all">All Subjects</option>
                  {subjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleAllDays}
              className="btn-press rounded-lg px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-white"
            >
              {allCollapsed ? 'Expand All' : 'Collapse All'}
            </button>
          </div>
        )}
      </article>

      {/* Empty State */}
      {topics.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-6 py-12 text-center dark:border-[#334155] dark:bg-[#0F172A]">
          <CalendarDays className="mx-auto h-8 w-8 text-[#94A3B8]" />
          <p className="mt-3 text-sm font-semibold text-[#0F172A] dark:text-white">
            No topics to schedule yet
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Add syllabus topics in the Overview tab or import a PDF/outline to build your daily plan.
          </p>
        </div>
      )}

      {/* Celebratory All-Done Banner */}
      {topics.length > 0 && plan.totalRemainingHours === 0 && (
        <div className="animate-goal-pulse flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 dark:border-emerald-500/30 dark:bg-emerald-950/50">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
              All syllabus topics complete!
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300/90">
              Nothing left in the queue — use your remaining days before the exam for calm mock tests and final review.
            </p>
          </div>
        </div>
      )}

      {/* Overflow Warning (Max Cap mode) */}
      {plan.overflowItems.length > 0 && (
        <div className="animate-stagger-in rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-950/50">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                {formatHours(plan.overflowHours)}h exceeds your {formatHours(maxCapHours)}h/day cap before the revision buffer
              </p>
              <p className="mt-0.5 text-[11px] text-amber-800/90 dark:text-amber-300/90">
                Increase the daily cap, reduce revision buffer days, or switch back to Auto to fit everything:
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {plan.overflowItems.map((item, idx) => (
                  <span
                    key={item.topicId + '-overflow-' + idx}
                    className="rounded-full border border-amber-300/70 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:border-amber-500/30 dark:bg-[#0F172A] dark:text-amber-200"
                  >
                    {item.title} ({formatHours(item.hours)}h)
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Day Cards */}
      {mounted && visibleDays.length > 0 && (
        <div className="space-y-3">
          {visibleDays.map((day, idx) => {
            const parsed = parseISO(day.date);
            const isToday = day.date === todayKey;
            const dateHeading = isValid(parsed)
              ? format(parsed, 'EEEE, MMM d')
              : day.date;
            const isCollapsed = collapsedDays.has(day.date);
            const loadScale =
              plan.dailyTarget > 0
                ? Math.min(1, day.totalHours / plan.dailyTarget)
                : 0;
            const isOverloaded =
              plan.dailyTarget > 0 && day.totalHours > plan.dailyTarget + 0.1;

            const cardBorder = isToday
              ? 'border-[#4F46E5]/50 dark:border-indigo-400/50'
              : 'border-[#E2E8F0] dark:border-[#1E293B]';

            const badgeClass = isToday
              ? 'bg-[#4F46E5] text-white'
              : 'bg-[#F1F5F9] text-[#334155] dark:bg-[#1E293B] dark:text-slate-200';

            const barColor = isOverloaded
              ? 'bg-rose-500'
              : loadScale >= 0.85
                ? 'bg-[#4F46E5] dark:bg-indigo-400'
                : 'bg-emerald-500 dark:bg-emerald-400';

            const chevronClass = isCollapsed ? 'rotate-0' : 'rotate-180';

            return (
              <article
                key={day.date}
                className={
                  'print-card animate-stagger-in overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors duration-[140ms] dark:bg-[#0F172A] ' +
                  cardBorder
                }
                style={{ animationDelay: Math.min(idx * 25, 175) + 'ms' }}
              >
                <button
                  type="button"
                  onClick={() => toggleDay(day.date)}
                  aria-expanded={!isCollapsed}
                  className="btn-press flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={
                        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold ' +
                        badgeClass
                      }
                    >
                      {isValid(parsed) ? format(parsed, 'd') : '—'}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[#0F172A] dark:text-white">
                          {dateHeading}
                        </span>
                        {isToday && (
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-[#4F46E5] dark:bg-indigo-950/70 dark:text-indigo-300">
                            Today
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        {day.items.length}{' '}
                        {day.items.length === 1 ? 'session' : 'sessions'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="hidden w-28 flex-col items-end gap-1 sm:flex">
                      <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-white">
                        {formatHours(day.totalHours)}h
                        <span className="font-normal text-[#94A3B8]">
                          {' '}
                          / {formatHours(plan.dailyTarget)}h
                        </span>
                      </span>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                        <div
                          className={
                            'h-full w-full origin-left rounded-full transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ' +
                            barColor
                          }
                          style={{ transform: 'scaleX(' + loadScale + ')' }}
                        />
                      </div>
                    </div>

                    <span className="font-mono text-xs font-semibold text-[#0F172A] sm:hidden dark:text-white">
                      {formatHours(day.totalHours)}h
                    </span>

                    <ChevronDown
                      className={
                        'no-print h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] dark:text-slate-400 ' +
                        chevronClass
                      }
                    />
                  </div>
                </button>

                <div
                  className="collapse-grid"
                  data-open={isCollapsed ? 'false' : 'true'}
                >
                  <div className="collapse-inner" inert={isCollapsed || undefined}>
                    <div className="divide-y divide-[#E2E8F0]/70 border-t border-[#E2E8F0]/70 px-4 py-1 dark:divide-[#1E293B] dark:border-[#1E293B]">
                      {day.items.map((item, itemIdx) => {
                        const topic = topicMap.get(item.topicId);
                        const isDone = topic?.status === 'done';
                        const isInProgress = topic?.status === 'in_progress';
                        const isTimerActive =
                          activeTimerTopicId === item.topicId;
                        const isPopped = poppedTopicId === item.topicId;
                        const popClass = isPopped ? 'animate-check-pop' : '';

                        const titleClass = isDone
                          ? 'text-[#94A3B8] line-through'
                          : 'text-[#0F172A] dark:text-white';

                        const timerBtnClass = isTimerActive
                          ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-indigo-400 dark:bg-indigo-950/70 dark:text-indigo-300'
                          : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300';

                        return (
                          <div
                            key={day.date + '-' + item.topicId + '-' + itemIdx}
                            className="flex flex-wrap items-center justify-between gap-2.5 py-2.5"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              {onCycleStatus && (
                                <button
                                  type="button"
                                  onClick={() => handleCycleClick(item.topicId)}
                                  title="Cycle topic status"
                                  aria-label={'Cycle status for ' + item.title}
                                  className="no-print btn-press shrink-0 rounded-full p-0.5 text-[#64748B] hover:text-[#4F46E5] dark:text-slate-400 dark:hover:text-indigo-300"
                                >
                                  {isDone ? (
                                    <CheckCircle2
                                      className={'h-4.5 w-4.5 text-emerald-500 ' + popClass}
                                    />
                                  ) : isInProgress ? (
                                    <Clock
                                      className={'h-4.5 w-4.5 text-amber-500 ' + popClass}
                                    />
                                  ) : (
                                    <Circle className="h-4.5 w-4.5" />
                                  )}
                                </button>
                              )}

                              <div className="min-w-0">
                                <p className={'truncate text-xs font-semibold ' + titleClass}>
                                  {item.title}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
                                  <span>{item.subject}</span>
                                  <span>•</span>
                                  <span>{STAGE_LABEL[item.revisionStage]}</span>
                                  <span
                                    className={
                                      'rounded-full border px-1.5 py-0 text-[10px] font-semibold ' +
                                      PRIORITY_META[item.priority].badgeClass
                                    }
                                  >
                                    {PRIORITY_META[item.priority].label}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-[#F1F5F9] px-2 py-1 font-mono text-xs font-semibold text-[#334155] dark:bg-[#1E293B] dark:text-slate-200">
                                {formatHours(item.hours)}h
                              </span>

                              {onStartTimer && topic && (
                                <button
                                  type="button"
                                  onClick={() => onStartTimer(topic)}
                                  title={'Start focus timer for ' + item.title}
                                  aria-label={'Start focus timer for ' + item.title}
                                  className={
                                    'no-print btn-press inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ' +
                                    timerBtnClass
                                  }
                                >
                                  {isTimerActive ? (
                                    <Timer className="h-3 w-3" />
                                  ) : (
                                    <Play className="h-3 w-3" />
                                  )}
                                  <span className="hidden sm:inline">
                                    {isTimerActive ? 'Active' : 'Focus'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}