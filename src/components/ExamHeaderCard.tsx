'use client';

import { useEffect, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  BookOpen,
  Calendar,
  CalendarOff,
  Clock,
  Minus,
  Pencil,
  Plus,
} from 'lucide-react';
import { ExamPlan } from '@/types/study';
import { PacingMetrics } from '@/lib/pacingEngine';

interface ExamHeaderCardProps {
  exam: ExamPlan;
  metrics?: PacingMetrics;
  onUpdateExam: (updates: Partial<ExamPlan>) => void;
}

const WEEKDAYS = [
  { index: 0, short: 'Sun', full: 'Sunday' },
  { index: 1, short: 'Mon', full: 'Monday' },
  { index: 2, short: 'Tue', full: 'Tuesday' },
  { index: 3, short: 'Wed', full: 'Wednesday' },
  { index: 4, short: 'Thu', full: 'Thursday' },
  { index: 5, short: 'Fri', full: 'Friday' },
  { index: 6, short: 'Sat', full: 'Saturday' },
] as const;

const MAX_BUFFER_DAYS = 60;

export function ExamHeaderCard({
  exam,
  metrics,
  onUpdateExam,
}: ExamHeaderCardProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const parsedExamDate = parseISO(exam.examDate);
  const formattedExamDate = isValid(parsedExamDate)
    ? format(parsedExamDate, 'EEE, MMM d, yyyy')
    : 'Pick a target date';

  const restDays = Array.isArray(exam.restDaysOfWeek)
    ? exam.restDaysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];
  const restDaySet = new Set(restDays);
  const restDayLabels = WEEKDAYS.filter((day) => restDaySet.has(day.index)).map(
    (day) => day.short
  );

  const safeBuffer = Math.max(
    0,
    Math.min(MAX_BUFFER_DAYS, Math.floor(exam.revisionBufferDays || 0))
  );

  const handleToggleRestDay = (dayIndex: number) => {
    const next = new Set(restDaySet);
    if (next.has(dayIndex)) {
      next.delete(dayIndex);
    } else {
      next.add(dayIndex);
    }
    onUpdateExam({
      restDaysOfWeek: Array.from(next).sort((a, b) => a - b),
    });
  };

  const handleSetRestPreset = (days: number[]) => {
    onUpdateExam({ restDaysOfWeek: days });
  };

  const handleBufferChange = (value: number) => {
    const clamped = Math.max(0, Math.min(MAX_BUFFER_DAYS, Math.floor(value)));
    onUpdateExam({ revisionBufferDays: clamped });
  };

  const showCountdown = mounted && metrics !== undefined;
  const countdownText = !showCountdown
    ? null
    : metrics.daysUntilExam < 0
      ? `Passed ${Math.abs(metrics.daysUntilExam)}d ago`
      : metrics.daysUntilExam === 0
        ? 'Exam today'
        : metrics.daysUntilExam === 1
          ? '1 day left'
          : `${metrics.daysUntilExam} days left`;

  const countdownTone = !showCountdown
    ? ''
    : metrics.daysUntilExam < 0
      ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300'
      : metrics.daysUntilExam <= 3
        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300'
        : 'border-indigo-200 bg-indigo-50 text-[#4F46E5] dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300';

  return (
    <section
      aria-label="Exam settings"
      className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Top Row: Editable Exam Name + Status Badges */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="exam-name-input"
            className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400"
          >
            <Pencil className="no-print h-3 w-3" aria-hidden="true" />
            <span>Active Exam Plan</span>
          </label>
          <input
            id="exam-name-input"
            type="text"
            value={exam.name}
            onChange={(e) => onUpdateExam({ name: e.target.value })}
            onBlur={() => {
              if (!exam.name.trim()) {
                onUpdateExam({ name: 'Untitled Exam' });
              }
            }}
            placeholder="e.g., Semester Finals, GATE CS..."
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 -ml-1 text-2xl font-bold tracking-tight text-[#0F172A] transition hover:border-[#E2E8F0] focus:border-[#4F46E5] focus:bg-[#F8FAFC] focus:outline-none sm:text-3xl dark:text-[#F1F5F9] dark:hover:border-[#334155] dark:focus:border-indigo-400 dark:focus:bg-[#1E293B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:pt-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300">
            <BookOpen className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
            <span>
              {exam.topics.length} {exam.topics.length === 1 ? 'topic' : 'topics'}
            </span>
          </span>

          {countdownText && (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${countdownTone}`}
            >
              {countdownText}
            </span>
          )}
        </div>
      </div>

      {/* Middle Row: Date Picker + Revision Buffer */}
      <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E2E8F0] pt-5 md:grid-cols-2 dark:border-[#1E293B]">
        {/* Target Exam Date */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="exam-date-input"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-slate-300"
          >
            <Calendar className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
            <span>Target Exam Date</span>
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              id="exam-date-input"
              type="date"
              value={exam.examDate}
              onChange={(e) => {
                if (e.target.value) {
                  onUpdateExam({ examDate: e.target.value });
                }
              }}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm font-medium text-[#0F172A] transition focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400"
            />
            <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              {formattedExamDate}
            </span>
          </div>
        </div>

        {/* Revision Buffer Days */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="revision-buffer-input"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-slate-300"
          >
            <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Revision Buffer Days</span>
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="no-print inline-flex items-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B]">
              <button
                type="button"
                onClick={() => handleBufferChange(safeBuffer - 1)}
                disabled={safeBuffer <= 0}
                aria-label="Decrease revision buffer days"
                className="inline-flex h-9 w-8 items-center justify-center text-[#475569] transition hover:bg-[#E2E8F0]/70 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-[#334155]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                id="revision-buffer-input"
                type="number"
                min={0}
                max={MAX_BUFFER_DAYS}
                step={1}
                value={safeBuffer}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  handleBufferChange(Number.isNaN(parsed) ? 0 : parsed);
                }}
                className="h-9 w-12 border-x border-[#E2E8F0] bg-white text-center font-mono text-sm font-semibold text-[#0F172A] focus:outline-none dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F1F5F9]"
              />
              <button
                type="button"
                onClick={() => handleBufferChange(safeBuffer + 1)}
                disabled={safeBuffer >= MAX_BUFFER_DAYS}
                aria-label="Increase revision buffer days"
                className="inline-flex h-9 w-8 items-center justify-center text-[#475569] transition hover:bg-[#E2E8F0]/70 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-[#334155]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="hidden font-mono text-sm font-semibold text-[#0F172A] print:inline">
              {safeBuffer} {safeBuffer === 1 ? 'day' : 'days'}
            </span>

            <span className="text-xs text-[#64748B] dark:text-slate-400">
              {safeBuffer === 0
                ? 'No buffer reserved before exam'
                : `${safeBuffer} final ${safeBuffer === 1 ? 'day' : 'days'} reserved for mock tests`}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Weekly Rest-Day Exclusions */}
      <div className="mt-5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-slate-300">
              <CalendarOff className="h-3.5 w-3.5 text-[#64748B] dark:text-slate-400" />
              <span>Weekly Rest Days (Excluded)</span>
            </span>

            <span className="no-print text-xs text-[#64748B] dark:text-slate-400">
              {restDayLabels.length === 0
                ? 'Studying all 7 days/week'
                : `Off: ${restDayLabels.join(', ')}${
                    showCountdown && metrics.restDaysExcluded > 0
                      ? ` (${metrics.restDaysExcluded} ${
                          metrics.restDaysExcluded === 1 ? 'day' : 'days'
                        } skipped)`
                      : ''
                  }`}
            </span>

            <span className="hidden text-xs text-[#475569] print:inline">
              {restDayLabels.length === 0
                ? 'None (7 study days/week)'
                : restDayLabels.join(', ')}
            </span>
          </div>

          <div className="no-print flex items-center gap-1.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => handleSetRestPreset([0])}
              className="rounded-md px-2 py-1 text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#4F46E5] dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-indigo-300"
            >
              Skip Sun
            </button>
            <span className="text-[#CBD5E1] dark:text-slate-600">•</span>
            <button
              type="button"
              onClick={() => handleSetRestPreset([0, 6])}
              className="rounded-md px-2 py-1 text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#4F46E5] dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-indigo-300"
            >
              Weekends
            </button>
            {restDays.length > 0 && (
              <>
                <span className="text-[#CBD5E1] dark:text-slate-600">•</span>
                <button
                  type="button"
                  onClick={() => handleSetRestPreset([])}
                  className="rounded-md px-2 py-1 text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-rose-600 dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-rose-400"
                >
                  Clear
                </button>
              </>
            )}
          </div>
        </div>

        <div
          role="group"
          aria-label="Toggle weekly rest days to exclude from pacing"
          className="no-print mt-3 grid grid-cols-7 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
        >
          {WEEKDAYS.map((day) => {
            const isExcluded = restDaySet.has(day.index);
            return (
              <button
                key={day.index}
                type="button"
                aria-pressed={isExcluded}
                title={
                  isExcluded
                    ? `${day.full} is excluded as a rest day (click to study)`
                    : `Click to exclude ${day.full} as a rest day`
                }
                onClick={() => handleToggleRestDay(day.index)}
                className={`rounded-lg border px-2 py-1.5 text-center text-xs font-semibold transition sm:min-w-[54px] sm:px-3 ${
                  isExcluded
                    ? 'border-amber-300 bg-amber-50 text-amber-800 line-through decoration-amber-500/70 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300'
                }`}
              >
                {day.short}
              </button>
            );
          })}
        </div>

        {restDays.length === 7 && (
          <p className="no-print mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
            All 7 days are marked off — pacing defaults to 1 active study day until you uncheck at least one day.
          </p>
        )}
      </div>
    </section>
  );
}