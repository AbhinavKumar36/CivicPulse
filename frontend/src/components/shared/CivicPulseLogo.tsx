export function CivicPulseLogo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}favicon.png`}
      alt="CivicPulse"
      className={`object-contain ${className}`}
    />
  );
}

export function CivicPulseWordmark({ className = "h-9 w-auto" }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}civicpulse-logo.jpg`}
      alt="CivicPulse — Cleaner Cities, Brighter Tomorrow."
      className={`object-contain ${className}`}
    />
  );
}
