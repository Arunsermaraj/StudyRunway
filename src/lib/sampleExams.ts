import { addDays, format, subDays } from 'date-fns';
import { ExamPlan } from '@/types/study';

export type SyllabusPresetId = 'sem-finals' | 'gate-cs' | 'aws-saa' | 'dsa-prep';

export interface SyllabusPresetMeta {
  id: SyllabusPresetId;
  label: string;
  description: string;
}

export const SYLLABUS_PRESETS: SyllabusPresetMeta[] = [
  {
    id: 'sem-finals',
    label: 'Semester Finals',
    description: 'OS, Networks, DBMS & Information Security (14 days)',
  },
  {
    id: 'gate-cs',
    label: 'GATE CS Prep',
    description: 'Core CS subjects with Sunday rest days (45 days)',
  },
  {
    id: 'aws-saa',
    label: 'AWS SAA-C03',
    description: 'VPC, IAM/S3, Databases, Compute & HA (25 days)',
  },
  {
    id: 'dsa-prep',
    label: 'DSA Interview Prep',
    description: 'Arrays, Trees, Graphs, DP & System Basics (21 days)',
  },
];

function buildPreset(
  presetId: SyllabusPresetId,
  now: Date,
  idSuffix: string
): ExamPlan {
  const nowIso = now.toISOString();
  const idPrefix = idSuffix ? `${presetId}-${idSuffix}` : `sample-${presetId}`;
  const dayStr = (offsetDays: number) => format(addDays(now, offsetDays), 'yyyy-MM-dd');
  const pastStr = (daysAgo: number) => format(subDays(now, daysAgo), 'yyyy-MM-dd');

  switch (presetId) {
    case 'sem-finals':
      return {
        id: idPrefix,
        name: 'Semester Finals',
        examDate: dayStr(14),
        revisionBufferDays: 2,
        restDaysOfWeek: [],
        createdAt: pastStr(3),
        studyLogs: [
          { date: pastStr(2), hoursLogged: 2.0, remainingHoursSnapshot: 20.5 },
          { date: pastStr(1), hoursLogged: 2.5, remainingHoursSnapshot: 18.0 },
          { date: pastStr(0), hoursLogged: 1.5, remainingHoursSnapshot: 16.0 },
        ],
        topics: [
          {
            id: `${idPrefix}-t1`,
            title: 'Process Scheduling & Deadlocks',
            subject: 'OS',
            estimatedHours: 3.5,
            status: 'done',
            priority: 'high',
            weightage: 15,
            revisionStage: 'rev_1',
            notes: 'Review Banker’s algorithm safety sequence and Gantt chart tie-breakers.',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-t2`,
            title: 'Virtual Memory & Paging',
            subject: 'OS',
            estimatedHours: 4.0,
            remainingHours: 1.5,
            status: 'in_progress',
            priority: 'high',
            weightage: 15,
            revisionStage: 'first_pass',
            notes: 'Practice Belady’s anomaly and effective memory access time with TLB.',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-t3`,
            title: 'TCP Congestion Control & Routing',
            subject: 'Networks',
            estimatedHours: 4.5,
            status: 'todo',
            priority: 'high',
            weightage: 20,
            revisionStage: 'first_pass',
            notes: 'Slow start vs congestion avoidance; Dijkstra vs Bellman-Ford.',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-t4`,
            title: 'Subnetting & CIDR Practice',
            subject: 'Networks',
            estimatedHours: 2.5,
            status: 'done',
            priority: 'medium',
            weightage: 10,
            revisionStage: 'rev_2',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-t5`,
            title: 'Normalization & Transactions',
            subject: 'DBMS',
            estimatedHours: 3.5,
            status: 'todo',
            priority: 'high',
            weightage: 18,
            revisionStage: 'first_pass',
            notes: 'BCNF vs 3NF decomposition and conflict serializability graphs.',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-t6`,
            title: 'Indexing (B / B+ Trees) & Query Optimization',
            subject: 'DBMS',
            estimatedHours: 2.5,
            status: 'todo',
            priority: 'medium',
            weightage: 10,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-t7`,
            title: 'Symmetric / Asymmetric Crypto & TLS Handshake',
            subject: 'Security',
            estimatedHours: 4.0,
            status: 'todo',
            priority: 'medium',
            weightage: 12,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
        ],
      };

    case 'gate-cs':
      return {
        id: idPrefix,
        name: 'GATE CS Prep',
        examDate: dayStr(45),
        revisionBufferDays: 5,
        restDaysOfWeek: [0], // Skip Sundays
        createdAt: pastStr(4),
        studyLogs: [
          { date: pastStr(3), hoursLogged: 3.0, remainingHoursSnapshot: 44.0 },
          { date: pastStr(1), hoursLogged: 3.5, remainingHoursSnapshot: 40.5 },
        ],
        topics: [
          {
            id: `${idPrefix}-g1`,
            title: 'Linear Algebra & Eigenvalues',
            subject: 'Engg Math',
            estimatedHours: 5.0,
            status: 'done',
            priority: 'high',
            weightage: 8,
            revisionStage: 'rev_1',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-g2`,
            title: 'Probability & Distributions',
            subject: 'Engg Math',
            estimatedHours: 5.0,
            remainingHours: 2.5,
            status: 'in_progress',
            priority: 'high',
            weightage: 7,
            revisionStage: 'first_pass',
            notes: 'Bayes theorem, Poisson, and conditional expectation PYQs.',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-g3`,
            title: 'Regular Languages, DFA/NFA & Pumping Lemma',
            subject: 'TOC',
            estimatedHours: 6.0,
            status: 'todo',
            priority: 'high',
            weightage: 8,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-g4`,
            title: 'Decidability & Rice’s Theorem',
            subject: 'TOC',
            estimatedHours: 4.5,
            status: 'todo',
            priority: 'medium',
            weightage: 4,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-g5`,
            title: 'Pipeline Hazards & Cache Mapping',
            subject: 'COA',
            estimatedHours: 6.5,
            status: 'todo',
            priority: 'high',
            weightage: 9,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-g6`,
            title: 'Disk Scheduling & Synchronization',
            subject: 'OS',
            estimatedHours: 5.0,
            status: 'todo',
            priority: 'medium',
            weightage: 6,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-g7`,
            title: 'Recurrence Relations & Graph Algorithms',
            subject: 'Algorithms',
            estimatedHours: 7.0,
            status: 'todo',
            priority: 'high',
            weightage: 10,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-g8`,
            title: 'Lexical & Syntax Parsing (LL / LR)',
            subject: 'Compiler',
            estimatedHours: 5.0,
            status: 'todo',
            priority: 'low',
            weightage: 5,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
        ],
      };

    case 'aws-saa':
      return {
        id: idPrefix,
        name: 'AWS SAA-C03 Prep',
        examDate: dayStr(25),
        revisionBufferDays: 3,
        restDaysOfWeek: [],
        createdAt: pastStr(2),
        studyLogs: [
          { date: pastStr(1), hoursLogged: 2.0, remainingHoursSnapshot: 22.0 },
        ],
        topics: [
          {
            id: `${idPrefix}-a1`,
            title: 'VPC Peering, Transit Gateway & Endpoints',
            subject: 'Networking',
            estimatedHours: 5.0,
            remainingHours: 2.0,
            status: 'in_progress',
            priority: 'high',
            weightage: 26,
            revisionStage: 'first_pass',
            notes: 'Gateway endpoint (S3/DynamoDB) vs Interface endpoint (PrivateLink).',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-a2`,
            title: 'S3 Storage Classes, Replication & IAM Policies',
            subject: 'Storage & IAM',
            estimatedHours: 4.0,
            status: 'todo',
            priority: 'high',
            weightage: 24,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-a3`,
            title: 'RDS Multi-AZ, Aurora & DynamoDB Capacity',
            subject: 'Databases',
            estimatedHours: 4.5,
            status: 'todo',
            priority: 'high',
            weightage: 18,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-a4`,
            title: 'EC2 Auto Scaling, ALB/NLB & Route 53 Policies',
            subject: 'Compute & HA',
            estimatedHours: 4.0,
            status: 'todo',
            priority: 'medium',
            weightage: 16,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-a5`,
            title: 'SQS, SNS, EventBridge & Lambda Patterns',
            subject: 'Decoupling',
            estimatedHours: 3.5,
            status: 'todo',
            priority: 'medium',
            weightage: 10,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-a6`,
            title: 'KMS, Secrets Manager, WAF & Shield',
            subject: 'Security',
            estimatedHours: 3.0,
            status: 'todo',
            priority: 'low',
            weightage: 6,
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
        ],
      };

    case 'dsa-prep':
      return {
        id: idPrefix,
        name: 'DSA Interview Prep',
        examDate: dayStr(21),
        revisionBufferDays: 2,
        restDaysOfWeek: [0],
        createdAt: pastStr(2),
        studyLogs: [
          { date: pastStr(1), hoursLogged: 2.5, remainingHoursSnapshot: 24.5 },
        ],
        topics: [
          {
            id: `${idPrefix}-d1`,
            title: 'Sliding Window & Two Pointers',
            subject: 'Arrays',
            estimatedHours: 3.0,
            status: 'done',
            priority: 'high',
            revisionStage: 'rev_1',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-d2`,
            title: 'Binary Search on Answer',
            subject: 'Arrays',
            estimatedHours: 2.5,
            remainingHours: 1.0,
            status: 'in_progress',
            priority: 'medium',
            revisionStage: 'first_pass',
            notes: 'Aggressive cows, Koko eating bananas, ship packages.',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-d3`,
            title: 'Binary Trees & Lowest Common Ancestor',
            subject: 'Trees',
            estimatedHours: 4.0,
            status: 'todo',
            priority: 'high',
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-d4`,
            title: 'BFS, DFS, Topological Sort & Union-Find',
            subject: 'Graphs',
            estimatedHours: 5.5,
            status: 'todo',
            priority: 'high',
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-d5`,
            title: '1D / 2D Dynamic Programming Patterns',
            subject: 'DP',
            estimatedHours: 6.5,
            status: 'todo',
            priority: 'high',
            revisionStage: 'first_pass',
            notes: 'Knapsack, LIS, coin change, grid paths.',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-d6`,
            title: 'Heaps, Priority Queues & Tries',
            subject: 'Data Structures',
            estimatedHours: 3.5,
            status: 'todo',
            priority: 'medium',
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
          {
            id: `${idPrefix}-d7`,
            title: 'Monotonic Stack & Bit Manipulation',
            subject: 'Patterns',
            estimatedHours: 2.5,
            status: 'todo',
            priority: 'low',
            revisionStage: 'first_pass',
            createdAt: nowIso,
          },
        ],
      };
  }
}

export function createPresetExam(
  presetId: SyllabusPresetId,
  referenceDate: Date = new Date()
): ExamPlan {
  const uniqueSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  return buildPreset(presetId, referenceDate, uniqueSuffix);
}

export function createSampleExams(referenceDate: Date = new Date()): ExamPlan[] {
  return [
    buildPreset('sem-finals', referenceDate, ''),
    buildPreset('aws-saa', referenceDate, ''),
  ];
}