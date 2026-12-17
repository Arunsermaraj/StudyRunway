import {
  addDays,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfDay,
  subDays,
} from 'date-fns';
import { DailyStudyLog, ExamPlan, StudyTopic } from '@/types/study';

export interface PacingMetrics {
  daysUntilExam: number;
  effectiveStudyDays: number;
  restDaysExcluded: number;
  studyDates: string[]; // Available ISO dates 'YYYY-MM-DD'
  totalHours: number;
  completedHours: number;
  remainingHours: number;
  hoursPerDayNeeded: number;
  completionPercent: number;
  paceLevel: 'comfortable' | 'focused' | 'crunch' | 'exam_passed';
  paceLabel: string;
  streakDays: number;
  totalLoggedHours: number;
  todayLoggedHours: number;
}

function roundOne(value: number): number {
  return Number(value.toFixed(1));
}

export function getTopicRemainingHours(topic: StudyTopic): number {
  const estimated = Math.max(0, Number.isFinite(topic.estimatedHours) ? topic.estimatedHours : 0);

  if (topic.status === 'done') {
    return 0;
  }

  if (topic.status === 'in_progress') {
    if (
      typeof topic.remainingHours === 'number' &&
      Number.isFinite(topic.remainingHours)
    ) {
      return roundOne(Math.max(0, Math.min(estimated, topic.remainingHours)));
    }
    return roundOne(estimated * 0.5);
  }

  return roundOne(estimated);
}

export function getTopicCompletedHours(topic: StudyTopic): number {
  const estimated = Math.max(0, Number.isFinite(topic.estimatedHours) ? topic.estimatedHours : 0);
  return roundOne(Math.max(0, estimated - getTopicRemainingHours(topic)));
}

export function calculateStudyStreak(
  logs: DailyStudyLog[] | undefined,
  referenceDate: Date
): number {
  if (!logs || logs.length === 0) return 0;

  const activeDates = new Set<string>();
  for (const log of logs) {
    if (log.hoursLogged > 0) {
      activeDates.add(log.date);
    }
  }

  const today = startOfDay(referenceDate);
  const todayStr = format(today, 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(today, 1), 'yyyy-MM-dd');

  let cursor: Date;
  if (activeDates.has(todayStr)) {
    cursor = today;
  } else if (activeDates.has(yesterdayStr)) {
    cursor = subDays(today, 1);
  } else {
    return 0;
  }

  let streak = 0;
  while (activeDates.has(format(cursor, 'yyyy-MM-dd'))) {
    streak += 1;
    cursor = subDays(cursor, 1);
  }

  return streak;
}

export function calculateStudyPacing(
  exam: ExamPlan,
  referenceDate?: Date | null
): PacingMetrics {
  let totalHours = 0;
  let remainingHours = 0;

  for (const topic of exam.topics) {
    totalHours += Math.max(0, topic.estimatedHours);
    remainingHours += getTopicRemainingHours(topic);
  }

  const completedHours = Math.max(0, totalHours - remainingHours);
  const completionPercent =
    totalHours > 0 ? Math.round((completedHours / totalHours) * 100) : 0;

  const logs = exam.studyLogs ?? [];
  const totalLoggedHours = roundOne(
    logs.reduce((sum, entry) => sum + Math.max(0, entry.hoursLogged), 0)
  );

  // Keep initial SSR/prerender deterministic (Next.js 16 Cache Components)
  if (!referenceDate) {
    return {
      daysUntilExam: 0,
      effectiveStudyDays: 1,
      restDaysExcluded: 0,
      studyDates: [],
      totalHours: roundOne(totalHours),
      completedHours: roundOne(completedHours),
      remainingHours: roundOne(remainingHours),
      hoursPerDayNeeded: 0,
      completionPercent,
      paceLevel: 'comfortable',
      paceLabel: 'On Track',
      streakDays: 0,
      totalLoggedHours,
      todayLoggedHours: 0,
    };
  }

  const today = startOfDay(referenceDate);
  const todayStr = format(today, 'yyyy-MM-dd');
  const todayLoggedHours = roundOne(
    logs
      .filter((entry) => entry.date === todayStr)
      .reduce((sum, entry) => sum + Math.max(0, entry.hoursLogged), 0)
  );
  const streakDays = calculateStudyStreak(logs, today);

  const parsedTarget = parseISO(exam.examDate);
  if (!isValid(parsedTarget)) {
    return {
      daysUntilExam: 0,
      effectiveStudyDays: 1,
      restDaysExcluded: 0,
      studyDates: [todayStr],
      totalHours: roundOne(totalHours),
      completedHours: roundOne(completedHours),
      remainingHours: roundOne(remainingHours),
      hoursPerDayNeeded: roundOne(remainingHours),
      completionPercent,
      paceLevel: remainingHours > 5.5 ? 'crunch' : remainingHours > 3.0 ? 'focused' : 'comfortable',
      paceLabel: remainingHours > 5.5 ? 'High Workload' : remainingHours > 3.0 ? 'Steady Pace' : 'On Track',
      streakDays,
      totalLoggedHours,
      todayLoggedHours,
    };
  }

  const target = startOfDay(parsedTarget);
  const daysUntilExam = differenceInCalendarDays(target, today);

  if (daysUntilExam < 0) {
    return {
      daysUntilExam,
      effectiveStudyDays: 0,
      restDaysExcluded: 0,
      studyDates: [],
      totalHours: roundOne(totalHours),
      completedHours: roundOne(completedHours),
      remainingHours: roundOne(remainingHours),
      hoursPerDayNeeded: 0,
      completionPercent,
      paceLevel: 'exam_passed',
      paceLabel: 'Exam Date Passed',
      streakDays,
      totalLoggedHours,
      todayLoggedHours,
    };
  }

  const restDaySet = new Set(
    (exam.restDaysOfWeek ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
  const rawWindowDays = daysUntilExam - Math.max(0, exam.revisionBufferDays);
  const activeDates: string[] = [];
  let restDaysExcluded = 0;

  if (rawWindowDays > 0) {
    for (let i = 0; i < rawWindowDays; i += 1) {
      const candidate = addDays(today, i);
      if (restDaySet.has(candidate.getDay())) {
        restDaysExcluded += 1;
      } else {
        activeDates.push(format(candidate, 'yyyy-MM-dd'));
      }
    }
  }

  const studyDates = activeDates.length > 0 ? activeDates : [todayStr];
  const effectiveStudyDays = Math.max(1, activeDates.length);
  const hoursPerDayNeeded = roundOne(remainingHours / effectiveStudyDays);

  let paceLevel: PacingMetrics['paceLevel'] = 'comfortable';
  let paceLabel = 'On Track';

  if (hoursPerDayNeeded > 5.5) {
    paceLevel = 'crunch';
    paceLabel = 'High Workload';
  } else if (hoursPerDayNeeded > 3.0) {
    paceLevel = 'focused';
    paceLabel = 'Steady Pace';
  }

  return {
    daysUntilExam,
    effectiveStudyDays,
    restDaysExcluded,
    studyDates,
    totalHours: roundOne(totalHours),
    completedHours: roundOne(completedHours),
    remainingHours: roundOne(remainingHours),
    hoursPerDayNeeded,
    completionPercent,
    paceLevel,
    paceLabel,
    streakDays,
    totalLoggedHours,
    todayLoggedHours,
  };
}