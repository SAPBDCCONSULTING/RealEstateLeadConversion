'use client';

type Props = {
  userName: string;
  userRole?: string;
  projectName?: string;
  developerName?: string;
  totalLeads: number;
  activeChats: number;
  bookedVisits: number;
  conversion: number;
  pipelineAed: number;
  onOpenInbox: () => void;
  onSearch?: (q: string) => void;
};

function Ring({
  value,
  label,
  size = 112,
  stroke = 10,
  color = '#2563EB',
}: {
  value: number;
  label: string;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, value)) / 100) * c;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="font-display text-xl font-semibold text-slate-900">{Math.round(value)}%</span>
        <span className="text-[10px] text-slate-500 leading-tight mt-0.5">{label}</span>
      </div>
    </div>
  );
}

export default function PropertyProgressDashboard({
  userName,
  userRole = 'Sales Agent',
  projectName = 'Skyline Projects',
  developerName = 'Dubai',
  totalLeads,
  activeChats,
  bookedVisits,
  conversion,
  pipelineAed,
  onOpenInbox,
}: Props) {
  const visitRate = totalLeads > 0 ? Math.round((bookedVisits / totalLeads) * 100) : 26;
  const qualifyRate = Math.min(96, Math.max(40, conversion * 4 || 68));
  const aiRate = Math.min(92, Math.max(55, 100 - conversion || 80));
  const responseRate = Math.min(95, Math.max(50, activeChats * 8 || 82));

  const stages = [
    { label: 'Pipeline', value: pipelineAed || 430_000_000, tone: 'from-blue-600 to-blue-400' },
    { label: 'Qualified', value: Math.round((pipelineAed || 430_000_000) * 0.65), tone: 'from-sky-500 to-sky-300' },
    { label: 'Visits', value: Math.round((pipelineAed || 430_000_000) * 0.26), tone: 'from-indigo-500 to-indigo-300' },
    { label: 'Converted', value: Math.round((pipelineAed || 430_000_000) * 0.1), tone: 'from-slate-700 to-slate-500' },
  ];

  const fmt = (n: number) =>
    n >= 1_000_000 ? `AED ${(n / 1_000_000).toFixed(0)}M` : `AED ${Math.round(n / 1000)}K`;

  const today = new Date();
  const day = today.getDate();
  const weekday = today.toLocaleDateString('en-AE', { weekday: 'long', timeZone: 'Asia/Dubai' });
  const month = today.toLocaleDateString('en-AE', { month: 'long', timeZone: 'Asia/Dubai' });

  return (
    <div className="property-dash rounded-[2rem] overflow-hidden border border-blue-100/80 shadow-glass bg-[#e8f1ff]">
      <div className="grid md:grid-cols-[0.95fr_1.15fr] min-h-[680px]">
        {/* Left: property progress hero */}
        <section className="relative min-h-[480px] md:min-h-full overflow-hidden">
          <img
            src="/skyline-bg.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/25 to-slate-900/10" />

          <div className="relative z-10 h-full flex flex-col p-5 md:p-6">
            <div className="flex items-center gap-2 text-white/95">
              <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden>
                <rect x="2" y="14" width="8" height="16" rx="2" fill="#60A5FA" />
                <rect x="12" y="6" width="8" height="24" rx="2" fill="#93C5FD" />
                <rect x="22" y="10" width="8" height="20" rx="2" fill="#BFDBFE" />
              </svg>
              <span className="text-sm font-semibold tracking-tight">Property Progress</span>
            </div>

            <div className="mt-8 space-y-3 max-w-[220px]">
              <div className="glass-strong !bg-white/90 rounded-2xl px-3.5 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                  <i className="fa fa-calendar-check" />
                </div>
                <div>
                  <p className="font-display text-lg font-semibold text-slate-900 leading-none">{qualifyRate}%</p>
                  <p className="text-[10px] text-slate-500 mt-1">Lead response · 10–24 Jun</p>
                </div>
              </div>
              <div className="glass-strong !bg-white/90 rounded-2xl px-3.5 py-3 flex items-center gap-3 ml-6">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <i className="fa fa-eye" />
                </div>
                <div>
                  <p className="font-display text-lg font-semibold text-slate-900 leading-none">{responseRate}%</p>
                  <p className="text-[10px] text-slate-500 mt-1">Site-visit readiness · 15–30 Jun</p>
                </div>
              </div>
            </div>

            <div className="mt-auto pt-10">
              <div className="w-[150px] rounded-2xl overflow-hidden border border-white/40 shadow-lg mb-3">
                <img src="/property-interior.jpg" alt="" className="h-24 w-full object-cover" />
                <div className="bg-white/95 px-2 py-2 flex items-center justify-around text-slate-600 text-xs">
                  <i className="fa fa-car" title="Parking" />
                  <i className="fa fa-bath" title="Baths" />
                  <i className="fa fa-vector-square" title="Floor plan" />
                </div>
              </div>

              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-4xl md:text-5xl font-semibold text-white leading-[1.05] tracking-tight">
                    {projectName}
                    <span className="font-light">.</span>
                  </h2>
                  <p className="text-blue-100/90 text-sm mt-2">{developerName} · UAE</p>
                </div>
                <div className="shrink-0 w-[88px] h-[88px] rounded-full bg-white/15 backdrop-blur-md border border-white/30 flex flex-col items-center justify-center text-white text-center">
                  <span className="font-display text-3xl font-semibold leading-none">{day}</span>
                  <span className="text-[10px] mt-1 opacity-90">
                    {weekday},
                    <br />
                    {month}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: widgets */}
        <section className="p-4 md:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold">
                {userName.charAt(0)}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{userName}</p>
                <p className="text-xs text-slate-500">{userRole}</p>
              </div>
            </div>
            <label className="relative flex-1 max-w-[240px]">
              <i className="fa fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
              <input
                className="w-full rounded-full bg-white/80 border border-white/80 pl-9 pr-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/20"
                placeholder="Search properties…"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 flex-1">
            {/* Buyer interest */}
            <div className="glass-strong !bg-white/80 rounded-3xl p-5 flex flex-col">
              <p className="text-sm font-medium text-slate-700 mb-4">
                How is your buyer interest trending?
              </p>
              <div className="flex gap-2 mb-5">
                {[
                  'fa-face-frown',
                  'fa-face-meh',
                  'fa-face-smile',
                  'fa-thumbs-up',
                  'fa-star',
                ].map((icon, i) => (
                  <button
                    key={icon}
                    className={`w-9 h-9 rounded-full text-xs flex items-center justify-center border transition ${
                      i === 3
                        ? 'bg-blue-600 border-blue-600 text-white scale-105'
                        : 'bg-slate-100/80 border-transparent text-slate-500'
                    }`}
                    aria-label={`Interest level ${i + 1}`}
                  >
                    <i className={`fa ${icon}`} />
                  </button>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-between gap-3">
                <Ring value={visitRate} label="Visit booked" color="#2563EB" size={108} />
                <button
                  onClick={onOpenInbox}
                  className="w-14 h-14 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-lg"
                  title="Open inbox"
                >
                  <i className="fa fa-lock-open" />
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-3">Smart handoff · human takeover ready</p>
            </div>

            {/* AI efficiency */}
            <div className="glass-strong !bg-white/80 rounded-3xl p-5 flex flex-col">
              <div className="flex justify-center py-2">
                <Ring value={aiRate} label="AI handled / this month" color="#1d4ed8" size={140} stroke={12} />
              </div>
              <div className="flex justify-center mt-1">
                <span className="text-[10px] font-semibold tracking-wide uppercase text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                  AI Analyzed
                </span>
              </div>
              <div className="mt-auto flex gap-2 pt-4">
                <button className="flex-1 rounded-2xl bg-blue-600 text-white text-xs font-semibold py-2.5">
                  AI Max
                </button>
                <button className="flex-1 rounded-2xl bg-slate-900 text-white text-xs font-semibold py-2.5">
                  Eco Mode
                </button>
              </div>
            </div>

            {/* Sales pipeline */}
            <div className="glass-strong !bg-white/80 rounded-3xl p-5">
              <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-slate-500 mb-4">
                Sales pipeline
              </p>
              <div className="space-y-2.5">
                {stages.map((s, i) => (
                  <div key={s.label} className="flex items-center gap-3">
                    <div
                      className={`h-10 rounded-full bg-gradient-to-r ${s.tone} shadow-sm flex items-center px-4 text-white text-xs font-semibold`}
                      style={{ width: `${92 - i * 14}%` }}
                    >
                      {fmt(s.value)}
                    </div>
                    <span className="text-[11px] text-slate-500 shrink-0">{s.label}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-4">
                {totalLeads} leads · {bookedVisits} visits · {conversion}% conversion
              </p>
            </div>

            {/* AI assistant */}
            <div className="glass-strong !bg-white/80 rounded-3xl p-5 flex flex-col">
              <p className="font-display text-xl font-medium text-slate-900 leading-snug">
                Ready to analyze Dubai market trends or evaluate a new property?
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                {['Off-Plan', 'Ready', 'High ROI'].map((tag) => (
                  <span
                    key={tag}
                    className="text-xs font-medium px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/80"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <div className="mt-auto pt-6 flex justify-center">
                <button
                  onClick={onOpenInbox}
                  className="w-14 h-14 rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/30 flex items-center justify-center text-lg"
                  title="Ask AI assistant"
                >
                  <i className="fa fa-microphone" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
