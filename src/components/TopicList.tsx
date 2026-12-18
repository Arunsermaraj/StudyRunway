'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Minus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  StickyNote,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  RevisionStage,
  SortOption,
  StudyTopic,
  TopicPriority,
  TopicStatus,
} from '@/types/study';
import { getTopicRemainingHours } from '@/lib/pacingEngine';

interface TopicListProps {
  topics: StudyTopic[];
  onCycleStatus: (id: string) => void;
  onUpdateTopic?: (id: string, updates: Partial<StudyTopic>) => void;
  onAdjustHours?: (id: string, delta: number) => void;
  onDeleteTopic: (id: string) => void;
  onStartTimer?: (topic: StudyTopic) => void;
  activeTimerTopicId?: string | null;
  selectedSubject?: string | null;
  onSelectedSubjectChange?: (subject: string) => void;
  onClearSubject?: () => void;
}

const STATUS_META: Record<
  TopicStatus,
  {
    label: string;
    rank: number;
    badgeClass: string;
    cardClass: string;
  }
> = {
  in_progress: {
    label: 'In Progress',
    rank: 0,
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-950',
    cardClass:
      'border-amber-200/80 bg-white dark:border-amber-500/30 dark:bg-[#0F172A]',
  },
  todo: {
    label: 'To Do',
    rank: 1,
    badgeClass:
      'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300',
    cardClass:
      'border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0F172A]',
  },
  done: {
    label: 'Done',
    rank: 2,
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950',
    cardClass:
      'border-emerald-200/60 bg-slate-50/70 dark:border-emerald-500/20 dark:bg-[#0B1120]/70',
  },
};

const PRIORITY_META: Record<
  TopicPriority,
  {
    label: string;
    rank: number;
    badgeClass: string;
  }
> = {
  high: {
    label: 'High',
    rank: 0,
    badgeClass:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300',
  },
  medium: {
    label: 'Medium',
    rank: 1,
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300',
  },
  low: {
    label: 'Low',
    rank: 2,
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600/50 dark:bg-slate-800 dark:text-slate-300',
  },
};

const STAGE_META: Record<
  RevisionStage,
  {
    label: string;
    next: RevisionStage;
    badgeClass: string;
  }
> = {
  first_pass: {
    label: '1st Pass',
    next: 'rev_1',
    badgeClass:
      'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300',
  },
  rev_1: {
    label: 'Rev 1',
    next: 'rev_2',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-[#4F46E5] hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950',
  },
  rev_2: {
    label: 'Rev 2',
    next: 'first_pass',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950',
  },
};

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

interface RemainingHoursControlProps {
  topicId: string;
  estimatedHours: number;
  remainingHours: number;
  isCustom: boolean;
  onSave: (value: number | undefined) => void;
}

function RemainingHoursControl({
  topicId,
  estimatedHours,
  remainingHours,
  isCustom,
  onSave,
}: RemainingHoursControlProps) {
  const [draft, setDraft] = useState(String(remainingHours));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(remainingHours));
    }
  }, [remainingHours, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    if (raw.trim() === '') return;

    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed)) {
      const clamped = Number(
        Math.max(0, Math.min(estimatedHours, parsed)).toFixed(1)
      );
      onSave(clamped);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = Number.parseFloat(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(String(remainingHours));
      return;
    }
    const clamped = Number(
      Math.max(0, Math.min(estimatedHours, parsed)).toFixed(1)
    );
    setDraft(String(clamped));
    onSave(clamped);
  };

  return (
    <div className="no-print inline-flex items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/60 px-2 py-1 text-[11px] dark:border-amber-500/30 dark:bg-amber-950/40">
      <label
        htmlFor={`remaining-${topicId}`}
        className="font-semibold text-amber-800 dark:text-amber-300"
      >
        Left:
      </label>
      <input
        id={`remaining-${topicId}`}
        type="number"
        min={0}
        max={estimatedHours}
        step="0.5"
        value={draft}
        onFocus={() => setIsFocused(true)}
        onChange={handleChange}
        onBlur={handleBlur}
        aria-label="Custom remaining hours"
        className="w-14 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-amber-500/40 dark:bg-[#0B1120] dark:text-[#F1F5F9]"
      />
      <span className="font-mono text-amber-800/80 dark:text-amber-300/80">
        / {formatHours(estimatedHours)}h
      </span>
      {isCustom && (
        <button
          type="button"
          onClick={() => onSave(undefined)}
          title="Reset to default 50% remaining"
          aria-label="Reset remaining hours to 50 percent"
          className="ml-0.5 inline-flex items-center justify-center rounded p-0.5 text-amber-700 transition hover:bg-amber-200/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

interface EditDraft {
  title: string;
  subject: string;
  estimatedHours: string;
  priority: TopicPriority;
  weightage: string;
  revisionStage: RevisionStage;
  notes: string;
}

export function TopicList({
  topics,
  onCycleStatus,
  onUpdateTopic,
  onAdjustHours,
  onDeleteTopic,
  onStartTimer,
  activeTimerTopicId = null,
  selectedSubject,
  onSelectedSubjectChange,
  onClearSubject,
}: TopicListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TopicPriority>('all');
  const [internalSubjectFilter, setInternalSubjectFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const subjectFilter =
    selectedSubject !== undefined
      ? (selectedSubject ?? 'all')
      : internalSubjectFilter;

  const setSubjectFilter = (nextSubject: string) => {
    if (onSelectedSubjectChange) {
      onSelectedSubjectChange(nextSubject);
      return;
    }

    if (nextSubject === 'all' && onClearSubject) {
      onClearSubject();
    }
    setInternalSubjectFilter(nextSubject);
  };

  const uniqueSubjects = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const topic of topics) {
      const cleaned = topic.subject.trim() || 'General';
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(cleaned);
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [topics]);

  const effectiveSubjectFilter = useMemo(() => {
    if (subjectFilter === 'all') return 'all';
    const exists = uniqueSubjects.some(
      (subj) => subj.toLowerCase() === subjectFilter.toLowerCase()
    );
    return exists ? subjectFilter : 'all';
  }, [subjectFilter, uniqueSubjects]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    effectiveSubjectFilter !== 'all';

  const visibleTopics = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const indexMap = new Map<string, number>();
    topics.forEach((t, idx) => indexMap.set(t.id, idx));

    const filtered = topics.filter((topic) => {
      if (statusFilter !== 'all' && topic.status !== statusFilter) {
        return false;
      }
      const priority: TopicPriority = topic.priority ?? 'medium';
      if (priorityFilter !== 'all' && priority !== priorityFilter) {
        return false;
      }
      if (effectiveSubjectFilter !== 'all') {
        const topicSubject = (topic.subject.trim() || 'General').toLowerCase();
        if (topicSubject !== effectiveSubjectFilter.toLowerCase()) {
          return false;
        }
      }
      if (query) {
        const haystack = [
          topic.title,
          topic.subject,
          topic.notes ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'priority': {
          const rankDiff =
            PRIORITY_META[a.priority ?? 'medium'].rank -
            PRIORITY_META[b.priority ?? 'medium'].rank;
          if (rankDiff !== 0) return rankDiff;
          return getTopicRemainingHours(b) - getTopicRemainingHours(a);
        }
        case 'hours_desc':
          return getTopicRemainingHours(b) - getTopicRemainingHours(a);
        case 'hours_asc':
          return getTopicRemainingHours(a) - getTopicRemainingHours(b);
        case 'status': {
          const statusDiff =
            STATUS_META[a.status].rank - STATUS_META[b.status].rank;
          if (statusDiff !== 0) return statusDiff;
          return (
            PRIORITY_META[a.priority ?? 'medium'].rank -
            PRIORITY_META[b.priority ?? 'medium'].rank
          );
        }
        case 'title':
          return a.title.localeCompare(b.title);
        case 'default':
        default:
          return (indexMap.get(a.id) ?? 0) - (indexMap.get(b.id) ?? 0);
      }
    });

    return sorted;
  }, [
    topics,
    searchQuery,
    statusFilter,
    priorityFilter,
    effectiveSubjectFilter,
    sortBy,
  ]);

  const visibleRemainingHours = useMemo(
    () =>
      Number(
        visibleTopics
          .reduce((sum, topic) => sum + getTopicRemainingHours(topic), 0)
          .toFixed(1)
      ),
    [visibleTopics]
  );

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setSubjectFilter('all');
  };

  const startEditing = (topic: StudyTopic) => {
    setEditingId(topic.id);
    setEditError(null);
    setEditDraft({
      title: topic.title,
      subject: topic.subject,
      estimatedHours: String(topic.estimatedHours),
      priority: topic.priority ?? 'medium',
      weightage:
        typeof topic.weightage === 'number' ? String(topic.weightage) : '',
      revisionStage: topic.revisionStage ?? 'first_pass',
      notes: topic.notes ?? '',
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDraft(null);
    setEditError(null);
  };

  const saveEditing = (topic: StudyTopic) => {
    if (!editDraft || !onUpdateTopic) return;

    const trimmedTitle = editDraft.title.trim();
    if (!trimmedTitle) {
      setEditError('Topic title cannot be empty.');
      return;
    }

    const parsedHours = Number.parseFloat(editDraft.estimatedHours);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      setEditError('Estimated hours must be greater than 0.');
      return;
    }
    const estimatedHours = Math.max(0.5, Number(parsedHours.toFixed(1)));

    let weightage: number | undefined;
    if (editDraft.weightage.trim() !== '') {
      const parsedWeightage = Number.parseFloat(editDraft.weightage);
      if (!Number.isFinite(parsedWeightage) || parsedWeightage < 0) {
        setEditError('Marks / weightage must be 0 or higher.');
        return;
      }
      weightage = Number(parsedWeightage.toFixed(1));
    }

    const clampedRemaining =
      typeof topic.remainingHours === 'number'
        ? Number(Math.min(estimatedHours, topic.remainingHours).toFixed(1))
        : undefined;

    onUpdateTopic(topic.id, {
      title: trimmedTitle,
      subject: editDraft.subject.trim() || 'General',
      estimatedHours,
      remainingHours: clampedRemaining,
      priority: editDraft.priority,
      weightage,
      revisionStage: editDraft.revisionStage,
      notes: editDraft.notes.trim() || undefined,
    });

    cancelEditing();
  };

  const toggleNotePanel = (topic: StudyTopic) => {
    const isCurrentlyOpen = Boolean(expandedNotes[topic.id]);
    setExpandedNotes((prev) => ({
      ...prev,
      [topic.id]: !isCurrentlyOpen,
    }));
    if (isCurrentlyOpen && editingNoteId === topic.id) {
      setEditingNoteId(null);
      setNoteDraft('');
    }
  };

  const startEditingNote = (topic: StudyTopic) => {
    setExpandedNotes((prev) => ({ ...prev, [topic.id]: true }));
    setEditingNoteId(topic.id);
    setNoteDraft(topic.notes ?? '');
  };

  const saveQuickNote = (topicId: string) => {
    if (!onUpdateTopic) return;
    onUpdateTopic(topicId, {
      notes: noteDraft.trim() || undefined,
    });
    setEditingNoteId(null);
    setNoteDraft('');
  };

  const handleCycleStage = (topic: StudyTopic) => {
    if (!onUpdateTopic) return;
    const currentStage: RevisionStage = topic.revisionStage ?? 'first_pass';
    onUpdateTopic(topic.id, {
      revisionStage: STAGE_META[currentStage].next,
    });
  };

  return (
    <section
      aria-label="Syllabus topic list"
      className="print-card rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition-colors sm:p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            Syllabus Checklist
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Showing{' '}
            <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {visibleTopics.length}
            </span>{' '}
            of {topics.length} {topics.length === 1 ? 'topic' : 'topics'} •{' '}
            <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {formatHours(visibleRemainingHours)}h
            </span>{' '}
            left
          </p>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="no-print inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] transition hover:border-rose-300 hover:text-rose-600 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:text-rose-400"
          >
            <X className="h-3 w-3" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <div className="no-print mt-4 space-y-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          {/* Search Input */}
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topics, subjects, or notes..."
              aria-label="Search syllabus topics"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-8 pl-8 text-xs text-[#0F172A] placeholder:text-[#94A3B8] transition focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#94A3B8] transition hover:text-[#475569] dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Subject Dropdown */}
          <div className="md:col-span-3">
            <label htmlFor="topic-subject-filter" className="sr-only">
              Filter by subject
            </label>
            <select
              id="topic-subject-filter"
              value={effectiveSubjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-medium text-[#0F172A] transition focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400"
            >
              <option value="all">All Subjects ({uniqueSubjects.length})</option>
              {uniqueSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          {/* Priority Dropdown */}
          <div className="md:col-span-2">
            <label htmlFor="topic-priority-filter" className="sr-only">
              Filter by priority
            </label>
            <select
              id="topic-priority-filter"
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as 'all' | TopicPriority)
              }
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-medium text-[#0F172A] transition focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400"
            >
              <option value="all">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {/* Sort Dropdown */}
          <div className="relative md:col-span-2">
            <label htmlFor="topic-sort-select" className="sr-only">
              Sort topics
            </label>
            <ArrowUpDown
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
              aria-hidden="true"
            />
            <select
              id="topic-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-2 pl-7 text-xs font-medium text-[#0F172A] transition focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9] dark:focus:border-indigo-400"
            >
              <option value="default">Order Added</option>
              <option value="priority">Priority</option>
              <option value="hours_desc">Most Hours</option>
              <option value="hours_asc">Least Hours</option>
              <option value="status">Status</option>
              <option value="title">A – Z</option>
            </select>
          </div>
        </div>

        {/* Status Quick Filter Pills */}
        <div
          role="group"
          aria-label="Filter by completion status"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'todo', label: 'To Do' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'done', label: 'Done' },
            ] as const
          ).map((option) => {
            const active = statusFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(option.value)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Topic Cards */}
      <div className="mt-4 space-y-2.5">
        {topics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-10 text-center dark:border-[#334155] dark:bg-[#1E293B]/50">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              No topics added yet
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              Add your first chapter above or load a syllabus pack from Presets.
            </p>
          </div>
        ) : visibleTopics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-8 text-center dark:border-[#334155] dark:bg-[#1E293B]/50">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              No topics match your current filters
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear Filters</span>
            </button>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {visibleTopics.map((topic) => {
              const statusMeta = STATUS_META[topic.status];
              const priority: TopicPriority = topic.priority ?? 'medium';
              const priorityMeta = PRIORITY_META[priority];
              const stage: RevisionStage = topic.revisionStage ?? 'first_pass';
              const stageMeta = STAGE_META[stage];
              const remaining = getTopicRemainingHours(topic);
              const isTimerActive = activeTimerTopicId === topic.id;
              const isEditing = editingId === topic.id && editDraft !== null;
              const isNoteOpen = Boolean(expandedNotes[topic.id]);
              const isEditingThisNote = editingNoteId === topic.id;
              const hasNotes = Boolean(topic.notes?.trim());
              const hasCustomRemaining = typeof topic.remainingHours === 'number';

              if (isEditing && editDraft) {
                return (
                  <li
                    key={topic.id}
                    className="no-print rounded-xl border-2 border-[#4F46E5]/60 bg-indigo-50/30 p-4 dark:border-indigo-400/50 dark:bg-indigo-950/20"
                  >
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveEditing(topic);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') cancelEditing();
                      }}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                            Topic Title
                          </label>
                          <input
                            type="text"
                            value={editDraft.title}
                            onChange={(e) => {
                              setEditDraft({ ...editDraft, title: e.target.value });
                              if (editError) setEditError(null);
                            }}
                            autoFocus
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                            Subject
                          </label>
                          <input
                            type="text"
                            list="topic-edit-subjects"
                            value={editDraft.subject}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, subject: e.target.value })
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                            Est. Hrs
                          </label>
                          <input
                            type="number"
                            min="0.5"
                            step="0.5"
                            value={editDraft.estimatedHours}
                            onChange={(e) => {
                              setEditDraft({
                                ...editDraft,
                                estimatedHours: e.target.value,
                              });
                              if (editError) setEditError(null);
                            }}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                            Marks / Wt.
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={editDraft.weightage}
                            onChange={(e) => {
                              setEditDraft({
                                ...editDraft,
                                weightage: e.target.value,
                              });
                              if (editError) setEditError(null);
                            }}
                            placeholder="Optional"
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                            Priority
                          </label>
                          <select
                            value={editDraft.priority}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                priority: e.target.value as TopicPriority,
                              })
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          >
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                            Revision Stage
                          </label>
                          <select
                            value={editDraft.revisionStage}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                revisionStage: e.target.value as RevisionStage,
                              })
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          >
                            <option value="first_pass">1st Pass</option>
                            <option value="rev_1">Rev 1</option>
                            <option value="rev_2">Rev 2</option>
                          </select>
                        </div>

                        <div className="sm:col-span-6">
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                            Notes (Optional)
                          </label>
                          <textarea
                            rows={2}
                            value={editDraft.notes}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, notes: e.target.value })
                            }
                            placeholder="Key formulas, links, or weak sub-points..."
                            className="w-full resize-y rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          />
                        </div>
                      </div>

                      {editError && (
                        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          {editError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save Changes</span>
                        </button>
                      </div>
                    </form>
                  </li>
                );
              }

              return (
                <li
                  key={topic.id}
                  className={`print-card rounded-xl border p-3.5 transition-all sm:p-4 ${
                    isTimerActive
                      ? 'border-[#4F46E5] bg-indigo-50/40 ring-1 ring-[#4F46E5]/30 dark:border-indigo-400 dark:bg-indigo-950/30 dark:ring-indigo-400/30'
                      : statusMeta.cardClass
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    {/* Left: Status Toggle + Details */}
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <button
                        type="button"
                        onClick={() => onCycleStatus(topic.id)}
                        title={`Status: ${statusMeta.label} — click to cycle`}
                        aria-label={`Change status for ${topic.title} (currently ${statusMeta.label})`}
                        className={`no-print mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${statusMeta.badgeClass}`}
                      >
                        {topic.status === 'done' ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : topic.status === 'in_progress' ? (
                          <Clock className="h-3.5 w-3.5" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              topic.status === 'done'
                                ? 'text-[#64748B] line-through dark:text-slate-400'
                                : 'text-[#0F172A] dark:text-[#F1F5F9]'
                            }`}
                          >
                            {topic.title}
                          </span>

                          {isTimerActive && (
                            <span className="no-print inline-flex items-center gap-1 rounded-full bg-[#4F46E5] px-2 py-0.5 text-[10px] font-semibold text-white">
                              <Timer className="h-3 w-3" />
                              <span>Focusing</span>
                            </span>
                          )}
                        </div>

                        {/* Metadata Badges Row */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {/* Subject */}
                          <span className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-medium text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300">
                            {topic.subject || 'General'}
                          </span>

                          {/* Priority */}
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${priorityMeta.badgeClass}`}
                          >
                            {priorityMeta.label}
                          </span>

                          {/* Weightage */}
                          {typeof topic.weightage === 'number' &&
                            topic.weightage > 0 && (
                              <span className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono font-semibold text-sky-700 dark:border-sky-500/30 dark:bg-sky-950/60 dark:text-sky-300">
                                {formatHours(topic.weightage)} marks
                              </span>
                            )}

                          {/* Revision Stage Toggle */}
                          {onUpdateTopic ? (
                            <button
                              type="button"
                              onClick={() => handleCycleStage(topic)}
                              title={`Revision stage: ${stageMeta.label} (click to advance)`}
                              className={`no-print inline-flex items-center rounded-md border px-2 py-0.5 font-semibold transition ${stageMeta.badgeClass}`}
                            >
                              {stageMeta.label}
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${stageMeta.badgeClass}`}
                            >
                              {stageMeta.label}
                            </span>
                          )}
                          <span className="hidden rounded-md border border-[#CBD5E1] px-2 py-0.5 font-semibold text-[#475569] print:inline-flex">
                            {statusMeta.label} • {stageMeta.label}
                          </span>

                          {/* Hours Display */}
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]">
                            {onAdjustHours && topic.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => onAdjustHours(topic.id, -0.5)}
                                disabled={topic.estimatedHours <= 0.5}
                                title="Decrease estimated hours by 0.5h"
                                aria-label={`Decrease estimated hours for ${topic.title} by 0.5 hours`}
                                className="no-print mr-0.5 inline-flex h-4 w-4 items-center justify-center rounded text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-indigo-300"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                            )}
                            <span>
                              {topic.status === 'done'
                                ? `${formatHours(topic.estimatedHours)}h done`
                                : topic.status === 'in_progress'
                                  ? `${formatHours(remaining)} / ${formatHours(
                                      topic.estimatedHours
                                    )}h left`
                                  : `${formatHours(topic.estimatedHours)}h`}
                            </span>
                            {onAdjustHours && topic.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => onAdjustHours(topic.id, 0.5)}
                                title="Increase estimated hours by 0.5h"
                                aria-label={`Increase estimated hours for ${topic.title} by 0.5 hours`}
                                className="no-print ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#4F46E5] dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-indigo-300"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        </div>

                        {/* Inline Custom Remaining Hours for In Progress Topics */}
                        {topic.status === 'in_progress' && onUpdateTopic && (
                          <div className="mt-2.5">
                            <RemainingHoursControl
                              topicId={topic.id}
                              estimatedHours={topic.estimatedHours}
                              remainingHours={remaining}
                              isCustom={hasCustomRemaining}
                              onSave={(val) =>
                                onUpdateTopic(topic.id, { remainingHours: val })
                              }
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="no-print flex shrink-0 items-center justify-end gap-1.5 sm:pl-2">
                      {onStartTimer && (
                        <button
                          type="button"
                          onClick={() => onStartTimer(topic)}
                          disabled={topic.status === 'done'}
                          title={
                            topic.status === 'done'
                              ? 'Mark To Do or In Progress to run timer'
                              : isTimerActive
                                ? 'Focus timer active on this topic'
                                : 'Start Focus Timer for this topic'
                          }
                          aria-label={`Start focus timer for ${topic.title}`}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            isTimerActive
                              ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#4F46E5] hover:border-[#4F46E5] hover:bg-indigo-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-indigo-300 dark:hover:border-indigo-400 dark:hover:bg-indigo-950/60'
                          }`}
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span className="hidden lg:inline">
                            {isTimerActive ? 'Active' : 'Focus'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleNotePanel(topic)}
                        title={
                          hasNotes ? 'View or edit notes' : 'Add quick notes'
                        }
                        aria-label={`Toggle notes for ${topic.title}`}
                        aria-expanded={isNoteOpen}
                        className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                          isNoteOpen || hasNotes
                            ? 'border-indigo-200 bg-indigo-50 text-[#4F46E5] dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:border-indigo-400 dark:hover:text-indigo-300'
                        }`}
                      >
                        <StickyNote className="h-3.5 w-3.5" />
                        {hasNotes && (
                          <span
                            className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#4F46E5] dark:bg-indigo-300"
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      {onUpdateTopic && (
                        <button
                          type="button"
                          onClick={() => startEditing(topic)}
                          title="Edit topic"
                          aria-label={`Edit ${topic.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteTopic(topic.id)}
                        title="Delete topic"
                        aria-label={`Delete ${topic.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Notes Panel (Interactive) */}
                  {isNoteOpen && (
                    <div className="no-print mt-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#1E293B]/70">
                      {isEditingThisNote && onUpdateTopic ? (
                        <div className="space-y-2">
                          <textarea
                            rows={3}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Key formulas, reference links, textbook page numbers, or weak sub-topics..."
                            autoFocus
                            className="w-full resize-y rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9]"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(null);
                                setNoteDraft('');
                              }}
                              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-300"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveQuickNote(topic.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#4F46E5] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-700"
                            >
                              <Check className="h-3 w-3" />
                              <span>Save Notes</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          {hasNotes ? (
                            <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#334155] dark:text-slate-200">
                              {topic.notes}
                            </p>
                          ) : (
                            <p className="text-xs italic text-[#64748B] dark:text-slate-400">
                              No notes saved for this topic yet.
                            </p>
                          )}
                          {onUpdateTopic && (
                            <button
                              type="button"
                              onClick={() => startEditingNote(topic)}
                              className="shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold text-[#4F46E5] transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                            >
                              {hasNotes ? 'Edit' : 'Add Note'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Print-Only Saved Notes */}
                  {hasNotes && (
                    <p className="mt-2 hidden border-l-2 border-[#CBD5E1] pl-2.5 text-xs whitespace-pre-wrap text-[#475569] print:block">
                      {topic.notes}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Shared autocomplete list for inline subject editing */}
      <datalist id="topic-edit-subjects">
        {uniqueSubjects.map((subj) => (
          <option key={subj} value={subj} />
        ))}
      </datalist>
    </section>
  );
}