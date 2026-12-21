export default function Logo({ size = 40 }: { size?: number }) {
  // shopping bag with a hanger hook — drawn inline so it works offline
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="#d4ab45" />
      <path d="M18 26h28l-2.5 24a3 3 0 0 1-3 2.7H23.5a3 3 0 0 1-3-2.7z" fill="#152341" />
      <path d="M25 27v-4a7 7 0 0 1 14 0v4" fill="none" stroke="#152341" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M26 39l4.5 4.5L38.5 35" fill="none" stroke="#f5e9c6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
