'use client';

import { Activity, CheckCircle2, Flame, Hourglass } from 'lucide-react';
import { ExamPlan } from '@/types/study';
import { PacingMetrics } from '@/lib/pacingEngine';

interface PacingMetricsBarProps {
  exam: ExamPlan;
  metrics: PacingMetrics;
}

export function PacingMetricsBar({ exam, metrics }: PacingMetricsBarProps) {
  const doneTopics = exam.topics.filter((t) => t.status === 'done').length;
  const totalTopics = exam.topics.length;

  const paceStyles: Record<
    PacingMetrics['paceLevel'],
    { badge: string; helper: string }
  > = {
    comfortable: {
      badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      helper: 'Healthy daily target (<= 3.0 hrs/day)',
    },
    focused: {
      badge: 'border-amber-200 bg-amber-50 text-amber-700',
      helper: 'Steady focus needed (3.1 - 5.5 hrs/day)',
    },
    crunch: {
      badge: 'border-rose-200 bg-rose-50 text-rose-700',
      helper: 'Heavy load (> 5.5 hrs/day) — trim or adjust',
    },
    exam_passed: {
      badge: 'border-slate-200 bg-slate-100 text-slate-700',
      helper: 'Target date has already passed',
    },
  };

  const activePaceStyle = paceStyles[metrics.paceLevel];

  return (
    <section
      aria-label="Study pacing metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {/* Card 1: Hours / Day Needed */}
      <div className="print-card rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
            Hours / Day Needed
          </span>
          <Flame className="h-4 w-4 text-[#4F46E5]" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="font-mono text-2xl font-bold tabular-nums text-[#0F172A] sm:text-3xl">
            {metrics.hoursPerDayNeeded.toFixed(1)}
          </span>
          <span className="text-sm font-medium text-[#64748B]">hrs / day</span>
        </div>
        <p className="mt-1 text-xs text-[#64748B]">
          Across {metrics.effectiveStudyDays} effective study{' '}
          {metrics.effectiveStudyDays === 1 ? 'day' : 'days'}
        </p>
      </div>

      {/* Card 2: Remaining Workload */}
      <div className="print-card rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
            Remaining Workload
          </span>
          <Hourglass className="h-4 w-4 text-amber-600" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="font-mono text-2xl font-bold tabular-nums text-[#0F172A] sm:text-3xl">
            {metrics.remainingHours.toFixed(1)}
          </span>
          <span className="text-sm font-medium text-[#64748B]">
            / {metrics.totalHours.toFixed(1)} hrs
          </span>
        </div>
        <p className="mt-1 text-xs text-[#64748B]">
          {metrics.completedHours.toFixed(1)} hrs completed so far
        </p>
      </div>

      {/* Card 3: Completion % */}
      <div className="print-card rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
            Syllabus Progress
          </span>
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-bold tabular-nums text-[#0F172A] sm:text-3xl">
            {metrics.completionPercent}%
          </span>
          <span className="text-xs font-medium text-[#64748B]">
            ({doneTopics}/{totalTopics} topics)
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${metrics.completionPercent}%` }}
          />
        </div>
      </div>

      {/* Card 4: Pace Health */}
      <div className="print-card rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
            Pace Check
          </span>
          <Activity className="h-4 w-4 text-[#4F46E5]" />
        </div>
        <div className="mt-2.5">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${activePaceStyle.badge}`}
          >
            {metrics.paceLabel}
          </span>
        </div>
        <p className="mt-2 text-xs text-[#64748B]">{activePaceStyle.helper}</p>
      </div>
    </section>
  );
}