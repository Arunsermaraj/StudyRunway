import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

function resolveSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.startsWith('http') ? configured : `https://${configured}`;
  }
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl}`;
  }
  return 'http://localhost:3000';
}

const siteUrl = resolveSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: 'StudyRunway',
  title: {
    default: 'StudyRunway — Exam Countdown & Daily Study Pacing Tracker',
    template: '%s | StudyRunway',
  },
  description:
    'Privacy-first browser study planner that tracks exam countdowns, revision buffers, rest days, Pomodoro sessions, auto-schedules, and syllabus progress—no sign-up required.',
  keywords: [
    'exam countdown',
    'study planner',
    'daily study pacing',
    'syllabus tracker',
    'pomodoro timer',
    'revision schedule',
    'ics calendar export',
  ],
  authors: [{ name: 'StudyRunway' }],
  openGraph: {
    type: 'website',
    siteName: 'StudyRunway',
    title: 'StudyRunway — Exam Countdown & Daily Study Pacing Tracker',
    description:
      'Turn any exam syllabus into live daily study targets, auto-scheduled calendar blocks, and focus sessions. 100% private in your browser.',
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'StudyRunway — Exam Countdown & Daily Study Pacing Tracker',
    description:
      'Live daily pacing, revision buffers, rest-day exclusions, Pomodoro timer, and .ics calendar export—all saved locally in your browser.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'StudyRunway',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8FAFC' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1120' },
  ],
};

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var saved = localStorage.getItem('studyrunway_theme_v1');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#F8FAFC] font-sans text-[#0F172A] antialiased dark:bg-[#0B1120] dark:text-[#F1F5F9]">
        {children}
      </body>
    </html>
  );
}