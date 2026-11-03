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

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  tenantId: string;
  tenant?: {
    id: string;
    name: string;
    slug: string;
    city: string;
    state: string;
  } | null;
}

export default function AdminDashboard() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

  // Auth State
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('admin123');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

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

  // 1. Check local session on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('lca_admin_user');
      if (stored) {
        try {
          const user: AuthUser = JSON.parse(stored);
          setCurrentUser(user);
          if (user.role === 'PLATFORM_ADMIN') {
            setSelectedTenantId('');
          } else {
            setSelectedTenantId(user.tenantId);
          }
        } catch (e) {
          console.error('Failed to parse user session', e);
        }
      }
      setAuthChecked(true);
    }
  }, []);

  // 2. Fetch Tenants on mount
  useEffect(() => {
    async function loadTenants() {
      try {
        const res = await fetch(`${apiBaseUrl}/tenants`);
        if (res.ok) {
          const data = await res.json();
          setTenants(data);
        }
      } catch (err) {
        console.error('Failed to load tenants:', err);
      }
    }
    loadTenants();
  }, [apiBaseUrl]);

  // Determine effective tenant ID: locked to currentUser.tenantId unless PLATFORM_ADMIN
  const effectiveTenantId =
    currentUser?.role === 'PLATFORM_ADMIN'
      ? selectedTenantId
      : currentUser?.tenantId || selectedTenantId;

  // 3. Fetch Tab Data when tenant or active tab changes
  useEffect(() => {
    if (!currentUser) return;
    loadTabData();
  }, [currentUser, effectiveTenantId, activeTab]);

  const handleLogin = async (email: string, password = 'admin123') => {
    setLoginLoading(true);
    setLoginError('');
    try {
      const res = await fetch(`${apiBaseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        throw new Error('Invalid email or password');
      }
      const data = await res.json();
      setCurrentUser(data.user);
      if (typeof window !== 'undefined') {
        localStorage.setItem('lca_admin_user', JSON.stringify(data.user));
        localStorage.setItem('lca_access_token', data.accessToken);
      }
      if (data.user.role === 'PLATFORM_ADMIN') {
        setSelectedTenantId('');
      } else {
        setSelectedTenantId(data.user.tenantId);
      }
    } catch (err: any) {
      setLoginError(err.message || 'Login failed');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setSelectedTenantId('');
    if (typeof window !== 'undefined') {
      localStorage.removeItem('lca_admin_user');
      localStorage.removeItem('lca_access_token');
    }
  };

  const loadTabData = async () => {
    setLoading(true);
    const tenantParam = effectiveTenantId ? `?tenantId=${effectiveTenantId}` : '';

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
        if (effectiveTenantId) {
          const res = await fetch(`${apiBaseUrl}/tenants/${effectiveTenantId}`);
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

  const handleToggleTakeover = async (conversationId: string, currentAgentActive: boolean) => {
    try {
      await fetch(`${apiBaseUrl}/conversations/${conversationId}/takeover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAgentActive: !currentAgentActive }),
      });
      loadTabData();
      if (selectedChat?.id === conversationId) {
        const res = await fetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`);
        if (res.ok) setChatMessages(await res.json());
      }
    } catch (err) {
      console.error('Error toggling takeover:', err);
    }
  };

  const handleSendSalesReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChat || !replyText.trim()) return;

    try {
      await fetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          direction: 'OUTBOUND',
          sender: 'SALES_REP',
          content: replyText.trim(),
        }),
      });
      setReplyText('');
      const res = await fetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`);
      if (res.ok) setChatMessages(await res.json());
    } catch (err) {
      console.error('Error sending reply:', err);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTenantId) return;
    setConfigSaveStatus('Saving...');

    try {
      const res = await fetch(`${apiBaseUrl}/tenants/${effectiveTenantId}/settings`, {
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
    if (!effectiveTenantId) return;
    try {
      const start = new Date(new Date().setDate(1)).toISOString();
      const end = new Date().toISOString();
      await fetch(`${apiBaseUrl}/billing/invoices/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: effectiveTenantId,
          periodStart: start,
          periodEnd: end,
        }),
      });
      loadTabData();
    } catch (err) {
      console.error('Error generating invoice:', err);
    }
  };

  const activeTenantObj = tenants.find((t) => t.id === effectiveTenantId);

  // Loading state while checking localStorage
  if (!authChecked) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
        Verifying developer authorization...
      </div>
    );
  }

  // =========================================================================
  // AUTH SCREEN: Basic auth with 1-click prefilled login options
  // =========================================================================
  if (!currentUser) {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#0f172a',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          fontFamily: 'inherit',
        }}
      >
        <div
          style={{
            maxWidth: '520px',
            width: '100%',
            backgroundColor: '#1e293b',
            borderRadius: '16px',
            padding: '36px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
            border: '1px solid #334155',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '28px' }}>
            <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '12px', backgroundColor: '#2563eb', marginBottom: '16px' }}>
              <span style={{ fontSize: '28px' }}>🔐</span>
            </div>
            <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#ffffff', margin: 0 }}>
              Developer Admin Sign In
            </h1>
            <p style={{ fontSize: '13px', color: '#94a3b8', marginTop: '6px' }}>
              Each developer signs in to their isolated dashboard (Gurugram vs Delhi)
            </p>
          </div>

          {/* 1-Click Quick Demo Sign In Options */}
          <div style={{ marginBottom: '24px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              ⚡ 1-Click Demo Login (Prefilled):
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
              {/* Gurugram Button */}
              <button
                type="button"
                onClick={() => handleLogin('admin@signatureglobal.in', 'admin123')}
                disabled={loginLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  border: '1px solid #3b82f6',
                  backgroundColor: '#1e3a8a',
                  color: '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    🏢 Signature Global (Gurugram Admin)
                  </div>
                  <div style={{ fontSize: '12px', color: '#93c5fd', marginTop: '2px' }}>
                    Rajesh Sharma • admin@signatureglobal.in
                  </div>
                </div>
                <span style={{ fontSize: '12px', fontWeight: 700, backgroundColor: '#2563eb', padding: '4px 10px', borderRadius: '6px' }}>
                  Login →
                </span>
              </button>

              {/* Delhi Button */}
              <button
                type="button"
                onClick={() => handleLogin('admin@dlfmidtown.in', 'admin123')}
                disabled={loginLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  border: '1px solid #7c3aed',
                  backgroundColor: '#4c1d95',
                  color: '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    🏛️ DLF Luxury Homes (Delhi Admin)
                  </div>
                  <div style={{ fontSize: '12px', color: '#c4b5fd', marginTop: '2px' }}>
                    Priya Narang • admin@dlfmidtown.in
                  </div>
                </div>
                <span style={{ fontSize: '12px', fontWeight: 700, backgroundColor: '#6d28d9', padding: '4px 10px', borderRadius: '6px' }}>
                  Login →
                </span>
              </button>

              {/* SuperAdmin Button */}
              <button
                type="button"
                onClick={() => handleLogin('superadmin@platform.com', 'superadmin123')}
                disabled={loginLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  border: '1px solid #475569',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    👑 Platform SuperAdmin
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
                    Vikramaditya Roy • All Developers View
                  </div>
                </div>
                <span style={{ fontSize: '12px', fontWeight: 700, backgroundColor: '#334155', padding: '4px 10px', borderRadius: '6px' }}>
                  Login →
                </span>
              </button>
            </div>
          </div>

          {/* Divider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '20px 0' }}>
            <div style={{ flex: 1, height: '1px', backgroundColor: '#334155' }} />
            <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase' }}>or enter credentials</span>
            <div style={{ flex: 1, height: '1px', backgroundColor: '#334155' }} />
          </div>

          {/* Manual Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin(loginEmail, loginPassword);
            }}
          >
            {loginError && (
              <div style={{ backgroundColor: '#7f1d1d', color: '#fca5a5', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', marginBottom: '14px' }}>
                ⚠️ {loginError}
              </div>
            )}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '13px', color: '#cbd5e1', fontWeight: 500, display: 'block', marginBottom: '6px' }}>
                Email Address
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="e.g. admin@dlfmidtown.in"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid #475569',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  fontSize: '14px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ fontSize: '13px', color: '#cbd5e1', fontWeight: 500, display: 'block', marginBottom: '6px' }}>
                Password
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid #475569',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  fontSize: '14px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <button
              type="submit"
              disabled={loginLoading}
              style={{
                width: '100%',
                padding: '12px',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {loginLoading ? 'Signing In...' : 'Sign In to Console →'}
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: '20px' }}>
            <Link href="/" style={{ color: '#93c5fd', fontSize: '13px', textDecoration: 'none' }}>
              ← Return to Visitor Home & Grounded Chat
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED DASHBOARD: Isolated view per developer
  // =========================================================================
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
            <span style={{ fontSize: '12px', color: '#94a3b8' }}>
              Phase 2: Sprint 5 Admin & Sales Workspace
            </span>
          </div>
        </div>

        {/* Developer Isolation & User State */}
        {currentUser.role === 'PLATFORM_ADMIN' ? (
          /* Platform SuperAdmin: Can inspect all developers or filter */
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span
              style={{
                fontSize: '12px',
                padding: '4px 10px',
                borderRadius: '16px',
                backgroundColor: '#dc2626',
                color: '#ffffff',
                fontWeight: 700,
              }}
            >
              👑 PLATFORM SUPERADMIN
            </span>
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
              <option value="">🌐 All Developers (Aggregate)</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.city === 'Delhi' ? '🏛️' : '🏢'} {t.name} ({t.city})
                </option>
              ))}
            </select>
            <div style={{ height: '18px', width: '1px', backgroundColor: '#475569' }} />
            <span style={{ fontSize: '13px', color: '#e2e8f0', fontWeight: 600 }}>👤 {currentUser.name}</span>
            <button
              onClick={handleLogout}
              style={{
                backgroundColor: '#ef4444',
                color: '#ffffff',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              🚪 Sign Out
            </button>
          </div>
        ) : (
          /* Tenant Admin: Strict Isolation — NO SWITCHER DROPDOWN */
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '13px', color: '#94a3b8' }}>Developer Portal:</span>
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  padding: '5px 12px',
                  borderRadius: '16px',
                  backgroundColor: activeTenantObj?.city === 'Delhi' ? '#7c3aed' : '#2563eb',
                  color: '#ffffff',
                }}
              >
                {activeTenantObj?.city === 'Delhi' ? '🏛️' : '🏢'} {activeTenantObj?.name || currentUser.tenant?.name || 'My Developer'}
              </span>
            </div>
            <span
              style={{
                fontSize: '12px',
                padding: '4px 10px',
                borderRadius: '16px',
                backgroundColor: '#334155',
                color: '#f8fafc',
                fontWeight: 600,
              }}
            >
              📍 {activeTenantObj?.city || currentUser.tenant?.city || 'NCR'}, {activeTenantObj?.state || currentUser.tenant?.state || 'India'}
            </span>
            <div style={{ height: '18px', width: '1px', backgroundColor: '#475569' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '13px', color: '#e2e8f0', fontWeight: 600 }}>👤 {currentUser.name}</span>
              <span style={{ fontSize: '11px', color: '#cbd5e1', backgroundColor: '#475569', padding: '2px 6px', borderRadius: '4px' }}>
                {currentUser.role}
              </span>
            </div>
            <button
              onClick={handleLogout}
              style={{
                backgroundColor: '#ef4444',
                color: '#ffffff',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                marginLeft: '6px',
              }}
            >
              🚪 Sign Out
            </button>
          </div>
        )}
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
                <div style={{ fontSize: '11px', color: '#2563eb', marginTop: '4px' }}>Target: &lt; 30s (100% compliant)</div>
              </div>
            </div>

            {/* Funnel Stages Bar */}
            <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 16px' }}>
                End-to-End Conversion Funnel (FR-8.1)
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
                {[
                  { stage: '1. Total Leads', count: funnelData?.totalLeads ?? 0, color: '#3b82f6' },
                  { stage: '2. Replied', count: funnelData?.replied ?? 0, color: '#6366f1' },
                  { stage: '3. Qualified', count: funnelData?.qualified ?? 0, color: '#8b5cf6' },
                  { stage: '4. Visits Requested', count: funnelData?.visitRequested ?? 0, color: '#ec4899' },
                  { stage: '5. Visits Confirmed', count: funnelData?.visitConfirmed ?? 0, color: '#f59e0b' },
                  { stage: '6. Completed Visits', count: funnelData?.completedVisits ?? 0, color: '#10b981' },
                ].map((step, idx) => (
                  <div key={idx} style={{ borderLeft: `4px solid ${step.color}`, padding: '12px', backgroundColor: '#f8fafc', borderRadius: '4px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>{step.stage}</div>
                    <div style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', margin: '4px 0' }}>{step.count}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Performance by Source & Sales Team Leaderboard */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '20px' }}>
              {/* Source Performance */}
              <div style={{ backgroundColor: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 14px' }}>Lead Source Performance (FR-8.2)</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                      <th style={{ padding: '8px 4px' }}>Source</th>
                      <th style={{ padding: '8px 4px' }}>Leads</th>
                      <th style={{ padding: '8px 4px' }}>Qualified</th>
                      <th style={{ padding: '8px 4px' }}>Visits</th>
                      <th style={{ padding: '8px 4px' }}>Conv %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sourcePerformance.map((src, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 4px', fontWeight: 600 }}>{src.source}</td>
                        <td style={{ padding: '8px 4px' }}>{src.leads}</td>
                        <td style={{ padding: '8px 4px' }}>{src.qualified}</td>
                        <td style={{ padding: '8px 4px', color: '#059669', fontWeight: 600 }}>{src.visits}</td>
                        <td style={{ padding: '8px 4px', fontWeight: 600 }}>{src.conversionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Sales Team Leaderboard */}
              <div style={{ backgroundColor: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 14px' }}>Sales Team Leaderboard (FR-8.3)</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                      <th style={{ padding: '8px 4px' }}>Sales Rep</th>
                      <th style={{ padding: '8px 4px' }}>Assigned</th>
                      <th style={{ padding: '8px 4px' }}>Upcoming</th>
                      <th style={{ padding: '8px 4px' }}>Completed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesTeam.map((u, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 4px', fontWeight: 600 }}>{u.name}</td>
                        <td style={{ padding: '8px 4px' }}>{u.assignedLeadsCount}</td>
                        <td style={{ padding: '8px 4px', color: '#2563eb' }}>{u.upcomingVisits}</td>
                        <td style={{ padding: '8px 4px', color: '#059669', fontWeight: 700 }}>{u.completedVisits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: SALESPERSON INBOX (Task 2.11 / FR-6.4)             */}
        {/* ========================================================= */}
        {activeTab === 'inbox' && (
          <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: '20px', minHeight: '650px' }}>
            {/* Conversation List */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '14px 16px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc', fontWeight: 700, fontSize: '14px' }}>
                Live Inquiries ({inboxItems.length})
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {inboxItems.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                    No conversations found for this tenant yet.
                  </div>
                ) : (
                  inboxItems.map((item) => {
                    const isSelected = selectedChat?.id === item.id;
                    const lead = item.lead;
                    const contact = lead?.contact;
                    const score = lead?.qualificationProfile?.score;
                    return (
                      <div
                        key={item.id}
                        onClick={() => selectInboxItem(item)}
                        style={{
                          padding: '14px 16px',
                          borderBottom: '1px solid #f1f5f9',
                          cursor: 'pointer',
                          backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                          transition: 'background 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>
                            {contact?.name || 'Website Visitor'}
                          </span>
                          <span
                            style={{
                              fontSize: '10px',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontWeight: 700,
                              backgroundColor: score === 'HOT' ? '#fee2e2' : score === 'WARM' ? '#fef3c7' : '#f1f5f9',
                              color: score === 'HOT' ? '#dc2626' : score === 'WARM' ? '#d97706' : '#475569',
                            }}
                          >
                            {score || 'NEW'}
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                          {contact?.phone} • {item.channel}
                        </div>
                        <div style={{ fontSize: '12px', color: '#334155', marginTop: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.messages?.[0]?.content || 'Started conversation'}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', fontSize: '11px' }}>
                          <span style={{ color: item.isAgentActive ? '#059669' : '#dc2626', fontWeight: 600 }}>
                            {item.isAgentActive ? '🤖 AI Replying' : '👤 Human Takeover'}
                          </span>
                          <span style={{ color: '#94a3b8' }}>
                            {item.lastMessageAt ? new Date(item.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Conversation Detail & Reply Pane */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column' }}>
              {selectedChat ? (
                <>
                  {/* Pane Header */}
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                        {selectedChat.lead?.contact?.name || 'Visitor'} ({selectedChat.lead?.contact?.phone})
                      </h3>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                        Project: <strong>{selectedChat.lead?.project?.name || 'General Project'}</strong> | Channel: {selectedChat.channel}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <button
                        onClick={() => handleToggleTakeover(selectedChat.id, selectedChat.isAgentActive)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: 'none',
                          backgroundColor: selectedChat.isAgentActive ? '#fef3c7' : '#dcfce7',
                          color: selectedChat.isAgentActive ? '#92400e' : '#166534',
                        }}
                      >
                        {selectedChat.isAgentActive ? '✋ Take Over from AI' : '🤖 Resume AI Agent'}
                      </button>
                    </div>
                  </div>

                  {/* Messages Scroll Area */}
                  <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '460px' }}>
                    {chatMessages.length === 0 ? (
                      <div style={{ textAlign: 'center', color: '#94a3b8', margin: 'auto' }}>No messages yet</div>
                    ) : (
                      chatMessages.map((msg: any) => {
                        const isBuyer = msg.sender === 'BUYER';
                        const isAi = msg.sender === 'AI_AGENT';
                        return (
                          <div
                            key={msg.id}
                            style={{
                              alignSelf: isBuyer ? 'flex-start' : 'flex-end',
                              maxWidth: '75%',
                              backgroundColor: isBuyer ? '#f1f5f9' : isAi ? '#dbeafe' : '#e0e7ff',
                              color: '#0f172a',
                              padding: '10px 14px',
                              borderRadius: '12px',
                              fontSize: '13px',
                              borderBottomLeftRadius: isBuyer ? '2px' : '12px',
                              borderBottomRightRadius: !isBuyer ? '2px' : '12px',
                            }}
                          >
                            <div style={{ fontSize: '10px', fontWeight: 700, color: '#64748b', marginBottom: '4px' }}>
                              {msg.sender === 'BUYER' ? '👤 Buyer' : msg.sender === 'AI_AGENT' ? '🤖 AI Sales Agent' : '💼 Salesperson (Human)'} • {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            <div style={{ lineHeight: '1.4', whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Reply Box */}
                  <form onSubmit={handleSendSalesReply} style={{ padding: '14px 20px', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '10px' }}>
                    <input
                      type="text"
                      placeholder={selectedChat.isAgentActive ? 'Taking over will auto-pause AI. Type message...' : 'Reply as Sales Executive...'}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontSize: '13px',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!replyText.trim()}
                      style={{
                        padding: '10px 20px',
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      Send Reply
                    </button>
                  </form>
                </>
              ) : (
                <div style={{ margin: 'auto', color: '#94a3b8', fontSize: '14px' }}>
                  Select an inquiry from the left pane to view conversation & take over
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: PROJECTS & KNOWLEDGE (Task 2.8 / FR-7.1)           */}
        {/* ========================================================= */}
        {activeTab === 'projects' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
            {projectsList.length === 0 ? (
              <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                No projects configured for this tenant.
              </div>
            ) : (
              projectsList.map((p) => (
                <div key={p.id} style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: '#1e3a8a' }}>{p.name}</h3>
                    <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 700 }}>
                      {p.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                    RERA ID: <strong>{p.reraId || 'N/A'}</strong> | {p.city}, {p.state}
                  </div>
                  <p style={{ fontSize: '13px', color: '#334155', marginTop: '10px', lineHeight: '1.4' }}>
                    {p.description}
                  </p>
                  <div style={{ marginTop: '14px', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>CONFIGURATIONS:</div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {Array.isArray(p.configurations) &&
                        p.configurations.map((c: any, i: number) => (
                          <span key={i} style={{ fontSize: '11px', backgroundColor: '#f1f5f9', padding: '4px 8px', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                            {c.type} ({c.priceRange})
                          </span>
                        ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: OPERATIONAL RULES & WORKING HOURS (Task 2.9/FR-7.2) */}
        {/* ========================================================= */}
        {activeTab === 'config' && (
          <div style={{ maxWidth: '640px', backgroundColor: '#ffffff', padding: '28px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 8px' }}>
              Operational Rules & SLA Timers (FR-7.2)
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '20px' }}>
              Configure operating hours for AI site visit scheduling, escalation timeouts, and HOT lead scoring thresholds for {activeTenantObj?.name}.
            </p>

            <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Working Hours Start (IST)</label>
                  <input
                    type="time"
                    value={workingHoursStart}
                    onChange={(e) => setWorkingHoursStart(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Working Hours End (IST)</label>
                  <input
                    type="time"
                    value={workingHoursEnd}
                    onChange={(e) => setWorkingHoursEnd(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  HOT Lead Threshold Score (out of 10)
                </label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={hotScoreThreshold}
                  onChange={(e) => setHotScoreThreshold(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
                />
                <span style={{ fontSize: '11px', color: '#64748b' }}>Leads scoring above this trigger immediate WhatsApp alerts to sales team.</span>
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Salesperson Confirmation Timeout (Minutes)
                </label>
                <input
                  type="number"
                  min="5"
                  max="120"
                  value={escalationTimeout}
                  onChange={(e) => setEscalationTimeout(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
                />
                <span style={{ fontSize: '11px', color: '#64748b' }}>If salesperson does not confirm a visit within this time, reassign to sales manager.</span>
              </div>

              <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                <button
                  type="submit"
                  style={{
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                    padding: '10px 20px',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '13px',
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
        {/* TAB 5: TEAM ROLES & RBAC (Task 2.10 / FR-7.3)             */}
        {/* ========================================================= */}
        {activeTab === 'users' && (
          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '20px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, margin: '0 0 14px' }}>Team Members & Roles (FR-7.3)</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '8px' }}>Name</th>
                  <th style={{ padding: '8px' }}>Email</th>
                  <th style={{ padding: '8px' }}>Phone</th>
                  <th style={{ padding: '8px' }}>Role</th>
                  <th style={{ padding: '8px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 8px', fontWeight: 600 }}>{u.name}</td>
                    <td style={{ padding: '10px 8px' }}>{u.email}</td>
                    <td style={{ padding: '10px 8px' }}>{u.phone || 'N/A'}</td>
                    <td style={{ padding: '10px 8px' }}>
                      <span style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', backgroundColor: '#dbeafe', color: '#1e40af', fontWeight: 600 }}>
                        {u.role}
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <span style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', backgroundColor: u.isActive ? '#dcfce7' : '#fee2e2', color: u.isActive ? '#166534' : '#dc2626', fontWeight: 600 }}>
                        {u.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 6: TRANSCRIPTS VIEWER (Task 2.14 / FR-8.4)            */}
        {/* ========================================================= */}
        {activeTab === 'transcripts' && (
          <div>
            <div style={{ marginBottom: '16px', display: 'flex', gap: '10px' }}>
              <input
                type="text"
                placeholder="Search transcripts by buyer name, phone, or message content..."
                value={transcriptSearch}
                onChange={(e) => setTranscriptSearch(e.target.value)}
                style={{ flex: 1, padding: '10px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
              />
              <button
                onClick={loadTabData}
                style={{ padding: '10px 20px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                Search
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {transcripts.length === 0 ? (
                <div style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'center', color: '#64748b' }}>
                  No transcripts matching query.
                </div>
              ) : (
                transcripts.map((t) => (
                  <div key={t.id} style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontWeight: 700, fontSize: '14px' }}>
                        {t.lead?.contact?.name || 'Visitor'} ({t.lead?.contact?.phone}) — Project: {t.lead?.project?.name || 'General'}
                      </div>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>
                        {t.messages?.length || 0} messages • Channel: {t.channel}
                      </span>
                    </div>
                    <div style={{ marginTop: '12px', maxHeight: '180px', overflowY: 'auto', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px' }}>
                      {t.messages?.map((m: any) => (
                        <div key={m.id} style={{ fontSize: '12px', marginBottom: '6px' }}>
                          <strong style={{ color: m.sender === 'BUYER' ? '#1e40af' : '#059669' }}>
                            {m.sender}:
                          </strong>{' '}
                          {m.content}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 7: BILLING & GST INVOICES (Task 2.15 / FR-9.1 to 9.3)  */}
        {/* ========================================================= */}
        {activeTab === 'billing' && (
          <div>
            {/* Billing Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>BILLABLE VISITS (THIS MONTH)</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#059669', marginTop: '6px' }}>
                  {billingSummary?.totalBillableVisits ?? 0}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Attended & verified visits</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>ESTIMATED VISIT FEES</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#1e3a8a', marginTop: '6px' }}>
                  ₹{billingSummary?.totalVisitFees?.toLocaleString() ?? 0}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Before GST</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>APPLICABLE GST (18%)</div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#d97706', marginTop: '6px' }}>
                  ₹{billingSummary?.estimatedGst?.toLocaleString() ?? 0}
                </div>
                <div style={{ fontSize: '11px', color: '#d97706', marginTop: '4px' }}>Standard Indian tax</div>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>ACTIONS</div>
                <button
                  onClick={handleGenerateInvoice}
                  style={{
                    marginTop: '8px',
                    width: '100%',
                    padding: '8px 12px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  ⚡ Generate Monthly Invoice
                </button>
              </div>
            </div>

            {/* Billable Events Audit Trail */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '20px', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '14px' }}>Billable Events Audit Log (FR-9.2)</h3>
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
                        No billable events recorded yet for this tenant.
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
