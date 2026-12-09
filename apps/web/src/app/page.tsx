'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import ChatWidget from '../components/ChatWidget';
import BrandLogo from '../components/BrandLogo';
import DealCard from '../components/DealCard';

type Project = {
  id: string;
  tenantId: string;
  name: string;
  location: string;
  completionStatus: string;
  isSynthetic: boolean;
  configurations: { type: string; priceRange: string }[];
};
type Tenant = { id: string; name: string };

export default function Home() {
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tenantId, setTenantId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetch(`${api}/tenants`), fetch(`${api}/projects`)])
      .then(async ([t, p]) => {
        if (!t.ok || !p.ok) throw Error('Could not load the property catalogue.');
        const [ts, ps] = await Promise.all([t.json(), p.json()]);
        if (active) {
          setTenants(ts);
          setProjects(ps);
          setTenantId(ts[0]?.id || '');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api]);

  const visible = projects.filter(
    (p) => p.tenantId === tenantId && (filter === 'ALL' || p.completionStatus === filter),
  );
  const selected = visible.find((p) => p.id === projectId) || visible[0];
  const tenant = tenants.find((t) => t.id === tenantId);

  return (
    <div className="mento-shell min-h-screen">
      <header className="px-4 md:px-8 pt-5">
        <div className="glass-strong rounded-3xl px-4 md:px-6 py-3 flex items-center justify-between">
          <BrandLogo />
          <nav className="hidden md:flex items-center gap-1">
            <span className="nav-pill nav-pill-active">Properties</span>
            <span className="nav-pill">Chat</span>
            <span className="nav-pill nav-pill-ai">AI Assistant</span>
          </nav>
          <Link href="/admin" className="mento-btn !py-2 !px-4 text-xs">
            Admin sign in
          </Link>
        </div>
      </header>

      <main className="px-4 md:px-8 py-10 max-w-[1400px] mx-auto">
        <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-8 items-start mb-10">
          <div className="mento-rise max-w-xl">
            <p className="text-mento-blue text-sm font-semibold tracking-wide mb-3">
              Dubai property enquiries
            </p>
            <h1 className="font-display text-4xl md:text-5xl font-light text-mento-ink leading-[1.12]">
              Find a property.
              <span className="font-semibold"> Plan your next move.</span>
            </h1>
            <p className="text-mento-muted mt-5 text-base leading-relaxed">
              Explore configurations, AED pricing and payment plans, then chat with the AI
              assistant to request a viewing.
            </p>
            <div className="flex flex-wrap gap-6 mt-8 text-sm text-mento-muted">
              <span>
                <strong className="text-mento-ink text-lg font-display">{tenants.length}</strong>{' '}
                developers
              </span>
              <span>
                <strong className="text-mento-ink text-lg font-display">{projects.length}</strong>{' '}
                properties
              </span>
              <span>AED · Dubai time</span>
            </div>
          </div>

          <div className="glass rounded-3xl p-5 mento-rise mento-rise-delay-1">
            <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-amber-700/80 mb-2">
              Evaluation catalogue
            </p>
            <p className="text-sm text-mento-muted leading-relaxed">
              Synthetic properties for the UAE POC. Developer names are examples; prices and
              permit references are fictional.
            </p>
          </div>
        </div>

        <section className="glass rounded-3xl p-6 md:p-8 mento-rise mento-rise-delay-2">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-medium">Website chat</h2>
              <p className="text-sm text-mento-muted mt-1">
                Pick a developer and property, then open chat.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="text-xs text-mento-soft">
                Developer
                <select
                  className="mento-input mt-1 block min-w-[160px]"
                  value={tenantId}
                  onChange={(e) => {
                    setTenantId(e.target.value);
                    setProjectId('');
                  }}
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-mento-soft">
                Status
                <select
                  className="mento-input mt-1 block min-w-[140px]"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setProjectId('');
                  }}
                >
                  <option value="ALL">All properties</option>
                  <option value="OFF_PLAN">Off-plan</option>
                  <option value="READY">Ready</option>
                </select>
              </label>
            </div>
          </div>

          {loading && <p className="text-mento-muted">Loading properties…</p>}
          {error && (
            <p role="alert" className="text-rose-700">
              {error}
            </p>
          )}
          {!loading && !error && !visible.length && (
            <p className="text-mento-muted">No properties available. Seed the UAE catalogue to begin.</p>
          )}

          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visible.map((p) => (
              <div
                key={p.id}
                className={selected?.id === p.id ? 'ring-2 ring-mento-blue rounded-3xl' : ''}
              >
                <DealCard
                  title={p.name}
                  subtitle={p.location}
                  status={p.completionStatus === 'READY' ? 'COMPLETED' : 'RUNNING'}
                  dealValue={p.configurations?.[0]?.priceRange}
                  probability={p.completionStatus === 'READY' ? 88 : 64}
                  progress={p.completionStatus === 'READY' ? 100 : 45}
                  onOpen={() => setProjectId(p.id)}
                />
              </div>
            ))}
          </div>

          {selected && (
            <p className="mt-6 text-sm text-mento-muted">
              Chat is connected to <strong className="text-mento-ink">{selected.name}</strong>. Open
              the chat button to ask a question.
            </p>
          )}
        </section>
      </main>

      {selected && tenant && (
        <ChatWidget
          key={selected.id}
          apiBaseUrl={api}
          projectId={selected.id}
          tenantId={tenant.id}
          projectName={selected.name}
          developerName={tenant.name}
        />
      )}
    </div>
  );
}
