'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  TrendingUp,
} from 'lucide-react';
import { ExamPlan } from '@/types/study';
import { PacingMetrics } from '@/lib/pacingEngine';

interface PacingMetricsBarProps {
  exam?: ExamPlan;
  metrics: PacingMetrics;
  revisionBufferDays?: number;
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

const PACE_STYLES = {
  comfortable: {
    border: 'border-l-emerald-500',
    badge:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  focused: {
    border: 'border-l-amber-500',
    badge:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  crunch: {
    border: 'border-l-rose-500',
    badge:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300',
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  exam_passed: {
    border: 'border-l-slate-400 dark:border-l-slate-500',
    badge:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600/50 dark:bg-slate-800 dark:text-slate-300',
    iconColor: 'text-slate-500 dark:text-slate-400',
  },
} as const;

export function PacingMetricsBar({
  exam,
  metrics,
  revisionBufferDays,
}: PacingMetricsBarProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const safeBuffer = Math.max(
    0,
    Math.floor((revisionBufferDays ?? exam?.revisionBufferDays) || 0)
  );
  const isAllDone = metrics.totalHours > 0 && metrics.remainingHours === 0;
  const paceStyle = PACE_STYLES[metrics.paceLevel];

  const todayTargetPercent =
    mounted && metrics.hoursPerDayNeeded > 0
      ? Math.min(
          100,
          Math.round((metrics.todayLoggedHours / metrics.hoursPerDayNeeded) * 100)
        )
      : mounted && metrics.todayLoggedHours > 0
        ? 100
        : 0;

  const progressWidth = Math.max(0, Math.min(100, metrics.completionPercent));

  const countdownSubtext = !mounted
    ? 'Calculating countdown...'
    : metrics.daysUntilExam < 0
      ? `Exam passed ${Math.abs(metrics.daysUntilExam)}d ago`
      : metrics.daysUntilExam === 0
        ? 'Exam is today'
        : `${metrics.daysUntilExam} calendar ${
            metrics.daysUntilExam === 1 ? 'day' : 'days'
          } until exam`;

  return (
    <section
      aria-label="Study pacing metrics"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
    >
      {/* Card 1: Daily Pace Needed */}
      <article
        className={`print-card flex flex-col justify-between rounded-2xl border border-l-4 border-[#E2E8F0] bg-white p-4 shadow-xs transition-colors sm:p-5 dark:border-[#1E293B] dark:bg-[#0F172A] ${paceStyle.border}`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <Gauge className={`h-3.5 w-3.5 ${paceStyle.iconColor}`} />
            <span>Daily Pace</span>
          </span>

          {mounted && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${paceStyle.badge}`}
            >
              {metrics.paceLevel === 'crunch' ? (
                <AlertTriangle className="h-3 w-3" />
              ) : metrics.paceLevel === 'comfortable' ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : null}
              <span>{metrics.paceLabel}</span>
            </span>
          )}
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            {!mounted
              ? '--'
              : metrics.paceLevel === 'exam_passed'
                ? '—'
                : formatHours(metrics.hoursPerDayNeeded)}
          </span>
          {mounted && metrics.paceLevel !== 'exam_passed' && (
            <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              hrs / day
            </span>
          )}
        </div>

        <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">
          {!mounted
            ? 'Syncing with today’s date'
            : metrics.paceLevel === 'exam_passed'
              ? 'Update the exam date to resume pacing'
              : isAllDone
                ? 'All syllabus topics completed'
                : `Spread across ${metrics.effectiveStudyDays} active study ${
                    metrics.effectiveStudyDays === 1 ? 'day' : 'days'
                  }`}
        </p>
      </article>

      {/* Card 2: Syllabus Progress */}
      <article className="print-card flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition-colors sm:p-5 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
            <span>Progress</span>
          </span>
          <span className="font-mono text-xs font-semibold text-[#475569] dark:text-slate-300">
            {formatHours(metrics.completedHours)} / {formatHours(metrics.totalHours)}h
          </span>
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            {metrics.completionPercent}%
          </span>
          <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            done
          </span>
        </div>

        <div className="mt-2.5">
          <div
            role="progressbar"
            aria-valuenow={progressWidth}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Overall syllabus completion"
            className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                progressWidth >= 100
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-[#4F46E5] to-emerald-500'
              }`}
              style={{ width: `${progressWidth}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-[#64748B] dark:text-slate-400">
            {formatHours(metrics.remainingHours)} hrs remaining in syllabus
          </p>
        </div>
      </article>

      {/* Card 3: Active Study Window */}
      <article className="print-card flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition-colors sm:p-5 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>Study Window</span>
          </span>

          {mounted && metrics.restDaysExcluded > 0 && (
            <span
              title={`${metrics.restDaysExcluded} weekly rest ${
                metrics.restDaysExcluded === 1 ? 'day' : 'days'
              } excluded from your study window`}
              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300"
            >
              <CalendarOff className="h-3 w-3" />
              <span>-{metrics.restDaysExcluded} off</span>
            </span>
          )}
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            {mounted ? metrics.effectiveStudyDays : '--'}
          </span>
          <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            study {mounted && metrics.effectiveStudyDays === 1 ? 'day' : 'days'}
          </span>
        </div>

        <div className="mt-2 space-y-0.5 text-xs text-[#64748B] dark:text-slate-400">
          <p>{countdownSubtext}</p>
          {safeBuffer > 0 && (
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Includes {safeBuffer}d final revision buffer
            </p>
          )}
        </div>
      </article>

      {/* Card 4: Study Streak & Logged Hours */}
      <article className="print-card flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition-colors sm:p-5 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
            <Flame
              className={`h-3.5 w-3.5 ${
                mounted && metrics.streakDays > 0
                  ? 'text-orange-500 dark:text-orange-400'
                  : 'text-[#64748B] dark:text-slate-400'
              }`}
            />
            <span>Streak &amp; Log</span>
          </span>

          <span className="font-mono text-[11px] font-medium text-[#64748B] dark:text-slate-400">
            {formatHours(metrics.totalLoggedHours)}h total
          </span>
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span
            className={`font-mono text-3xl font-bold tracking-tight ${
              mounted && metrics.streakDays > 0
                ? 'text-orange-600 dark:text-orange-400'
                : 'text-[#0F172A] dark:text-[#F1F5F9]'
            }`}
          >
            {mounted ? metrics.streakDays : '--'}
          </span>
          <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            {mounted && metrics.streakDays === 1 ? 'day streak' : 'day streak'}
          </span>
        </div>

        <div className="mt-2.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-[#64748B] dark:text-slate-400">
              Today logged
            </span>
            <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {mounted ? `${formatHours(metrics.todayLoggedHours)}h` : '--'}
              {mounted && metrics.hoursPerDayNeeded > 0
                ? ` / ${formatHours(metrics.hoursPerDayNeeded)}h`
                : ''}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={todayTargetPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Today's logged study hours vs daily pace"
            className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                todayTargetPercent >= 100 ? 'bg-emerald-500' : 'bg-orange-500'
              }`}
              style={{ width: `${todayTargetPercent}%` }}
            />
          </div>
        </div>
      </article>
    </section>
  );
}