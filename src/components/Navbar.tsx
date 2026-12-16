'use client';

import { useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  Plus,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { ExamPlan } from '@/types/study';

interface NavbarProps {
  exams: ExamPlan[];
  activeExamId: string;
  onSelectExam: (id: string) => void;
  onCreateExam: () => void;
  onDeleteExam: (id: string) => void;
  onLoadSamples: () => void;
  onCopyMarkdown: () => Promise<void> | void;
  onDownloadCsv: () => void;
  onPrint: () => void;
}

export function Navbar({
  exams,
  activeExamId,
  onSelectExam,
  onCreateExam,
  onDeleteExam,
  onLoadSamples,
  onCopyMarkdown,
  onDownloadCsv,
  onPrint,
}: NavbarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await onCopyMarkdown();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <header className="no-print sticky top-0 z-20 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#4F46E5] text-white shadow-xs">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-semibold tracking-tight text-[#0F172A]">
              StudyRunway
            </span>
            <span className="hidden text-xs text-[#64748B] sm:block">
              Dynamic Exam Pacing
            </span>
          </div>
        </div>

        {/* Exam Switcher Tabs */}
        <nav
          aria-label="Exam plans"
          className="order-3 flex w-full items-center gap-1.5 overflow-x-auto pb-1 sm:order-2 sm:w-auto sm:max-w-md sm:pb-0 lg:max-w-lg"
        >
          {exams.map((exam) => {
            const isActive = exam.id === activeExamId;
            return (
              <div
                key={exam.id}
                className={`group flex shrink-0 items-center rounded-lg border text-sm transition ${
                  isActive
                    ? 'border-[#4F46E5] bg-indigo-50/80 font-medium text-[#4F46E5]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-slate-300 hover:text-[#0F172A]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectExam(exam.id)}
                  className="px-3 py-1.5 text-left"
                >
                  {exam.name || 'Untitled Exam'}
                </button>
                {exams.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteExam(exam.id)}
                    aria-label={`Delete ${exam.name}`}
                    className="pr-2 text-[#64748B] opacity-70 transition hover:text-rose-600 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={onCreateExam}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-sm font-medium text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5]"
          >
            <Plus className="h-4 w-4" />
            <span>New</span>
          </button>
        </nav>

        {/* Actions */}
        <div className="order-2 flex items-center gap-1.5 sm:order-3">
          <button
            type="button"
            onClick={onLoadSamples}
            title="Restore sample syllabi"
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span className="hidden md:inline">Samples</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            title="Copy Markdown study checklist"
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Markdown</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onDownloadCsv}
            title="Download CSV schedule"
            className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          <button
            type="button"
            onClick={onPrint}
            title="Print study checklist"
            className="flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </div>
    </header>
  );
}