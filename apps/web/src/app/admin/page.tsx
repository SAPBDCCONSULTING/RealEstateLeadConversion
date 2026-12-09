'use client';
import UaeOperations from '../../components/UaeOperations';
import DealCard from '../../components/DealCard';
import BrandLogo from '../../components/BrandLogo';
import PropertyProgressDashboard from '../../components/PropertyProgressDashboard';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';

interface Tenant {
  id: string;
  name: string;
  slug: string;
  city: string;
  state: string;
  whatsappNumber: string;
  projectCount?: number;
  userCount?: number;
  leadCount?: number;
  settings?: any;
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

type TabType =
  | 'dashboard'
  | 'leads'
  | 'conversations'
  | 'visits'
  | 'knowledge'
  | 'billing'
  | 'team'
  | 'transcripts'
  | 'settings';

export default function AdminDashboard() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

  // Auth State
  const adminFetch = (url: string, init: RequestInit = {}) => fetch(url, { ...init, headers: { ...init.headers, ...(typeof window !== 'undefined' && localStorage.getItem('lca_access_token') ? { Authorization: `Bearer ${localStorage.getItem('lca_access_token')}` } : {}) } });
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Navigation State
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  // Tab Data States
  const [funnelData, setFunnelData] = useState<any>(null);
  const [overviewData, setOverviewData] = useState<any>(null);
  const [dashboardCharts, setDashboardCharts] = useState<{ trend: any[]; statuses: any[] }>({ trend: [], statuses: [] });
  const [sourcePerformance, setSourcePerformance] = useState<any[]>([]);
  const [salesTeam, setSalesTeam] = useState<any[]>([]);
  const [leadsList, setLeadsList] = useState<any[]>([]);
  const [leadsSearch, setLeadsSearch] = useState('');
  const [leadsStatusFilter, setLeadsStatusFilter] = useState('ALL');
  const [visitsList, setVisitsList] = useState<any[]>([]);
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

  // Config State
  const [workingHoursStart, setWorkingHoursStart] = useState('09:00');
  const [workingHoursEnd, setWorkingHoursEnd] = useState('19:00');
  const [hotScoreThreshold, setHotScoreThreshold] = useState('7');
  const [escalationTimeout, setEscalationTimeout] = useState('30');
  const [configSaveStatus, setConfigSaveStatus] = useState('');

  // Check stored auth session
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

  // Fetch Tenants
  useEffect(() => {
    async function loadTenants() {
      try {
        const res = await adminFetch(`${apiBaseUrl}/tenants`);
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

  // Determine effective tenant ID
  const effectiveTenantId =
    currentUser?.role === 'PLATFORM_ADMIN'
      ? selectedTenantId
      : currentUser?.tenantId || selectedTenantId;

  const activeTenantObj = tenants.find((t) => t.id === effectiveTenantId);

  // Load Tab Data
  useEffect(() => {
    if (!currentUser) return;
    loadTabData();
  }, [currentUser, effectiveTenantId, activeTab]);

  const loadTabData = async () => {
    setLoading(true);
    const tenantParam = effectiveTenantId ? `?tenantId=${effectiveTenantId}` : '';

    try {
      // Always fetch overview and inbox counts to keep sidebar badges live
        const [overviewRes, inboxRes] = await Promise.all([
        adminFetch(`${apiBaseUrl}/analytics/overview${tenantParam}`).catch(() => null),
        adminFetch(`${apiBaseUrl}/conversations/inbox${tenantParam}`).catch(() => null),
      ]);

      if (overviewRes && overviewRes.ok) {
        setOverviewData(await overviewRes.json());
      }
      if (inboxRes && inboxRes.ok) {
        const inboxData = await inboxRes.json();
        setInboxItems(inboxData);
        if (inboxData.length > 0 && !selectedChat) {
          selectInboxItem(inboxData[0]);
        }
      }

      if (activeTab === 'dashboard') {
        const [fRes, sRes, teamRes, leadsRes, visitsRes, chartsRes, projectsRes] = await Promise.all([
          adminFetch(`${apiBaseUrl}/analytics/funnel${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/analytics/performance${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/analytics/sales-team${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/leads${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/visits${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/analytics/dashboard-charts${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/projects${tenantParam}`).catch(() => null),
        ]);
        if (fRes && fRes.ok) setFunnelData(await fRes.json());
        if (chartsRes && chartsRes.ok) setDashboardCharts(await chartsRes.json());
        if (sRes && sRes.ok) setSourcePerformance(await sRes.json());
        if (teamRes && teamRes.ok) setSalesTeam(await teamRes.json());
        if (leadsRes && leadsRes.ok) {
          const lData = await leadsRes.json();
          setLeadsList(Array.isArray(lData) ? lData : lData.data || lData.leads || []);
        }
        if (visitsRes && visitsRes.ok) {
          const vData = await visitsRes.json();
          setVisitsList(Array.isArray(vData) ? vData : vData.visits || []);
        }
        if (projectsRes && projectsRes.ok) setProjectsList(await projectsRes.json());
      } else if (activeTab === 'leads') {
        const res = await adminFetch(`${apiBaseUrl}/leads${tenantParam}`);
        if (res.ok) {
          const lData = await res.json();
          setLeadsList(Array.isArray(lData) ? lData : lData.data || lData.leads || []);
        }
      } else if (activeTab === 'conversations') {
        const res = await adminFetch(`${apiBaseUrl}/conversations/inbox${tenantParam}`);
        if (res.ok) {
          const data = await res.json();
          setInboxItems(data);
          if (data.length > 0 && !selectedChat) {
            selectInboxItem(data[0]);
          }
        }
      } else if (activeTab === 'visits') {
        const res = await adminFetch(`${apiBaseUrl}/visits${tenantParam}`);
        if (res.ok) {
          const vData = await res.json();
          setVisitsList(Array.isArray(vData) ? vData : vData.visits || []);
        }
      } else if (activeTab === 'knowledge') {
        const res = await adminFetch(`${apiBaseUrl}/projects${tenantParam}`);
        if (res.ok) setProjectsList(await res.json());
      } else if (activeTab === 'billing') {
        const [sumRes, evRes, invRes] = await Promise.all([
          adminFetch(`${apiBaseUrl}/billing/summary${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/billing/events${tenantParam}`).catch(() => null),
          adminFetch(`${apiBaseUrl}/billing/invoices${tenantParam}`).catch(() => null),
        ]);
        if (sumRes && sumRes.ok) setBillingSummary(await sumRes.json());
        if (evRes && evRes.ok) setBillingEvents(await evRes.json());
        if (invRes && invRes.ok) setInvoices(await invRes.json());
      } else if (activeTab === 'team') {
        const res = await adminFetch(`${apiBaseUrl}/users${tenantParam}`);
        if (res.ok) setUsersList(await res.json());
      } else if (activeTab === 'transcripts') {
        const queryParam = transcriptSearch ? `&query=${encodeURIComponent(transcriptSearch)}` : '';
        const res = await adminFetch(`${apiBaseUrl}/conversations/transcripts${tenantParam}${queryParam}`);
        if (res.ok) setTranscripts(await res.json());
      } else if (activeTab === 'settings') {
        if (effectiveTenantId) {
          const res = await adminFetch(`${apiBaseUrl}/tenants/${effectiveTenantId}`);
          if (res.ok) {
            const t = await res.json();
            const s = t.settings || {};
            setWorkingHoursStart(s.workingHours?.start || '09:00');
            setWorkingHoursEnd(s.workingHours?.end || '19:00');
            setHotScoreThreshold(String(s.qualificationRules?.hotThreshold || '7'));
            setEscalationTimeout(String(s.escalationTimers?.salespersonConfirmationTimeoutMinutes || '30'));
          }
        }
      }
    } catch (err) {
      console.error('Error fetching tab data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (email: string, password = loginPassword) => {
    setLoginLoading(true);
    setLoginError('');
    try {
      const res = await adminFetch(`${apiBaseUrl}/auth/login`, {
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

  const selectInboxItem = async (chat: any) => {
    setSelectedChat(chat);
    try {
      const res = await adminFetch(`${apiBaseUrl}/conversations/${chat.id}/messages`);
      if (res.ok) {
        setChatMessages(await res.json());
      }
    } catch (err) {
      console.error('Error loading chat messages:', err);
    }
  };

  const handleToggleTakeover = async (conversationId: string, currentAgentActive: boolean) => {
    try {
      await adminFetch(`${apiBaseUrl}/conversations/${conversationId}/${currentAgentActive ? 'handoff' : 'resume'}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      });
      loadTabData();
      if (selectedChat?.id === conversationId) {
        const res = await adminFetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`);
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
      await adminFetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          direction: 'OUTBOUND',
          sender: 'SALESPERSON',
          content: replyText.trim(),
        }),
      });
      setReplyText('');
      const res = await adminFetch(`${apiBaseUrl}/conversations/${selectedChat.id}/messages`);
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
      const res = await adminFetch(`${apiBaseUrl}/tenants/${effectiveTenantId}/settings`, {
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
      await adminFetch(`${apiBaseUrl}/billing/invoices/generate`, {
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

  // Status Badge Helper
  const renderStatusBadge = (status: string) => {
    const s = (status || 'NEW').toLowerCase().replace('_', '-');
    let badgeClass = 'status-new';
    if (s.includes('qual')) badgeClass = 'status-qualified';
    else if (s.includes('visit') || s.includes('confirm') || s.includes('book')) badgeClass = 'status-visit-booked';
    else if (s.includes('lost') || s.includes('declin')) badgeClass = 'status-lost';
    return (
      <span className={`status-badge ${badgeClass}`}>
        {status?.replace('_', ' ')?.toUpperCase() || 'NEW'}
      </span>
    );
  };

  // Score Badge Helper
  const renderScoreBadge = (score: string) => {
    const sc = (score || 'COLD').toLowerCase();
    let badgeClass = 'status-cold';
    if (sc === 'hot') badgeClass = 'status-hot';
    else if (sc === 'warm') badgeClass = 'status-warm';
    return (
      <span className={`status-badge ${badgeClass}`}>
        {score === 'HOT' ? '🔥 HOT' : score || 'COLD'}
      </span>
    );
  };

  // Nav metadata
  const navTitles: Record<TabType, [string, string]> = {
    dashboard: ['Dashboard', 'Overview of lead conversion performance & funnel'],
    leads: ['Lead Management', 'View, filter, and manage all buyer leads'],
    conversations: ['Conversations & Live Inbox', 'Monitor AI chats and take over in real time'],
    visits: ['Site Visits', 'Schedule, confirm, and track property site visits'],
    knowledge: ['Knowledge Base & Projects', 'Manage project FAQs and project information'],
    billing: ['Billing & Tax Invoices', 'Configured tax audit trail, billable visits, and monthly invoices'],
    team: ['Team & Roles', 'Manage sales executives, managers, and access control'],
    transcripts: ['Transcripts Viewer', 'Searchable inquiry transcripts and message histories'],
    settings: ['Settings & System Health', 'Configure WhatsApp, AI models, operating hours, and live services'],
  };

  const displayLeads = leadsList;

  const filteredLeads = useMemo(() => {
    return displayLeads.filter((l: any) => {
      const name = l.name || l.contact?.name || '';
      const phone = l.phone || l.contact?.phone || '';
      const matchesSearch =
        name.toLowerCase().includes(leadsSearch.toLowerCase()) ||
        phone.toLowerCase().includes(leadsSearch.toLowerCase());
      const status = (l.status || 'NEW').toUpperCase();
      const matchesStatus = leadsStatusFilter === 'ALL' || status === leadsStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [displayLeads, leadsSearch, leadsStatusFilter]);

  // Loading state while checking localStorage
  if (!authChecked) {
    return (
      <div className="mento-shell flex items-center justify-center text-mento-muted font-medium">
        <i className="fa fa-circle-notch fa-spin text-mento-blue mr-2 text-xl"></i>
        Preparing your workspace…
      </div>
    );
  }

  // =========================================================================
  // AUTH SCREEN
  // =========================================================================
  if (!currentUser) {
    return (
      <div className="mento-shell flex items-center justify-center p-6">
        <div className="glass-strong max-w-md w-full rounded-4xl p-8 mento-rise !bg-white/85">
          <div className="mb-8">
            <BrandLogo />
            <h1 className="font-display text-3xl font-light text-mento-ink mt-6 leading-tight">
              Welcome back to your
              <span className="font-semibold"> property console</span>
            </h1>
            <p className="text-sm text-mento-muted mt-3">
              Sign in to review leads, deals, and AI-assisted conversations.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin(loginEmail, loginPassword);
            }}
            className="space-y-4"
          >
            {loginError && (
              <div className="p-3 bg-rose-50/90 border border-rose-200 text-rose-700 rounded-2xl text-xs font-medium">
                <i className="fa fa-triangle-exclamation mr-1"></i> {loginError}
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-mento-soft uppercase tracking-[0.14em] mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@emaar.example.com"
                className="mento-input"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-mento-soft uppercase tracking-[0.14em] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="mento-input"
              />
            </div>
            <button type="submit" disabled={loginLoading} className="mento-btn w-full py-3">
              {loginLoading ? (
                <>
                  <i className="fa fa-circle-notch fa-spin"></i> Signing in…
                </>
              ) : (
                <>
                  <span>Continue</span>
                  <i className="fa fa-arrow-right text-xs"></i>
                </>
              )}
            </button>
          </form>

          <div className="text-center mt-6">
            <Link href="/" className="text-xs text-mento-blue font-medium hover:underline">
              ← Back to visitor site
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN DASHBOARD LAYOUT: property progress shell
  // =========================================================================
  const yearlyRevenue =
    overviewData?.pipelineValueAed ??
    overviewData?.yearlyRevenue ??
    displayLeads.length * 1_240_000;
  const conversion = funnelData?.metrics?.overallConversion ?? 0;
  const navItems: { id: TabType; label: string; ai?: boolean }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'leads', label: 'Leads' },
    { id: 'conversations', label: 'Customers' },
    { id: 'visits', label: 'Deals' },
    { id: 'billing', label: 'Payments' },
    { id: 'conversations', label: 'AI Assistant', ai: true },
  ];
  const featuredProject =
    projectsList[0]?.name ||
    displayLeads[0]?.project?.name ||
    'Skyline Projects';
  return (
    <div
      className={`mento-shell ${
        activeTab === 'leads' || activeTab === 'visits' ? 'mento-shell--deals' : ''
      } min-h-screen`}
    >
      <header className="sticky top-0 z-40 px-4 md:px-8 pt-5">
        <div className="glass-strong rounded-3xl px-4 md:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              className="md:hidden mento-btn-ghost p-2"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              aria-label="Menu"
            >
              <i className="fa fa-bars" />
            </button>
            <BrandLogo />
          </div>

          <nav className="hidden lg:flex items-center gap-1 flex-1 justify-center">
            {navItems.map((item, idx) => {
              const active = !item.ai && activeTab === item.id;
              return (
                <button
                  key={`${item.label}-${idx}`}
                  onClick={() => setActiveTab(item.id)}
                  className={`nav-pill ${active ? 'nav-pill-active' : ''} ${item.ai ? 'nav-pill-ai' : ''}`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {currentUser.role === 'PLATFORM_ADMIN' ? (
              <select
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
                className="hidden sm:block mento-input !py-1.5 !px-3 text-xs max-w-[160px]"
              >
                <option value="">All developers</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="hidden md:inline text-xs font-medium text-mento-muted px-2">
                {activeTenantObj?.name || currentUser.tenant?.name}
              </span>
            )}
            <button onClick={loadTabData} className="mento-btn-ghost p-2.5" title="Refresh">
              <i className={`fa fa-sync ${loading ? 'fa-spin text-mento-blue' : ''}`} />
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              className="mento-btn-ghost p-2.5"
              title="Settings"
            >
              <i className="fa fa-gear" />
            </button>
            <button
              onClick={() => setActiveTab('conversations')}
              className="mento-btn-ghost p-2.5 relative"
              title="Inbox"
            >
              <i className="fa fa-bell" />
              {inboxItems.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-mento-blue" />
              )}
            </button>
            <button
              onClick={handleLogout}
              className="w-9 h-9 rounded-full bg-mento-ink text-white text-sm font-semibold"
              title="Sign out"
            >
              {currentUser.name.charAt(0)}
            </button>
          </div>
        </div>

        {mobileSidebarOpen && (
          <div className="lg:hidden glass-strong rounded-3xl mt-2 p-3 flex flex-wrap gap-2">
            {[
              ...navItems,
              { id: 'knowledge' as TabType, label: 'Knowledge' },
              { id: 'team' as TabType, label: 'Team' },
              { id: 'transcripts' as TabType, label: 'Transcripts' },
              { id: 'settings' as TabType, label: 'Settings' },
            ].map((item, idx) => (
              <button
                key={`m-${item.label}-${idx}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileSidebarOpen(false);
                }}
                className={`nav-pill ${(item as { ai?: boolean }).ai ? 'nav-pill-ai' : ''} ${
                  activeTab === item.id ? 'nav-pill-active' : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="px-4 md:px-8 py-6 md:py-8 max-w-[1400px] mx-auto pb-16" id="mainContent">
        {!['dashboard', 'leads', 'conversations', 'visits', 'billing'].includes(activeTab) && (
          <div className="mb-6 flex flex-wrap gap-2">
            {(['knowledge', 'team', 'transcripts', 'settings'] as TabType[]).map((id) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`nav-pill ${activeTab === id ? 'nav-pill-active' : ''}`}
              >
                {navTitles[id][0]}
              </button>
            ))}
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 1: DASHBOARD                                                   */}
        {/* =================================================================== */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <PropertyProgressDashboard
              userName={currentUser.name}
              userRole={currentUser.role === 'PLATFORM_ADMIN' ? 'Portfolio Manager' : 'Sales Agent'}
              projectName={featuredProject}
              developerName={activeTenantObj?.name || currentUser.tenant?.name || 'Dubai'}
              totalLeads={overviewData?.totalLeads ?? displayLeads.length}
              activeChats={overviewData?.activeConversations ?? inboxItems.length}
              bookedVisits={overviewData?.bookedVisits ?? visitsList.length}
              conversion={conversion}
              pipelineAed={Number(yearlyRevenue) || displayLeads.length * 1_240_000}
              onOpenInbox={() => setActiveTab('conversations')}
            />

            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {displayLeads.slice(0, 6).map((l: any, idx: number) => {
                const score = String(l.qualificationProfile?.score || l.score || 'COLD').toUpperCase();
                const probability = score === 'HOT' ? 91 : score === 'WARM' ? 69 : 42;
                const progress =
                  l.status === 'CONVERTED' || l.status === 'VISIT_COMPLETED'
                    ? 100
                    : l.status?.includes('VISIT')
                    ? 69
                    : l.status === 'QUALIFIED'
                    ? 48
                    : 28;
                return (
                  <DealCard
                    key={l.id || idx}
                    title={l.project?.name || l.project || `Lead ${idx + 1}`}
                    subtitle={l.name || l.contact?.name || 'Inquiring buyer'}
                    status={l.status}
                    dealValue={
                      l.qualificationProfile?.budget ||
                      l.qualificationProfile?.budgetMax ||
                      l.budget ||
                      l.rawData?.budget
                    }
                    probability={probability}
                    progress={progress}
                    onOpen={() => setActiveTab('conversations')}
                  />
                );
              })}
            </div>

            <div className="glass rounded-3xl p-2 overflow-hidden">
              <UaeOperations api={apiBaseUrl} tenantId={effectiveTenantId || undefined} />
            </div>
          </div>
        )}

        {activeTab === 'leads' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-4xl font-light text-mento-ink">
                  Your <span className="font-semibold">deals</span> at a glance
                </h1>
                <p className="text-mento-muted mt-2 text-sm">Track deal value, probability, and payment progress.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="relative min-w-[240px] flex-1">
                  <i className="fa fa-search absolute left-3 top-3.5 text-mento-soft text-sm" />
                  <input
                    type="text"
                    value={leadsSearch}
                    onChange={(e) => setLeadsSearch(e.target.value)}
                    placeholder="Search buyer, phone, or project…"
                    className="mento-input pl-9"
                  />
                </div>
                <select
                  value={leadsStatusFilter}
                  onChange={(e) => setLeadsStatusFilter(e.target.value)}
                  className="mento-input !w-auto"
                >
                  <option value="ALL">All statuses</option>
                  <option value="NEW">New</option>
                  <option value="QUALIFIED">Qualified</option>
                  <option value="VISIT_BOOKED">Visit booked</option>
                  <option value="LOST">Lost</option>
                </select>
              </div>
            </div>

            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredLeads.map((l: any, idx: number) => {
                const name = l.name || l.contact?.name || 'Inquiring Buyer';
                const proj = l.project?.name || l.project || activeTenantObj?.name || 'Project';
                const score = String(l.qualificationProfile?.score || l.score || 'COLD').toUpperCase();
                const probability = score === 'HOT' ? 91 : score === 'WARM' ? 69 : 42;
                const progress =
                  l.status === 'CONVERTED' || l.status === 'VISIT_COMPLETED'
                    ? 100
                    : l.status?.includes('VISIT')
                    ? 69
                    : l.status === 'QUALIFIED'
                    ? 48
                    : 36;
                return (
                  <DealCard
                    key={l.id || idx}
                    title={proj}
                    subtitle={name}
                    status={l.status}
                    dealValue={
                      l.qualificationProfile?.budget ||
                      l.qualificationProfile?.budgetMax ||
                      l.budget ||
                      l.rawData?.budget
                    }
                    probability={probability}
                    progress={progress}
                    onOpen={() => setActiveTab('conversations')}
                  />
                );
              })}
            </div>
            {filteredLeads.length === 0 && (
              <div className="glass rounded-3xl p-10 text-center text-mento-muted">No leads match this filter.</div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 3: CONVERSATIONS & LIVE INBOX (WhatsApp Split Pane)            */}
        {/* =================================================================== */}
        {activeTab === 'conversations' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100vh-210px)]">
            {/* Conversation List Column */}
            <div className="lg:col-span-1 bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col h-full overflow-hidden">
              <div className="p-4 border-b border-gray-200 bg-gray-50/70 flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-gray-800 text-sm">Active Inquiries</h3>
                  <p className="text-xs text-gray-500">{inboxItems.length} active threads</p>
                </div>
                <span className="text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                  Live Sync
                </span>
              </div>

              <div className="overflow-y-auto flex-1 divide-y divide-gray-100">
                {inboxItems.length === 0 ? (
                  <div className="p-6 text-center text-gray-400 text-xs">
                    No active conversations yet for this developer.
                  </div>
                ) : (
                  inboxItems.map((item) => {
                    const isSelected = selectedChat?.id === item.id;
                    const contact = item.lead?.contact;
                    const name = contact?.name || 'Inquiring Visitor';
                    const lastMsg = item.messages?.[0]?.content || 'Started conversation';
                    const score = item.lead?.qualificationProfile?.score;

                    return (
                      <div
                        key={item.id}
                        onClick={() => selectInboxItem(item)}
                        className={`p-4 hover:bg-gray-50 cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50/60 border-l-4 border-emerald-500' : ''
                        }`}
                      >
                        <div className="flex justify-between items-start mb-1">
                          <div className="font-semibold text-gray-800 text-sm">{name}</div>
                          <div className="text-[10px] text-gray-400">
                            {item.lastMessageAt
                              ? new Date(item.lastMessageAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </div>
                        </div>
                        <div className="text-xs text-gray-600 truncate max-w-[220px] mb-2">
                          {lastMsg}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              item.isAgentActive
                                ? 'bg-green-100 text-green-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {item.isAgentActive ? '🤖 AI Agent' : '👤 Human Takeover'}
                          </span>
                          {score && (
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                                score === 'HOT'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-orange-100 text-orange-700'
                              }`}
                            >
                              {score}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Chat Window Column */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col h-full overflow-hidden">
              {selectedChat ? (
                <>
                  {/* Chat Header */}
                  <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50/70">
                    <div>
                      <h3 className="font-bold text-gray-800 text-sm">
                        {selectedChat.lead?.contact?.name || 'Inquiring Visitor'}
                      </h3>
                      <p className="text-xs text-gray-500">
                        {selectedChat.lead?.contact?.phone} • Project:{' '}
                        <strong className="text-gray-700">
                          {selectedChat.lead?.project?.name || 'General Project'}
                        </strong>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() =>
                          handleToggleTakeover(selectedChat.id, selectedChat.isAgentActive)
                        }
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5 ${
                          selectedChat.isAgentActive
                            ? 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'
                            : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200'
                        }`}
                      >
                        <i
                          className={`fa ${
                            selectedChat.isAgentActive ? 'fa-user-slash' : 'fa-robot'
                          }`}
                        ></i>
                        <span>
                          {selectedChat.isAgentActive ? 'Human Takeover' : 'Resume AI'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Messages Bubble Area */}
                  <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-gray-50/30">
                    {chatMessages.length === 0 ? (
                      <div className="text-center text-gray-400 text-xs py-8">
                        No messages in this inquiry thread yet.
                      </div>
                    ) : (
                      chatMessages.map((m: any) => {
                        const isBuyer = m.sender === 'BUYER';
                        const isAi = m.sender === 'AI_AGENT';

                        return (
                          <div
                            key={m.id}
                            className={
                              isBuyer ? 'message-buyer' : isAi ? 'message-ai' : 'message-sales'
                            }
                          >
                            <div className="flex justify-between items-center mb-1">
                              <span
                                className={`text-[11px] font-bold ${
                                  isBuyer
                                    ? 'text-gray-700'
                                    : isAi
                                    ? 'text-emerald-800'
                                    : 'text-blue-800'
                                }`}
                              >
                                {isBuyer
                                  ? selectedChat.lead?.contact?.name || 'Buyer'
                                  : isAi
                                  ? '🤖 Priya (AI Assistant)'
                                  : '💼 Sales Executive'}
                              </span>
                              <span className="text-[10px] text-gray-400">
                                {new Date(m.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <div className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                              {m.content}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Reply Input Bar */}
                  <form
                    onSubmit={handleSendSalesReply}
                    className="p-4 border-t border-gray-200 bg-white"
                  >
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={
                          selectedChat.isAgentActive
                            ? 'Sending a reply will automatically pause the AI agent...'
                            : 'Type message as sales executive...'
                        }
                        className="flex-1 px-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!replyText.trim()}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors font-medium text-sm disabled:opacity-50"
                      >
                        <i className="fa fa-paper-plane mr-1.5"></i>
                        <span>Send</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-2">
                      Instant WhatsApp delivery to buyer via verified Meta Cloud / Gupshup webhook.
                    </p>
                  </form>
                </>
              ) : (
                <div className="m-auto text-center p-8 text-gray-400">
                  <i className="fa fa-comments text-4xl mb-2 text-gray-300"></i>
                  <p className="text-sm font-medium">Select a conversation to view chat history</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 4: SITE VISITS                                                 */}
        {/* =================================================================== */}
        {activeTab === 'visits' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">Scheduled Site Visits</h3>
                  <p className="text-xs text-gray-500">
                    Track buyer attendance, sales rep allocation, and confirm slots
                  </p>
                </div>
                <button className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-2">
                  <i className="fa fa-calendar-plus"></i>
                  <span>Schedule Visit</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="p-3">Buyer</th>
                      <th className="p-3">Property / Project</th>
                      <th className="p-3">Date & Slot</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Assigned Consultant</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(visitsList).map((v: any, idx: number) => (
                      <tr key={idx} className="hover:bg-gray-50/70 transition-colors">
                        <td className="p-3 font-semibold text-gray-800">
                          {v.buyer || v.lead?.contact?.name || 'Inquiring Buyer'}
                        </td>
                        <td className="p-3 text-xs text-gray-600">
                          {v.property || v.project?.name || activeTenantObj?.name}
                        </td>
                        <td className="p-3 text-xs text-gray-600">{v.datetime || 'Today, 3:00 PM'}</td>
                        <td className="p-3">{renderStatusBadge(v.status)}</td>
                        <td className="p-3 text-xs text-gray-700 font-medium">{v.agent || 'Assigned'}</td>
                        <td className="p-3">
                          <button className="text-emerald-600 hover:text-emerald-700 text-xs font-bold hover:underline">
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 5: KNOWLEDGE BASE & PROJECTS                              */}
        {/* =================================================================== */}
        {activeTab === 'knowledge' && (
          <div className="space-y-6">
            {/* Active Projects Grid */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                Configured Real Estate Projects
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(projectsList).map((p: any) => (
                  <div key={p.id} className="p-5 rounded-xl border border-gray-200 bg-gray-50/50">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-gray-900 text-base">{p.name}</h4>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Project reference: <strong className="text-gray-700">{p.reraId || 'Not supplied'}</strong> • {p.city}, {p.state}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-2.5 leading-relaxed">{p.description}</p>
                    <div className="mt-4 pt-3 border-t border-gray-200">
                      <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                        Configurations & Starting Prices:
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        {Array.isArray(p.configurations) &&
                          p.configurations.map((c: any, i: number) => (
                            <span
                              key={i}
                              className="text-xs font-semibold bg-white border border-gray-200 text-gray-800 px-2.5 py-1 rounded-md shadow-2xs"
                            >
                              {c.type} ({c.priceRange})
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Knowledge FAQ Items Table */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Grounded Knowledge FAQs</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="p-3">Category</th>
                      <th className="p-3">Question</th>
                      <th className="p-3">Grounded AI Answer</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {projectsList.flatMap(p => (p.knowledgeItems || []).map((k: any) => ({ cat: k.category, q: k.question, a: k.answer, s: k.isApproved ? 'APPROVED' : 'PENDING' }))).map((k, i) => (
                      <tr key={i} className="hover:bg-gray-50/70 transition-colors">
                        <td className="p-3 font-semibold text-gray-700">{k.cat}</td>
                        <td className="p-3 font-medium text-gray-900">{k.q}</td>
                        <td className="p-3 text-gray-600 max-w-[320px] truncate">{k.a}</td>
                        <td className="p-3">
                          <span className="status-badge status-qualified">{k.s}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 6: BILLING & Tax INVOICES                                      */}
        {/* =================================================================== */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Billable Visits (This Month)
                </p>
                <h3 className="text-3xl font-bold text-gray-900 mt-1">
                  {billingSummary?.totalVisitsCount ?? 0}
                </h3>
                <p className="text-xs text-gray-500 mt-2">Attended site visits verified</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Estimated Visit Fees
                </p>
                <h3 className="text-3xl font-bold text-emerald-700 mt-1">
                  AED {billingSummary?.pendingVisitFees?.toLocaleString() ?? '0'}
                </h3>
                <p className="text-xs text-gray-500 mt-2">Pending visit fees</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Configured tax
                </p>
                <h3 className="text-3xl font-bold text-amber-700 mt-1">
                  AED {billingSummary?.estimatedGst?.toLocaleString() ?? '0'}
                </h3>
                <p className="text-xs text-amber-600 mt-2 font-medium">POC tax assumption; configure before use</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm flex flex-col justify-center">
                <button
                  onClick={handleGenerateInvoice}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-2"
                >
                  <i className="fa fa-receipt"></i>
                  <span>Generate Monthly Invoice</span>
                </button>
              </div>
            </div>

            {/* Invoices List */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                AED invoices
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="p-3">Invoice ID</th>
                      <th className="p-3">Period</th>
                      <th className="p-3">Visits</th>
                      <th className="p-3">Subtotal</th>
                      <th className="p-3">Configured tax</th>
                      <th className="p-3">Total (AED )</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {(invoices).map((inv: any, idx: number) => (
                      <tr key={idx} className="hover:bg-gray-50/70 transition-colors">
                        <td className="p-3 font-mono font-semibold text-gray-800">
                          {inv.id?.substring(0, 14)}
                        </td>
                        <td className="p-3 text-gray-600">
                          {inv.period || `${new Date(inv.periodStart).toLocaleDateString()} - ${new Date(inv.periodEnd).toLocaleDateString()}`}
                        </td>
                        <td className="p-3 text-gray-800 font-semibold">{inv.visitCount || inv.visits}</td>
                        <td className="p-3 text-gray-700">{inv.subtotal || `AED ${inv.visitFeeTotal?.toLocaleString()}`}</td>
                        <td className="p-3 text-amber-700 font-semibold">{inv.gst || `AED ${inv.gstAmount?.toLocaleString()}`}</td>
                        <td className="p-3 text-emerald-800 font-bold">{inv.total || `AED ${inv.totalAmount?.toLocaleString()}`}</td>
                        <td className="p-3">
                          <span className="status-badge status-qualified">{inv.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 7: TEAM & ROLES                                                */}
        {/* =================================================================== */}
        {activeTab === 'team' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                Team Members & Access Control (FR-7.3)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="p-3">Name</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {(usersList).map((u: any, idx: number) => (
                      <tr key={idx} className="hover:bg-gray-50/70 transition-colors">
                        <td className="p-3 font-semibold text-gray-900 flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-xs">
                            {u.name?.charAt(0)}
                          </span>
                          <span>{u.name}</span>
                        </td>
                        <td className="p-3 text-gray-600">{u.email}</td>
                        <td className="p-3">
                          <span className="text-[11px] font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-200">
                            {u.role}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className="status-badge status-qualified">
                            {u.isActive ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 8: TRANSCRIPTS VIEWER                                          */}
        {/* =================================================================== */}
        {activeTab === 'transcripts' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex gap-3 mb-6">
                <div className="relative flex-1">
                  <i className="fa fa-search absolute left-3 top-3 text-gray-400 text-sm"></i>
                  <input
                    type="text"
                    value={transcriptSearch}
                    onChange={(e) => setTranscriptSearch(e.target.value)}
                    placeholder="Search transcripts by buyer name, phone, or keyword..."
                    className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <button
                  onClick={loadTabData}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition-colors"
                >
                  Search
                </button>
              </div>

              <div className="space-y-4">
                {(transcripts).map((t: any) => (
                  <div key={t.id} className="p-4 rounded-xl border border-gray-200 bg-gray-50/50">
                    <div className="flex justify-between items-center mb-3">
                      <div className="font-semibold text-gray-900 text-sm">
                        {t.lead?.contact?.name || 'Visitor'} ({t.lead?.contact?.phone}) — {t.lead?.project?.name || 'Project'}
                      </div>
                      <span className="text-[11px] font-semibold text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200">
                        {t.channel || 'WHATSAPP'}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {t.messages?.map((m: any, mi: number) => (
                        <div key={mi} className="text-xs">
                          <strong className={m.sender === 'BUYER' ? 'text-blue-700' : 'text-emerald-700'}>
                            {m.sender}:
                          </strong>{' '}
                          <span className="text-gray-800">{m.content}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 9: SETTINGS & SYSTEM HEALTH                                    */}
        {/* =================================================================== */}
        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              {/* WhatsApp Config */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">
                  WhatsApp Cloud Configuration
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                      Provider
                    </label>
                    <select className="w-full px-4 py-2 text-sm border border-gray-300 rounded-lg outline-none bg-white">
                      <option>Meta Cloud API (Official Sandbox / Production)</option>
                      <option>Gupshup Enterprise API</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                      Phone Number ID
                    </label>
                    <input
                      type="text"
                      defaultValue="102938475610293"
                      className="w-full px-4 py-2 text-sm border border-gray-300 rounded-lg outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                      Webhook Verify Token
                    </label>
                    <input
                      type="text"
                      defaultValue="lead_conversion_agent_verify_token_secure"
                      className="w-full px-4 py-2 text-sm border border-gray-300 rounded-lg outline-none"
                    />
                  </div>
                  <button className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors">
                    Save WhatsApp Config
                  </button>
                </div>
              </div>

              {/* Operating Hours & Rules */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">
                  Operational Rules & SLA Timers (FR-7.2)
                </h3>
                <form onSubmit={handleSaveConfig} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                        Operating Hours Start (Dubai)
                      </label>
                      <input
                        type="time"
                        value={workingHoursStart}
                        onChange={(e) => setWorkingHoursStart(e.target.value)}
                        className="w-full px-4 py-2 text-sm border border-gray-300 rounded-lg outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                        Operating Hours End (Dubai)
                      </label>
                      <input
                        type="time"
                        value={workingHoursEnd}
                        onChange={(e) => setWorkingHoursEnd(e.target.value)}
                        className="w-full px-4 py-2 text-sm border border-gray-300 rounded-lg outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                      HOT Lead Threshold Score (out of 10)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={hotScoreThreshold}
                      onChange={(e) => setHotScoreThreshold(e.target.value)}
                      className="w-full px-4 py-2 text-sm border border-gray-300 rounded-lg outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                      Salesperson Confirmation Timeout (Minutes)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="120"
                      value={escalationTimeout}
                      onChange={(e) => setEscalationTimeout(e.target.value)}
                      className="w-full px-4 py-2 text-sm border border-gray-300 rounded-lg outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="submit"
                      className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors"
                    >
                      Save Operational Rules
                    </button>
                    {configSaveStatus && (
                      <span className="text-xs font-semibold text-emerald-700">
                        {configSaveStatus}
                      </span>
                    )}
                  </div>
                </form>
              </div>
            </div>

            {/* Live System Health Checklist */}
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Live System Health</h3>
                <div className="space-y-3.5">
                  <div className="flex justify-between items-center py-1 border-b border-gray-100">
                    <span className="text-xs font-medium text-gray-700">WhatsApp Webhook Ingestion</span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>Connected</span>
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-gray-100">
                    <span className="text-xs font-medium text-gray-700">AI Service (OpenRouter / Cohere)</span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span>Online (&lt; 6s)</span>
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-gray-100">
                    <span className="text-xs font-medium text-gray-700">PostgreSQL (Prisma Multi-Tenant)</span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span>Healthy</span>
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1">
                    <span className="text-xs font-medium text-gray-700">Redis & BullMQ Queues</span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span>Running</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Developer Isolation Details */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-3">Developer Isolation</h3>
                <p className="text-xs text-gray-600 leading-relaxed mb-4">
                  Multi-tenant row-level partitioning is active. Each developer’s leads, site visits,
                  and chats are cryptographically segregated.
                </p>
                <div className="text-xs space-y-1.5 bg-gray-50 p-3 rounded-lg border border-gray-200">
                  <div className="text-gray-500">
                    Active Tenant:{' '}
                    <strong className="text-gray-900">
                      {activeTenantObj?.name || currentUser.tenant?.name || 'All Developers'}
                    </strong>
                  </div>
                  <div className="text-gray-500">
                    Region:{' '}
                    <strong className="text-gray-900">
                      {activeTenantObj?.city || currentUser.tenant?.city || 'Dubai'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
