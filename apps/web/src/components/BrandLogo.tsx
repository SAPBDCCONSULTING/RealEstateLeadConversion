export default function BrandLogo({
  className = '',
  light = false,
}: {
  className?: string;
  light?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden>
        <rect x="2" y="14" width="8" height="16" rx="2" fill="#2563EB" />
        <rect x="12" y="6" width="8" height="24" rx="2" fill="#3B82F6" />
        <rect x="22" y="10" width="8" height="20" rx="2" fill="#93C5FD" />
      </svg>
      <div className="leading-tight">
        <span
          className={`font-display text-lg font-semibold tracking-tight ${
            light ? 'text-white' : 'text-slate-900'
          }`}
        >
          LeadAgent
        </span>
        <span
          className={`block text-[10px] font-medium tracking-wide ${
            light ? 'text-blue-100' : 'text-slate-500'
          }`}
        >
          UAE Real Estate
        </span>
      </div>
    </div>
  );
}
