export type TopicStatus = 'todo' | 'in_progress' | 'done';

export type TopicPriority = 'high' | 'medium' | 'low';

export type RevisionStage = 'first_pass' | 'rev_1' | 'rev_2';

export type SortOption =
  | 'default'
  | 'priority'
  | 'hours_desc'
  | 'hours_asc'
  | 'status'
  | 'title';

export interface StudyTopic {
  id: string;
  title: string;
  subject: string;
  estimatedHours: number;
  remainingHours?: number; // Custom override for in_progress topics
  status: TopicStatus;
  priority?: TopicPriority; // Defaults to 'medium'
  weightage?: number; // Optional marks / % weightage
  revisionStage?: RevisionStage; // Defaults to 'first_pass'
  notes?: string; // Formulas, links, or weak sub-points
  createdAt: string;
}

export interface DailyStudyLog {
  date: string; // ISO date 'YYYY-MM-DD'
  hoursLogged: number;
  remainingHoursSnapshot: number;
}

export interface ExamPlan {
  id: string;
  name: string;
  examDate: string; // ISO date 'YYYY-MM-DD'
  revisionBufferDays: number; // Days reserved before exam for final review
  restDaysOfWeek?: number[]; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  topics: StudyTopic[];
  studyLogs?: DailyStudyLog[];
  createdAt?: string;
}

export interface ScheduleItem {
  topicId: string;
  title: string;
  subject: string;
  hours: number;
  priority: TopicPriority;
  revisionStage: RevisionStage;
}

export interface ScheduleDay {
  date: string; // ISO date 'YYYY-MM-DD'
  items: ScheduleItem[];
  totalHours: number;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  activeExamId?: string;
  exams: ExamPlan[];
}