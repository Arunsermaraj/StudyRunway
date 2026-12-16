'use client';

import { Layers } from 'lucide-react';
import { StudyTopic } from '@/types/study';

interface SubjectBreakdownProps {
  topics: StudyTopic[];
  selectedSubject: string | null;
  onSelectSubject: (subject: string | null) => void;
}

interface SubjectStat {
  subject: string;
  totalHours: number;
  completedHours: number;
  percent: number;
  topicCount: number;
}

export function SubjectBreakdown({
  topics,
  selectedSubject,
  onSelectSubject,
}: SubjectBreakdownProps) {
  const map = new Map<string, { total: number; completed: number; count: number }>();

  for (const topic of topics) {
    const key = topic.subject.trim() || 'General';
    const current = map.get(key) ?? { total: 0, completed: 0, count: 0 };
    const earned =
      topic.status === 'done'
        ? topic.estimatedHours
        : topic.status === 'in_progress'
          ? topic.estimatedHours * 0.5
          : 0;

    map.set(key, {
      total: current.total + topic.estimatedHours,
      completed: current.completed + earned,
      count: current.count + 1,
    });
  }

  const stats: SubjectStat[] = Array.from(map.entries())
    .map(([subject, data]) => ({
      subject,
      totalHours: Number(data.total.toFixed(1)),
      completedHours: Number(data.completed.toFixed(1)),
      percent: data.total > 0 ? Math.round((data.completed / data.total) * 100) : 0,
      topicCount: data.count,
    }))
    .sort((a, b) => b.totalHours - a.totalHours);

  return (
    <aside className="print-card rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#4F46E5]" />
          <h2 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
            Subject Progress
          </h2>
        </div>
        {selectedSubject && (
          <button
            type="button"
            onClick={() => onSelectSubject(null)}
            className="no-print text-xs font-medium text-[#4F46E5] hover:underline"
          >
            Show all
          </button>
        )}
      </div>

      {stats.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#64748B]">
          Add topics with subject tags to see progress by subject.
        </p>
      ) : (
        <div className="space-y-3">
          {stats.map((item) => {
            const isSelected = selectedSubject === item.subject;
            return (
              <button
                key={item.subject}
                type="button"
                onClick={() =>
                  onSelectSubject(isSelected ? null : item.subject)
                }
                className={`w-full rounded-lg border p-3 text-left transition ${
                  isSelected
                    ? 'border-[#4F46E5] bg-indigo-50/60'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]/60 hover:border-slate-300 hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[#0F172A]">
                    {item.subject}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold text-[#4F46E5]">
                    {item.percent}%
                  </span>
                </div>

                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.percent === 100 ? 'bg-emerald-500' : 'bg-[#4F46E5]'
                    }`}
                    style={{ width: `${item.percent}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>
                    {item.completedHours} / {item.totalHours} hrs
                  </span>
                  <span>
                    {item.topicCount} {item.topicCount === 1 ? 'topic' : 'topics'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </aside>
  );
}