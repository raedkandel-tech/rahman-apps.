export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <rect width="48" height="48" rx="13" fill="#d4ab45" />
      <rect x="9" y="14" width="30" height="22" rx="5" fill="#173f3b" />
      <path d="M9 19h30" stroke="#48b3a2" strokeWidth="3" />
      <rect x="27" y="23" width="12" height="8" rx="3" fill="#2b9787" />
      <circle cx="32" cy="27" r="1.8" fill="#fbf6e9" />
      <path d="M15 11.5h14" stroke="#173f3b" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
