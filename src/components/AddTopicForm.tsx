'use client';

import { useState } from 'react';
import { ListPlus, Plus } from 'lucide-react';

export interface NewTopicInput {
  title: string;
  subject: string;
  estimatedHours: number;
}

interface AddTopicFormProps {
  existingSubjects: string[];
  onAddTopic: (topic: NewTopicInput) => void;
  onBulkAddTopics: (topics: NewTopicInput[]) => void;
}

export function AddTopicForm({
  existingSubjects,
  onAddTopic,
  onBulkAddTopics,
}: AddTopicFormProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [hours, setHours] = useState('2');
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkDefaultSubject, setBulkDefaultSubject] = useState('General');
  const [bulkText, setBulkText] = useState('');

  const handleSingleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const parsedHours = Math.max(0.5, Math.min(100, parseFloat(hours) || 1));
    onAddTopic({
      title: trimmedTitle,
      subject: subject.trim() || 'General',
      estimatedHours: Number(parsedHours.toFixed(1)),
    });

    setTitle('');
  };

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 0) return;

    const fallbackSubject = bulkDefaultSubject.trim() || 'General';
    const parsedTopics: NewTopicInput[] = [];

    for (const line of lines) {
      const parts = line.split(',').map((part) => part.trim());
      const lastPart = parts[parts.length - 1];
      const numericLast = parseFloat(lastPart.replace(/h(rs?)?$/i, ''));

      if (parts.length >= 3 && !Number.isNaN(numericLast)) {
        const topicTitle = parts.slice(0, -2).join(', ').trim();
        const topicSubject = parts[parts.length - 2] || fallbackSubject;
        if (topicTitle) {
          parsedTopics.push({
            title: topicTitle,
            subject: topicSubject,
            estimatedHours: Math.max(0.5, Number(numericLast.toFixed(1))),
          });
        }
      } else if (parts.length === 2 && !Number.isNaN(numericLast)) {
        if (parts[0]) {
          parsedTopics.push({
            title: parts[0],
            subject: fallbackSubject,
            estimatedHours: Math.max(0.5, Number(numericLast.toFixed(1))),
          });
        }
      } else {
        parsedTopics.push({
          title: line,
          subject: fallbackSubject,
          estimatedHours: 2.0,
        });
      }
    }

    if (parsedTopics.length > 0) {
      onBulkAddTopics(parsedTopics);
      setBulkText('');
      setIsBulkOpen(false);
    }
  };

  return (
    <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
          Add Syllabus Topic
        </h2>
        <button
          type="button"
          onClick={() => setIsBulkOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5]"
        >
          <ListPlus className="h-3.5 w-3.5" />
          <span>{isBulkOpen ? 'Single Entry' : 'Bulk Paste'}</span>
        </button>
      </div>

      {!isBulkOpen ? (
        <form
          onSubmit={handleSingleSubmit}
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
        >
          <div className="sm:col-span-6">
            <label htmlFor="topic-title-input" className="sr-only">
              Topic Name
            </label>
            <input
              id="topic-title-input"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Topic name (e.g., Dynamic Programming)"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="topic-subject-input" className="sr-only">
              Subject Tag
            </label>
            <input
              id="topic-subject-input"
              type="text"
              list="subject-suggestions"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (e.g., DSA)"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
            />
            <datalist id="subject-suggestions">
              {existingSubjects.map((subj) => (
                <option key={subj} value={subj} />
              ))}
            </datalist>
          </div>

          <div className="flex gap-2 sm:col-span-3">
            <div className="relative flex-1">
              <label htmlFor="topic-hours-input" className="sr-only">
                Estimated Hours
              </label>
              <input
                id="topic-hours-input"
                type="number"
                step="0.5"
                min="0.5"
                max="100"
                required
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-7 pl-2.5 font-mono text-sm text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-[#64748B]">
                h
              </span>
            </div>

            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-[#4F46E5] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Add</span>
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleBulkSubmit} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="bulk-default-subject"
              className="text-xs font-medium text-[#475569]"
            >
              Default Subject Tag:
            </label>
            <input
              id="bulk-default-subject"
              type="text"
              value={bulkDefaultSubject}
              onChange={(e) => setBulkDefaultSubject(e.target.value)}
              placeholder="e.g., Operating Systems"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none sm:w-64"
            />
          </div>

          <div>
            <label htmlFor="bulk-topics-textarea" className="sr-only">
              Paste syllabus lines
            </label>
            <textarea
              id="bulk-topics-textarea"
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`Paste one topic per line:\nBinary Trees, 3\nGraph Traversals, DSA, 4.5\nSQL Indexing, DBMS, 2.5`}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-[#64748B]">
              Format: <code>Topic, Hours</code> or <code>Topic, Subject, Hours</code>
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Import Topics</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}