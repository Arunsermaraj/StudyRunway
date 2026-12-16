export type TopicStatus = 'todo' | 'in_progress' | 'done';

export interface StudyTopic {
  id: string;
  title: string;
  subject: string;
  estimatedHours: number;
  status: TopicStatus;
  createdAt: string;
}

export interface ExamPlan {
  id: string;
  name: string;
  examDate: string;          // ISO date 'YYYY-MM-DD'
  revisionBufferDays: number; // Days reserved before exam for final review
  topics: StudyTopic[];
}