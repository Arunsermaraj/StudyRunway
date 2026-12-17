'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  Layers,
  Link2,
  Moon,
  Plus,
  Printer,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { ExamPlan } from '@/types/study';
import { SYLLABUS_PRESETS, SyllabusPresetId } from '@/lib/sampleExams';

const THEME_STORAGE_KEY = 'studyrunway_theme_v1';

interface ImportResult {
  ok: boolean;
  message: string;
}

interface NavbarProps {
  exams: ExamPlan[];
  activeExamId: string;
  onSelectExam: (id: string) => void;
  onCreateExam: () => void;
  onDeleteExam: (id: string) => void;
  onLoadSamples: () => void;
  onLoadPreset?: (presetId: SyllabusPresetId) => void;
  onCopyMarkdown: () => void | Promise<void>;
  onDownloadCsv: () => void;
  onPrint: () => void;
  onExportJson?: () => void;
  onImportJson?: (rawJson: string) => ImportResult | void;
  onCopyShareLink?: () => void | Promise<void>;
}

interface FeedbackState {
  type: 'success' | 'error';
  message: string;
}

export function Navbar({
  exams,
  activeExamId,
  onSelectExam,
  onCreateExam,
  onDeleteExam,
  onLoadSamples,
  onLoadPreset,
  onCopyMarkdown,
  onDownloadCsv,
  onPrint,
  onExportJson,
  onImportJson,
  onCopyShareLink,
}: NavbarProps) {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [openMenu, setOpenMenu] = useState<'presets' | 'export' | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const menuContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    setMounted(true);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!openMenu) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const showFeedback = (type: FeedbackState['type'], message: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ type, message });
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 2600);
  };

  const handleToggleTheme = () => {
    const nextIsDark = !isDark;
    setIsDark(nextIsDark);
    document.documentElement.classList.toggle('dark', nextIsDark);
    try {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        nextIsDark ? 'dark' : 'light'
      );
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  const handleCopyMarkdownClick = async () => {
    setOpenMenu(null);
    try {
      await onCopyMarkdown();
      showFeedback('success', 'Markdown copied');
    } catch {
      showFeedback('error', 'Could not copy Markdown');
    }
  };

  const handleShareClick = async () => {
    if (!onCopyShareLink) {
      showFeedback('error', 'Share link wires up in Phase 5');
      return;
    }
    try {
      await onCopyShareLink();
      showFeedback('success', 'Share link copied');
    } catch {
      showFeedback('error', 'Could not copy share link');
    }
  };

  const handleDownloadCsvClick = () => {
    setOpenMenu(null);
    onDownloadCsv();
    showFeedback('success', 'CSV downloaded');
  };

  const handlePrintClick = () => {
    setOpenMenu(null);
    onPrint();
  };

  const handleExportJsonClick = () => {
    setOpenMenu(null);
    if (!onExportJson) {
      showFeedback('error', 'JSON backup wires up in Phase 5');
      return;
    }
    onExportJson();
    showFeedback('success', 'JSON backup saved');
  };

  const handleTriggerImport = () => {
    setOpenMenu(null);
    if (!onImportJson) {
      showFeedback('error', 'JSON restore wires up in Phase 5');
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onImportJson) return;

    try {
      const rawJson = await file.text();
      const result = onImportJson(rawJson);
      if (result) {
        showFeedback(result.ok ? 'success' : 'error', result.message);
      } else {
        showFeedback('success', 'Backup restored');
      }
    } catch {
      showFeedback('error', 'Could not read JSON file');
    }
  };

  const handleSelectPreset = (presetId: SyllabusPresetId, label: string) => {
    setOpenMenu(null);
    if (onLoadPreset) {
      onLoadPreset(presetId);
      showFeedback('success', `Added ${label}`);
    } else {
      onLoadSamples();
      showFeedback('success', 'Loaded sample exams');
    }
  };

  const handleResetSamples = () => {
    setOpenMenu(null);
    onLoadSamples();
    showFeedback('success', 'Default samples loaded');
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md transition-colors dark:border-[#1E293B] dark:bg-[#0F172A]/95">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left: Brand + Exam Switcher */}
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#4F46E5] to-[#3730A3] shadow-xs">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 19H20"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M6.5 15V12.5"
                  stroke="#C7D2FE"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M12 15V9.5"
                  stroke="#E0E7FF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M17.5 15V5.5"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="17.5" cy="5.5" r="1.5" fill="#34D399" />
              </svg>
            </div>
            <span className="text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
              StudyRunway
            </span>
          </div>

          <span
            className="hidden h-5 w-px bg-[#E2E8F0] sm:inline-block dark:bg-[#1E293B]"
            aria-hidden="true"
          />

          <div className="flex items-center gap-1.5">
            <label htmlFor="active-exam-select" className="sr-only">
              Select active exam
            </label>
            <select
              id="active-exam-select"
              value={activeExamId}
              onChange={(e) => onSelectExam(e.target.value)}
              className="max-w-[180px] truncate rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-sm font-medium text-[#0F172A] transition focus:border-[#4F46E5] focus:outline-none sm:max-w-[220px] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
            >
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onCreateExam}
              title="Create new exam plan"
              aria-label="Create new exam plan"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <Plus className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onDeleteExam(activeExamId)}
              disabled={exams.length <= 1}
              title={
                exams.length <= 1
                  ? 'Keep at least one exam plan'
                  : 'Delete current exam plan'
              }
              aria-label="Delete current exam plan"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right: Presets, Share, Export/Data Menu, Theme Toggle */}
        <div
          ref={menuContainerRef}
          className="flex flex-wrap items-center gap-2"
        >
          {feedback && (
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {feedback.type === 'success' && <Check className="h-3 w-3" />}
              <span>{feedback.message}</span>
            </span>
          )}

          {/* Presets Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((prev) => (prev === 'presets' ? null : 'presets'))
              }
              aria-expanded={openMenu === 'presets'}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Presets</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>

            {openMenu === 'presets' && (
              <div
                role="menu"
                className="absolute left-0 z-50 mt-2 w-68 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg sm:right-0 sm:left-auto dark:border-[#334155] dark:bg-[#0F172A]"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
                  Add Syllabus Pack
                </div>
                {SYLLABUS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleSelectPreset(preset.id, preset.label)}
                    className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                  >
                    <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {preset.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                      {preset.description}
                    </span>
                  </button>
                ))}
                <div className="my-1.5 border-t border-[#E2E8F0] dark:border-[#1E293B]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleResetSamples}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:text-slate-300 dark:hover:bg-[#1E293B] dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Default Sample Exams</span>
                </button>
              </div>
            )}
          </div>

          {/* Share Link Button */}
          <button
            type="button"
            onClick={handleShareClick}
            title="Copy shareable link for this exam plan"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </button>

          {/* Export & Backup Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((prev) => (prev === 'export' ? null : 'export'))
              }
              aria-expanded={openMenu === 'export'}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </button>

            {openMenu === 'export' && (
              <div
                role="menu"
                className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
                  Export Active Plan
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleCopyMarkdownClick}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
                  <span>Copy Markdown Checklist</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleDownloadCsvClick}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Download CSV Spreadsheet</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handlePrintClick}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                >
                  <Printer className="h-3.5 w-3.5 text-[#475569] dark:text-slate-300" />
                  <span>Print / Save as PDF</span>
                </button>

                <div className="my-1.5 border-t border-[#E2E8F0] dark:border-[#1E293B]" />

                <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400">
                  Full Backup (All Exams)
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportJsonClick}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                >
                  <FileJson className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Export JSON Backup</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleTriggerImport}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] dark:text-[#F1F5F9] dark:hover:bg-[#1E293B]"
                >
                  <Upload className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Import JSON Backup</span>
                </button>
              </div>
            )}
          </div>

          {/* Hidden File Input for JSON Import */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-amber-300 dark:hover:border-amber-400/60 dark:hover:text-amber-200"
          >
            {mounted ? (
              isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )
            ) : (
              <Moon className="h-4 w-4 opacity-50" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}