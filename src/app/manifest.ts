import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'StudyRunway — Exam Countdown & Study Pacing Tracker',
    short_name: 'StudyRunway',
    description:
      'Privacy-first browser study planner with live daily pacing, revision buffers, rest-day exclusions, auto-scheduling, and a built-in Pomodoro timer.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0B1120',
    theme_color: '#4F46E5',
    categories: ['education', 'productivity'],
    icons: [
      {
        src: '/icon',
        sizes: '32x32',
        type: 'image/png',
      },
    ],
  };
}