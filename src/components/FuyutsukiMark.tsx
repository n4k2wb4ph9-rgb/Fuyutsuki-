interface FuyutsukiMarkProps {
  className?: string;
}

/**
 * Minimal geometric Fuyutsuki ("winter moon") emblem.
 * Designed as a crisp monochrome mark for dark headers and drawer branding.
 */
export function FuyutsukiMark({ className = 'h-6 w-6' }: FuyutsukiMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Outer crescent moon */}
      <path
        d="M21.8 21.9A9.6 9.6 0 0 1 10.1 6.2a10.2 10.2 0 1 0 15.7 13.3 9.5 9.5 0 0 1-4 2.4Z"
        fill="currentColor"
      />
      {/* Crisp 4-point winter star */}
      <path
        d="M22.5 5.5 23.55 8.95 27 10 23.55 11.05 22.5 14.5 21.45 11.05 18 10 21.45 8.95 22.5 5.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
