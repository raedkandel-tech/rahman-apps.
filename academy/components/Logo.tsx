export default function Logo({ size = 40 }: { size?: number }) {
  // Eight-pointed star (rub el hizb) with an open book — drawn inline so it works offline.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <g fill="#d4ab45">
        <rect x="12" y="12" width="40" height="40" rx="4" />
        <rect x="12" y="12" width="40" height="40" rx="4" transform="rotate(45 32 32)" />
      </g>
      <circle cx="32" cy="32" r="15" fill="#123d2c" />
      <path d="M21 27c4-1.6 7.5-1 11 1.4 3.5-2.4 7-3 11-1.4v12c-4-1.6-7.5-1-11 1.4-3.5-2.4-7-3-11-1.4z" fill="#f5e9c6" />
      <path d="M32 28.4v12" stroke="#123d2c" strokeWidth="1.2" />
    </svg>
  );
}
