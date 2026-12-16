'use client';

import { Calendar, Clock, Minus, Plus, ShieldCheck } from 'lucide-react';
import { ExamPlan } from '@/types/study';
import { PacingMetrics } from '@/lib/pacingEngine';

interface ExamHeaderCardProps {
  exam: ExamPlan;
  metrics: PacingMetrics;
  onUpdateExam: (
    updates: Partial<Pick<ExamPlan, 'name' | 'examDate' | 'revisionBufferDays'>>
  ) => void;
}

export function ExamHeaderCard({
  exam,
  metrics,
  onUpdateExam,
}: ExamHeaderCardProps) {
  const countdownText = (() => {
    if (metrics.daysUntilExam < 0) {
      return `${Math.abs(metrics.daysUntilExam)}d ago`;
    }
    if (metrics.daysUntilExam === 0) {
      return 'Exam Today!';
    }
    if (metrics.daysUntilExam === 1) {
      return 'Exam Tomorrow!';
    }
    return `${metrics.daysUntilExam} Days Left`;
  })();

  const badgeColors =
    metrics.daysUntilExam < 0
      ? 'bg-slate-100 text-slate-700 border-slate-200'
      : metrics.daysUntilExam <= 3
        ? 'bg-rose-50 text-rose-700 border-rose-200'
        : 'bg-indigo-50 text-[#4F46E5] border-indigo-200';

  return (
    <section className="print-card rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-2xs">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        {/* Editable Exam Title */}
        <div className="flex-1">
          <label
            htmlFor="exam-title-input"
            className="mb-1 block text-xs font-medium tracking-wider text-[#64748B] uppercase"
          >
            Active Exam / Target Goal
          </label>
          <input
            id="exam-title-input"
            type="text"
            value={exam.name}
            onChange={(e) => onUpdateExam({ name: e.target.value })}
            placeholder="e.g., End-Semester Finals"
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-xl font-bold tracking-tight text-[#0F172A] transition hover:border-[#E2E8F0] focus:border-[#4F46E5] focus:bg-[#F8FAFC] focus:outline-none sm:text-2xl"
          />
        </div>

        {/* Date Picker, Revision Buffer & Countdown Pill */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Target Date */}
          <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
            <Calendar className="h-4 w-4 text-[#64748B]" />
            <div>
              <label
                htmlFor="exam-date-input"
                className="block text-[11px] font-medium text-[#64748B]"
              >
                Exam Date
              </label>
              <input
                id="exam-date-input"
                type="date"
                value={exam.examDate}
                onChange={(e) => {
                  if (e.target.value) {
                    onUpdateExam({ examDate: e.target.value });
                  }
                }}
                className="bg-transparent font-mono text-xs font-semibold text-[#0F172A] focus:outline-none"
              />
            </div>
          </div>

          {/* Revision Buffer Stepper */}
          <div className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
            <ShieldCheck className="h-4 w-4 text-[#64748B]" />
            <div>
              <span className="block text-[11px] font-medium text-[#64748B]">
                Revision Buffer
              </span>
              <div className="mt-0.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateExam({
                      revisionBufferDays: Math.max(0, exam.revisionBufferDays - 1),
                    })
                  }
                  aria-label="Decrease revision buffer days"
                  className="no-print flex h-5 w-5 items-center justify-center rounded border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="min-w-[3.5rem] text-center font-mono text-xs font-semibold text-[#0F172A]">
                  {exam.revisionBufferDays}{' '}
                  {exam.revisionBufferDays === 1 ? 'day' : 'days'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateExam({
                      revisionBufferDays: exam.revisionBufferDays + 1,
                    })
                  }
                  aria-label="Increase revision buffer days"
                  className="no-print flex h-5 w-5 items-center justify-center rounded border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Countdown Badge */}
          <div
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 ${badgeColors}`}
          >
            <Clock className="h-4 w-4 shrink-0" />
            <div>
              <div className="font-mono text-sm font-bold leading-tight">
                {countdownText}
              </div>
              <div className="text-[11px] opacity-85">
                {metrics.daysUntilExam >= 0
                  ? `${metrics.effectiveStudyDays} study ${metrics.effectiveStudyDays === 1 ? 'day' : 'days'} left`
                  : 'Update date to replan'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}