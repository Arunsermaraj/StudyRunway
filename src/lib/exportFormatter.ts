import { addDays, format, isValid, parseISO } from 'date-fns';
import {
  BackupPayload,
  ExamPlan,
  RevisionStage,
  ScheduleDay,
  StudyTopic,
  TopicPriority,
  TopicStatus,
} from '@/types/study';
import { getTopicRemainingHours, PacingMetrics } from './pacingEngine';

const VALID_STATUSES: TopicStatus[] = ['todo', 'in_progress', 'done'];
const VALID_PRIORITIES: TopicPriority[] = ['high', 'medium', 'low'];
const VALID_STAGES: RevisionStage[] = ['first_pass', 'rev_1', 'rev_2'];

const PRIORITY_LABEL: Record<TopicPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const STAGE_LABEL: Record<RevisionStage, string> = {
  first_pass: '1st Pass',
  rev_1: 'Rev 1',
  rev_2: 'Rev 2',
};

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  return `"${str.replaceAll('"', '""')}"`;
}

function escapeIcsText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replace(/\r?\n/g, '\\n');
}

function normalizeTopic(raw: unknown, index: number): StudyTopic | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!title) return null;

  const estimatedRaw = Number(obj.estimatedHours);
  const estimatedHours = Number.isFinite(estimatedRaw)
    ? Math.max(0.5, Number(estimatedRaw.toFixed(1)))
    : 1;

  const status: TopicStatus = VALID_STATUSES.includes(obj.status as TopicStatus)
    ? (obj.status as TopicStatus)
    : 'todo';

  const priority: TopicPriority = VALID_PRIORITIES.includes(obj.priority as TopicPriority)
    ? (obj.priority as TopicPriority)
    : 'medium';

  const revisionStage: RevisionStage = VALID_STAGES.includes(obj.revisionStage as RevisionStage)
    ? (obj.revisionStage as RevisionStage)
    : 'first_pass';

  let remainingHours: number | undefined;
  if (typeof obj.remainingHours === 'number' && Number.isFinite(obj.remainingHours)) {
    remainingHours = Math.max(0, Math.min(estimatedHours, Number(obj.remainingHours.toFixed(1))));
  }

  let weightage: number | undefined;
  if (typeof obj.weightage === 'number' && Number.isFinite(obj.weightage) && obj.weightage >= 0) {
    weightage = Number(obj.weightage.toFixed(1));
  }

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `imported-topic-${index}`,
    title,
    subject:
      typeof obj.subject === 'string' && obj.subject.trim()
        ? obj.subject.trim()
        : 'General',
    estimatedHours,
    remainingHours,
    status,
    priority,
    weightage,
    revisionStage,
    notes: typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : undefined,
    createdAt:
      typeof obj.createdAt === 'string' && obj.createdAt
        ? obj.createdAt
        : new Date().toISOString(),
  };
}

function normalizeExam(raw: unknown, index: number): ExamPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const examDate = typeof obj.examDate === 'string' ? obj.examDate.trim() : '';
  if (!name || !examDate || !isValid(parseISO(examDate))) return null;

  const bufferRaw = Number(obj.revisionBufferDays);
  const revisionBufferDays = Number.isFinite(bufferRaw)
    ? Math.max(0, Math.floor(bufferRaw))
    : 2;

  const restDaysOfWeek = Array.isArray(obj.restDaysOfWeek)
    ? Array.from(
        new Set(
          obj.restDaysOfWeek.filter(
            (d): d is number =>
              typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
          )
        )
      ).sort((a, b) => a - b)
    : undefined;

  const topics: StudyTopic[] = Array.isArray(obj.topics)
    ? obj.topics
        .map((t, i) => normalizeTopic(t, i))
        .filter((t): t is StudyTopic => t !== null)
    : [];

  const studyLogs = Array.isArray(obj.studyLogs)
    ? obj.studyLogs
        .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
        .map((entry) => ({
          date: typeof entry.date === 'string' ? entry.date : '',
          hoursLogged:
            typeof entry.hoursLogged === 'number' && Number.isFinite(entry.hoursLogged)
              ? Math.max(0, Number(entry.hoursLogged.toFixed(2)))
              : 0,
          remainingHoursSnapshot:
            typeof entry.remainingHoursSnapshot === 'number' &&
            Number.isFinite(entry.remainingHoursSnapshot)
              ? Math.max(0, Number(entry.remainingHoursSnapshot.toFixed(1)))
              : 0,
        }))
        .filter((entry) => isValid(parseISO(entry.date)))
    : undefined;

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `imported-exam-${index}`,
    name,
    examDate,
    revisionBufferDays,
    restDaysOfWeek,
    topics,
    studyLogs: studyLogs && studyLogs.length > 0 ? studyLogs : undefined,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : undefined,
  };
}

export function formatStudyPlanMarkdown(exam: ExamPlan, metrics: PacingMetrics): string {
  const lines: string[] = [
    `# ${exam.name} — Study Plan`,
    `- **Exam Date:** ${exam.examDate} (${metrics.daysUntilExam} days left)`,
    `- **Target Daily Pace:** **${metrics.hoursPerDayNeeded} hrs/day** (${metrics.remainingHours} hrs remaining across ${metrics.effectiveStudyDays} study days)`,
    `- **Overall Progress:** ${metrics.completionPercent}% completed`,
  ];

  if (metrics.restDaysExcluded > 0) {
    lines.push(`- **Rest Days Excluded:** ${metrics.restDaysExcluded}`);
  }
  if (metrics.streakDays > 0 || metrics.totalLoggedHours > 0) {
    lines.push(
      `- **Study Log:** ${metrics.totalLoggedHours} hrs logged • ${metrics.streakDays}-day streak`
    );
  }

  lines.push('', '## Syllabus Checklist');

  if (exam.topics.length === 0) {
    lines.push('- *(No topics added yet)*');
  } else {
    exam.topics.forEach((t) => {
      const box = t.status === 'done' ? '[x]' : '[ ]';
      const remaining = getTopicRemainingHours(t);
      const priority = PRIORITY_LABEL[t.priority ?? 'medium'];
      const stage = STAGE_LABEL[t.revisionStage ?? 'first_pass'];
      const weightText =
        typeof t.weightage === 'number' && t.weightage > 0 ? ` • ${t.weightage} marks` : '';
      const statusSuffix =
        t.status === 'in_progress'
          ? ` *(In Progress — ${remaining}h left)*`
          : '';

      lines.push(
        `- ${box} **${t.title}** (${t.subject} • ${t.estimatedHours}h • ${priority} • ${stage}${weightText})${statusSuffix}`
      );
      if (t.notes?.trim()) {
        lines.push(`  - *Notes:* ${t.notes.trim().replace(/\r?\n/g, ' ')}`);
      }
    });
  }

  return lines.join('\n');
}

export function formatStudyPlanCsv(exam: ExamPlan): string {
  const header =
    'Topic,Subject,Priority,Weightage,EstimatedHours,RemainingHours,Status,RevisionStage,Notes';
  const rows = exam.topics.map((t) =>
    [
      escapeCsvCell(t.title),
      escapeCsvCell(t.subject),
      escapeCsvCell(PRIORITY_LABEL[t.priority ?? 'medium']),
      escapeCsvCell(t.weightage ?? ''),
      t.estimatedHours,
      getTopicRemainingHours(t),
      escapeCsvCell(t.status),
      escapeCsvCell(STAGE_LABEL[t.revisionStage ?? 'first_pass']),
      escapeCsvCell(t.notes ?? ''),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function formatBackupJson(
  exams: ExamPlan[],
  activeExamId?: string
): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    activeExamId,
    exams,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawJson: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  const candidateExams = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as BackupPayload).exams)
      ? (parsed as BackupPayload).exams
      : null;

  if (!candidateExams) {
    throw new Error('Backup JSON must contain an "exams" array.');
  }

  const normalized = candidateExams
    .map((item, idx) => normalizeExam(item, idx))
    .filter((exam): exam is ExamPlan => exam !== null);

  if (normalized.length === 0) {
    throw new Error('No valid exam plans were found in the backup file.');
  }

  const rawActiveId =
    parsed && typeof parsed === 'object'
      ? (parsed as BackupPayload).activeExamId
      : undefined;

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    activeExamId:
      typeof rawActiveId === 'string' && normalized.some((e) => e.id === rawActiveId)
        ? rawActiveId
        : normalized[0].id,
    exams: normalized,
  };
}

export function formatScheduleIcs(
  exam: ExamPlan,
  scheduleDays: ScheduleDay[]
): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .split('.')[0] + 'Z';

  const slug =
    (exam.name || 'studyrunway').toLowerCase().replace(/[^a-z0-9]+/g, '-') ||
    'studyrunway';

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StudyRunway//Exam Study Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`${exam.name} Study Plan`)}`,
  ];

  scheduleDays.forEach((day, idx) => {
    const start = parseISO(day.date);
    if (!isValid(start) || day.items.length === 0) return;

    const dtStart = format(start, 'yyyyMMdd');
    const dtEnd = format(addDays(start, 1), 'yyyyMMdd');
    const summary = `Study (${day.totalHours.toFixed(1)}h): ${exam.name}`;
    const descLines = day.items.map(
      (item) =>
        `• ${item.title} (${item.subject}) — ${item.hours.toFixed(1)}h [${PRIORITY_LABEL[item.priority]}, ${STAGE_LABEL[item.revisionStage]}]`
    );

    lines.push(
      'BEGIN:VEVENT',
      `UID:${slug}-${dtStart}-${idx}@studyrunway.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
      'END:VEVENT'
    );
  });

  const examDateObj = parseISO(exam.examDate);
  if (isValid(examDateObj)) {
    const dtStart = format(examDateObj, 'yyyyMMdd');
    const dtEnd = format(addDays(examDateObj, 1), 'yyyyMMdd');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${slug}-exam-day-${dtStart}@studyrunway.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(`EXAM DAY: ${exam.name}`)}`,
      `DESCRIPTION:${escapeIcsText(`Target exam date scheduled via StudyRunway (${exam.topics.length} topics).`)}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function encodeShareableExam(exam: ExamPlan): string {
  const sharePayload = {
    name: exam.name,
    examDate: exam.examDate,
    revisionBufferDays: exam.revisionBufferDays,
    restDaysOfWeek: exam.restDaysOfWeek ?? [],
    topics: exam.topics.map((t) => ({
      title: t.title,
      subject: t.subject,
      estimatedHours: t.estimatedHours,
      remainingHours: t.remainingHours,
      status: t.status,
      priority: t.priority ?? 'medium',
      weightage: t.weightage,
      revisionStage: t.revisionStage ?? 'first_pass',
      notes: t.notes,
    })),
  };

  const json = JSON.stringify(sharePayload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

export function decodeShareableExam(encoded: string): ExamPlan | null {
  try {
    const padded = encoded
      .trim()
      .replaceAll('-', '+')
      .replaceAll('_', '/')
      .padEnd(Math.ceil(encoded.trim().length / 4) * 4, '=');

    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    return normalizeExam(parsed, 0);
  } catch {
    return null;
  }
}