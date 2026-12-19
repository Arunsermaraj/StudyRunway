'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarOff,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Layers,
  Play,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { RevisionStage, StudyTopic, TopicPriority } from '@/types/study';
import { PacingMetrics, getTopicRemainingHours } from '@/lib/pacingEngine';

export type ScheduleStrategy =
  | 'priority'
  | 'weightage'
  | 'subject_mix'
  | 'quick_wins';

type DayKind = 'study' | 'rest' | 'buffer';
type DayViewFilter = 'all' | 'study_only' | 'next_7';
type CapMode = 'auto' | 'manual';

interface SchedulePanelProps {
  topics: StudyTopic[];
  metrics: PacingMetrics;
  examDate?: string;
  examTitle?: string;
  revisionBufferDays?: number;
  restDays?: number[];
  onStartTimer?: (topic: StudyTopic) => void;
  onCycleStatus?: (topicId: string) => void;
  activeTimerTopicId?: string | null;
}

interface ScheduledChunk {
  topic: StudyTopic;
  hours: number;
  partIndex: number;
  partTotal: number;
}

interface ScheduleDay {
  dateKey: string;
  dayNumber: number;
  weekdayShort: string;
  dateLabel: string;
  kind: DayKind;
  isToday: boolean;
  isRestWeekday: boolean;
  allocatedHours: number;
  capacityHours: number;
  chunks: ScheduledChunk[];
}

const PRIORITY_RANK: Record<TopicPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const PRIORITY_BADGE: Record<TopicPriority, { label: string; className: string }> = {
  high: {
    label: 'High',
    className:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300',
  },
  medium: {
    label: 'Med',
    className:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300',
  },
  low: {
    label: 'Low',
    className:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600/50 dark:bg-slate-800 dark:text-slate-300',
  },
};

const STAGE_LABEL: Record<RevisionStage, string> = {
  first_pass: '1st Pass',
  rev_1: 'Rev 1',
  rev_2: 'Rev 2',
};

const STRATEGY_OPTIONS: {
  id: ScheduleStrategy;
  label: string;
  hint: string;
}[] = [
  { id: 'priority', label: 'Priority First', hint: 'High → Med → Low, then marks' },
  { id: 'weightage', label: 'Highest Marks', hint: 'Weightage first, then priority' },
  { id: 'subject_mix', label: 'Mix Subjects', hint: 'Round-robin across subjects' },
  { id: 'quick_wins', label: 'Quick Wins', hint: 'Shortest remaining topics first' },
];

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MAX_SCHEDULE_DAYS = 180;

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, roundOne(value)) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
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

function orderTopics(
  topics: StudyTopic[],
  strategy: ScheduleStrategy
): StudyTopic[] {
  const comparePriority = (a: StudyTopic, b: StudyTopic): number => {
    const pDiff =
      PRIORITY_RANK[a.priority ?? 'medium'] -
      PRIORITY_RANK[b.priority ?? 'medium'];
    if (pDiff !== 0) return pDiff;

    const wDiff = (b.weightage ?? 0) - (a.weightage ?? 0);
    if (wDiff !== 0) return wDiff;

    const statusDiff =
      (a.status === 'in_progress' ? 0 : 1) -
      (b.status === 'in_progress' ? 0 : 1);
    if (statusDiff !== 0) return statusDiff;

    return getTopicRemainingHours(b) - getTopicRemainingHours(a);
  };

  const list = [...topics];

  if (strategy === 'weightage') {
    return list.sort((a, b) => {
      const wDiff = (b.weightage ?? 0) - (a.weightage ?? 0);
      if (wDiff !== 0) return wDiff;
      return comparePriority(a, b);
    });
  }

  if (strategy === 'quick_wins') {
    return list.sort((a, b) => {
      const statusDiff =
        (a.status === 'in_progress' ? 0 : 1) -
        (b.status === 'in_progress' ? 0 : 1);
      if (statusDiff !== 0) return statusDiff;
      const hDiff = getTopicRemainingHours(a) - getTopicRemainingHours(b);
      if (hDiff !== 0) return hDiff;
      return PRIORITY_RANK[a.priority ?? 'medium'] - PRIORITY_RANK[b.priority ?? 'medium'];
    });
  }

  if (strategy === 'subject_mix') {
    const buckets = new Map<string, { totalRemaining: number; items: StudyTopic[] }>();
    for (const topic of list) {
      const key = (topic.subject.trim() || 'General').toLowerCase();
      const bucket = buckets.get(key) ?? { totalRemaining: 0, items: [] };
      bucket.items.push(topic);
      bucket.totalRemaining += getTopicRemainingHours(topic);
      buckets.set(key, bucket);
    }

    const sortedBuckets = Array.from(buckets.values())
      .map((b) => ({
        ...b,
        items: [...b.items].sort(comparePriority),
      }))
      .sort((a, b) => b.totalRemaining - a.totalRemaining);

    const mixed: StudyTopic[] = [];
    const maxLen = sortedBuckets.reduce((max, b) => Math.max(max, b.items.length), 0);
    for (let i = 0; i < maxLen; i += 1) {
      for (const bucket of sortedBuckets) {
        if (i < bucket.items.length) {
          mixed.push(bucket.items[i]);
        }
      }
    }
    return mixed;
  }

  return list.sort(comparePriority);
}

export function SchedulePanel({
  topics,
  metrics,
  examDate,
  examTitle = 'Exam',
  revisionBufferDays = 0,
  restDays = [],
  onStartTimer,
  onCycleStatus,
  activeTimerTopicId = null,
}: SchedulePanelProps) {
  const [mounted, setMounted] = useState(false);
  const [strategy, setStrategy] = useState<ScheduleStrategy>('priority');
  const [capMode, setCapMode] = useState<CapMode>('auto');
  const [manualCap, setManualCap] = useState(4);
  const [viewFilter, setViewFilter] = useState<DayViewFilter>('all');
  const [expandedAll, setExpandedAll] = useState(true);
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const plan = useMemo(() => {
    if (!mounted) return null;

    const today = getLocalTodayNoon();
    const parsedExam = parseIsoDateNoon(examDate);
    const totalCalendarDays = parsedExam
      ? Math.round((parsedExam.getTime() - today.getTime()) / 86_400_000)
      : Math.round(metrics.daysUntilExam);

    const activeTopics = topics.filter(
      (topic) => topic.status !== 'done' && getTopicRemainingHours(topic) > 0
    );
    const totalRemainingHours = roundOne(
      activeTopics.reduce((sum, topic) => sum + getTopicRemainingHours(topic), 0)
    );

    if (totalCalendarDays < 0) {
      return {
        state: 'passed' as const,
        totalCalendarDays,
        daysTruncated: false,
        examLabel: parsedExam ? formatShortDate(parsedExam) : 'Past date',
        days: [] as ScheduleDay[],
        overflow: [] as ScheduledChunk[],
        overflowHours: 0,
        studyDayCount: 0,
        restDayCount: 0,
        bufferDayCount: 0,
        activeCap: 0,
        minNeededCap: 0,
        usedBufferFallback: false,
        totalRemainingHours,
        remainingTopics: activeTopics,
      };
    }

    if (totalCalendarDays === 0) {
      return {
        state: 'today' as const,
        totalCalendarDays: 0,
        daysTruncated: false,
        examLabel: formatShortDate(today),
        days: [] as ScheduleDay[],
        overflow: [] as ScheduledChunk[],
        overflowHours: 0,
        studyDayCount: 0,
        restDayCount: 0,
        bufferDayCount: 0,
        activeCap: totalRemainingHours,
        minNeededCap: totalRemainingHours,
        usedBufferFallback: false,
        totalRemainingHours,
        remainingTopics: orderTopics(activeTopics, strategy),
      };
    }

    const cappedCalendarDays = Math.min(totalCalendarDays, MAX_SCHEDULE_DAYS);
    const daysTruncated = totalCalendarDays > MAX_SCHEDULE_DAYS;
    const safeBuffer = Math.max(
      0,
      Math.min(cappedCalendarDays, Math.floor(revisionBufferDays || 0))
    );
    const restDaySet = new Set(
      restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    );

    const days: ScheduleDay[] = [];
    for (let offset = 0; offset < cappedCalendarDays; offset += 1) {
      const date = addDays(today, offset);
      const isRestWeekday = restDaySet.has(date.getDay());
      const isBuffer = offset >= cappedCalendarDays - safeBuffer;
      const kind: DayKind = isBuffer
        ? 'buffer'
        : isRestWeekday
          ? 'rest'
          : 'study';

      days.push({
        dateKey: toDateKey(date),
        dayNumber: offset + 1,
        weekdayShort: WEEKDAY_NAMES[date.getDay()],
        dateLabel: formatShortDate(date),
        kind,
        isToday: offset === 0,
        isRestWeekday,
        allocatedHours: 0,
        capacityHours: 0,
        chunks: [],
      });
    }

    const regularStudyDays = days.filter((d) => d.kind === 'study');
    const bufferDays = days.filter((d) => d.kind === 'buffer');
    const restDayCount = days.filter((d) => d.kind === 'rest').length;

    // Fallback: if revision buffer or rest days consume every day before the exam,
    // place topics into buffer days (or all days) so nothing silently disappears.
    const usedBufferFallback =
      regularStudyDays.length === 0 && activeTopics.length > 0;
    const allocationTargets =
      regularStudyDays.length > 0
        ? regularStudyDays
        : bufferDays.length > 0
          ? bufferDays
          : days;

    const rawNeeded =
      allocationTargets.length > 0
        ? totalRemainingHours / allocationTargets.length
        : totalRemainingHours;
    const minNeededCap =
      totalRemainingHours > 0
        ? Math.max(0.5, Math.ceil(rawNeeded * 2) / 2)
        : 0;
    const activeCap =
      capMode === 'auto'
        ? minNeededCap
        : Math.max(0.5, roundOne(manualCap));

    const queue = orderTopics(activeTopics, strategy).map((topic) => ({
      topic,
      left: roundOne(getTopicRemainingHours(topic)),
    }));

    let queueIdx = 0;
    for (let i = 0; i < allocationTargets.length; i += 1) {
      const day = allocationTargets[i];
      const isLastDay = i === allocationTargets.length - 1;
      day.capacityHours = activeCap;

      let dayCapacity =
        capMode === 'auto' && isLastDay
          ? Math.max(activeCap, roundOne(queue.slice(queueIdx).reduce((s, q) => s + q.left, 0)))
          : activeCap;

      while (queueIdx < queue.length && dayCapacity >= 0.05) {
        const current = queue[queueIdx];
        if (current.left < 0.05) {
          queueIdx += 1;
          continue;
        }

        const take = roundOne(Math.min(current.left, dayCapacity));
        if (take < 0.05) break;

        day.chunks.push({
          topic: current.topic,
          hours: take,
          partIndex: 1,
          partTotal: 1,
        });
        day.allocatedHours = roundOne(day.allocatedHours + take);
        current.left = roundOne(current.left - take);
        dayCapacity = roundOne(dayCapacity - take);

        if (current.left < 0.05) {
          queueIdx += 1;
        }
      }
    }

    const overflow: ScheduledChunk[] = [];
    for (let i = queueIdx; i < queue.length; i += 1) {
      if (queue[i].left >= 0.05) {
        overflow.push({
          topic: queue[i].topic,
          hours: roundOne(queue[i].left),
          partIndex: 1,
          partTotal: 1,
        });
      }
    }
    const overflowHours = roundOne(
      overflow.reduce((sum, item) => sum + item.hours, 0)
    );

    // Annotate split chunks across all days + overflow
    const totalsByTopic = new Map<string, number>();
    const seenByTopic = new Map<string, number>();

    for (const day of days) {
      for (const chunk of day.chunks) {
        totalsByTopic.set(
          chunk.topic.id,
          (totalsByTopic.get(chunk.topic.id) ?? 0) + 1
        );
      }
    }
    for (const chunk of overflow) {
      totalsByTopic.set(
        chunk.topic.id,
        (totalsByTopic.get(chunk.topic.id) ?? 0) + 1
      );
    }

    for (const day of days) {
      for (const chunk of day.chunks) {
        const idx = (seenByTopic.get(chunk.topic.id) ?? 0) + 1;
        seenByTopic.set(chunk.topic.id, idx);
        chunk.partIndex = idx;
        chunk.partTotal = totalsByTopic.get(chunk.topic.id) ?? 1;
      }
    }
    for (const chunk of overflow) {
      const idx = (seenByTopic.get(chunk.topic.id) ?? 0) + 1;
      seenByTopic.set(chunk.topic.id, idx);
      chunk.partIndex = idx;
      chunk.partTotal = totalsByTopic.get(chunk.topic.id) ?? 1;
    }

    const examDisplayDate = parsedExam ?? addDays(today, totalCalendarDays);

    return {
      state: 'active' as const,
      totalCalendarDays,
      daysTruncated,
      examLabel: `${WEEKDAY_NAMES[examDisplayDate.getDay()]}, ${formatShortDate(examDisplayDate)}`,
      days,
      overflow,
      overflowHours,
      studyDayCount: regularStudyDays.length,
      restDayCount,
      bufferDayCount: bufferDays.length,
      activeCap,
      minNeededCap,
      usedBufferFallback,
      totalRemainingHours,
      remainingTopics: activeTopics,
    };
  }, [
    mounted,
    topics,
    metrics.daysUntilExam,
    examDate,
    revisionBufferDays,
    restDays,
    strategy,
    capMode,
    manualCap,
  ]);

  const visibleDays = useMemo(() => {
    if (!plan || plan.state !== 'active') return [];
    if (viewFilter === 'study_only') {
      return plan.days.filter((day) => day.kind === 'study' || day.chunks.length > 0);
    }
    if (viewFilter === 'next_7') {
      return plan.days.slice(0, 7);
    }
    return plan.days;
  }, [plan, viewFilter]);

  const toggleDayCollapse = (dateKey: string) => {
    setCollapsedDays((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey],
    }));
  };

  const handleToggleAll = () => {
    const nextExpanded = !expandedAll;
    setExpandedAll(nextExpanded);
    if (!plan) return;
    const nextMap: Record<string, boolean> = {};
    for (const day of plan.days) {
      nextMap[day.dateKey] = !nextExpanded;
    }
    setCollapsedDays(nextMap);
  };

  const handleCopySchedule = async () => {
    if (!plan || plan.state !== 'active') return;
    const lines: string[] = [
      `# ${examTitle} — Study Schedule`,
      `Exam: ${plan.examLabel} | ${formatHours(plan.totalRemainingHours)}h remaining | Strategy: ${
        STRATEGY_OPTIONS.find((s) => s.id === strategy)?.label ?? strategy
      }`,
      '',
    ];

    for (const day of plan.days) {
      const headerTag =
        day.kind === 'rest'
          ? ' (Rest Day)'
          : day.kind === 'buffer'
            ? day.chunks.length > 0
              ? ' (Revision Buffer • Overflow Placed)'
              : ' (Revision Buffer)'
            : ` (${formatHours(day.allocatedHours)}h)`;
      lines.push(
        `## Day ${day.dayNumber} — ${day.weekdayShort}, ${day.dateLabel}${headerTag}`
      );

      if (day.chunks.length === 0) {
        lines.push(
          day.kind === 'rest'
            ? '- Rest & recharge'
            : day.kind === 'buffer'
              ? '- Full mock test / final formula revision'
              : '- Open review / catch-up slot'
        );
      } else {
        for (const chunk of day.chunks) {
          const partLabel =
            chunk.partTotal > 1 ? ` [Part ${chunk.partIndex}/${chunk.partTotal}]` : '';
          lines.push(
            `- [${chunk.topic.subject || 'General'}] ${chunk.topic.title}${partLabel} — ${formatHours(chunk.hours)}h`
          );
        }
      }
      lines.push('');
    }

    if (plan.overflow.length > 0) {
      lines.push(`## Unscheduled Overflow (${formatHours(plan.overflowHours)}h)`);
      for (const chunk of plan.overflow) {
        lines.push(
          `- [${chunk.topic.subject || 'General'}] ${chunk.topic.title} — ${formatHours(chunk.hours)}h`
        );
      }
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked on restricted context
    }
  };

  if (!mounted || !plan) {
    return (
      <section
        aria-label="Study schedule generator"
        className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-[#64748B] dark:text-slate-400">
          <CalendarDays className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
          <span>Building your day-by-day study schedule...</span>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Auto-generated study schedule"
      className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            <CalendarDays className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            <span>Study Schedule</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            {plan.state === 'active'
              ? `${plan.studyDayCount} active study ${
                  plan.studyDayCount === 1 ? 'day' : 'days'
                } • ${plan.restDayCount} rest • ${plan.bufferDayCount} buffer • Target exam ${plan.examLabel}`
              : `Target exam: ${plan.examLabel}`}
          </p>
        </div>

        {plan.state === 'active' && (
          <div className="no-print flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopySchedule}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Plan</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Print</span>
            </button>
          </div>
        )}
      </div>

      {/* Special State: Exam Date Passed */}
      {plan.state === 'passed' && (
        <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-8 text-center dark:border-[#334155] dark:bg-[#1E293B]/50">
          <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Exam date has passed
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Update your exam date in the setup bar to generate a new daily plan.
          </p>
        </div>
      )}

      {/* Special State: Exam Is Today */}
      {plan.state === 'today' && (
        <div className="mt-4 space-y-3">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Your exam is today ({plan.examLabel})</p>
              <p className="mt-0.5">
                {plan.remainingTopics.length > 0
                  ? `Focus on rapid formula review across the ${plan.remainingTopics.length} remaining topic(s) below.`
                  : 'All syllabus topics are done. Take a calm final glance at your notes and go ace it.'}
              </p>
            </div>
          </div>

          {plan.remainingTopics.length > 0 && (
            <ul className="space-y-2">
              {plan.remainingTopics.map((topic) => (
                <li
                  key={topic.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#334155] dark:bg-[#0B1120]/70"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300">
                      {topic.subject || 'General'}
                    </span>
                    <span className="truncate text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {topic.title}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#475569] dark:text-slate-300">
                    {formatHours(getTopicRemainingHours(topic))}h left
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Active Schedule View */}
      {plan.state === 'active' && (
        <div className="mt-4 space-y-4">
          {/* Controls Bar: Strategy + Daily Cap Mode */}
          <div className="no-print grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 lg:grid-cols-12 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
            {/* Strategy Picker */}
            <div className="lg:col-span-7">
              <span className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
                <Sparkles className="h-3 w-3 text-[#4F46E5] dark:text-indigo-400" />
                <span>Scheduling Order</span>
              </span>
              <div
                role="group"
                aria-label="Scheduling strategy"
                className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
              >
                {STRATEGY_OPTIONS.map((option) => {
                  const active = strategy === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      title={option.hint}
                      onClick={() => setStrategy(option.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daily Pace / Cap Picker */}
            <div className="lg:col-span-5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
                  <Clock className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                  <span>Daily Capacity</span>
                </span>
                <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5 dark:border-[#334155] dark:bg-[#1E293B]">
                  <button
                    type="button"
                    aria-pressed={capMode === 'auto'}
                    onClick={() => setCapMode('auto')}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                      capMode === 'auto'
                        ? 'bg-[#4F46E5] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    aria-pressed={capMode === 'manual'}
                    onClick={() => {
                      if (capMode === 'auto' && plan.minNeededCap > 0) {
                        setManualCap(Math.min(16, plan.minNeededCap));
                      }
                      setCapMode('manual');
                    }}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                      capMode === 'manual'
                        ? 'bg-[#4F46E5] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    Max Cap
                  </button>
                </div>
              </div>

              {capMode === 'auto' ? (
                <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs dark:border-[#334155] dark:bg-[#1E293B]">
                  <span className="text-[#64748B] dark:text-slate-400">
                    Balanced target / day
                  </span>
                  <span className="font-mono font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    {plan.totalRemainingHours > 0
                      ? `${formatHours(plan.activeCap)}h`
                      : '0h'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 dark:border-[#334155] dark:bg-[#1E293B]">
                  <input
                    type="range"
                    min="0.5"
                    max="16"
                    step="0.5"
                    value={manualCap}
                    onChange={(e) => setManualCap(Number.parseFloat(e.target.value))}
                    aria-label="Maximum study hours per day"
                    className="w-full accent-[#4F46E5]"
                  />
                  <span className="w-12 shrink-0 text-right font-mono text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    {formatHours(manualCap)}h
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Alerts: All Done / Buffer Fallback / Truncation / Overflow */}
          {plan.totalRemainingHours === 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                All topics are completed! Use the days below for mock exams, error logs, and spaced revision.
              </span>
            </div>
          )}

          {plan.usedBufferFallback && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Your rest days and revision buffer cover the full countdown, so remaining topics are scheduled inside your buffer days to keep everything visible.
              </span>
            </div>
          )}

          {plan.overflow.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs dark:border-rose-500/30 dark:bg-rose-950/40">
              <div className="flex items-start gap-2 text-rose-800 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                  <p className="font-semibold">
                    {formatHours(plan.overflowHours)}h does not fit at {formatHours(manualCap)}h/day
                  </p>
                  <p className="mt-0.5 text-rose-700/90 dark:text-rose-300/90">
                    Raise your cap to at least{' '}
                    <span className="font-mono font-bold">
                      {formatHours(plan.minNeededCap)}h/day
                    </span>
                    , trim low-priority topics, or free up a rest/buffer day.
                  </p>
                </div>
              </div>
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {plan.overflow.map((chunk) => (
                  <li
                    key={`overflow-${chunk.topic.id}-${chunk.partIndex}`}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-0.5 font-medium text-rose-700 dark:border-rose-500/30 dark:bg-[#0B1120] dark:text-rose-300"
                  >
                    <span>{chunk.topic.title}</span>
                    {chunk.partTotal > 1 && (
                      <span className="text-[10px] opacity-80">
                        ({chunk.partIndex}/{chunk.partTotal})
                      </span>
                    )}
                    <span className="font-mono font-semibold">
                      {formatHours(chunk.hours)}h
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {plan.daysTruncated && (
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Showing the first {MAX_SCHEDULE_DAYS} days of your {plan.totalCalendarDays}-day countdown.
            </p>
          )}

          {/* Filter Pills + Expand/Collapse */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
            <div
              role="group"
              aria-label="Filter schedule days"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { id: 'all', label: `All Days (${plan.days.length})` },
                  {
                    id: 'study_only',
                    label: `Study Days (${plan.days.filter((d) => d.kind === 'study' || d.chunks.length > 0).length})`,
                  },
                  ...(plan.days.length > 7
                    ? [{ id: 'next_7' as const, label: 'Next 7 Days' }]
                    : []),
                ] as const
              ).map((pill) => {
                const active = viewFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setViewFilter(pill.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {visibleDays.length > 1 && (
              <button
                type="button"
                onClick={handleToggleAll}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] transition hover:text-[#4F46E5] dark:text-slate-400 dark:hover:text-indigo-300"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{expandedAll ? 'Collapse All' : 'Expand All'}</span>
              </button>
            )}
          </div>

          {/* Day Cards */}
          <div className="space-y-2.5">
            {visibleDays.map((day) => {
              const isCollapsed = Boolean(collapsedDays[day.dateKey]);
              const isRest = day.kind === 'rest';
              const isBuffer = day.kind === 'buffer';
              const loadPct =
                day.capacityHours > 0
                  ? Math.min(100, Math.round((day.allocatedHours / day.capacityHours) * 100))
                  : 0;

              const containerClass = isRest
                ? 'border-dashed border-amber-200/90 bg-amber-50/40 dark:border-amber-500/25 dark:bg-amber-950/15'
                : isBuffer
                  ? 'border-emerald-200/90 bg-emerald-50/40 dark:border-emerald-500/25 dark:bg-emerald-950/15'
                  : day.isToday
                    ? 'border-[#4F46E5]/60 bg-indigo-50/30 dark:border-indigo-400/50 dark:bg-indigo-950/20'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]/60 dark:border-[#1E293B] dark:bg-[#0B1120]/50';

              return (
                <article
                  key={day.dateKey}
                  className={`print-card rounded-xl border transition-colors ${containerClass}`}
                >
                  <button
                    type="button"
                    onClick={() => toggleDayCollapse(day.dateKey)}
                    aria-expanded={!isCollapsed}
                    className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                        Day {day.dayNumber}
                      </span>
                      <span className="text-xs font-medium text-[#475569] dark:text-slate-300">
                        {day.weekdayShort}, {day.dateLabel}
                      </span>

                      {day.isToday && (
                        <span className="rounded-full bg-[#4F46E5] px-2 py-0.5 text-[10px] font-semibold text-white">
                          Today
                        </span>
                      )}

                      {isRest && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100/80 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/70 dark:text-amber-300">
                          <CalendarOff className="h-3 w-3" />
                          <span>Rest Day</span>
                        </span>
                      )}

                      {isBuffer && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          <span>Revision Buffer</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      {!isRest && (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {formatHours(day.allocatedHours)}h
                            {day.capacityHours > 0
                              ? ` / ${formatHours(day.capacityHours)}h`
                              : ''}
                          </span>
                          {day.capacityHours > 0 && (
                            <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[#E2E8F0] sm:block dark:bg-[#1E293B]">
                              <div
                                className={`h-full rounded-full ${
                                  day.allocatedHours > day.capacityHours
                                    ? 'bg-rose-500'
                                    : isBuffer
                                      ? 'bg-emerald-500'
                                      : 'bg-[#4F46E5] dark:bg-indigo-400'
                                }`}
                                style={{ width: `${loadPct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <span className="no-print text-[#64748B] dark:text-slate-400">
                        {isCollapsed ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronUp className="h-4 w-4" />
                        )}
                      </span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="border-t border-[#E2E8F0]/70 px-3.5 py-2.5 dark:border-[#1E293B]">
                      {day.chunks.length === 0 ? (
                        <p className="text-xs italic text-[#64748B] dark:text-slate-400">
                          {isRest
                            ? 'Scheduled rest day — step back, sleep well, and let concepts consolidate.'
                            : isBuffer
                              ? 'Reserved for full-length mock tests, formula sheets, and revisiting weak spots.'
                              : 'Open catch-up or light revision slot.'}
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {day.chunks.map((chunk) => {
                            const priorityMeta =
                              PRIORITY_BADGE[chunk.topic.priority ?? 'medium'];
                            const stageLabel =
                              STAGE_LABEL[chunk.topic.revisionStage ?? 'first_pass'];
                            const isTimerActive =
                              activeTimerTopicId === chunk.topic.id;

                            return (
                              <li
                                key={`${day.dateKey}-${chunk.topic.id}-${chunk.partIndex}`}
                                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                                  isTimerActive
                                    ? 'border-[#4F46E5] bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/40'
                                    : 'border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0F172A]'
                                }`}
                              >
                                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                                  {onCycleStatus && (
                                    <button
                                      type="button"
                                      onClick={() => onCycleStatus(chunk.topic.id)}
                                      title={`Mark progress for ${chunk.topic.title}`}
                                      aria-label={`Cycle status for ${chunk.topic.title}`}
                                      className="no-print inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#CBD5E1] text-[#64748B] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:text-slate-400 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}

                                  <span className="truncate text-xs font-semibold text-[#0F172A] sm:text-sm dark:text-[#F1F5F9]">
                                    {chunk.topic.title}
                                  </span>

                                  <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300">
                                    {chunk.topic.subject || 'General'}
                                  </span>

                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${priorityMeta.className}`}
                                  >
                                    {priorityMeta.label}
                                  </span>

                                  <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:border-sky-500/30 dark:bg-sky-950/60 dark:text-sky-300">
                                    {stageLabel}
                                  </span>

                                  {chunk.partTotal > 1 && (
                                    <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#4F46E5] dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300">
                                      Part {chunk.partIndex}/{chunk.partTotal}
                                    </span>
                                  )}
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-xs font-bold text-[#0F172A] dark:bg-[#1E293B] dark:text-[#F1F5F9]">
                                    {formatHours(chunk.hours)}h
                                  </span>

                                  {onStartTimer && (
                                    <button
                                      type="button"
                                      onClick={() => onStartTimer(chunk.topic)}
                                      title={`Start focus timer for ${chunk.topic.title}`}
                                      aria-label={`Start focus timer for ${chunk.topic.title}`}
                                      className={`no-print inline-flex h-7 w-7 items-center justify-center rounded-md border transition ${
                                        isTimerActive
                                          ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#4F46E5] hover:border-[#4F46E5] hover:bg-indigo-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-indigo-300 dark:hover:border-indigo-400'
                                      }`}
                                    >
                                      <Play className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}