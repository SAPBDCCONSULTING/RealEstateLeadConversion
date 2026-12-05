'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import ChatWidget from '../components/ChatWidget';

type Project = { id: string; tenantId: string; name: string; location: string; completionStatus: string; isSynthetic: boolean; configurations: {type: string; priceRange: string}[] };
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
  useEffect(() => { let active = true;
    Promise.all([fetch(`${api}/tenants`), fetch(`${api}/projects`)]).then(async ([t,p]) => {
      if (!t.ok || !p.ok) throw Error('Could not load the property catalogue.');
      const [ts, ps] = await Promise.all([t.json(), p.json()]);
      if (active) { setTenants(ts); setProjects(ps); setTenantId(ts[0]?.id || ''); }
    }).catch(e => { if(active) setError(e.message); }).finally(() => { if(active) setLoading(false); });
    return () => { active = false; };
  }, [api]);
  const visible = projects.filter(p => p.tenantId === tenantId && (filter === 'ALL' || p.completionStatus === filter));
  const selected = visible.find(p => p.id === projectId) || visible[0];
  const tenant = tenants.find(t => t.id === tenantId);
  return <div className="min-h-screen bg-gray-50 text-gray-900">
    <header className="bg-white border-b"><div className="max-w-6xl mx-auto px-6 py-5 flex justify-between items-center"><strong className="text-xl text-emerald-700">LeadAgent UAE</strong><Link href="/admin" className="font-semibold text-emerald-700">Admin Sign In</Link></div></header>
    <main className="max-w-6xl mx-auto px-6 py-10">
      <p className="text-emerald-700 font-semibold">Dubai property enquiries</p>
      <h1 className="text-4xl font-bold mt-3">Find a property. Plan your next move.</h1>
      <p className="text-gray-600 mt-4 max-w-2xl">Explore configurations, AED pricing and payment plans, share your requirements, and request a viewing with a property consultant.</p>
      <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4 my-6">Synthetic property catalogue for evaluation. Developer names are used as examples; properties, prices and permit references are fictional.</p>
      <div className="flex gap-8 py-4 text-gray-600"><span><strong>{tenants.length}</strong> developers</span><span><strong>{projects.length}</strong> properties</span><span>AED pricing · Dubai time</span></div>
      <section className="bg-white border rounded-2xl p-6 mt-6"><h2 className="text-2xl font-semibold">Website Chat</h2>
        <div className="flex flex-wrap gap-4 my-6">
          <label>Developer<select className="block border rounded p-3 mt-1" value={tenantId} onChange={e => {setTenantId(e.target.value); setProjectId('');}}>{tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label>Property status<select className="block border rounded p-3 mt-1" value={filter} onChange={e => {setFilter(e.target.value);setProjectId('');}}><option value="ALL">All properties</option><option value="OFF_PLAN">Off-plan</option><option value="READY">Ready</option></select></label>
        </div>
        {loading && <p>Loading properties…</p>}{error && <p role="alert" className="text-red-700">{error}</p>}
        {!loading && !error && !visible.length && <p>No properties available. Seed the UAE catalogue to begin.</p>}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">{visible.map(p => <button key={p.id} onClick={() => setProjectId(p.id)} className={`text-left p-5 border-2 rounded-xl ${selected?.id === p.id ? 'border-emerald-600 bg-emerald-50' : 'border-gray-200'}`}>
          <span className="text-sm text-emerald-700">{p.completionStatus === 'READY' ? 'Ready' : 'Off-plan'}</span><h3 className="font-semibold text-lg mt-2">{p.name}</h3><p className="text-gray-500 my-2">{p.location}</p><p className="text-sm">{p.configurations?.[0]?.priceRange || 'Pricing on request'}</p>
        </button>)}</div>
        {selected && <p className="mt-6 text-gray-600">Chat is connected to <strong>{selected.name}</strong>. Open the chat button to ask a question.</p>}
      </section>
    </main>
    {selected && tenant && <ChatWidget key={selected.id} apiBaseUrl={api} projectId={selected.id} tenantId={tenant.id} projectName={selected.name} developerName={tenant.name} />}
  </div>;
}
