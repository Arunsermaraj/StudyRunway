import { ExamPlan } from '@/types/study';
import { PacingMetrics } from './pacingEngine';

export function formatStudyPlanMarkdown(exam: ExamPlan, metrics: PacingMetrics): string {
  const lines: string[] = [
    `# ${exam.name} — Study Plan`,
    `- **Exam Date:** ${exam.examDate} (${metrics.daysUntilExam} days left)`,
    `- **Target Daily Pace:** **${metrics.hoursPerDayNeeded} hrs/day** (${metrics.remainingHours} hrs remaining across ${metrics.effectiveStudyDays} study days)`,
    `- **Overall Progress:** ${metrics.completionPercent}% completed`,
    '',
    '## Syllabus Checklist',
  ];

  exam.topics.forEach((t) => {
    const box = t.status === 'done' ? '[x]' : '[ ]';
    const tag = t.status === 'in_progress' ? ' *(In Progress)*' : '';
    lines.push(`- ${box} **${t.title}** (${t.subject} • ${t.estimatedHours}h)${tag}`);
  });

  return lines.join('\n');
}

export function formatStudyPlanCsv(exam: ExamPlan): string {
  const header = 'Topic,Subject,EstimatedHours,Status';
  const rows = exam.topics.map((t) => {
    const safeTitle = `"${t.title.replaceAll('"', '""')}"`;
    const safeSubject = `"${t.subject.replaceAll('"', '""')}"`;
    return `${safeTitle},${safeSubject},${t.estimatedHours},${t.status}`;
  });
  return [header, ...rows].join('\n');
}