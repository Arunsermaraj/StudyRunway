'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { StudyTopic, TopicStatus } from '@/types/study';

interface TopicListProps {
  topics: StudyTopic[];
  selectedSubject: string | null;
  onClearSubject: () => void;
  onCycleStatus: (id: string) => void;
  onAdjustHours: (id: string, delta: number) => void;
  onDeleteTopic: (id: string) => void;
}

type FilterTab = 'all' | TopicStatus;

const STATUS_META: Record<
  TopicStatus,
  {
    label: string;
    pillClass: string;
    Icon: typeof Circle;
  }
> = {
  todo: {
    label: 'To Do',
    pillClass:
      'border-slate-200 bg-[#F1F5F9] text-[#475569] hover:border-slate-300',
    Icon: Circle,
  },
  in_progress: {
    label: 'In Progress',
    pillClass:
      'border-amber-200 bg-[#FFFBEB] text-[#D97706] hover:border-amber-300',
    Icon: Clock,
  },
  done: {
    label: 'Done',
    pillClass:
      'border-emerald-200 bg-[#ECFDF5] text-[#059669] hover:border-emerald-300',
    Icon: CheckCircle2,
  },
};

export function TopicList({
  topics,
  selectedSubject,
  onClearSubject,
  onCycleStatus,
  onAdjustHours,
  onDeleteTopic,
}: TopicListProps) {
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');

  const subjectScopedTopics = selectedSubject
    ? topics.filter((t) => t.subject === selectedSubject)
    : topics;

  const counts = {
    all: subjectScopedTopics.length,
    todo: subjectScopedTopics.filter((t) => t.status === 'todo').length,
    in_progress: subjectScopedTopics.filter((t) => t.status === 'in_progress')
      .length,
    done: subjectScopedTopics.filter((t) => t.status === 'done').length,
  };

  const visibleTopics =
    statusFilter === 'all'
      ? subjectScopedTopics
      : subjectScopedTopics.filter((t) => t.status === statusFilter);

  const tabs: { key: FilterTab; label: string }[] = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'todo', label: `To Do (${counts.todo})` },
    { key: 'in_progress', label: `In Progress (${counts.in_progress})` },
    { key: 'done', label: `Done (${counts.done})` },
  ];

  return (
    <section className="print-card rounded-xl border border-[#E2E8F0] bg-white shadow-2xs">
      {/* Filter Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-[#4F46E5] text-white'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {selectedSubject && (
          <button
            type="button"
            onClick={onClearSubject}
            className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-[#4F46E5] transition hover:bg-indigo-100"
          >
            <span>Subject: {selectedSubject}</span>
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Checklist Rows */}
      {visibleTopics.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-sm font-medium text-[#475569]">
            No topics match this filter.
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Add a syllabus topic above or switch filter tabs.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#E2E8F0]">
          {visibleTopics.map((topic) => {
            const meta = STATUS_META[topic.status];
            const StatusIcon = meta.Icon;
            const isDone = topic.status === 'done';

            return (
              <li
                key={topic.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#F8FAFC]/80"
              >
                {/* Left: Status Toggle + Title + Subject Badge */}
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onCycleStatus(topic.id)}
                    title="Click to cycle status: To Do → In Progress → Done"
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${meta.pillClass}`}
                  >
                    <StatusIcon className="h-3.5 w-3.5" />
                    <span>{meta.label}</span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-sm font-medium ${
                        isDone
                          ? 'text-[#64748B] line-through'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      {topic.title}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-xs font-medium text-[#64748B]">
                    {topic.subject}
                  </span>
                </div>

                {/* Right: Hour Controls + Delete */}
                <div className="flex shrink-0 items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1">
                    <button
                      type="button"
                      onClick={() => onAdjustHours(topic.id, -0.5)}
                      disabled={topic.estimatedHours <= 0.5}
                      aria-label="Decrease hours by 0.5"
                      className="no-print flex h-5 w-5 items-center justify-center rounded text-[#475569] transition hover:bg-white hover:text-[#0F172A] disabled:opacity-35"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[2.75rem] text-center font-mono text-xs font-semibold text-[#0F172A]">
                      {topic.estimatedHours.toFixed(1)}h
                    </span>
                    <button
                      type="button"
                      onClick={() => onAdjustHours(topic.id, 0.5)}
                      aria-label="Increase hours by 0.5"
                      className="no-print flex h-5 w-5 items-center justify-center rounded text-[#475569] transition hover:bg-white hover:text-[#0F172A]"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteTopic(topic.id)}
                    aria-label={`Delete ${topic.title}`}
                    className="no-print rounded-lg p-1.5 text-[#64748B] transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}