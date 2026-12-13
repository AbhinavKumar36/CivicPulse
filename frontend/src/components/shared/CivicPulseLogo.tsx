export function CivicPulseLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cp-logo-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16A34A" />
          <stop offset="55%" stopColor="#15803D" />
          <stop offset="100%" stopColor="#122E27" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#cp-logo-bg)" />
      <rect x="3" y="3" width="58" height="58" rx="15" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="2" />
      <circle cx="32" cy="32" r="20" stroke="#A7F3D0" strokeOpacity="0.3" strokeWidth="2" />
      <path
        d="M12 33H20L24.5 21L30.5 44L36.5 25L40.5 33H52"
        stroke="#FFFFFF"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="15" r="4.2" fill="#F59E0B" stroke="#122E27" strokeWidth="1.5" />
    </svg>
  );
}
