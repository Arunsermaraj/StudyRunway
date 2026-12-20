'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  FileUp,
  LayoutGrid,
  Link2,
  Timer,
  X,
} from 'lucide-react';
import { ExamPlan, StudyTopic, TopicStatus } from '@/types/study';
import {
  calculateStudyPacing,
  getTopicRemainingHours,
} from '@/lib/pacingEngine';
import {
  decodeShareableExam,
  encodeShareableExam,
  formatBackupJson,
  formatStudyPlanCsv,
  formatStudyPlanMarkdown,
  parseBackupJson,
} from '@/lib/exportFormatter';
import { createSampleExams } from '@/lib/sampleExams';
import { Navbar } from '@/components/Navbar';
import { ExamHeaderCard } from '@/components/ExamHeaderCard';
import { PacingMetricsBar } from '@/components/PacingMetricsBar';
import { AddTopicForm, NewTopicInput } from '@/components/AddTopicForm';
import { TopicList } from '@/components/TopicList';
import { SubjectBreakdown } from '@/components/SubjectBreakdown';
import { FocusSessionLog, FocusTimer } from '@/components/FocusTimer';
import { SchedulePanel } from '@/components/SchedulePanel';
import { AnalyticsPanel } from '@/components/AnalyticsPanel';
import { PdfImportModal } from '@/components/PdfImportModal';

const STORAGE_KEY = 'studyrunway_exams_v1';
const ACTIVE_EXAM_KEY = 'studyrunway_active_exam_v1';

type WorkspaceTab = 'overview' | 'schedule' | 'analytics';

const INITIAL_EXAM: ExamPlan = {
  id: 'initial-exam',
  name: 'Semester Finals',
  examDate: '2026-12-31',
  revisionBufferDays: 2,
  restDaysOfWeek: [],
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

function roundOne(value: number): number {
  return Number(value.toFixed(1));
}

function roundTwo(value: number): number {
  return Number(value.toFixed(2));
}

function normalizeStoredExams(raw: unknown): ExamPlan[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .filter(
      (item): item is ExamPlan =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ExamPlan).id === 'string' &&
        typeof (item as ExamPlan).name === 'string' &&
        Array.isArray((item as ExamPlan).topics)
    )
    .map((exam) => ({
      ...exam,
      revisionBufferDays: Number.isFinite(Number(exam.revisionBufferDays))
        ? Math.max(0, Math.floor(Number(exam.revisionBufferDays)))
        : 2,
      restDaysOfWeek: Array.isArray(exam.restDaysOfWeek)
        ? exam.restDaysOfWeek.filter(
            (d) => Number.isInteger(d) && d >= 0 && d <= 6
          )
        : [],
      topics: exam.topics.map((topic) => ({
        ...topic,
        subject: topic.subject?.trim() || 'General',
        estimatedHours: Math.max(
          0.5,
          roundOne(
            Number.isFinite(Number(topic.estimatedHours))
              ? Number(topic.estimatedHours)
              : 1
          )
        ),
        priority: topic.priority ?? 'medium',
        revisionStage: topic.revisionStage ?? 'first_pass',
      })),
    }));
}

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function HomePage() {
  const [exams, setExams] = useState<ExamPlan[]>([INITIAL_EXAM]);
  const [activeExamId, setActiveExamId] = useState<string>(INITIAL_EXAM.id);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [showTimer, setShowTimer] = useState(false);
  const [activeTimerTopicId, setActiveTimerTopicId] = useState<string | null>(
    null
  );
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pendingSharedExam, setPendingSharedExam] = useState<ExamPlan | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);
  const [today, setToday] = useState<Date | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const timerSectionRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Initialize current date, localStorage state (or samples), and ?plan= share link
  useEffect(() => {
    setToday(new Date());

    try {
      const params = new URLSearchParams(window.location.search);
      const sharedParam = params.get('plan');
      if (sharedParam) {
        const decoded = decodeShareableExam(sharedParam);
        if (decoded) {
          setPendingSharedExam(decoded);
        }
      }
    } catch {
      // Ignore malformed URL params
    }

    try {
      const rawExams = window.localStorage.getItem(STORAGE_KEY);
      const savedActiveId = window.localStorage.getItem(ACTIVE_EXAM_KEY);

      if (rawExams) {
        const parsed = normalizeStoredExams(JSON.parse(rawExams));
        if (parsed.length > 0) {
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
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeExam.topics]);

  // Adapt DailyStudyLog[] -> Record<YYYY-MM-DD, hours> for AnalyticsPanel
  const dailyLogsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const entry of activeExam.studyLogs ?? []) {
      if (!entry.date || !Number.isFinite(entry.hoursLogged)) continue;
      if (entry.hoursLogged <= 0) continue;
      map[entry.date] = roundTwo((map[entry.date] ?? 0) + entry.hoursLogged);
    }
    return map;
  }, [activeExam.studyLogs]);

  const remainingTopicCount = useMemo(
    () => activeExam.topics.filter((t) => t.status !== 'done').length,
    [activeExam.topics]
  );

  const updateActiveExam = (updater: (exam: ExamPlan) => ExamPlan) => {
    setExams((prev) =>
      prev.map((exam) => (exam.id === activeExam.id ? updater(exam) : exam))
    );
  };

  // Exam CRUD
  const handleSelectExam = (id: string) => {
    setActiveExamId(id);
    setSelectedSubject(null);
    setActiveTimerTopicId(null);
  };

  const handleCreateExam = () => {
    const newExam: ExamPlan = {
      id: makeId('exam'),
      name: `Exam ${exams.length + 1}`,
      examDate: format(addDays(new Date(), 21), 'yyyy-MM-dd'),
      revisionBufferDays: 2,
      restDaysOfWeek: [],
      topics: [],
    };
    setExams((prev) => [...prev, newExam]);
    setActiveExamId(newExam.id);
    setSelectedSubject(null);
    setActiveTimerTopicId(null);
    showToast(`Created "${newExam.name}".`);
  };

  const handleDeleteExam = (id: string) => {
    if (exams.length <= 1) return;
    const filtered = exams.filter((e) => e.id !== id);
    setExams(filtered);
    if (activeExam.id === id) {
      setActiveExamId(filtered[0].id);
      setSelectedSubject(null);
      setActiveTimerTopicId(null);
    }
    showToast('Deleted exam plan.');
  };

  const handleLoadSamples = () => {
    const samples = createSampleExams();
    setExams(samples);
    setActiveExamId(samples[0].id);
    setSelectedSubject(null);
    setActiveTimerTopicId(null);
    showToast('Sample exam plans loaded.');
  };

  // Shared URL Plan Import
  const clearShareQueryParam = () => {
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // Ignore history API restrictions
    }
  };

  const handleAcceptSharedPlan = () => {
    if (!pendingSharedExam) return;
    const nowIso = new Date().toISOString();
    const clonedExam: ExamPlan = {
      ...pendingSharedExam,
      id: makeId('exam'),
      topics: pendingSharedExam.topics.map((topic, idx) => ({
        ...topic,
        id: `${makeId('topic')}-${idx}`,
        createdAt: topic.createdAt || nowIso,
      })),
      createdAt: nowIso,
    };
    setExams((prev) => [...prev, clonedExam]);
    setActiveExamId(clonedExam.id);
    setSelectedSubject(null);
    setActiveTimerTopicId(null);
    setPendingSharedExam(null);
    clearShareQueryParam();
    showToast(
      `Imported "${clonedExam.name}" (${clonedExam.topics.length} topics).`
    );
  };

  const handleDismissSharedPlan = () => {
    setPendingSharedExam(null);
    clearShareQueryParam();
  };

  // Topic CRUD
  const handleAddTopic = (input: NewTopicInput) => {
    const estimatedHours = Math.max(0.5, roundOne(input.estimatedHours));
    const newTopic: StudyTopic = {
      id: makeId('topic'),
      title: input.title.trim(),
      subject: input.subject.trim() || 'General',
      estimatedHours,
      remainingHours:
        typeof input.remainingHours === 'number' &&
        Number.isFinite(input.remainingHours)
          ? roundOne(Math.max(0, Math.min(estimatedHours, input.remainingHours)))
          : undefined,
      status: 'todo',
      priority: input.priority ?? 'medium',
      weightage:
        typeof input.weightage === 'number' &&
        Number.isFinite(input.weightage) &&
        input.weightage >= 0
          ? roundOne(input.weightage)
          : undefined,
      revisionStage: input.revisionStage ?? 'first_pass',
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    updateActiveExam((exam) => ({
      ...exam,
      topics: [...exam.topics, newTopic],
    }));
    showToast(`Added "${newTopic.title}".`);
  };

  const handleBulkAddTopics = (inputs: NewTopicInput[]) => {
    if (inputs.length === 0) return;
    const nowIso = new Date().toISOString();
    const created: StudyTopic[] = inputs.map((item, idx) => {
      const estimatedHours = Math.max(0.5, roundOne(item.estimatedHours));
      return {
        id: `${makeId('topic')}-${idx}`,
        title: item.title.trim(),
        subject: item.subject.trim() || 'General',
        estimatedHours,
        remainingHours:
          typeof item.remainingHours === 'number' &&
          Number.isFinite(item.remainingHours)
            ? roundOne(Math.max(0, Math.min(estimatedHours, item.remainingHours)))
            : undefined,
        status: 'todo',
        priority: item.priority ?? 'medium',
        weightage:
          typeof item.weightage === 'number' &&
          Number.isFinite(item.weightage) &&
          item.weightage >= 0
            ? roundOne(item.weightage)
            : undefined,
        revisionStage: item.revisionStage ?? 'first_pass',
        notes: item.notes?.trim() || undefined,
        createdAt: nowIso,
      };
    });

    updateActiveExam((exam) => ({
      ...exam,
      topics: [...exam.topics, ...created],
    }));
    showToast(
      `Imported ${created.length} ${created.length === 1 ? 'topic' : 'topics'}.`
    );
  };

  const handleCycleStatus = (topicId: string) => {
    updateActiveExam((exam) => ({
      ...exam,
      topics: exam.topics.map((t) => {
        if (t.id !== topicId) return t;
        const nextStatus = NEXT_STATUS[t.status];
        return {
          ...t,
          status: nextStatus,
          remainingHours:
            nextStatus === 'done'
              ? 0
              : nextStatus === 'in_progress'
                ? roundOne(t.estimatedHours * 0.5)
                : undefined,
        };
      }),
    }));
  };

  const handleUpdateTopic = (topicId: string, updates: Partial<StudyTopic>) => {
    updateActiveExam((exam) => {
      const nextTopics = exam.topics.map((t) => {
        if (t.id !== topicId) return t;
        const nextEst =
          typeof updates.estimatedHours === 'number' &&
          Number.isFinite(updates.estimatedHours)
            ? Math.max(0.5, roundOne(updates.estimatedHours))
            : t.estimatedHours;
        const nextStatus = updates.status ?? t.status;

        let nextRemaining =
          updates.remainingHours !== undefined
            ? updates.remainingHours
            : t.remainingHours;

        if (nextStatus === 'done') {
          nextRemaining = 0;
        } else if (nextStatus === 'todo') {
          nextRemaining = undefined;
        } else if (
          typeof nextRemaining === 'number' &&
          Number.isFinite(nextRemaining)
        ) {
          nextRemaining = roundOne(Math.max(0, Math.min(nextEst, nextRemaining)));
        }

        return {
          ...t,
          ...updates,
          estimatedHours: nextEst,
          status: nextStatus,
          remainingHours: nextRemaining,
        };
      });

      if (
        selectedSubject &&
        !nextTopics.some((t) => t.subject === selectedSubject)
      ) {
        setSelectedSubject(null);
      }
      return { ...exam, topics: nextTopics };
    });
  };

  const handleAdjustHours = (topicId: string, delta: number) => {
    updateActiveExam((exam) => ({
      ...exam,
      topics: exam.topics.map((t) => {
        if (t.id !== topicId) return t;
        const nextHours = Math.max(0.5, roundOne(t.estimatedHours + delta));
        const nextRemaining =
          t.status === 'in_progress' && typeof t.remainingHours === 'number'
            ? roundOne(Math.max(0, Math.min(nextHours, t.remainingHours)))
            : t.remainingHours;
        return {
          ...t,
          estimatedHours: nextHours,
          remainingHours: nextRemaining,
        };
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
    if (activeTimerTopicId === topicId) {
      setActiveTimerTopicId(null);
    }
  };

  // Focus Timer & Study Log Handlers
  const handleStartTimer = (topic: StudyTopic) => {
    setActiveTimerTopicId(topic.id);
    setShowTimer(true);
    window.setTimeout(() => {
      timerSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 50);
  };

  const handleLogFocusSession = (session: FocusSessionLog) => {
    const logged = roundTwo(Math.max(0, session.hoursLogged));
    if (logged <= 0) return;

    const todayKey = format(new Date(), 'yyyy-MM-dd');

    updateActiveExam((exam) => {
      const nextTopics = session.topicId
        ? exam.topics.map((topic) => {
            if (topic.id !== session.topicId || topic.status === 'done') {
              return topic;
            }
            const currentRem = getTopicRemainingHours(topic);
            const nextRem = roundOne(Math.max(0, currentRem - logged));
            if (nextRem <= 0.05) {
              return { ...topic, status: 'done' as const, remainingHours: 0 };
            }
            return {
              ...topic,
              status: 'in_progress' as const,
              remainingHours: nextRem,
            };
          })
        : exam.topics;

      const remainingSnapshot = roundOne(
        nextTopics.reduce((sum, topic) => sum + getTopicRemainingHours(topic), 0)
      );

      const existingLogs = exam.studyLogs ?? [];
      const priorTodayHours = existingLogs
        .filter((entry) => entry.date === todayKey)
        .reduce((sum, entry) => sum + Math.max(0, entry.hoursLogged), 0);

      const otherLogs = existingLogs.filter((entry) => entry.date !== todayKey);
      const nextLogs = [
        ...otherLogs,
        {
          date: todayKey,
          hoursLogged: roundTwo(priorTodayHours + logged),
          remainingHoursSnapshot: remainingSnapshot,
        },
      ].sort((a, b) => a.date.localeCompare(b.date));

      return {
        ...exam,
        topics: nextTopics,
        studyLogs: nextLogs,
      };
    });

    const linkedTopic = session.topicId
      ? activeExam.topics.find((t) => t.id === session.topicId)
      : null;
    showToast(
      linkedTopic
        ? `Logged ${logged}h on "${linkedTopic.title}".`
        : `Logged ${logged}h focus session.`
    );
  };

  const handleUpdateDailyLog = (dateKey: string, totalHours: number) => {
    const cleanHours = roundTwo(Math.max(0, Math.min(24, totalHours)));

    updateActiveExam((exam) => {
      const remainingSnapshot = roundOne(
        exam.topics.reduce((sum, topic) => sum + getTopicRemainingHours(topic), 0)
      );
      const otherLogs = (exam.studyLogs ?? []).filter(
        (entry) => entry.date !== dateKey
      );

      const nextLogs =
        cleanHours > 0
          ? [
              ...otherLogs,
              {
                date: dateKey,
                hoursLogged: cleanHours,
                remainingHoursSnapshot: remainingSnapshot,
              },
            ].sort((a, b) => a.date.localeCompare(b.date))
          : otherLogs;

      return {
        ...exam,
        studyLogs: nextLogs.length > 0 ? nextLogs : undefined,
      };
    });
  };

  // Exports & Imports
  const handleCopyMarkdown = async () => {
    const md = formatStudyPlanMarkdown(activeExam, metrics);
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(md);
    }
    showToast('Markdown study plan copied.');
  };

  const handleDownloadCsv = () => {
    const csv = formatStudyPlanCsv(activeExam);
    const slug =
      (activeExam.name || 'study-plan')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'study-plan';
    downloadTextFile(csv, `${slug}-syllabus.csv`, 'text/csv;charset=utf-8;');
    showToast('CSV syllabus downloaded.');
  };

  const handleExportJson = () => {
    const json = formatBackupJson(exams, activeExam.id);
    const dateTag = format(new Date(), 'yyyy-MM-dd');
    downloadTextFile(
      json,
      `studyrunway-backup-${dateTag}.json`,
      'application/json;charset=utf-8;'
    );
    showToast('Full JSON backup downloaded.');
  };

  const handleImportJson = (rawJson: string) => {
    try {
      const payload = parseBackupJson(rawJson);
      setExams(payload.exams);
      const nextActive =
        payload.activeExamId &&
        payload.exams.some((e) => e.id === payload.activeExamId)
          ? payload.activeExamId
          : payload.exams[0].id;
      setActiveExamId(nextActive);
      setSelectedSubject(null);
      setActiveTimerTopicId(null);
      const message = `Restored ${payload.exams.length} exam ${
        payload.exams.length === 1 ? 'plan' : 'plans'
      }.`;
      showToast(message);
      return { ok: true, message };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error ? err.message : 'Failed to import backup JSON.',
      };
    }
  };

  const handleCopyShareLink = async () => {
    const encoded = encodeShareableExam(activeExam);
    const url = `${window.location.origin}${window.location.pathname}?plan=${encoded}`;
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    }
    showToast('Shareable study plan link copied.');
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSubjectFilterChange = (subject: string) => {
    setSelectedSubject((prev) => {
      if (!subject || subject === 'all') return null;
      if (prev && prev.toLowerCase() === subject.toLowerCase()) return null;
      return subject;
    });
  };

  const tabs: {
    id: WorkspaceTab;
    label: string;
    icon: typeof LayoutGrid;
    badge?: number;
  }[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: LayoutGrid,
      badge: remainingTopicCount,
    },
    { id: 'schedule', label: 'Schedule', icon: CalendarDays },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] transition-colors dark:bg-[#0B1120] dark:text-[#F1F5F9]">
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
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onCopyShareLink={handleCopyShareLink}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {/* Incoming Shared Plan Banner */}
        {pendingSharedExam && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-3 text-xs dark:border-indigo-500/30 dark:bg-indigo-950/50">
            <div className="flex items-center gap-2 text-[#1E1B4B] dark:text-indigo-200">
              <Link2 className="h-4 w-4 shrink-0 text-[#4F46E5] dark:text-indigo-300" />
              <span>
                Shared plan detected:{' '}
                <strong className="font-semibold">{pendingSharedExam.name}</strong>{' '}
                ({pendingSharedExam.topics.length} topics). Add it as a new exam tab?
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAcceptSharedPlan}
                className="rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
              >
                Import Plan
              </button>
              <button
                type="button"
                onClick={handleDismissSharedPlan}
                className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569] transition hover:bg-slate-50 dark:border-indigo-500/30 dark:bg-[#0F172A] dark:text-slate-300"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <ExamHeaderCard
          exam={activeExam}
          metrics={metrics}
          onUpdateExam={(updates) =>
            updateActiveExam((exam) => ({ ...exam, ...updates }))
          }
        />

        <PacingMetricsBar exam={activeExam} metrics={metrics} />

        {/* Workspace Navigation Bar + Quick Tool Actions */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="StudyRunway workspace views"
            className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:px-3.5 ${
                    active
                      ? 'bg-[#4F46E5] text-white shadow-xs'
                      : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F1F5F9] text-[#475569] dark:bg-[#1E293B] dark:text-slate-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPdfModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#475569] shadow-xs transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Import PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTimer((prev) => !prev)}
              aria-pressed={showTimer}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-xs transition ${
                showTimer
                  ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              <span>{showTimer ? 'Hide Timer' : 'Focus Timer'}</span>
            </button>
          </div>
        </div>

        {/* Persistent Focus Timer (keeps ticking while switching tabs) */}
        {showTimer && (
          <div ref={timerSectionRef} className="no-print">
            <FocusTimer
              topics={activeExam.topics}
              activeTopicId={activeTimerTopicId}
              onSelectTopic={setActiveTimerTopicId}
              onLogSession={handleLogFocusSession}
              todayLoggedHours={metrics.todayLoggedHours}
              dailyTargetHours={metrics.hoursPerDayNeeded}
              onClose={() => setShowTimer(false)}
            />
          </div>
        )}

        {/* Tab 1: Overview */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <AddTopicForm
                existingSubjects={existingSubjects}
                onAddTopic={handleAddTopic}
                onBulkAddTopics={handleBulkAddTopics}
                onOpenPdfImport={() => setIsPdfModalOpen(true)}
              />

              <TopicList
                topics={activeExam.topics}
                selectedSubject={selectedSubject}
                onSelectedSubjectChange={(subj) =>
                  setSelectedSubject(subj === 'all' || !subj ? null : subj)
                }
                onClearSubject={() => setSelectedSubject(null)}
                onCycleStatus={handleCycleStatus}
                onUpdateTopic={handleUpdateTopic}
                onAdjustHours={handleAdjustHours}
                onDeleteTopic={handleDeleteTopic}
                onStartTimer={handleStartTimer}
                activeTimerTopicId={activeTimerTopicId}
              />
            </div>

            <div className="lg:col-span-4">
              <SubjectBreakdown
                topics={activeExam.topics}
                selectedSubject={selectedSubject}
                onSelectSubject={handleSubjectFilterChange}
              />
            </div>
          </div>
        )}

        {/* Tab 2: Day-by-Day Schedule */}
        {activeTab === 'schedule' && (
          <SchedulePanel
            topics={activeExam.topics}
            metrics={metrics}
            examDate={activeExam.examDate}
            examTitle={activeExam.name}
            revisionBufferDays={activeExam.revisionBufferDays}
            restDays={activeExam.restDaysOfWeek ?? []}
            onStartTimer={handleStartTimer}
            onCycleStatus={handleCycleStatus}
            activeTimerTopicId={activeTimerTopicId}
          />
        )}

        {/* Tab 3: Study Analytics & Manual Log */}
        {activeTab === 'analytics' && (
          <AnalyticsPanel
            topics={activeExam.topics}
            metrics={metrics}
            dailyLogs={dailyLogsMap}
            onUpdateDailyLog={handleUpdateDailyLog}
            dailyTargetHours={metrics.hoursPerDayNeeded}
            examDate={activeExam.examDate}
            examTitle={activeExam.name}
            restDays={activeExam.restDaysOfWeek ?? []}
          />
        )}
      </main>

      {/* Bulk Syllabus PDF / Text / CSV Import Modal */}
      <PdfImportModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        onImportTopics={handleBulkAddTopics}
        existingSubjects={existingSubjects}
        defaultSubject={selectedSubject ?? ''}
      />

      {/* Lightweight Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:border-[#334155] dark:bg-[#1E293B]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 text-slate-400 transition hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}