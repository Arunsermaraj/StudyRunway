import { ImageResponse } from 'next/og';

export const alt =
  'StudyRunway — Exam Countdown & Daily Study Pacing Tracker';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

const FEATURE_PILLS = [
  'Revision Buffers',
  'Rest-Day Exclusions',
  'Auto-Schedule',
  'Pomodoro Timer',
  '100% Local & Private',
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background:
            'radial-gradient(circle at 18% 20%, #1E1B4B 0%, #0B1120 58%, #070B14 100%)',
          color: '#F1F5F9',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Left Column: Brand + Value Prop */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: '610px',
          }}
        >
          {/* Logo Row */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              marginBottom: '30px',
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #4F46E5 0%, #3730A3 100%)',
                marginRight: '16px',
              }}
            >
              <svg
                width="34"
                height="34"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 19H20"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M6.5 15V12.5"
                  stroke="#C7D2FE"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M12 15V9.5"
                  stroke="#E0E7FF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M17.5 15V5.5"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="17.5" cy="5.5" r="1.5" fill="#34D399" />
              </svg>
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 34,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: '#FFFFFF',
              }}
            >
              StudyRunway
            </div>
          </div>

          {/* Headline */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: 52,
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
              color: '#FFFFFF',
              marginBottom: '20px',
            }}
          >
            <div style={{ display: 'flex' }}>Exam Countdown &amp;</div>
            <div style={{ display: 'flex', color: '#818CF8' }}>
              Daily Study Pacing
            </div>
          </div>

          {/* Subtitle */}
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              lineHeight: 1.45,
              color: '#94A3B8',
              marginBottom: '34px',
            }}
          >
            Turn any syllabus into daily hour targets, calendar blocks, and
            focused sessions — saved directly in your browser.
          </div>

          {/* Feature Pills */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'wrap',
            }}
          >
            {FEATURE_PILLS.map((pill) => (
              <div
                key={pill}
                style={{
                  display: 'flex',
                  padding: '9px 16px',
                  borderRadius: 999,
                  border: '1px solid rgba(129, 140, 248, 0.3)',
                  background: 'rgba(79, 70, 229, 0.14)',
                  color: '#E0E7FF',
                  fontSize: 16,
                  fontWeight: 600,
                  marginRight: '10px',
                  marginBottom: '10px',
                }}
              >
                {pill}
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Mini Dashboard Preview Card */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: '385px',
            padding: '32px',
            borderRadius: 24,
            background: '#111827',
            border: '1px solid #1E293B',
          }}
        >
          {/* Card Header */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '22px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: '#94A3B8',
              }}
            >
              HOURS / DAY NEEDED
            </div>
            <div
              style={{
                display: 'flex',
                padding: '6px 14px',
                borderRadius: 999,
                background: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(52, 211, 153, 0.35)',
                color: '#34D399',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              On Track
            </div>
          </div>

          {/* Primary KPI */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'baseline',
              marginBottom: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 74,
                fontWeight: 700,
                lineHeight: 1,
                color: '#FFFFFF',
                letterSpacing: '-0.03em',
              }}
            >
              2.4
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 22,
                color: '#94A3B8',
                marginLeft: '12px',
              }}
            >
              hrs / day
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              fontSize: 16,
              color: '#94A3B8',
            }}
          >
            Across 12 effective study days
          </div>

          {/* Divider */}
          <div
            style={{
              display: 'flex',
              width: '100%',
              height: 1,
              background: '#1E293B',
              marginTop: '26px',
              marginBottom: '26px',
            }}
          />

          {/* Progress Bar */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginBottom: '12px',
              fontSize: 16,
            }}
          >
            <div style={{ display: 'flex', color: '#CBD5E1', fontWeight: 600 }}>
              Syllabus Progress
            </div>
            <div style={{ display: 'flex', color: '#34D399', fontWeight: 700 }}>
              68%
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              width: '100%',
              height: 12,
              borderRadius: 999,
              background: '#1E293B',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                width: '68%',
                height: '100%',
                borderRadius: 999,
                background: 'linear-gradient(90deg, #4F46E5 0%, #34D399 100%)',
              }}
            />
          </div>

          {/* Bottom Metrics Row */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginTop: '26px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  display: 'flex',
                  fontSize: 22,
                  fontWeight: 700,
                  color: '#FFFFFF',
                }}
              >
                14 Days
              </div>
              <div
                style={{
                  display: 'flex',
                  fontSize: 14,
                  color: '#94A3B8',
                  marginTop: '4px',
                }}
              >
                Until exam
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  fontSize: 22,
                  fontWeight: 700,
                  color: '#FFFFFF',
                }}
              >
                28.8 hrs
              </div>
              <div
                style={{
                  display: 'flex',
                  fontSize: 14,
                  color: '#94A3B8',
                  marginTop: '4px',
                }}
              >
                Remaining
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}