export default function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`logo${light ? ' logo-light' : ''}`}>
      <svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true">
        <rect width="34" height="20" rx="10" fill={light ? '#FBFCFC' : '#0B7A75'} />
        <circle cx="24" cy="10" r="7" fill="#F2B632" />
      </svg>
      <span className="logo-word">Flagless</span>
    </span>
  );
}
