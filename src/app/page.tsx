'use client';

import { useEffect, useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import { ExamPlan, StudyTopic, TopicStatus } from '@/types/study';
import { calculateStudyPacing } from '@/lib/pacingEngine';
import {
  formatStudyPlanCsv,
  formatStudyPlanMarkdown,
} from '@/lib/exportFormatter';
import { createSampleExams } from '@/lib/sampleExams';
import { Navbar } from '@/components/Navbar';
import { ExamHeaderCard } from '@/components/ExamHeaderCard';
import { PacingMetricsBar } from '@/components/PacingMetricsBar';
import { AddTopicForm, NewTopicInput } from '@/components/AddTopicForm';
import { TopicList } from '@/components/TopicList';
import { SubjectBreakdown } from '@/components/SubjectBreakdown';

const STORAGE_KEY = 'studyrunway_exams_v1';
const ACTIVE_EXAM_KEY = 'studyrunway_active_exam_v1';

const INITIAL_EXAM: ExamPlan = {
  id: 'initial-exam',
  name: 'Semester Finals',
  examDate: '2026-12-31',
  revisionBufferDays: 2,
  topics: [],
};

const NEXT_STATUS: Record<TopicStatus, TopicStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function HomePage() {
  const [exams, setExams] = useState<ExamPlan[]>([INITIAL_EXAM]);
  const [activeExamId, setActiveExamId] = useState<string>(INITIAL_EXAM.id);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [today, setToday] = useState<Date | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  // Initialize current date, localStorage state, or sample syllabi on client mount
  useEffect(() => {
    setToday(new Date());

    try {
      const rawExams = window.localStorage.getItem(STORAGE_KEY);
      const savedActiveId = window.localStorage.getItem(ACTIVE_EXAM_KEY);

      if (rawExams) {
        const parsed = JSON.parse(rawExams) as ExamPlan[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setExams(parsed);
          const validActive = parsed.some((e) => e.id === savedActiveId)
            ? (savedActiveId as string)
            : parsed[0].id;
          setActiveExamId(validActive);
          setIsHydrated(true);
          return;
        }
      }
    } catch {
      // Fall back to sample exams if storage is unavailable or malformed
    }

    const samples = createSampleExams();
    setExams(samples);
    setActiveExamId(samples[0].id);
    setIsHydrated(true);
  }, []);

  // Persist updates to localStorage
  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(exams));
      window.localStorage.setItem(ACTIVE_EXAM_KEY, activeExamId);
    } catch {
      // Ignore storage quota errors
    }
  }, [exams, activeExamId, isHydrated]);

  const activeExam = useMemo(() => {
    return exams.find((e) => e.id === activeExamId) ?? exams[0];
  }, [exams, activeExamId]);

  const metrics = useMemo(() => {
    return calculateStudyPacing(activeExam, today);
  }, [activeExam, today]);

  const existingSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const topic of activeExam.topics) {
      if (topic.subject.trim()) {
        set.add(topic.subject.trim());
      }
    }
    return Array.from(set).sort();
  }, [activeExam.topics]);

  const updateActiveExam = (updater: (exam: ExamPlan) => ExamPlan) => {
    setExams((prev) =>
      prev.map((exam) => (exam.id === activeExam.id ? updater(exam) : exam))
    );
  };

  const handleSelectExam = (id: string) => {
    setActiveExamId(id);
    setSelectedSubject(null);
  };

  const handleCreateExam = () => {
    const newExam: ExamPlan = {
      id: makeId('exam'),
      name: `Exam ${exams.length + 1}`,
      examDate: format(addDays(new Date(), 21), 'yyyy-MM-dd'),
      revisionBufferDays: 2,
      topics: [],
    };
    setExams((prev) => [...prev, newExam]);
    setActiveExamId(newExam.id);
    setSelectedSubject(null);
  };

  const handleDeleteExam = (id: string) => {
    if (exams.length <= 1) return;
    const filtered = exams.filter((e) => e.id !== id);
    setExams(filtered);
    if (activeExam.id === id) {
      setActiveExamId(filtered[0].id);
      setSelectedSubject(null);
    }
  };

  const handleLoadSamples = () => {
    const samples = createSampleExams();
    setExams(samples);
    setActiveExamId(samples[0].id);
    setSelectedSubject(null);
  };

  const handleAddTopic = (input: NewTopicInput) => {
    const newTopic: StudyTopic = {
      id: makeId('topic'),
      title: input.title,
      subject: input.subject,
      estimatedHours: input.estimatedHours,
      status: 'todo',
      createdAt: new Date().toISOString(),
    };

    updateActiveExam((exam) => ({
      ...exam,
      topics: [...exam.topics, newTopic],
    }));
  };

  const handleBulkAddTopics = (inputs: NewTopicInput[]) => {
    const nowIso = new Date().toISOString();
    const created: StudyTopic[] = inputs.map((item, idx) => ({
      id: `${makeId('topic')}-${idx}`,
      title: item.title,
      subject: item.subject,
      estimatedHours: item.estimatedHours,
      status: 'todo',
      createdAt: nowIso,
    }));

    updateActiveExam((exam) => ({
      ...exam,
      topics: [...exam.topics, ...created],
    }));
  };

  const handleCycleStatus = (topicId: string) => {
    updateActiveExam((exam) => ({
      ...exam,
      topics: exam.topics.map((t) =>
        t.id === topicId ? { ...t, status: NEXT_STATUS[t.status] } : t
      ),
    }));
  };

  const handleAdjustHours = (topicId: string, delta: number) => {
    updateActiveExam((exam) => ({
      ...exam,
      topics: exam.topics.map((t) => {
        if (t.id !== topicId) return t;
        const nextHours = Math.max(0.5, Number((t.estimatedHours + delta).toFixed(1)));
        return { ...t, estimatedHours: nextHours };
      }),
    }));
  };

  const handleDeleteTopic = (topicId: string) => {
    updateActiveExam((exam) => {
      const nextTopics = exam.topics.filter((t) => t.id !== topicId);
      if (
        selectedSubject &&
        !nextTopics.some((t) => t.subject === selectedSubject)
      ) {
        setSelectedSubject(null);
      }
      return { ...exam, topics: nextTopics };
    });
  };

  const handleCopyMarkdown = async () => {
    const md = formatStudyPlanMarkdown(activeExam, metrics);
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(md);
    }
  };

  const handleDownloadCsv = () => {
    const csv = formatStudyPlanCsv(activeExam);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const slug = (activeExam.name || 'study-plan')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-schedule.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <Navbar
        exams={exams}
        activeExamId={activeExam.id}
        onSelectExam={handleSelectExam}
        onCreateExam={handleCreateExam}
        onDeleteExam={handleDeleteExam}
        onLoadSamples={handleLoadSamples}
        onCopyMarkdown={handleCopyMarkdown}
        onDownloadCsv={handleDownloadCsv}
        onPrint={handlePrint}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        <ExamHeaderCard
          exam={activeExam}
          metrics={metrics}
          onUpdateExam={(updates) =>
            updateActiveExam((exam) => ({ ...exam, ...updates }))
          }
        />

        <PacingMetricsBar exam={activeExam} metrics={metrics} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <AddTopicForm
              existingSubjects={existingSubjects}
              onAddTopic={handleAddTopic}
              onBulkAddTopics={handleBulkAddTopics}
            />

            <TopicList
              topics={activeExam.topics}
              selectedSubject={selectedSubject}
              onClearSubject={() => setSelectedSubject(null)}
              onCycleStatus={handleCycleStatus}
              onAdjustHours={handleAdjustHours}
              onDeleteTopic={handleDeleteTopic}
            />
          </div>

          <div className="lg:col-span-4">
            <SubjectBreakdown
              topics={activeExam.topics}
              selectedSubject={selectedSubject}
              onSelectSubject={setSelectedSubject}
            />
          </div>
        </div>
      </main>
    </div>
  );
}