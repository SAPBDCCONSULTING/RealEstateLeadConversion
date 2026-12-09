'use client';

type DealTone = 'running' | 'contracted' | 'completed';

const toneMeta: Record<
  DealTone,
  { label: string; className: string; progressClass: string; icon: string }
> = {
  running: {
    label: 'Running',
    className: 'status-running',
    progressClass: 'deal-progress-running',
    icon: 'fa-arrows-rotate',
  },
  contracted: {
    label: 'Contracted',
    className: 'status-contracted',
    progressClass: 'deal-progress-contracted',
    icon: 'fa-clipboard-list',
  },
  completed: {
    label: 'Completed',
    className: 'status-completed',
    progressClass: 'deal-progress-completed',
    icon: 'fa-check',
  },
};

export function statusToTone(status?: string): DealTone {
  const s = (status || '').toUpperCase();
  if (s.includes('CONVERT') || s.includes('COMPLET') || s.includes('CLOSED')) return 'completed';
  if (s.includes('VISIT') || s.includes('QUALIF') || s.includes('CONTRACT')) return 'contracted';
  return 'running';
}

export function formatDealValue(raw?: string | number | null): string {
  if (raw == null || raw === '') return 'AED —';
  if (typeof raw === 'number') {
    if (raw >= 1_000_000) return `AED ${(raw / 1_000_000).toFixed(1)}M`;
    if (raw >= 1_000) return `AED ${(raw / 1_000).toFixed(0)}K`;
    return `AED ${raw.toLocaleString()}`;
  }
  const text = String(raw);
  if (/AED|\$|M|K/i.test(text)) return text.replace(/^\$/, 'AED ');
  const n = Number(String(raw).replace(/[^\d.]/g, ''));
  if (!Number.isNaN(n) && n > 0) return formatDealValue(n);
  return text;
}

export default function DealCard({
  title,
  subtitle,
  status,
  dealValue,
  probability,
  progress,
  onOpen,
}: {
  title: string;
  subtitle?: string;
  status?: string;
  dealValue?: string | number | null;
  probability: number;
  progress: number;
  onOpen?: () => void;
}) {
  const tone = statusToTone(status);
  const meta = toneMeta[tone];
  const pct = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <button
      type="button"
      onClick={onOpen}
      className="glass text-left rounded-3xl p-5 w-full transition hover:-translate-y-0.5 hover:shadow-glass"
    >
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-mento-soft uppercase">
            Property
          </p>
          <h3 className="font-display text-lg font-semibold text-mento-ink mt-1 leading-tight">
            {title}
          </h3>
          {subtitle && <p className="text-xs text-mento-muted mt-1">{subtitle}</p>}
        </div>
        <span className={meta.className}>
          <i className={`fa ${meta.icon} text-[10px]`} />
          {meta.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-5">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-mento-soft uppercase">
            Deal value
          </p>
          <p className="font-display text-2xl font-semibold text-mento-ink mt-1">
            {formatDealValue(dealValue)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-mento-soft uppercase">
            Probability
          </p>
          <p className="font-display text-2xl font-semibold text-mento-ink mt-1">
            <span className="text-emerald-600 text-base mr-1">↑</span>
            {Math.round(probability)}%
          </p>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] font-semibold tracking-[0.14em] text-mento-soft uppercase">
            Payment progress
          </p>
          <span className="text-xs font-semibold text-mento-ink">{pct}%</span>
        </div>
        <div className={`deal-progress ${meta.progressClass}`}>
          <span style={{ width: `${pct}%` }} />
        </div>
      </div>
    </button>
  );
}
