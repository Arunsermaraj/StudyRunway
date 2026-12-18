'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  FileUp,
  Plus,
  StickyNote,
  Tag,
} from 'lucide-react';
import { RevisionStage, StudyTopic, TopicPriority } from '@/types/study';

export type NewTopicInput = Omit<StudyTopic, 'id' | 'createdAt' | 'status'>;

interface AddTopicFormProps {
  existingSubjects?: string[];
  onAddTopic: (topic: NewTopicInput) => void;
  onBulkAddTopics?: (topics: NewTopicInput[]) => void;
  onOpenPdfImport?: () => void;
}

const PRIORITY_OPTIONS: {
  value: TopicPriority;
  label: string;
  activeClass: string;
}[] = [
  {
    value: 'high',
    label: 'High',
    activeClass:
      'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-300',
  },
  {
    value: 'medium',
    label: 'Medium',
    activeClass:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    value: 'low',
    label: 'Low',
    activeClass:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/50 dark:bg-slate-800 dark:text-slate-200',
  },
];

const HOUR_PRESETS = ['1', '2', '3', '4'] as const;

export function AddTopicForm({
  existingSubjects = [],
  onAddTopic,
  onOpenPdfImport,
}: AddTopicFormProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [hoursInput, setHoursInput] = useState('2');
  const [priority, setPriority] = useState<TopicPriority>('medium');
  const [weightageInput, setWeightageInput] = useState('');
  const [revisionStage, setRevisionStage] = useState<RevisionStage>('first_pass');
  const [notes, setNotes] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const addedTimerRef = useRef<number | null>(null);

  const titleId = useId();
  const subjectId = useId();
  const datalistId = useId();
  const hoursId = useId();
  const weightageId = useId();
  const stageId = useId();
  const notesId = useId();

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const uniqueSubjects = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    for (const raw of existingSubjects) {
      const cleaned = raw.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(cleaned);
    }

    return list.sort((a, b) => a.localeCompare(b));
  }, [existingSubjects]);

  const chipSubjects = uniqueSubjects.slice(0, 10);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Enter a topic title before adding.');
      titleInputRef.current?.focus();
      return;
    }

    const parsedHours = Number.parseFloat(hoursInput);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      setError('Estimated hours must be greater than 0.');
      return;
    }

    const estimatedHours = Math.max(0.5, Number(parsedHours.toFixed(1)));

    let weightage: number | undefined;
    if (weightageInput.trim() !== '') {
      const parsedWeightage = Number.parseFloat(weightageInput);
      if (!Number.isFinite(parsedWeightage) || parsedWeightage < 0) {
        setError('Marks / weightage must be 0 or higher.');
        return;
      }
      weightage = Number(parsedWeightage.toFixed(1));
    }

    const trimmedSubject = subject.trim() || 'General';
    const trimmedNotes = notes.trim();

    onAddTopic({
      title: trimmedTitle,
      subject: trimmedSubject,
      estimatedHours,
      priority,
      weightage,
      revisionStage,
      notes: trimmedNotes || undefined,
    });

    setTitle('');
    setWeightageInput('');
    setNotes('');
    setError(null);
    setJustAdded(true);

    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      setJustAdded(false);
      addedTimerRef.current = null;
    }, 1800);

    titleInputRef.current?.focus();
  };

  return (
    <section
      aria-label="Add new syllabus topic"
      className="no-print rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Header Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            Add Syllabus Topic
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Subject, priority, and hours stay selected for fast chapter entry.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {justAdded && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              <Check className="h-3 w-3" />
              <span>Added</span>
            </span>
          )}

          {onOpenPdfImport && (
            <button
              type="button"
              onClick={onOpenPdfImport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <FileUp className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
              <span>Import PDF</span>
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Primary Row: Title, Subject, Est. Hours */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label
              htmlFor={titleId}
              className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Topic Title
            </label>
            <input
              ref={titleInputRef}
              id={titleId}
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g., Banker's Algorithm & Deadlocks"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor={subjectId}
              className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              <Tag className="h-3 w-3 text-[#64748B] dark:text-slate-400" />
              <span>Subject / Tag</span>
            </label>
            <input
              id={subjectId}
              type="text"
              list={datalistId}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., OS, DBMS, Networks"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
            />
            <datalist id={datalistId}>
              {uniqueSubjects.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div className="sm:col-span-3">
            <div className="mb-1 flex items-center justify-between gap-1">
              <label
                htmlFor={hoursId}
                className="text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Est. Hours
              </label>
              <div className="flex items-center gap-1">
                {HOUR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setHoursInput(preset);
                      if (error) setError(null);
                    }}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                      hoursInput === preset
                        ? 'bg-[#4F46E5] text-white'
                        : 'bg-[#F1F5F9] text-[#64748B] hover:text-[#4F46E5] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:text-indigo-300'
                    }`}
                  >
                    {preset}h
                  </button>
                ))}
              </div>
            </div>
            <input
              id={hoursId}
              type="number"
              min="0.5"
              step="0.5"
              value={hoursInput}
              onChange={(e) => {
                setHoursInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="2.0"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
            />
          </div>
        </div>

        {/* Existing Subject Quick Chips */}
        {chipSubjects.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Subjects:
            </span>
            {chipSubjects.map((item) => {
              const isSelected =
                subject.trim().toLowerCase() === item.toLowerCase();
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSubject(item)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                    isSelected
                      ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        )}

        {/* Secondary Row: Priority, Marks Weightage, Revision Stage, Submit */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[#E2E8F0] pt-3.5 dark:border-[#1E293B]">
          <div className="flex flex-wrap items-end gap-3">
            {/* Priority Selector */}
            <div>
              <span className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300">
                Priority
              </span>
              <div
                role="group"
                aria-label="Topic priority"
                className="inline-flex items-center gap-1"
              >
                {PRIORITY_OPTIONS.map((opt) => {
                  const active = priority === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPriority(opt.value)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? opt.activeClass
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Marks / Weightage */}
            <div className="w-28">
              <label
                htmlFor={weightageId}
                className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Marks / Wt.
              </label>
              <input
                id={weightageId}
                type="number"
                min="0"
                step="1"
                value={weightageInput}
                onChange={(e) => {
                  setWeightageInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Optional"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
              />
            </div>

            {/* Starting Stage */}
            <div>
              <label
                htmlFor={stageId}
                className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Stage
              </label>
              <select
                id={stageId}
                value={revisionStage}
                onChange={(e) =>
                  setRevisionStage(e.target.value as RevisionStage)
                }
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400"
              >
                <option value="first_pass">1st Pass</option>
                <option value="rev_1">Rev 1</option>
                <option value="rev_2">Rev 2</option>
              </select>
            </div>
          </div>

          {/* Notes Toggle + Submit Button */}
          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => setShowNotes((prev) => !prev)}
              aria-expanded={showNotes}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <StickyNote className="h-3.5 w-3.5" />
              <span>{showNotes ? 'Hide Notes' : 'Add Notes'}</span>
              {showNotes ? (
                <ChevronUp className="h-3.5 w-3.5 opacity-70" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              )}
            </button>

            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.99] sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              <span>Add Topic</span>
            </button>
          </div>
        </div>

        {/* Expandable Notes Area */}
        {showNotes && (
          <div>
            <label
              htmlFor={notesId}
              className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Notes (Optional)
            </label>
            <textarea
              id={notesId}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key formulas, textbook pages, video links, or weak sub-topics..."
              className="w-full resize-y rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
            />
          </div>
        )}

        {/* Inline Validation Message */}
        {error && (
          <p
            role="alert"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </form>
    </section>
  );
}