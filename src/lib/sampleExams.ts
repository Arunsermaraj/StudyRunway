import { addDays, format } from 'date-fns';
import { ExamPlan } from '@/types/study';

export function createSampleExams(): ExamPlan[] {
  const now = new Date();
  const nowIso = now.toISOString();

  return [
    {
      id: 'sample-sem-finals',
      name: 'Semester Finals',
      examDate: format(addDays(now, 14), 'yyyy-MM-dd'),
      revisionBufferDays: 2,
      topics: [
        {
          id: 't1',
          title: 'Process Scheduling & Deadlocks',
          subject: 'OS',
          estimatedHours: 3.5,
          status: 'done',
          createdAt: nowIso,
        },
        {
          id: 't2',
          title: 'Virtual Memory & Paging',
          subject: 'OS',
          estimatedHours: 4.0,
          status: 'in_progress',
          createdAt: nowIso,
        },
        {
          id: 't3',
          title: 'TCP Congestion Control & Routing',
          subject: 'Networks',
          estimatedHours: 4.5,
          status: 'todo',
          createdAt: nowIso,
        },
        {
          id: 't4',
          title: 'Normalization & Transactions',
          subject: 'DBMS',
          estimatedHours: 3.0,
          status: 'todo',
          createdAt: nowIso,
        },
      ],
    },
    {
      id: 'sample-aws-saa',
      name: 'AWS SAA-C03 Prep',
      examDate: format(addDays(now, 25), 'yyyy-MM-dd'),
      revisionBufferDays: 3,
      topics: [
        {
          id: 'a1',
          title: 'VPC Peering, Transit Gateway & Endpoints',
          subject: 'Networking',
          estimatedHours: 5.0,
          status: 'in_progress',
          createdAt: nowIso,
        },
        {
          id: 'a2',
          title: 'S3 Storage Classes, Replication & IAM Policies',
          subject: 'Storage & IAM',
          estimatedHours: 4.0,
          status: 'todo',
          createdAt: nowIso,
        },
        {
          id: 'a3',
          title: 'RDS Multi-AZ, Aurora & DynamoDB Capacity',
          subject: 'Databases',
          estimatedHours: 4.5,
          status: 'todo',
          createdAt: nowIso,
        },
      ],
    },
  ];
}