'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Filter,
  X,
} from 'lucide-react';
import { StudyTopic } from '@/types/study';
import {
  getTopicCompletedHours,
  getTopicRemainingHours,
} from '@/lib/pacingEngine';

interface SubjectBreakdownProps {
  topics: StudyTopic[];
  selectedSubject?: string | null;
  onSelectSubject?: (subject: string) => void;
}

type SubjectSortMode = 'remaining' | 'progress' | 'name';

interface SubjectSummary {
  key: string;
  label: string;
  topicCount: number;
  doneCount: number;
  inProgressCount: number;
  todoCount: number;
  totalHours: number;
  completedHours: number;
  remainingHours: number;
  completionPercent: number;
  totalWeightage: number;
  highPriorityRemaining: number;
  barColor: string;
  dotColor: string;
}

const SUBJECT_PALETTE = [
  { bar: 'bg-indigo-500 dark:bg-indigo-400', dot: 'bg-indigo-500' },
  { bar: 'bg-sky-500 dark:bg-sky-400', dot: 'bg-sky-500' },
  { bar: 'bg-emerald-500 dark:bg-emerald-400', dot: 'bg-emerald-500' },
  { bar: 'bg-amber-500 dark:bg-amber-400', dot: 'bg-amber-500' },
  { bar: 'bg-rose-500 dark:bg-rose-400', dot: 'bg-rose-500' },
  { bar: 'bg-violet-500 dark:bg-violet-400', dot: 'bg-violet-500' },
  { bar: 'bg-teal-500 dark:bg-teal-400', dot: 'bg-teal-500' },
  { bar: 'bg-orange-500 dark:bg-orange-400', dot: 'bg-orange-500' },
] as const;

function roundOne(value: number): number {
  return Number(value.toFixed(1));
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

export function SubjectBreakdown({
  topics,
  selectedSubject = 'all',
  onSelectSubject,
}: SubjectBreakdownProps) {
  const [sortMode, setSortMode] = useState<SubjectSortMode>('remaining');

  const { summaries, totalRemainingAll, focusSubject } = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        topicCount: number;
        doneCount: number;
        inProgressCount: number;
        todoCount: number;
        totalHours: number;
        completedHours: number;
        remainingHours: number;
        totalWeightage: number;
        highPriorityRemaining: number;
      }
    >();

    for (const topic of topics) {
      const label = topic.subject.trim() || 'General';
      const key = label.toLowerCase();

      const existing = map.get(key) ?? {
        key,
        label,
        topicCount: 0,
        doneCount: 0,
        inProgressCount: 0,
        todoCount: 0,
        totalHours: 0,
        completedHours: 0,
        remainingHours: 0,
        totalWeightage: 0,
        highPriorityRemaining: 0,
      };

      const est = Math.max(0, Number.isFinite(topic.estimatedHours) ? topic.estimatedHours : 0);
      const completed = getTopicCompletedHours(topic);
      const remaining = getTopicRemainingHours(topic);

      existing.topicCount += 1;
      if (topic.status === 'done') {
        existing.doneCount += 1;
      } else if (topic.status === 'in_progress') {
        existing.inProgressCount += 1;
      } else {
        existing.todoCount += 1;
      }

      existing.totalHours += est;
      existing.completedHours += completed;
      existing.remainingHours += remaining;

      if (typeof topic.weightage === 'number' && Number.isFinite(topic.weightage) && topic.weightage > 0) {
        existing.totalWeightage += topic.weightage;
      }

      if (topic.status !== 'done' && (topic.priority ?? 'medium') === 'high') {
        existing.highPriorityRemaining += 1;
      }

      map.set(key, existing);
    }

    const baseList = Array.from(map.values())
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((entry, idx): SubjectSummary => {
        const totalHours = roundOne(entry.totalHours);
        const completedHours = roundOne(entry.completedHours);
        const remainingHours = roundOne(entry.remainingHours);
        const completionPercent =
          totalHours > 0 ? Math.round((completedHours / totalHours) * 100) : 0;
        const color = SUBJECT_PALETTE[idx % SUBJECT_PALETTE.length];

        return {
          ...entry,
          totalHours,
          completedHours,
          remainingHours,
          completionPercent,
          totalWeightage: roundOne(entry.totalWeightage),
          barColor: color.bar,
          dotColor: color.dot,
        };
      });

    const totalRemaining = roundOne(
      baseList.reduce((sum, item) => sum + item.remainingHours, 0)
    );

    const remainingCandidates = baseList
      .filter((item) => item.remainingHours > 0)
      .sort((a, b) => {
        if (b.remainingHours !== a.remainingHours) {
          return b.remainingHours - a.remainingHours;
        }
        return a.completionPercent - b.completionPercent;
      });

    const sortedList = [...baseList].sort((a, b) => {
      switch (sortMode) {
        case 'progress':
          if (a.completionPercent !== b.completionPercent) {
            return a.completionPercent - b.completionPercent;
          }
          return b.remainingHours - a.remainingHours;
        case 'name':
          return a.label.localeCompare(b.label);
        case 'remaining':
        default:
          if (b.remainingHours !== a.remainingHours) {
            return b.remainingHours - a.remainingHours;
          }
          return a.completionPercent - b.completionPercent;
      }
    });

    return {
      summaries: sortedList,
      totalRemainingAll: totalRemaining,
      focusSubject: remainingCandidates[0] ?? null,
    };
  }, [topics, sortMode]);

  const normalizedSelected = (selectedSubject ?? '').trim().toLowerCase();
  const hasActiveFilter =
    Boolean(onSelectSubject) &&
    normalizedSelected !== '' &&
    normalizedSelected !== 'all' &&
    summaries.some((s) => s.key === normalizedSelected);

  const isInteractive = Boolean(onSelectSubject);

  const handleToggleSubject = (subjectLabel: string, subjectKey: string) => {
    if (!onSelectSubject) return;
    if (normalizedSelected === subjectKey) {
      onSelectSubject('all');
    } else {
      onSelectSubject(subjectLabel);
    }
  };

  return (
    <aside
      aria-label="Subject progress breakdown"
      className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-1.5 text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            <BarChart3 className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            <span>Subject Breakdown</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            {summaries.length}{' '}
            {summaries.length === 1 ? 'subject' : 'subjects'}
            {isInteractive && summaries.length > 0 ? ' • Click to filter' : ''}
          </p>
        </div>

        {hasActiveFilter && onSelectSubject && (
          <button
            type="button"
            onClick={() => onSelectSubject('all')}
            className="no-print inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-[#4F46E5] transition hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950"
          >
            <X className="h-3 w-3" />
            <span>All</span>
          </button>
        )}
      </div>

      {summaries.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-8 text-center dark:border-[#334155] dark:bg-[#1E293B]/50">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Add topics with subject tags to see progress and workload by subject.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Focus Next / All Done Callout */}
          {focusSubject ? (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-xs dark:border-amber-500/30 dark:bg-amber-950/40">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <p className="leading-snug text-amber-900 dark:text-amber-200">
                Heaviest remaining:{' '}
                <span className="font-semibold">{focusSubject.label}</span> (
                <span className="font-mono font-semibold">
                  {formatHours(focusSubject.remainingHours)}h
                </span>{' '}
                left, {focusSubject.completionPercent}% done)
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-medium">
                Every subject is 100% completed.
              </span>
            </div>
          )}

          {/* Segmented Share of Remaining Hours Bar */}
          {totalRemainingAll > 0 && (
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                <span>Share of Remaining Hours</span>
                <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatHours(totalRemainingAll)}h left
                </span>
              </div>
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]"
                role="img"
                aria-label="Distribution of remaining hours across subjects"
              >
                {summaries
                  .filter((item) => item.remainingHours > 0)
                  .map((item) => {
                    const widthPct = (item.remainingHours / totalRemainingAll) * 100;
                    return (
                      <div
                        key={item.key}
                        title={`${item.label}: ${formatHours(item.remainingHours)}h left (${Math.round(widthPct)}%)`}
                        className={`h-full transition-all duration-300 ${item.barColor}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    );
                  })}
              </div>
            </div>
          )}

          {/* Sort Mode Selector */}
          {summaries.length > 1 && (
            <div className="no-print flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                <Filter className="h-3 w-3" />
                <span>Sort</span>
              </span>
              <div
                role="group"
                aria-label="Sort subject breakdown"
                className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#1E293B]"
              >
                {(
                  [
                    { id: 'remaining', label: 'Left' },
                    { id: 'progress', label: '% Done' },
                    { id: 'name', label: 'A–Z' },
                  ] as const
                ).map((option) => {
                  const active = sortMode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSortMode(option.id)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-white text-[#4F46E5] shadow-xs dark:bg-[#0F172A] dark:text-indigo-300'
                          : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subject Items */}
          <ul className="space-y-2.5">
            {summaries.map((item) => {
              const isSelected = isInteractive && normalizedSelected === item.key;
              const isComplete = item.totalHours > 0 && item.remainingHours === 0;

              const innerContent = (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.dotColor}`}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {item.label}
                      </span>
                    </div>

                    <span
                      className={`shrink-0 font-mono text-xs font-bold ${
                        isComplete
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[#0F172A] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {item.completionPercent}%
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div
                    role="progressbar"
                    aria-valuenow={item.completionPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${item.label} completion percentage`}
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isComplete ? 'bg-emerald-500' : item.barColor
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, item.completionPercent))}%` }}
                    />
                  </div>

                  {/* Stats Row */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
                    <span className="font-mono">
                      {formatHours(item.completedHours)} / {formatHours(item.totalHours)}h
                      {item.remainingHours > 0
                        ? ` (${formatHours(item.remainingHours)}h left)`
                        : ' (done)'}
                    </span>
                    <span>
                      {item.doneCount}/{item.topicCount} topics
                    </span>
                  </div>

                  {/* Secondary Badges */}
                  {(item.inProgressCount > 0 ||
                    item.totalWeightage > 0 ||
                    item.highPriorityRemaining > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                      {item.inProgressCount > 0 && (
                        <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300">
                          {item.inProgressCount} active
                        </span>
                      )}
                      {item.highPriorityRemaining > 0 && (
                        <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300">
                          {item.highPriorityRemaining} high priority
                        </span>
                      )}
                      {item.totalWeightage > 0 && (
                        <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-sky-700 dark:border-sky-500/30 dark:bg-sky-950/60 dark:text-sky-300">
                          {formatHours(item.totalWeightage)} marks
                        </span>
                      )}
                    </div>
                  )}
                </>
              );

              const cardClasses = `w-full rounded-xl border p-3 text-left transition ${
                isSelected
                  ? 'border-[#4F46E5] bg-indigo-50/50 ring-1 ring-[#4F46E5]/30 dark:border-indigo-400 dark:bg-indigo-950/35 dark:ring-indigo-400/30'
                  : 'border-[#E2E8F0] bg-[#F8FAFC]/70 dark:border-[#1E293B] dark:bg-[#0B1120]/60'
              } ${
                isInteractive
                  ? 'cursor-pointer hover:border-[#4F46E5]/60 hover:bg-indigo-50/30 dark:hover:border-indigo-400/60 dark:hover:bg-indigo-950/20'
                  : ''
              }`;

              return (
                <li key={item.key}>
                  {isInteractive ? (
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleToggleSubject(item.label, item.key)}
                      className={cardClasses}
                    >
                      {innerContent}
                    </button>
                  ) : (
                    <div className={cardClasses}>{innerContent}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
}