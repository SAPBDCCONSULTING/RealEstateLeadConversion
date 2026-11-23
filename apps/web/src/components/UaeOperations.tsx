 'use client';
import { useEffect, useState } from 'react';
export default function UaeOperations({ api, tenantId }: {api: string; tenantId?: string}) {
  const [leads,setLeads] = useState<any[]>([]), [board,setBoard] = useState<any[]>([]), [quality,setQuality] = useState<any[]>([]);
  const [selected,setSelected] = useState(''), [timeline,setTimeline] = useState<any[]>([]), [preference,setPreference] = useState('');
  const [error,setError] = useState(''), [mortgage,setMortgage] = useState<any>(null);
  const [income,setIncome] = useState(''), [value,setValue] = useState(''), [deposit,setDeposit] = useState(''), [consent,setConsent] = useState(false);
  async function request(path: string, body?: any) {
    const res = await fetch(`${api}/uae/${path}`, {method: body ? 'POST' : 'GET', headers: {'Content-Type':'application/json', Authorization: `Bearer ${localStorage.getItem('lca_access_token') || ''}`}, ...(body ? {body: JSON.stringify(body)} : {})});
    const data = await res.json(); if(!res.ok) throw Error(data.message || 'Request failed'); return data;
  }
  useEffect(() => { let alive=true; setError('');setSelected('');setTimeline([]);setMortgage(null);
    const query = new URLSearchParams(); if(tenantId)query.set('tenantId',tenantId);
    Promise.all([request(`leads?${query}${preference ? `&preference=${preference}` : ''}`),request(`leaderboard?${query}`),request(`quality?${query}`)]).then(([l,b,q]) => {if(alive){setLeads(l);setBoard(b);setQuality(q);}}).catch(e => {if(alive)setError(e.message);});
    return () => {alive=false;};
  },[api,tenantId,preference]);
  useEffect(() => {let alive=true;setTimeline([]);setMortgage(null);setConsent(false); if(selected)request(`leads/${encodeURIComponent(selected)}/timeline`).then(t => {if(alive)setTimeline(t);}).catch(e => {if(alive)setError(e.message);});return()=>{alive=false;};},[selected,api]);
  return <section className="bg-white rounded-xl border p-6 space-y-5">
    <h2 className="font-semibold text-xl">Buyer journeys & team performance</h2>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="flex flex-wrap gap-4"><label>Buyer preference<select className="block border p-2 rounded" value={preference} onChange={e=>setPreference(e.target.value)}><option value="">All</option><option value="OFF_PLAN">Off-plan</option><option value="READY">Ready</option><option value="EITHER">Either</option></select></label>
    <label>Lead timeline<select className="block border p-2 rounded max-w-full" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a lead</option>{leads.map(l=><option key={l.id} value={l.id}>{l.contact?.name} · {l.project?.name}{l.goldenVisaInterest !== 'NOT_INDICATED' ? ' · Visa interest' : ''}</option>)}</select></label></div>
    <p className="text-sm text-gray-500">Visa interest flags identify AED 2M+ budgets for advisor review. They do not establish eligibility.</p>
    {!!selected && <ol className="max-h-64 overflow-auto space-y-3">{timeline.map((e,i)=><li key={i} className="border-l-2 border-emerald-300 pl-3"><time className="text-sm text-gray-500">{new Date(e.at).toLocaleString('en-AE',{timeZone:'Asia/Dubai'})} Dubai</time><p className="font-medium">{e.type}</p><p className="text-sm break-words">{e.text}</p></li>)}</ol>}
    <h3 className="font-semibold">Agent leaderboard</h3><p className="text-sm text-gray-500">All time. Ranked by conversions, confirmed visits, then first human response. Response time follows the current lead assignee; AI replies are excluded.</p>
    <div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Agent</th><th>Confirmed</th><th>Completed</th><th>Conversions</th><th>Human response</th></tr></thead><tbody>{board.map(r=><tr key={r.id} className="border-t"><td className="py-3">{r.name}</td><td>{r.confirmedVisits}</td><td>{r.completedVisits}</td><td>{r.conversions}</td><td>{r.averageFirstHumanResponseSeconds === null ? 'No samples' : `${r.averageFirstHumanResponseSeconds}s (${r.responseSamples})`}</td></tr>)}</tbody></table></div>
    <details><summary className="cursor-pointer font-semibold">AI replies requiring review ({quality.length})</summary><ul className="space-y-3 mt-3">{quality.map(m=><li key={m.id} className="border rounded p-3"><strong>{m.metadata?.qualityFlag}</strong> · {m.conversation?.lead?.contact?.name}<p>{m.content}</p></li>)}</ul></details>
    {!!selected && <details><summary className="cursor-pointer font-semibold">Indicative mortgage request</summary><form className="space-y-3 mt-3" onSubmit={async e=>{e.preventDefault();setError('');try{setMortgage(await request(`leads/${selected}/mortgage`,{monthlyIncome:Number(income),propertyValue:Number(value),downPayment:Number(deposit),consent}));}catch(e:any){setError(e.message);}}}>
    <p className="text-sm">POC simulator. No lender is contacted; this is not a pre-approval.</p>
    <div className="flex flex-wrap gap-3">{[['Monthly income (AED)',income,setIncome],['Property value (AED)',value,setValue],['Down payment (AED)',deposit,setDeposit]].map(([label,current,set]:any)=><label key={label}>{label}<input type="number" required min="0" className="block border rounded p-2" value={current} onChange={e=>set(e.target.value)} /></label>)}</div>
    <label className="block"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} /> Buyer consents to this indicative check.</label><button className="bg-emerald-700 text-white px-4 py-2 rounded" disabled={!consent}>Calculate indicative loan</button>
    {mortgage && <p role="status">{mortgage.currency} {mortgage.indicativeLoanAmount.toLocaleString()} · {mortgage.note}</p>}</form></details>}
  </section>;
}
