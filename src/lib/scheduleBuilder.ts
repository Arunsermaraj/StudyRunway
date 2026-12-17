import {
  ExamPlan,
  RevisionStage,
  ScheduleDay,
  StudyTopic,
  TopicPriority,
} from '@/types/study';
import { getTopicRemainingHours } from './pacingEngine';

export interface BuildScheduleOptions {
  maxHoursPerDay?: number;
  prioritizeInProgress?: boolean;
}

const PRIORITY_RANK: Record<TopicPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function roundOne(value: number): number {
  return Number(value.toFixed(1));
}

function compareTopicsForSchedule(
  a: StudyTopic,
  b: StudyTopic,
  prioritizeInProgress: boolean
): number {
  if (prioritizeInProgress && a.status !== b.status) {
    if (a.status === 'in_progress') return -1;
    if (b.status === 'in_progress') return 1;
  }

  const priorityDiff =
    PRIORITY_RANK[a.priority ?? 'medium'] -
    PRIORITY_RANK[b.priority ?? 'medium'];
  if (priorityDiff !== 0) return priorityDiff;

  const weightA = typeof a.weightage === 'number' ? a.weightage : 0;
  const weightB = typeof b.weightage === 'number' ? b.weightage : 0;
  if (weightA !== weightB) return weightB - weightA;

  return getTopicRemainingHours(b) - getTopicRemainingHours(a);
}

export function buildAutoSchedule(
  exam: ExamPlan,
  studyDates: string[],
  options: BuildScheduleOptions = {}
): ScheduleDay[] {
  if (studyDates.length === 0) return [];

  const prioritizeInProgress = options.prioritizeInProgress ?? true;

  const pendingTopics = exam.topics
    .map((topic) => ({
      topic,
      remaining: getTopicRemainingHours(topic),
    }))
    .filter((entry) => entry.remaining > 0)
    .sort((a, b) =>
      compareTopicsForSchedule(a.topic, b.topic, prioritizeInProgress)
    );

  if (pendingTopics.length === 0) return [];

  const totalRemaining = pendingTopics.reduce(
    (sum, entry) => sum + entry.remaining,
    0
  );

  const evenCap = totalRemaining / studyDates.length;
  const requestedCap =
    typeof options.maxHoursPerDay === 'number' &&
    Number.isFinite(options.maxHoursPerDay) &&
    options.maxHoursPerDay > 0
      ? options.maxHoursPerDay
      : null;

  const dailyCapacity = Math.max(
    0.5,
    requestedCap !== null ? roundOne(requestedCap) : roundOne(evenCap)
  );

  const days: ScheduleDay[] = studyDates.map((date) => ({
    date,
    items: [],
    totalHours: 0,
  }));

  let dayIndex = 0;

  for (const { topic, remaining: initialRemaining } of pendingTopics) {
    let remaining = roundOne(initialRemaining);
    const priority: TopicPriority = topic.priority ?? 'medium';
    const revisionStage: RevisionStage = topic.revisionStage ?? 'first_pass';

    while (remaining > 0) {
      const day = days[dayIndex];
      const isLastDay = dayIndex === days.length - 1;

      if (isLastDay) {
        day.items.push({
          topicId: topic.id,
          title: topic.title,
          subject: topic.subject,
          hours: remaining,
          priority,
          revisionStage,
        });
        day.totalHours = roundOne(day.totalHours + remaining);
        remaining = 0;
        break;
      }

      const freeSpace = roundOne(dailyCapacity - day.totalHours);

      if (freeSpace < 0.3) {
        dayIndex += 1;
        continue;
      }

      // Avoid leaving a tiny < 0.3h sliver for the following day
      const takesAll =
        remaining <= freeSpace ||
        (remaining - freeSpace < 0.3 &&
          day.totalHours + remaining <= dailyCapacity + 0.3);

      const chunk = takesAll ? remaining : freeSpace;

      day.items.push({
        topicId: topic.id,
        title: topic.title,
        subject: topic.subject,
        hours: chunk,
        priority,
        revisionStage,
      });
      day.totalHours = roundOne(day.totalHours + chunk);
      remaining = roundOne(remaining - chunk);

      if (remaining > 0) {
        dayIndex += 1;
      }
    }
  }

  return days.filter((day) => day.items.length > 0);
}