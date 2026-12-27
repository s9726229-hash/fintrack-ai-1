import React, { useId } from 'react';

interface FinTrackLogoProps {
  size?: number;
  className?: string;
  /** Render as a standalone dark obsidian tile with rounded corners (matches app icon). */
  framed?: boolean;
  /** Enable cold-start stroke-draw animation classes for LaunchSplash. */
  animated?: boolean;
}

export const FinTrackLogo: React.FC<FinTrackLogoProps> = ({
  size = 32,
  className = '',
  framed = true,
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `ft-gold-${uid}`;
  const glowId = `ft-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A4844A" />
          <stop offset="50%" stopColor="#C8A96A" />
          <stop offset="100%" stopColor="#E4CC96" />
        </linearGradient>
        <radialGradient id={glowId} cx="55%" cy="45%" r="48%">
          <stop offset="0%" stopColor="#C8A96A" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#C8A96A" stopOpacity="0" />
        </radialGradient>
      </defs>
      {framed && (
        <>
          <rect width="64" height="64" rx="14" fill="#090B10" />
          <rect width="64" height="64" rx="14" fill={`url(#${glowId})`} />
        </>
      )}
      <path
        d="M 51.01 30.33 A 19.2 19.2 0 1 1 39.81 15.46"
        stroke={`url(#${gradId})`}
        strokeWidth="4.4"
        strokeLinecap="round"
        className={animated ? 'ft-splash-ring' : undefined}
      />
      <path
        d="M 21 40.5 C 24 37 26.5 32.5 29.5 32.5 C 32.5 32.5 33.5 36 36.5 35.5 C 40 35 44.5 26.5 49 18.5"
        stroke={`url(#${gradId})`}
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={100}
        className={animated ? 'ft-splash-curve' : undefined}
      />
      <circle
        cx="49.5"
        cy="18"
        r="4.1"
        fill={`url(#${gradId})`}
        className={animated ? 'ft-splash-apex' : undefined}
      />
    </svg>
  );
};
