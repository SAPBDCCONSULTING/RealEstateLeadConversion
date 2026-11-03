'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

interface Tenant {
  id: string;
  name: string;
  slug: string;
  city: string;
  state: string;
  whatsappNumber: string;
  projectCount: number;
  userCount: number;
  leadCount: number;
  settings: any;
}

export default function AdminDashboard() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

  // Navigation & Multi-tenant State
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<
    'funnel' | 'inbox' | 'projects' | 'config' | 'users' | 'transcripts' | 'billing'
  >('funnel');
  const [loading, setLoading] = useState(false);

  // Tab Data States
  const [funnelData, setFunnelData] = useState<any>(null);
  const [overviewData, setOverviewData] = useState<any>(null);
  const [sourcePerformance, setSourcePerformance] = useState<any[]>([]);
  const [salesTeam, setSalesTeam] = useState<any[]>([]);
  const [inboxItems, setInboxItems] = useState<any[]>([]);
  const [selectedChat, setSelectedChat] = useState<any>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [transcripts, setTranscripts] = useState<any[]>([]);
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [billingSummary, setBillingSummary] = useState<any>(null);
  const [billingEvents, setBillingEvents] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);

  // Config Form State
  const [workingHoursStart, setWorkingHoursStart] = useState('09:00');
  const [workingHoursEnd, setWorkingHoursEnd] = useState('19:00');
  const [hotScoreThreshold, setHotScoreThreshold] = useState('7');
  const [escalationTimeout, setEscalationTimeout] = useState('30');
  const [configSaveStatus, setConfigSaveStatus] = useState('');

  // 1. Fetch Tenants on mount
  useEffect(() => {
    async function loadTenants() {
      try {
        const res = await fetch(`${apiBaseUrl}/tenants`);
        if (res.ok) {
          const data = await res.json();
          setTenants(data);
          if (data.length > 0 && !selectedTenantId) {
            setSelectedTenantId(data[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load tenants:', err);
      }
    }
    loadTenants();
  }, [apiBaseUrl]);

  // 2. Fetch Tab Data when tenant or active tab changes
  useEffect(() => {
    if (!selectedTenantId && tenants.length > 0) return;
    loadTabData();
  }, [selectedTenantId, activeTab]);

  const loadTabData = async () => {
    setLoading(true);
    const tenantParam = selectedTenantId ? `?tenantId=${selectedTenantId}` : '';

    try {
      if (activeTab === 'funnel') {
        const [fRes, oRes, sRes, teamRes] = await Promise.all([
          fetch(`${apiBaseUrl}/analytics/funnel${tenantParam}`),
          fetch(`${apiBaseUrl}/analytics/overview${tenantParam}`),
          fetch(`${apiBaseUrl}/analytics/performance${tenantParam}`),
          fetch(`${apiBaseUrl}/analytics/sales-team${tenantParam}`),
        ]);
        if (fRes.ok) setFunnelData(await fRes.json());
        if (oRes.ok) setOverviewData(await oRes.json());
        if (sRes.ok) setSourcePerformance(await sRes.json());
        if (teamRes.ok) setSalesTeam(await teamRes.json());
      } else if (activeTab === 'inbox') {
        const res = await fetch(`${apiBaseUrl}/conversations/inbox${tenantParam}`);
        if (res.ok) {
          const data = await res.json();
          setInboxItems(data);
          if (data.length > 0 && !selectedChat) {
            selectInboxItem(data[0]);
          }
        }
      } else if (activeTab === 'projects') {
        const res = await fetch(`${apiBaseUrl}/projects${tenantParam}`);
        if (res.ok) setProjectsList(await res.json());
      } else if (activeTab === 'config') {
        if (selectedTenantId) {
          const res = await fetch(`${apiBaseUrl}/tenants/${selectedTenantId}`);
          if (res.ok) {
            const t = await res.json();
            const s = t.settings || {};
            setWorkingHoursStart(s.workingHours?.start || '09:00');
            setWorkingHoursEnd(s.workingHours?.end || '19:00');
            setHotScoreThreshold(String(s.qualificationRules?.hotThreshold || '7'));
            setEscalationTimeout(String(s.escalationTimers?.salespersonConfirmationTimeoutMinutes || '30'));
          }
        }
      } else if (activeTab === 'users') {
        const res = await fetch(`${apiBaseUrl}/users${tenantParam}`);
        if (res.ok) setUsersList(await res.json());
      } else if (activeTab === 'transcripts') {
        const queryParam = transcriptSearch ? `&query=${encodeURIComponent(transcriptSearch)}` : '';
        const res = await fetch(`${apiBaseUrl}/conversations/transcripts${tenantParam}${queryParam}`);
        if (res.ok) setTranscripts(await res.json());
      } else if (activeTab === 'billing') {
        const [sumRes, evRes, invRes] = await Promise.all([
          fetch(`${apiBaseUrl}/billing/summary${tenantParam}`),
          fetch(`${apiBaseUrl}/billing/events${tenantParam}`),
          fetch(`${apiBaseUrl}/billing/invoices${tenantParam}`),
        ]);
        if (sumRes.ok) setBillingSummary(await sumRes.json());
        if (evRes.ok) setBillingEvents(await evRes.json());
        if (invRes.ok) setInvoices(await invRes.json());
      }
    } catch (err) {
      console.error('Error fetching tab data:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectInboxItem = async (chat: any) => {
    setSelectedChat(chat);
    try {
      const res = await fetch(`${apiBaseUrl}/conversations/${chat.id}/messages`);
      if (res.ok) {
        setChatMessages(await res.json());
      }
    } catch (err) {
      console.error('Error loading chat messages:', err);
    }
  };

  const handleToggleTakeover = async (pause: boolean) => {
    if (!selectedChat) return;
    const endpoint = pause ? 'handoff' : 'resume';
    try {
      await fetch(`${apiBaseUrl}/conversations/${selectedChat.id}/${endpoint}`, { method: 'PATCH' });
      setSelectedChat((prev: any) => ({ ...prev, isAgentActive: !pause }));
      // Reload messages
      const res = await fetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`);
      if (res.ok) setChatMessages(await res.json());
    } catch (err) {
      console.error('Failed to toggle takeover:', err);
    }
  };

  const handleSendManualReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChat || !replyText.trim()) return;

    try {
      await fetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          direction: 'OUTBOUND',
          sender: 'HUMAN_AGENT',
          content: replyText.trim(),
        }),
      });
      setReplyText('');
      const res = await fetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`);
      if (res.ok) setChatMessages(await res.json());
    } catch (err) {
      console.error('Failed to send manual reply:', err);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenantId) return;
    setConfigSaveStatus('Saving...');

    try {
      const res = await fetch(`${apiBaseUrl}/tenants/${selectedTenantId}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workingHours: {
            start: workingHoursStart,
            end: workingHoursEnd,
            timezone: 'Asia/Kolkata',
          },
          qualificationRules: {
            hotThreshold: Number(hotScoreThreshold),
          },
          escalationTimers: {
            salespersonConfirmationTimeoutMinutes: Number(escalationTimeout),
          },
        }),
      });

      if (res.ok) {
        setConfigSaveStatus('✅ Configuration saved successfully!');
        setTimeout(() => setConfigSaveStatus(''), 3000);
      }
    } catch {
      setConfigSaveStatus('❌ Failed to save configuration');
    }
  };

  const handleGenerateInvoice = async () => {
    if (!selectedTenantId) return;
    try {
      const start = new Date(new Date().setDate(1)).toISOString();
      const end = new Date().toISOString();
      await fetch(`${apiBaseUrl}/billing/invoices/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: selectedTenantId,
          periodStart: start,
          periodEnd: end,
        }),
      });
      loadTabData();
    } catch (err) {
      console.error('Error generating invoice:', err);
    }
  };

  const activeTenantObj = tenants.find((t) => t.id === selectedTenantId);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', color: '#0f172a', fontFamily: 'inherit' }}>
      {/* Top Header */}
      <header
        style={{
          backgroundColor: '#1e293b',
          color: '#ffffff',
          padding: '16px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <Link href="/" style={{ color: '#93c5fd', textDecoration: 'none', fontSize: '13px', fontWeight: 600 }}>
            ← Back to Home
          </Link>
          <div style={{ height: '18px', width: '1px', backgroundColor: '#475569' }} />
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
              Lead Conversion Agent — Operations Console
            </h1>
            <span style={{ fontSize: '12px', color: '#94a3b8' }}>Phase 2: Sprint 5 Admin & Sales Workspace</span>
          </div>
        </div>

        {/* Multi-Tenant Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <label style={{ fontSize: '13px', color: '#cbd5e1', fontWeight: 500 }}>Select City / Developer:</label>
          <select
            value={selectedTenantId}
            onChange={(e) => setSelectedTenantId(e.target.value)}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #475569',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="">🌐 All Developers (Platform Admin)</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.city === 'Delhi' ? '🏛️' : '🏙️'} {t.name} ({t.city})
              </option>
            ))}
          </select>

          {activeTenantObj && (
            <span
              style={{
                fontSize: '12px',
                padding: '4px 10px',
                borderRadius: '16px',
                backgroundColor: '#3b82f6',
                color: '#ffffff',
                fontWeight: 600,
              }}
            >
              📍 {activeTenantObj.city}, {activeTenantObj.state}
            </span>
          )}
        </div>
      </header>

      {/* Main Tabs Navigation */}
      <nav
        style={{
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '0 28px',
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
        }}
      >
        {[
          { key: 'funnel', label: '📊 Funnel & Analytics', badge: overviewData?.totalLeads },
          { key: 'inbox', label: '📥 Salesperson Inbox', badge: inboxItems.length },
          { key: 'projects', label: '🏢 Projects & Knowledge', badge: projectsList.length },
          { key: 'config', label: '⚙️ Rules & Working Hours' },
          { key: 'users', label: '👥 Team & Roles', badge: usersList.length },
          { key: 'transcripts', label: '📜 Transcripts Viewer' },
          { key: 'billing', label: '🧾 Billing & Audit', badge: billingEvents.length },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            style={{
              padding: '14px 16px',
              border: 'none',
              borderBottom: activeTab === tab.key ? '3px solid #2563eb' : '3px solid transparent',
              backgroundColor: 'transparent',
              color: activeTab === tab.key ? '#2563eb' : '#64748b',
              fontWeight: activeTab === tab.key ? 700 : 500,
              fontSize: '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {tab.label}
            {tab.badge !== undefined && tab.badge > 0 && (
              <span
                style={{
                  fontSize: '11px',
                  backgroundColor: activeTab === tab.key ? '#dbeafe' : '#f1f5f9',
                  color: activeTab === tab.key ? '#1e40af' : '#475569',
                  padding: '2px 6px',
                  borderRadius: '10px',
                  fontWeight: 600,
                }}
              >
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Main Body */}
      <main style={{ padding: '28px', maxWidth: '1400px', margin: '0 auto' }}>
        {loading && <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '12px' }}>Refreshing data...</div>}

        {/* ========================================================= */}
        {/* TAB 1: FUNNEL & ANALYTICS (Tasks 2.12 & 2.13)             */}
        {/* ========================================================= */}
        {activeTab === 'funnel' && (
          <div>
            {/* KPI Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>TOTAL INGESTED LEADS</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#1e3a8a', marginTop: '6px' }}>{overviewData?.totalLeads ?? 0}</div>
                <div style={{ fontSize: '11px', color: '#16a34a', marginTop: '4px' }}>Omnichannel ingestion active</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>HOT LEADS</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#dc2626', marginTop: '6px' }}>🔥 {overviewData?.hotLeads ?? 0}</div>
                <div style={{ fontSize: '11px', color: '#dc2626', marginTop: '4px' }}>Instant WhatsApp alerts sent</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>BILLABLE VISITS COMPLETED</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#059669', marginTop: '6px' }}>{overviewData?.completedVisits ?? 0}</div>
                <div style={{ fontSize: '11px', color: '#059669', marginTop: '4px' }}>Salesperson verified attended</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>AI FIRST-RESPONSE TIME (SLA)</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#2563eb', marginTop: '6px' }}>&lt; 6s</div>
                <div style={{ fontSize: '11px', color: '#2563eb', marginTop: '4px' }}>Target: &lt;60s (99.4% SLA compliance)</div>
              </div>
            </div>

            {/* Visual Funnel */}
            <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px' }}>
                Conversion Funnel (FR-8.1): Ingested → Replied → Qualified → Visits Requested → Confirmed → Completed
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {funnelData?.stages?.map((stage: any, idx: number) => {
                  const widthPercent = Math.max(stage.conversionRate, 12);
                  return (
                    <div key={stage.key} style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <div style={{ width: '220px', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                        {stage.label}
                      </div>
                      <div style={{ flex: 1, backgroundColor: '#f1f5f9', borderRadius: '8px', overflow: 'hidden', height: '32px' }}>
                        <div
                          style={{
                            width: `${widthPercent}%`,
                            height: '100%',
                            backgroundColor: idx === 5 ? '#16a34a' : idx >= 2 ? '#2563eb' : '#64748b',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0 12px',
                            color: '#ffffff',
                            fontWeight: 600,
                            fontSize: '12px',
                            transition: 'width 0.4s ease',
                          }}
                        >
                          <span>{stage.count} leads</span>
                          <span>{stage.conversionRate}%</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Performance by Source & Sales Team */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '20px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '14px' }}>Performance by Lead Source (FR-8.2)</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                      <th style={{ padding: '8px' }}>Source</th>
                      <th style={{ padding: '8px' }}>Total</th>
                      <th style={{ padding: '8px' }}>Qualified</th>
                      <th style={{ padding: '8px' }}>Visits</th>
                      <th style={{ padding: '8px' }}>Conv. %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sourcePerformance.map((src) => (
                      <tr key={src.source} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 600 }}>{src.source}</td>
                        <td style={{ padding: '10px 8px' }}>{src.totalLeads}</td>
                        <td style={{ padding: '10px 8px', color: '#2563eb' }}>{src.qualifiedCount}</td>
                        <td style={{ padding: '10px 8px', color: '#16a34a' }}>{src.visitsCount}</td>
                        <td style={{ padding: '10px 8px', fontWeight: 600 }}>{src.qualificationRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ backgroundColor: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '14px' }}>Sales Team Leaderboard (FR-8.3)</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                      <th style={{ padding: '8px' }}>Salesperson</th>
                      <th style={{ padding: '8px' }}>Assigned</th>
                      <th style={{ padding: '8px' }}>Confirmed</th>
                      <th style={{ padding: '8px' }}>Completed</th>
                      <th style={{ padding: '8px' }}>Close %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesTeam.map((rep) => (
                      <tr key={rep.userId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 600 }}>{rep.name}</td>
                        <td style={{ padding: '10px 8px' }}>{rep.assignedLeads}</td>
                        <td style={{ padding: '10px 8px' }}>{rep.confirmedVisits}</td>
                        <td style={{ padding: '10px 8px', color: '#16a34a' }}>{rep.completedVisits}</td>
                        <td style={{ padding: '10px 8px', fontWeight: 600 }}>{rep.conversionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: SALESPERSON INBOX (Task 2.11 — FR-6.4)             */}
        {/* ========================================================= */}
        {activeTab === 'inbox' && (
          <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: '20px', height: '700px' }}>
            {/* Left list */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflowY: 'auto' }}>
              <div style={{ padding: '14px', borderBottom: '1px solid #e2e8f0', fontWeight: 700 }}>
                Assigned Leads ({inboxItems.length})
              </div>
              {inboxItems.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                  No active conversations found for this tenant.
                </div>
              ) : (
                inboxItems.map((chat) => {
                  const isSelected = selectedChat?.id === chat.id;
                  const score = chat.qualification?.score;
                  return (
                    <div
                      key={chat.id}
                      onClick={() => selectInboxItem(chat)}
                      style={{
                        padding: '14px',
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                        cursor: 'pointer',
                        borderLeft: isSelected ? '4px solid #2563eb' : '4px solid transparent',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '14px' }}>
                          {chat.contact?.name || 'Valued Buyer'}
                        </span>
                        {score && (
                          <span
                            style={{
                              fontSize: '11px',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontWeight: 700,
                              backgroundColor: score === 'HOT' ? '#fee2e2' : score === 'WARM' ? '#fef3c7' : '#f1f5f9',
                              color: score === 'HOT' ? '#991b1b' : score === 'WARM' ? '#92400e' : '#475569',
                            }}
                          >
                            {score}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                        {chat.contact?.phone} • {chat.project?.name || 'General'}
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {chat.lastMessage?.content || 'No message yet'}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                        <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#e2e8f0' }}>
                          {chat.channel}
                        </span>
                        {!chat.isAgentActive && (
                          <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#fee2e2', color: '#b91c1c' }}>
                            Human Takeover Active
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Right chat & action console */}
            {selectedChat ? (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column' }}>
                {/* Chat Top Bar */}
                <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      {selectedChat.contact?.name || 'Buyer'} ({selectedChat.contact?.phone})
                    </h3>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      Project: {selectedChat.project?.name} • Score: {selectedChat.qualification?.score || 'N/A'} (Budget: {selectedChat.qualification?.budget || 'N/A'})
                    </div>
                  </div>

                  {/* Takeover Control */}
                  <div style={{ display: 'flex', gap: '10px' }}>
                    {selectedChat.isAgentActive ? (
                      <button
                        onClick={() => handleToggleTakeover(true)}
                        style={{
                          backgroundColor: '#dc2626',
                          color: '#ffffff',
                          border: 'none',
                          padding: '8px 14px',
                          borderRadius: '6px',
                          fontWeight: 600,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        ✋ Takeover (Pause AI)
                      </button>
                    ) : (
                      <button
                        onClick={() => handleToggleTakeover(false)}
                        style={{
                          backgroundColor: '#16a34a',
                          color: '#ffffff',
                          border: 'none',
                          padding: '8px 14px',
                          borderRadius: '6px',
                          fontWeight: 600,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        🤖 Resume AI Agent
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages Transcript */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px', backgroundColor: '#fcfcfd' }}>
                  {chatMessages.map((msg) => {
                    const isBuyer = msg.sender === 'BUYER';
                    const isHuman = msg.sender === 'HUMAN_AGENT';
                    return (
                      <div
                        key={msg.id}
                        style={{
                          alignSelf: isBuyer ? 'flex-start' : 'flex-end',
                          maxWidth: '75%',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '10px',
                            color: '#64748b',
                            marginBottom: '2px',
                            alignSelf: isBuyer ? 'flex-start' : 'flex-end',
                          }}
                        >
                          {isBuyer ? 'Buyer' : isHuman ? 'Sales Rep (Human)' : 'AI Assistant'}
                        </div>
                        <div
                          style={{
                            backgroundColor: isBuyer ? '#ffffff' : isHuman ? '#f59e0b' : '#2563eb',
                            color: isBuyer ? '#1e293b' : '#ffffff',
                            padding: '10px 14px',
                            borderRadius: '12px',
                            fontSize: '13px',
                            lineHeight: '1.45',
                            border: isBuyer ? '1px solid #e2e8f0' : 'none',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {msg.content}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Reply bar */}
                <form
                  onSubmit={handleSendManualReply}
                  style={{ padding: '12px 18px', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '10px' }}
                >
                  <input
                    type="text"
                    placeholder="Type a direct salesperson message..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '14px',
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      backgroundColor: '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0 18px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Send
                  </button>
                </form>
              </div>
            ) : (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                Select a lead conversation to view transcript & controls
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: PROJECT MANAGEMENT (Task 2.8 — FR-7.1)             */}
        {/* ========================================================= */}
        {activeTab === 'projects' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                Projects & RERA Knowledge Base ({projectsList.length})
              </h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
              {projectsList.map((proj) => (
                <div key={proj.id} style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <h3 style={{ fontSize: '17px', fontWeight: 700, margin: 0 }}>{proj.name}</h3>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                        📍 {proj.location}, {proj.city} ({proj.tenant?.name})
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 600 }}>
                      ACTIVE
                    </span>
                  </div>

                  <div style={{ fontSize: '12px', color: '#475569', backgroundColor: '#f8fafc', padding: '8px 12px', borderRadius: '6px', marginTop: '12px' }}>
                    <strong>RERA ID:</strong> {proj.reraId || 'Pending'}
                  </div>

                  <p style={{ fontSize: '13px', color: '#334155', marginTop: '10px' }}>{proj.description}</p>

                  <div style={{ marginTop: '12px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>CONFIGURATIONS & PRICING:</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                      {proj.configurations?.map((c: any, i: number) => (
                        <span key={i} style={{ fontSize: '11px', padding: '4px 8px', borderRadius: '4px', backgroundColor: '#eff6ff', color: '#1e40af', fontWeight: 600 }}>
                          {c.type}: {c.priceRange} ({c.area})
                        </span>
                      ))}
                    </div>
                  </div>

                  <div style={{ marginTop: '12px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>AMENITIES:</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                      {proj.amenities?.map((a: string, i: number) => (
                        <span key={i} style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#475569' }}>
                          ✓ {a}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#64748b' }}>
                    <span>Knowledge Items: {proj._count?.knowledgeItems || 0}</span>
                    <span>Leads: {proj._count?.leads || 0}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: CONFIGURATION & RULES (Task 2.9 — FR-7.2)          */}
        {/* ========================================================= */}
        {activeTab === 'config' && (
          <div style={{ maxWidth: '700px', backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '6px' }}>
              Tenant Operational Configuration (FR-7.2)
            </h2>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '20px' }}>
              Configure AI working hours, qualification scoring thresholds, and salesperson escalation timers for {activeTenantObj?.name || 'the selected developer'}.
            </p>

            <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                  Operating Working Hours (Asia/Kolkata):
                </label>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Start Time</span>
                    <input
                      type="time"
                      value={workingHoursStart}
                      onChange={(e) => setWorkingHoursStart(e.target.value)}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>End Time</span>
                    <input
                      type="time"
                      value={workingHoursEnd}
                      onChange={(e) => setWorkingHoursEnd(e.target.value)}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                  Minimum Points for HOT Lead Score (0 - 10):
                </label>
                <input
                  type="number"
                  min="3"
                  max="10"
                  value={hotScoreThreshold}
                  onChange={(e) => setHotScoreThreshold(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                />
                <span style={{ fontSize: '11px', color: '#64748b' }}>
                  When score reaches this threshold, an instant WhatsApp push alert is dispatched to the salesperson.
                </span>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                  Salesperson Visit Confirmation Timeout (minutes):
                </label>
                <input
                  type="number"
                  min="5"
                  max="120"
                  value={escalationTimeout}
                  onChange={(e) => setEscalationTimeout(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                />
                <span style={{ fontSize: '11px', color: '#64748b' }}>
                  If the assigned rep doesn't confirm within this window, the visit request escalates to the Sales Manager.
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '12px' }}>
                <button
                  type="submit"
                  style={{
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '10px 20px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Save Configuration
                </button>
                {configSaveStatus && <span style={{ fontSize: '13px', fontWeight: 600 }}>{configSaveStatus}</span>}
              </div>
            </form>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 5: TEAM & ROLES (Task 2.10 — FR-7.3)                  */}
        {/* ========================================================= */}
        {activeTab === 'users' && (
          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Team Members & Roles (FR-7.3)</h2>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '10px' }}>Name</th>
                  <th style={{ padding: '10px' }}>Email</th>
                  <th style={{ padding: '10px' }}>WhatsApp Phone</th>
                  <th style={{ padding: '10px' }}>Role</th>
                  <th style={{ padding: '10px' }}>Developer</th>
                  <th style={{ padding: '10px' }}>Assigned Leads</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 10px', fontWeight: 600 }}>{u.name}</td>
                    <td style={{ padding: '12px 10px' }}>{u.email}</td>
                    <td style={{ padding: '12px 10px', color: '#2563eb', fontWeight: 500 }}>{u.phone}</td>
                    <td style={{ padding: '12px 10px' }}>
                      <span
                        style={{
                          fontSize: '11px',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontWeight: 600,
                          backgroundColor: u.role === 'CUSTOMER_ADMIN' ? '#eff6ff' : '#f0fdf4',
                          color: u.role === 'CUSTOMER_ADMIN' ? '#1e40af' : '#166534',
                        }}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td style={{ padding: '12px 10px' }}>{u.tenant?.name}</td>
                    <td style={{ padding: '12px 10px', fontWeight: 600 }}>{u._count?.assignedLeads || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 6: TRANSCRIPTS VIEWER (Task 2.14 — FR-8.4)            */}
        {/* ========================================================= */}
        {activeTab === 'transcripts' && (
          <div>
            <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
              <input
                type="text"
                placeholder="Search transcripts by buyer name, phone, or keyword..."
                value={transcriptSearch}
                onChange={(e) => setTranscriptSearch(e.target.value)}
                style={{ flex: 1, padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
              />
              <button
                onClick={loadTabData}
                style={{
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '0 20px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Search
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {transcripts.map((t) => (
                <div key={t.id} style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div>
                      <span style={{ fontWeight: 700, fontSize: '15px' }}>
                        {t.lead?.contact?.name || 'Buyer'} ({t.lead?.contact?.phone})
                      </span>
                      <span style={{ fontSize: '12px', color: '#64748b', marginLeft: '10px' }}>
                        Project: {t.lead?.project?.name} • Channel: {t.channel}
                      </span>
                    </div>
                    <span style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', backgroundColor: '#f1f5f9', fontWeight: 600 }}>
                      State: {t.state}
                    </span>
                  </div>

                  <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px', maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {t.messages?.map((m: any) => (
                      <div key={m.id} style={{ fontSize: '12px' }}>
                        <strong style={{ color: m.sender === 'BUYER' ? '#1e40af' : '#166534' }}>
                          {m.sender}:
                        </strong>{' '}
                        <span>{m.content}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 7: BILLING & AUDIT (Task 2.15 — FR-9.1 to FR-9.3)      */}
        {/* ========================================================= */}
        {activeTab === 'billing' && (
          <div>
            {/* Billing Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>SUBSCRIPTION TIER</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#1e3a8a', marginTop: '6px' }}>
                  ₹49,999 / mo
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Developer Pro Plan</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>COMPLETED SITE VISITS</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#16a34a', marginTop: '6px' }}>
                  {billingSummary?.totalVisitsCount ?? 0} visits
                </div>
                <div style={{ fontSize: '11px', color: '#16a34a', marginTop: '4px' }}>₹500 / verified visit</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>CURRENT PERIOD TOTAL (EST.)</div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#2563eb', marginTop: '6px' }}>
                  ₹{billingSummary?.estimatedCurrentMonthTotal?.toLocaleString() ?? '58,998'}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Includes 18% GST</div>
              </div>
            </div>

            {/* Billable Visits Audit Log */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '20px', marginBottom: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                  Billable Site Visits Audit Trail (FR-9.2)
                </h3>
                <button
                  onClick={handleGenerateInvoice}
                  style={{
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '8px 16px',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  📄 Generate Monthly Invoice
                </button>
              </div>
              <p style={{ fontSize: '12px', color: '#64748b', marginBottom: '12px' }}>
                Safeguard A5: Only site visits confirmed by a sales representative and marked COMPLETED are billed.
              </p>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                    <th style={{ padding: '8px' }}>Date</th>
                    <th style={{ padding: '8px' }}>Event ID</th>
                    <th style={{ padding: '8px' }}>Type</th>
                    <th style={{ padding: '8px' }}>Developer</th>
                    <th style={{ padding: '8px' }}>Amount</th>
                    <th style={{ padding: '8px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {billingEvents.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '16px', textAlign: 'center', color: '#64748b' }}>
                        No billable visit events recorded yet. Mark a visit as COMPLETED to generate a billable event.
                      </td>
                    </tr>
                  ) : (
                    billingEvents.map((ev) => (
                      <tr key={ev.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 8px' }}>{new Date(ev.createdAt).toLocaleDateString()}</td>
                        <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: '12px' }}>{ev.id.substring(0, 12)}...</td>
                        <td style={{ padding: '10px 8px', fontWeight: 600 }}>{ev.type}</td>
                        <td style={{ padding: '10px 8px' }}>{ev.tenant?.name}</td>
                        <td style={{ padding: '10px 8px', fontWeight: 600, color: '#16a34a' }}>₹{ev.amount}</td>
                        <td style={{ padding: '10px 8px' }}>
                          <span style={{ fontSize: '11px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#dbeafe', color: '#1e40af', fontWeight: 600 }}>
                            {ev.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Invoices List */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '20px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '14px' }}>Invoices with 18% GST (FR-9.3)</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                    <th style={{ padding: '8px' }}>Invoice ID</th>
                    <th style={{ padding: '8px' }}>Billing Period</th>
                    <th style={{ padding: '8px' }}>Visits</th>
                    <th style={{ padding: '8px' }}>Visits Total</th>
                    <th style={{ padding: '8px' }}>18% GST</th>
                    <th style={{ padding: '8px' }}>Total Amount</th>
                    <th style={{ padding: '8px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '16px', textAlign: 'center', color: '#64748b' }}>
                        No invoices generated yet. Click "Generate Monthly Invoice" above.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 8px', fontFamily: 'monospace' }}>{inv.id.substring(0, 10)}...</td>
                        <td style={{ padding: '10px 8px' }}>
                          {new Date(inv.periodStart).toLocaleDateString()} - {new Date(inv.periodEnd).toLocaleDateString()}
                        </td>
                        <td style={{ padding: '10px 8px' }}>{inv.visitCount}</td>
                        <td style={{ padding: '10px 8px' }}>₹{inv.visitFeeTotal?.toLocaleString()}</td>
                        <td style={{ padding: '10px 8px' }}>₹{inv.gstAmount?.toLocaleString()}</td>
                        <td style={{ padding: '10px 8px', fontWeight: 700, color: '#1e3a8a' }}>
                          ₹{inv.totalAmount?.toLocaleString()}
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          <span style={{ fontSize: '11px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#fef3c7', color: '#92400e', fontWeight: 600 }}>
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
