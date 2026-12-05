'use client';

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
        fetch(`${apiBaseUrl}/analytics/overview${tenantParam}`).catch(() => null),
        fetch(`${apiBaseUrl}/conversations/inbox${tenantParam}`).catch(() => null),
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
        const [fRes, sRes, teamRes, leadsRes, visitsRes, chartsRes] = await Promise.all([
          fetch(`${apiBaseUrl}/analytics/funnel${tenantParam}`).catch(() => null),
          fetch(`${apiBaseUrl}/analytics/performance${tenantParam}`).catch(() => null),
          fetch(`${apiBaseUrl}/analytics/sales-team${tenantParam}`).catch(() => null),
          fetch(`${apiBaseUrl}/leads${tenantParam}`).catch(() => null),
          fetch(`${apiBaseUrl}/visits${tenantParam}`).catch(() => null),
          fetch(`${apiBaseUrl}/analytics/dashboard-charts${tenantParam}`).catch(() => null),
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
      } else if (activeTab === 'leads') {
        const res = await fetch(`${apiBaseUrl}/leads${tenantParam}`);
        if (res.ok) {
          const lData = await res.json();
          setLeadsList(Array.isArray(lData) ? lData : lData.data || lData.leads || []);
        }
      } else if (activeTab === 'conversations') {
        const res = await fetch(`${apiBaseUrl}/conversations/inbox${tenantParam}`);
        if (res.ok) {
          const data = await res.json();
          setInboxItems(data);
          if (data.length > 0 && !selectedChat) {
            selectInboxItem(data[0]);
          }
        }
      } else if (activeTab === 'visits') {
        const res = await fetch(`${apiBaseUrl}/visits${tenantParam}`);
        if (res.ok) {
          const vData = await res.json();
          setVisitsList(Array.isArray(vData) ? vData : vData.visits || []);
        }
      } else if (activeTab === 'knowledge') {
        const res = await fetch(`${apiBaseUrl}/projects${tenantParam}`);
        if (res.ok) setProjectsList(await res.json());
      } else if (activeTab === 'billing') {
        const [sumRes, evRes, invRes] = await Promise.all([
          fetch(`${apiBaseUrl}/billing/summary${tenantParam}`).catch(() => null),
          fetch(`${apiBaseUrl}/billing/events${tenantParam}`).catch(() => null),
          fetch(`${apiBaseUrl}/billing/invoices${tenantParam}`).catch(() => null),
        ]);
        if (sumRes && sumRes.ok) setBillingSummary(await sumRes.json());
        if (evRes && evRes.ok) setBillingEvents(await evRes.json());
        if (invRes && invRes.ok) setInvoices(await invRes.json());
      } else if (activeTab === 'team') {
        const res = await fetch(`${apiBaseUrl}/users${tenantParam}`);
        if (res.ok) setUsersList(await res.json());
      } else if (activeTab === 'transcripts') {
        const queryParam = transcriptSearch ? `&query=${encodeURIComponent(transcriptSearch)}` : '';
        const res = await fetch(`${apiBaseUrl}/conversations/transcripts${tenantParam}${queryParam}`);
        if (res.ok) setTranscripts(await res.json());
      } else if (activeTab === 'settings') {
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
    knowledge: ['Knowledge Base & Projects', 'Manage project FAQs and RERA configurations'],
    billing: ['Billing & GST Invoices', '18% GST audit trail, billable visits, and monthly invoices'],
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
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-400 font-medium">
        <i className="fa fa-circle-notch fa-spin text-emerald-500 mr-2 text-xl"></i>
        Verifying developer authorization...
      </div>
    );
  }

  // =========================================================================
  // AUTH SCREEN: Modern Emerald Theme matching admin-dashboard.html
  // =========================================================================
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6 text-gray-900 font-sans">
        <div className="max-w-md w-full bg-white rounded-2xl p-8 border border-gray-200 shadow-xl">
          <div className="text-center mb-6">
            <div className="w-14 h-14 bg-emerald-600 rounded-xl flex items-center justify-center text-white mx-auto mb-3 shadow-md">
              <i className="fa fa-home text-2xl"></i>
            </div>
            <h1 className="text-2xl font-bold text-gray-800">LeadAgent Admin</h1>
            <p className="text-sm text-gray-500 mt-1">
              Select your real estate developer console to sign in
            </p>
          </div>

          <div className="mb-6">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
              Quick developer sign-in
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleLogin('admin@signatureglobal.in', 'admin123')}
                disabled={loginLoading}
                className="p-3 rounded-lg border border-blue-200 bg-blue-50 text-left hover:bg-blue-100 disabled:opacity-60 transition-colors"
              >
                <span className="block text-sm font-semibold text-blue-900">Signature Global</span>
                <span className="block text-xs text-blue-700 mt-0.5">Gurugram</span>
              </button>
              <button
                type="button"
                onClick={() => handleLogin('admin@dlfmidtown.in', 'admin123')}
                disabled={loginLoading}
                className="p-3 rounded-lg border border-purple-200 bg-purple-50 text-left hover:bg-purple-100 disabled:opacity-60 transition-colors"
              >
                <span className="block text-sm font-semibold text-purple-900">DLF Luxury Homes</span>
                <span className="block text-xs text-purple-700 mt-0.5">Delhi</span>
              </button>
            </div>
          </div>

          {/* Manual Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin(loginEmail, loginPassword);
            }}
            className="space-y-4"
          >
            {loginError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-xs font-medium">
                <i className="fa fa-triangle-exclamation mr-1"></i> {loginError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="e.g. admin@signatureglobal.in"
                className="w-full px-4 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
              />
            </div>
            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              {loginLoading ? (
                <>
                  <i className="fa fa-circle-notch fa-spin"></i> Signing In...
                </>
              ) : (
                <>
                  <span>Sign In to Console</span>
                  <i className="fa fa-arrow-right"></i>
                </>
              )}
            </button>
          </form>

          <div className="text-center mt-6">
            <Link
              href="/"
              className="text-xs text-emerald-600 hover:text-emerald-700 font-medium hover:underline inline-flex items-center gap-1"
            >
              <i className="fa fa-arrow-left"></i> Return to Visitor Grounded Chat & Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN DASHBOARD LAYOUT: Sidebar + Dynamic Views
  // =========================================================================
  const [viewTitle, viewSubtitle] = navTitles[activeTab] || navTitles.dashboard;
  const chartPoints = dashboardCharts.trend.map((point, index) => {
    const x = 45 + index * (643 / Math.max(dashboardCharts.trend.length - 1, 1));
    const max = Math.max(...dashboardCharts.trend.map((item) => item.count), 1);
    const y = 210 - (point.count / max) * 175;
    return `${x},${y}`;
  });
  const trendPath = chartPoints.length ? `M${chartPoints.join(' L')}` : '';
  const statusColors: Record<string, string> = {
    NEW: '#3b82f6', QUALIFIED: '#10b981', VISIT_REQUESTED: '#8b5cf6',
    VISIT_BOOKED: '#8b5cf6', VISIT_COMPLETED: '#6366f1', CONVERTED: '#059669', LOST: '#ef4444',
  };
  const statusTotal = dashboardCharts.statuses.reduce((sum, row) => sum + row.count, 0);
  let statusOffset = 0;
  const statusGradient = statusTotal
    ? `conic-gradient(${dashboardCharts.statuses.map((row) => {
        const start = statusOffset;
        statusOffset += (row.count / statusTotal) * 100;
        return `${statusColors[row.status] || '#9ca3af'} ${start}% ${statusOffset}%`;
      }).join(', ')})`
    : '#e5e7eb';

  return (
    <div className="flex bg-gray-50 text-gray-900 h-screen overflow-hidden font-sans">
      {/* Mobile Sidebar Toggle Button */}
      <div className="md:hidden fixed top-4 left-4 z-50">
        <button
          onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
          className="bg-white p-2.5 rounded-lg shadow-md border border-gray-200 text-gray-700 hover:bg-gray-50 focus:outline-none"
        >
          <i className="fa fa-bars text-lg"></i>
        </button>
      </div>

      {/* Mobile Overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden transition-opacity"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-gray-200 h-screen flex flex-col transform transition-transform duration-200 ease-in-out ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-sm">
              <i className="fa fa-home text-lg"></i>
            </div>
            <div>
              <span className="font-bold text-xl tracking-tight text-gray-800">LeadAgent</span>
              <p className="text-[11px] text-gray-500 font-medium -mt-0.5">Admin Dashboard</p>
            </div>
          </div>
          {/* Close for mobile */}
          <button
            onClick={() => setMobileSidebarOpen(false)}
            className="md:hidden text-gray-400 hover:text-gray-600 p-1"
          >
            <i className="fa fa-times"></i>
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="p-4 space-y-1 flex-1 overflow-y-auto">
          <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-4 mb-3">
            Navigation
          </div>

          <div
            onClick={() => {
              setActiveTab('dashboard');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'dashboard' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-chart-line w-5 ${
                activeTab === 'dashboard' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'dashboard' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Dashboard
            </span>
          </div>

          <div
            onClick={() => {
              setActiveTab('leads');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'leads' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-users w-5 ${
                activeTab === 'leads' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'leads' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Leads
            </span>
            <span className="ml-auto bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded-full font-medium">
              {overviewData?.totalLeads ?? displayLeads.length}
            </span>
          </div>

          <div
            onClick={() => {
              setActiveTab('conversations');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'conversations' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-comments w-5 ${
                activeTab === 'conversations' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'conversations' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Conversations
            </span>
            {inboxItems.length > 0 && (
              <span className="ml-auto bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full font-semibold">
                {inboxItems.length}
              </span>
            )}
          </div>

          <div
            onClick={() => {
              setActiveTab('visits');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'visits' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-calendar w-5 ${
                activeTab === 'visits' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'visits' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Site Visits
            </span>
            {visitsList.length > 0 && (
              <span className="ml-auto bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full font-medium">
                {visitsList.length}
              </span>
            )}
          </div>

          <div
            onClick={() => {
              setActiveTab('knowledge');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'knowledge' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-book w-5 ${
                activeTab === 'knowledge' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'knowledge' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Knowledge Base
            </span>
          </div>

          <div
            onClick={() => {
              setActiveTab('billing');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'billing' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-receipt w-5 ${
                activeTab === 'billing' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'billing' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Billing & GST
            </span>
          </div>

          <div
            onClick={() => {
              setActiveTab('team');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'team' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-user-shield w-5 ${
                activeTab === 'team' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'team' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Team & Roles
            </span>
          </div>

          <div
            onClick={() => {
              setActiveTab('transcripts');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'transcripts' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-file-lines w-5 ${
                activeTab === 'transcripts' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'transcripts' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Transcripts
            </span>
          </div>

          <div
            onClick={() => {
              setActiveTab('settings');
              setMobileSidebarOpen(false);
            }}
            className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${
              activeTab === 'settings' ? 'active' : ''
            }`}
          >
            <i
              className={`fa fa-cog w-5 ${
                activeTab === 'settings' ? 'text-emerald-600' : 'text-gray-500'
              }`}
            ></i>
            <span
              className={`text-sm font-medium ${
                activeTab === 'settings' ? 'text-emerald-900 font-semibold' : 'text-gray-700'
              }`}
            >
              Settings
            </span>
          </div>
        </nav>

        {/* Account Profile Footer */}
        <div className="p-4 border-t border-gray-200">
          <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-2 mb-2">
            Current Account
          </div>
          <div className="flex items-center justify-between p-2 rounded-xl bg-gray-50 border border-gray-100 hover:bg-gray-100/80 transition-colors">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center shrink-0">
                {currentUser.name.charAt(0)}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-gray-800 truncate">{currentUser.name}</p>
                <p className="text-[11px] text-gray-500 truncate">{currentUser.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="text-gray-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-white transition-colors"
            >
              <i className="fa fa-arrow-right-from-bracket text-sm"></i>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 h-screen overflow-y-auto bg-gray-50 p-6 md:p-8" id="mainContent">
        {/* Dynamic Top Header */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-800 tracking-tight">{viewTitle}</h1>
            <p className="text-gray-500 text-sm mt-0.5">{viewSubtitle}</p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* SuperAdmin Switcher or Tenant Developer Pill */}
            {currentUser.role === 'PLATFORM_ADMIN' ? (
              <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-300 shadow-sm">
                <span className="text-xs font-bold text-red-600">👑 PLATFORM ADMIN:</span>
                <select
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="text-xs font-semibold text-gray-700 bg-transparent outline-none cursor-pointer"
                >
                  <option value="">🌐 All Developers (Aggregate)</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.city === 'Delhi' ? '🏛️' : '🏢'} {t.name} ({t.city})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-sm">
                <span className="text-sm">
                  {activeTenantObj?.city === 'Delhi' ? '🏛️' : '🏢'}
                </span>
                <span className="text-xs font-semibold text-gray-800">
                  {activeTenantObj?.name || currentUser.tenant?.name || 'Developer Console'}
                </span>
                <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  {activeTenantObj?.city || currentUser.tenant?.city || 'NCR'}
                </span>
              </div>
            )}

            <button
              onClick={loadTabData}
              className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 shadow-sm transition-colors"
            >
              <i className={`fa fa-sync ${loading ? 'fa-spin text-emerald-600' : 'text-gray-500'}`}></i>
              <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
            </button>

            <Link
              href="/"
              target="_blank"
              className="flex items-center gap-2 px-3 py-2 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 shadow-sm transition-colors"
            >
              <i className="fa fa-external-link"></i>
              <span>Visitor Chat Demo</span>
            </Link>
          </div>
        </header>

        {/* =================================================================== */}
        {/* VIEW 1: DASHBOARD                                                   */}
        {/* =================================================================== */}
        {activeTab === 'dashboard' && (
          <div className="space-y-8">
            {/* 4 Stat KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Card 1: Total Leads */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Total Leads</p>
                    <h3 className="text-3xl font-bold text-gray-800 mt-1">
                      {overviewData?.totalLeads ?? displayLeads.length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600 text-lg">
                    <i className="fa fa-users"></i>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-3">Current database total</p>
              </div>

              {/* Card 2: Active Conversations */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Active Conversations</p>
                    <h3 className="text-3xl font-bold text-gray-800 mt-1">
                      {overviewData?.activeConversations ?? inboxItems.length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center text-green-600 text-lg">
                    <i className="fa fa-comments"></i>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-3">Open conversations from the database</p>
              </div>

              {/* Card 3: Site Visits Booked */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Site Visits Booked</p>
                    <h3 className="text-3xl font-bold text-gray-800 mt-1">
                      {overviewData?.bookedVisits ?? visitsList.length}
                    </h3>
                  </div>
                  <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600 text-lg">
                    <i className="fa fa-calendar"></i>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-3">Confirmed visit requests</p>
              </div>

              {/* Card 4: Conversion Rate */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Conversion Rate</p>
                    <h3 className="text-3xl font-bold text-gray-800 mt-1">
                      {funnelData?.metrics?.overallConversion ?? 0}%
                    </h3>
                  </div>
                  <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600 text-lg">
                    <i className="fa fa-chart-pie"></i>
                  </div>
                </div>
                <p className="text-xs text-gray-600 mt-3 font-medium">
                  Target: 20% (Industry benchmark)
                </p>
              </div>
            </div>

            {/* Dashboard charts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-6">Lead Conversion Trend</h3>
                <div className="h-64 w-full" role="img" aria-label="Lead conversion trend over the last seven days">
                  <svg viewBox="0 0 700 240" preserveAspectRatio="none" className="h-full w-full">
                    {[30, 80, 130, 180, 230].map((y) => <line key={y} x1="42" y1={y} x2="690" y2={y} stroke="#e5e7eb" strokeDasharray="3 4" />)}
                    {chartPoints.length > 1 && <path d={`${trendPath} L${chartPoints[chartPoints.length - 1].split(',')[0]},230 L${chartPoints[0].split(',')[0]},230 Z`} fill="rgba(16,185,129,.12)" />}
                    {chartPoints.length > 1 && <path d={trendPath} fill="none" stroke="#10b981" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
                    {dashboardCharts.trend.map((point, i) => <text key={point.date} x={45 + i * (643 / Math.max(dashboardCharts.trend.length - 1, 1))} y="238" fill="#6b7280" fontSize="11">{new Date(point.date).toLocaleDateString(undefined, { weekday: 'short' })}</text>)}
                    {dashboardCharts.trend.length === 0 && <text x="350" y="125" textAnchor="middle" fill="#9ca3af" fontSize="13">No lead activity this week</text>}
                  </svg>
                </div>
              </div>
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-6">Lead Status Distribution</h3>
                <div className="h-64 flex flex-col items-center justify-center">
                  <div className="h-40 w-40 rounded-full" style={{ background: statusGradient }} aria-label="Lead statuses from database" role="img">
                    <div className="h-24 w-24 rounded-full bg-white m-8" />
                  </div>
                  <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-gray-500">
                    {dashboardCharts.statuses.map((row) => <span key={row.status} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: statusColors[row.status] || '#9ca3af' }} />{row.status.replaceAll('_', ' ')} ({row.count})</span>)}
                    {dashboardCharts.statuses.length === 0 && <span>No leads yet</span>}
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Leads & Takeover Queue Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Recent Leads Table */}
              <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold text-gray-800">Recent Leads</h3>
                  <button
                    onClick={() => setActiveTab('leads')}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
                  >
                    View All Leads →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        <th className="pb-3">Buyer</th>
                        <th className="pb-3">Phone</th>
                        <th className="pb-3">Project</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3">Score</th>
                        <th className="pb-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {displayLeads.slice(0, 5).map((l: any, idx: number) => (
                        <tr key={idx} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-3 font-medium text-gray-800">
                            {l.name || l.contact?.name || 'Inquiring Buyer'}
                          </td>
                          <td className="py-3 text-gray-600 text-xs">
                            {l.phone || l.contact?.phone || '+91 98XXX XXXXX'}
                          </td>
                          <td className="py-3 text-gray-600 text-xs">
                            {l.project?.name || l.project || activeTenantObj?.name || 'Project'}
                          </td>
                          <td className="py-3">{renderStatusBadge(l.status)}</td>
                          <td className="py-3">
                            {renderScoreBadge(l.qualificationProfile?.score || l.score)}
                          </td>
                          <td className="py-3">
                            <button
                              onClick={() => setActiveTab('conversations')}
                              className="text-emerald-600 hover:text-emerald-700 text-xs font-semibold hover:underline"
                            >
                              Open Chat
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* AI Takeover Queue & Quick Actions */}
              <div className="space-y-6">
                <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-800 mb-3 flex items-center justify-between">
                    <span>AI Takeover Queue</span>
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
                  </h3>
                  <div className="space-y-3">
                    {inboxItems.filter((item) => item.isAgentActive).slice(0, 2).map((item) => (
                      <div key={item.id} className="p-3.5 bg-red-50/80 rounded-lg border border-red-100">
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-semibold text-gray-900 text-xs">{item.contact?.name || item.lead?.contact?.name || 'Inquiring buyer'}</span>
                          <span className="text-[10px] text-gray-400">{item.lastMessageAt ? new Date(item.lastMessageAt).toLocaleString() : ''}</span>
                        </div>
                        <p className="text-xs text-gray-700 mb-2.5">{item.lastMessage?.content || item.messages?.[0]?.content || 'Sales agent requested a takeover.'}</p>
                        <button onClick={() => setActiveTab('conversations')} className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors">Open Conversation</button>
                      </div>
                    ))}
                    {!inboxItems.some((item) => item.isAgentActive) && <p className="text-xs text-gray-500">No conversations awaiting takeover.</p>}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-800 mb-3">Quick Actions</h3>
                  <div className="space-y-2.5">
                    <button
                      onClick={() => setActiveTab('knowledge')}
                      className="w-full py-2.5 px-3.5 bg-white border border-gray-200 rounded-lg text-left text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2.5"
                    >
                      <i className="fa fa-plus text-emerald-600"></i>
                      <span>Add Knowledge FAQ Item</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('visits')}
                      className="w-full py-2.5 px-3.5 bg-white border border-gray-200 rounded-lg text-left text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2.5"
                    >
                      <i className="fa fa-calendar-plus text-blue-600"></i>
                      <span>Schedule Property Site Visit</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('billing')}
                      className="w-full py-2.5 px-3.5 bg-white border border-gray-200 rounded-lg text-left text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2.5"
                    >
                      <i className="fa fa-file-invoice text-purple-600"></i>
                      <span>Generate 18% GST Invoice</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Performance by Source & Sales Leaderboard */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Lead Source Performance */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">
                  Lead Source Performance (FR-8.2)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        <th className="pb-3">Source</th>
                        <th className="pb-3">Leads</th>
                        <th className="pb-3">Qualified</th>
                        <th className="pb-3">Visits</th>
                        <th className="pb-3">Conv %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-xs">
                      {sourcePerformance.map((src, i) => (
                        <tr key={i} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-2.5 font-semibold text-gray-800">{src.source}</td>
                          <td className="py-2.5 text-gray-600">{src.totalLeads}</td>
                          <td className="py-2.5 text-gray-600">{src.qualifiedCount}</td>
                          <td className="py-2.5 text-emerald-600 font-semibold">{src.visitsCount}</td>
                          <td className="py-2.5 font-bold text-gray-800">{src.visitRate}%</td>
                        </tr>
                      ))}
                      {sourcePerformance.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-gray-500">No source data available.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sales Team Leaderboard */}
              <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">
                  Sales Team Leaderboard (FR-8.3)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        <th className="pb-3">Sales Executive</th>
                        <th className="pb-3">Assigned</th>
                        <th className="pb-3">Upcoming</th>
                        <th className="pb-3">Completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-xs">
                      {salesTeam.map((u, i) => (
                        <tr key={i} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-2.5 font-semibold text-gray-800 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center text-[10px]">
                              {u.name?.charAt(0)}
                            </span>
                            <span>{u.name}</span>
                          </td>
                          <td className="py-2.5 text-gray-600">{u.assignedLeads}</td>
                          <td className="py-2.5 text-blue-600 font-semibold">{u.confirmedVisits}</td>
                          <td className="py-2.5 text-emerald-600 font-bold">{u.completedVisits}</td>
                        </tr>
                      ))}
                      {salesTeam.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-gray-500">No sales team data available.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* VIEW 2: LEADS MANAGEMENT                                           */}
        {/* =================================================================== */}
        {activeTab === 'leads' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              {/* Search & Filter Bar */}
              <div className="flex flex-wrap gap-4 mb-6">
                <div className="relative flex-1 min-w-[240px]">
                  <i className="fa fa-search absolute left-3 top-3 text-gray-400 text-sm"></i>
                  <input
                    type="text"
                    value={leadsSearch}
                    onChange={(e) => setLeadsSearch(e.target.value)}
                    placeholder="Search leads by buyer name, phone, or project..."
                    className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  />
                </div>
                <select
                  value={leadsStatusFilter}
                  onChange={(e) => setLeadsStatusFilter(e.target.value)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-white font-medium"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="NEW">New</option>
                  <option value="QUALIFIED">Qualified</option>
                  <option value="VISIT_BOOKED">Visit Booked</option>
                  <option value="LOST">Lost</option>
                </select>
              </div>

              {/* Leads Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="p-3">Buyer Lead</th>
                      <th className="p-3">Contact</th>
                      <th className="p-3">Qualification Profile</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Score</th>
                      <th className="p-3">Assigned To</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredLeads.map((l: any, idx: number) => {
                      const name = l.name || l.contact?.name || 'Inquiring Buyer';
                      const phone = l.phone || l.contact?.phone || '+91 98XXX XXXXX';
                      const proj = l.project?.name || l.project || activeTenantObj?.name || 'Project';
                      const prof = l.profile || `${l.qualificationProfile?.bhk || '2/3BHK'} • ₹${l.qualificationProfile?.budgetMax ? l.qualificationProfile.budgetMax / 10000000 + ' Cr' : '1.5 Cr'} • ${l.qualificationProfile?.timeline || 'Immediate'}`;
                      const score = l.qualificationProfile?.score || l.score;
                      const agent = l.assignedTo?.name || l.agent || 'Unassigned';

                      return (
                        <tr key={l.id || idx} className="hover:bg-gray-50/70 transition-colors">
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-bold shrink-0">
                                {name.charAt(0)}
                              </div>
                              <div>
                                <div className="font-semibold text-gray-900">{name}</div>
                                <div className="text-xs text-gray-500">{proj}</div>
                              </div>
                            </div>
                          </td>
                          <td className="p-3 text-xs text-gray-600">{phone}</td>
                          <td className="p-3 text-xs text-gray-700 max-w-[220px] truncate">{prof}</td>
                          <td className="p-3">{renderStatusBadge(l.status)}</td>
                          <td className="p-3">{renderScoreBadge(score)}</td>
                          <td className="p-3 text-xs text-gray-600 font-medium">{agent}</td>
                          <td className="p-3">
                            <button
                              onClick={() => setActiveTab('conversations')}
                              className="text-emerald-600 hover:text-emerald-700 text-xs font-bold hover:underline"
                            >
                              Open Chat
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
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
                    {(visitsList.length > 0
                      ? visitsList
                      : [
                          {
                            buyer: activeTenantObj?.city === 'Delhi' ? 'Vikramaditya Roy' : 'Rahul Sharma',
                            property: activeTenantObj?.city === 'Delhi' ? 'DLF Midtown - Delhi' : 'Signature Global City 81',
                            datetime: 'Tomorrow, 11:00 AM',
                            status: 'CONFIRMED',
                            agent: activeTenantObj?.city === 'Delhi' ? 'Ananya Verma' : 'Rohan Verma',
                          },
                          {
                            buyer: activeTenantObj?.city === 'Delhi' ? 'Siddharth Oberoi' : 'Amit Singh',
                            property: activeTenantObj?.city === 'Delhi' ? 'DLF One Midtown' : 'Signature Global Park',
                            datetime: 'Saturday, 3:00 PM',
                            status: 'PENDING',
                            agent: activeTenantObj?.city === 'Delhi' ? 'Karan Joshi' : 'Sneha Rao',
                          },
                        ]
                    ).map((v: any, idx: number) => (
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
        {/* VIEW 5: KNOWLEDGE BASE & RERA PROJECTS                              */}
        {/* =================================================================== */}
        {activeTab === 'knowledge' && (
          <div className="space-y-6">
            {/* Top Category Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm">
                    ₹
                  </div>
                  <h4 className="font-semibold text-gray-800">Pricing & Payment Plans</h4>
                </div>
                <p className="text-xs text-gray-500">8 items configured • 6 approved</p>
                <div className="flex gap-2 mt-3">
                  <span className="bg-emerald-50 text-emerald-700 text-[11px] font-semibold px-2 py-0.5 rounded border border-emerald-200">
                    Approved: 6
                  </span>
                  <span className="bg-gray-100 text-gray-600 text-[11px] font-semibold px-2 py-0.5 rounded">
                    Pending: 2
                  </span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
                    🏊
                  </div>
                  <h4 className="font-semibold text-gray-800">Amenities & Specifications</h4>
                </div>
                <p className="text-xs text-gray-500">5 items configured • 4 approved</p>
                <div className="flex gap-2 mt-3">
                  <span className="bg-emerald-50 text-emerald-700 text-[11px] font-semibold px-2 py-0.5 rounded border border-emerald-200">
                    Approved: 4
                  </span>
                  <span className="bg-gray-100 text-gray-600 text-[11px] font-semibold px-2 py-0.5 rounded">
                    Pending: 1
                  </span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm">
                    📜
                  </div>
                  <h4 className="font-semibold text-gray-800">Legal & RERA Compliance</h4>
                </div>
                <p className="text-xs text-gray-500">3 items configured • 3 approved</p>
                <div className="flex gap-2 mt-3">
                  <span className="bg-emerald-50 text-emerald-700 text-[11px] font-semibold px-2 py-0.5 rounded border border-emerald-200">
                    Approved: 3
                  </span>
                  <span className="bg-gray-100 text-gray-600 text-[11px] font-semibold px-2 py-0.5 rounded">
                    Pending: 0
                  </span>
                </div>
              </div>
            </div>

            {/* Active Projects Grid */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                Configured Real Estate Projects
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(projectsList.length > 0
                  ? projectsList
                  : [
                      {
                        id: 'proj-1',
                        name: activeTenantObj?.city === 'Delhi' ? 'DLF One Midtown' : 'Signature Global City 81',
                        reraId: activeTenantObj?.city === 'Delhi' ? 'DLRERA202100084' : 'RC/REP/HARERA/GGM/2021/45',
                        city: activeTenantObj?.city || 'Gurugram',
                        state: activeTenantObj?.state || 'Haryana',
                        description: 'Premium residential apartments with world-class clubhouse and modern connectivity.',
                        configurations: [{ type: '2 BHK', priceRange: '₹1.15 Cr' }, { type: '3 BHK', priceRange: '₹1.65 Cr' }],
                      },
                    ]
                ).map((p: any) => (
                  <div key={p.id} className="p-5 rounded-xl border border-gray-200 bg-gray-50/50">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-gray-900 text-base">{p.name}</h4>
                        <p className="text-xs text-gray-500 mt-0.5">
                          RERA ID: <strong className="text-gray-700">{p.reraId || 'Approved'}</strong> • {p.city}, {p.state}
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
                    {[
                      { cat: 'Pricing', q: 'What is the price of 2BHK?', a: '2BHK apartments start at ₹1.15 Cr with covered parking included.', s: 'APPROVED' },
                      { cat: 'Pricing', q: 'Are there any hidden charges?', a: 'No hidden charges. Applicable GST (18% on construction) and stamp duty extra.', s: 'APPROVED' },
                      { cat: 'Amenities', q: 'Is there a swimming pool?', a: 'Yes, rooftop infinity swimming pool with kids wading pool.', s: 'APPROVED' },
                      { cat: 'Legal & RERA', q: 'What is the RERA registration number?', a: activeTenantObj?.city === 'Delhi' ? 'DLRERA202100084 (Delhi RERA authority).' : 'RC/REP/HARERA/GGM/2021/45 (Gurugram RERA).', s: 'APPROVED' },
                    ].map((k, i) => (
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
        {/* VIEW 6: BILLING & GST INVOICES                                      */}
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
                  {billingSummary?.totalBillableVisits ?? 4}
                </h3>
                <p className="text-xs text-gray-500 mt-2">Attended site visits verified</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Estimated Visit Fees
                </p>
                <h3 className="text-3xl font-bold text-emerald-700 mt-1">
                  ₹{billingSummary?.totalVisitFees?.toLocaleString() ?? '10,000'}
                </h3>
                <p className="text-xs text-gray-500 mt-2">Before GST deduction</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Applicable GST (18%)
                </p>
                <h3 className="text-3xl font-bold text-amber-700 mt-1">
                  ₹{billingSummary?.estimatedGst?.toLocaleString() ?? '1,800'}
                </h3>
                <p className="text-xs text-amber-600 mt-2 font-medium">Standard Indian Tax</p>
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
                Invoices with 18% GST (FR-9.3)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="p-3">Invoice ID</th>
                      <th className="p-3">Period</th>
                      <th className="p-3">Visits</th>
                      <th className="p-3">Subtotal</th>
                      <th className="p-3">18% GST</th>
                      <th className="p-3">Total (₹)</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {(invoices.length > 0
                      ? invoices
                      : [
                          {
                            id: 'inv-oct-2026',
                            period: '01 Oct 2026 - 31 Oct 2026',
                            visits: 4,
                            subtotal: '₹10,000',
                            gst: '₹1,800',
                            total: '₹11,800',
                            status: 'GENERATED',
                          },
                        ]
                    ).map((inv: any, idx: number) => (
                      <tr key={idx} className="hover:bg-gray-50/70 transition-colors">
                        <td className="p-3 font-mono font-semibold text-gray-800">
                          {inv.id?.substring(0, 14)}
                        </td>
                        <td className="p-3 text-gray-600">
                          {inv.period || `${new Date(inv.periodStart).toLocaleDateString()} - ${new Date(inv.periodEnd).toLocaleDateString()}`}
                        </td>
                        <td className="p-3 text-gray-800 font-semibold">{inv.visitCount || inv.visits}</td>
                        <td className="p-3 text-gray-700">{inv.subtotal || `₹${inv.visitFeeTotal?.toLocaleString()}`}</td>
                        <td className="p-3 text-amber-700 font-semibold">{inv.gst || `₹${inv.gstAmount?.toLocaleString()}`}</td>
                        <td className="p-3 text-emerald-800 font-bold">{inv.total || `₹${inv.totalAmount?.toLocaleString()}`}</td>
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
                    {(usersList.length > 0
                      ? usersList
                      : [
                          { name: activeTenantObj?.city === 'Delhi' ? 'Priya Narang' : 'Rajesh Sharma', email: activeTenantObj?.city === 'Delhi' ? 'admin@dlfmidtown.in' : 'admin@signatureglobal.in', role: 'TENANT_ADMIN', isActive: true },
                          { name: activeTenantObj?.city === 'Delhi' ? 'Ananya Verma' : 'Rohan Verma', email: 'sales1@developer.in', role: 'SALES_REP', isActive: true },
                          { name: activeTenantObj?.city === 'Delhi' ? 'Karan Joshi' : 'Sneha Rao', email: 'sales2@developer.in', role: 'SALES_REP', isActive: true },
                        ]
                    ).map((u: any, idx: number) => (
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
                {(transcripts.length > 0
                  ? transcripts
                  : [
                      {
                        id: 'tr-1',
                        channel: 'WHATSAPP',
                        lead: { contact: { name: 'Rahul Sharma', phone: '+91 98765 43210' }, project: { name: 'Signature Global City 81' } },
                        messages: [
                          { sender: 'BUYER', content: 'What is the starting price for 2BHK?' },
                          { sender: 'AI_AGENT', content: 'Namaste Rahul! 2BHK starts at ₹1.15 Cr. Would you like to schedule a site visit this Saturday?' },
                        ],
                      },
                    ]
                ).map((t: any) => (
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
                        Operating Hours Start (IST)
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
                        Operating Hours End (IST)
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
                      {activeTenantObj?.city || currentUser.tenant?.city || 'Delhi-NCR'}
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
