import { differenceInCalendarDays, parseISO, startOfDay } from 'date-fns';
import { ExamPlan, TopicStatus } from '@/types/study';

export interface PacingMetrics {
  daysUntilExam: number;
  effectiveStudyDays: number;
  totalHours: number;
  completedHours: number;
  remainingHours: number;
  hoursPerDayNeeded: number;
  completionPercent: number;
  paceLevel: 'comfortable' | 'focused' | 'crunch' | 'exam_passed';
  paceLabel: string;
}

const STATUS_REMAINING_MULTIPLIER: Record<TopicStatus, number> = {
  todo: 1.0,
  in_progress: 0.5,
  done: 0.0,
};

export function calculateStudyPacing(
  exam: ExamPlan,
  referenceDate?: Date | null
): PacingMetrics {
  let totalHours = 0;
  let remainingHours = 0;

  for (const topic of exam.topics) {
    totalHours += topic.estimatedHours;
    remainingHours += topic.estimatedHours * STATUS_REMAINING_MULTIPLIER[topic.status];
  }

  const completedHours = Math.max(0, totalHours - remainingHours);
  const completionPercent =
    totalHours > 0 ? Math.round((completedHours / totalHours) * 100) : 0;

  if (!referenceDate) {
    return {
      daysUntilExam: 0,
      effectiveStudyDays: 1,
      totalHours: Number(totalHours.toFixed(1)),
      completedHours: Number(completedHours.toFixed(1)),
      remainingHours: Number(remainingHours.toFixed(1)),
      hoursPerDayNeeded: 0,
      completionPercent,
      paceLevel: 'comfortable',
      paceLabel: 'On Track',
    };
  }

  const today = startOfDay(referenceDate);
  const target = startOfDay(parseISO(exam.examDate));
  const daysUntilExam = differenceInCalendarDays(target, today);

  if (daysUntilExam < 0) {
    return {
      daysUntilExam,
      effectiveStudyDays: 0,
      totalHours: Number(totalHours.toFixed(1)),
      completedHours: Number(completedHours.toFixed(1)),
      remainingHours: Number(remainingHours.toFixed(1)),
      hoursPerDayNeeded: 0,
      completionPercent,
      paceLevel: 'exam_passed',
      paceLabel: 'Exam Date Passed',
    };
  }

  const effectiveStudyDays = Math.max(1, daysUntilExam - exam.revisionBufferDays);
  const hoursPerDayNeeded = Number((remainingHours / effectiveStudyDays).toFixed(1));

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
    totalHours: Number(totalHours.toFixed(1)),
    completedHours: Number(completedHours.toFixed(1)),
    remainingHours: Number(remainingHours.toFixed(1)),
    hoursPerDayNeeded,
    completionPercent,
    paceLevel,
    paceLabel,
  };
}