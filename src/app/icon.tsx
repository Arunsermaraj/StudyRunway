import { ImageResponse } from 'next/og';

export const size = {
  width: 32,
  height: 32,
};

export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #4F46E5 0%, #3730A3 100%)',
          borderRadius: 8,
        }}
      >
        <svg
          width="20"
          height="20"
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
    ),
    {
      ...size,
    }
  );
}