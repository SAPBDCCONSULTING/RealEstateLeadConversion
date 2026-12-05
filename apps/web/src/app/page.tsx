'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import ChatWidget from '../components/ChatWidget';

export default function Home() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

  const [tenants, setTenants] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedTenantSlug, setSelectedTenantSlug] = useState<'dlf-delhi' | 'signature-global'>('dlf-delhi');

  useEffect(() => {
    async function loadData() {
      try {
        const [tRes, pRes] = await Promise.all([
          fetch(`${apiBaseUrl}/tenants`).catch(() => null),
          fetch(`${apiBaseUrl}/projects`).catch(() => null),
        ]);
        if (tRes && tRes.ok) setTenants(await tRes.json());
        if (pRes && pRes.ok) setProjects(await pRes.json());
      } catch (err) {
        console.error('Failed to load initial tenants/projects:', err);
      }
    }
    loadData();
  }, [apiBaseUrl]);

  // Resolve active tenant & project for widget
  const activeTenant = tenants.find((t) => t.slug === selectedTenantSlug) || {
    id: selectedTenantSlug === 'dlf-delhi' ? 'cmw0gnded000512f04nm4xs3o' : 'cmvzdd0wx00001e0j128vpr0b',
    name: selectedTenantSlug === 'dlf-delhi' ? 'DLF Luxury Homes (Delhi)' : 'Signature Global Developers (Gurugram)',
    city: selectedTenantSlug === 'dlf-delhi' ? 'Delhi' : 'Gurugram',
  };

  const activeProject = projects.find((p) => p.tenantId === activeTenant.id) || {
    id: selectedTenantSlug === 'dlf-delhi' ? 'cmw0gnees000b12f0fkcegjiq' : 'cmvzdd6fo00061e0jii0dj6k4',
    name: selectedTenantSlug === 'dlf-delhi' ? 'DLF One Midtown' : 'Signature Global City 79B',
    reraId: selectedTenantSlug === 'dlf-delhi' ? 'DLRERA2021P0007' : 'RC/REP/HARERA/GGM/680/412/2023/24',
    location: selectedTenantSlug === 'dlf-delhi' ? 'Shivaji Marg, Moti Nagar, New Delhi' : 'Sector 79B, Southern Peripheral Road, Gurgaon',
    priceRange: selectedTenantSlug === 'dlf-delhi' ? '₹3.20 Cr – ₹7.10 Cr' : '₹1.15 Cr – ₹1.85 Cr',
    units: selectedTenantSlug === 'dlf-delhi' ? '2, 3 & 4 BHK Luxury Residences' : '2 & 3 BHK Independent Low-Rise Floors',
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-sm">
              <i className="fa fa-home text-lg"></i>
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-gray-900">LeadAgent</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-500 hidden md:inline">
              Multi-Tenant Real Estate AI
            </span>
            <Link
              href="/admin"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all flex items-center gap-2"
            >
              <i className="fa fa-gauge"></i>
              <span>Admin Sign In</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10">
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 mb-3">
            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full border border-emerald-200 uppercase tracking-wider">
              AI Sales Agent for Indian Real Estate
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight mb-4">
            Autonomous Lead Qualification & Site Visit Scheduling
          </h1>
          <p className="text-base text-gray-600 leading-relaxed">
            Ingests buyer leads from WhatsApp, Meta, Google & Portals. Grounds AI answers in RERA brochures, qualifies budgets in Crores, coordinates sales rep visits, and enforces strict tenant isolation.
          </p>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-10">
          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Active Developers</p>
                <h3 className="text-2xl font-bold text-gray-900 mt-1">2 Tenants</h3>
              </div>
              <div className="w-9 h-9 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600">
                <i className="fa fa-building text-sm"></i>
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2.5">Gurugram (Signature) • Delhi (DLF)</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Lead Sources</p>
                <h3 className="text-2xl font-bold text-gray-900 mt-1">5 Channels</h3>
              </div>
              <div className="w-9 h-9 bg-emerald-100 rounded-lg flex items-center justify-center text-emerald-600">
                <i className="fa fa-share-nodes text-sm"></i>
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2.5">WhatsApp • Meta • Google • Web</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Salesperson Inbox</p>
                <h3 className="text-2xl font-bold text-gray-900 mt-1">Live Takeover</h3>
              </div>
              <div className="w-9 h-9 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600">
                <i className="fa fa-comments text-sm"></i>
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2.5">1-click WhatsApp confirmations</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Billing Module</p>
                <h3 className="text-2xl font-bold text-gray-900 mt-1">18% GST</h3>
              </div>
              <div className="w-9 h-9 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600">
                <i className="fa fa-receipt text-sm"></i>
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2.5">Per-visit fee + Monthly invoice</p>
          </div>
        </div>

        {/* Interactive Developer Project Switcher for Grounded Chat */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <i className="fa fa-comments text-emerald-600"></i>
                <span>Test Grounded AI Chat by Developer & City</span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Select a developer project below to activate its dedicated RERA knowledge base in the widget:
              </p>
            </div>
          </div>

          {/* Project Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            {/* Delhi Project Card */}
            <div
              onClick={() => setSelectedTenantSlug('dlf-delhi')}
              className={`p-5 rounded-xl border-2 cursor-pointer transition-all ${
                selectedTenantSlug === 'dlf-delhi'
                  ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                  : 'border-gray-200 bg-gray-50/50 hover:bg-gray-50'
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs font-bold text-purple-700 bg-purple-100 px-2.5 py-0.5 rounded-full">
                  🏛️ DELHI (West Delhi)
                </span>
                {selectedTenantSlug === 'dlf-delhi' && (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <i className="fa fa-check"></i> ACTIVE IN WIDGET
                  </span>
                )}
              </div>
              <h4 className="font-bold text-gray-900 text-base">DLF One Midtown</h4>
              <div className="text-xs text-gray-500 mb-1">DLF Luxury Homes (Delhi)</div>
              <div className="text-xs font-semibold text-emerald-800">₹3.20 Cr – ₹7.10 Cr • 2, 3 & 4 BHK</div>
              <div className="text-[11px] text-gray-500 mt-2 flex items-center gap-1">
                <i className="fa fa-location-dot text-gray-400"></i>
                <span>Shivaji Marg, Moti Nagar • 3 Metro Lines • DLRERA2021P0007</span>
              </div>
            </div>

            {/* Gurugram Project Card */}
            <div
              onClick={() => setSelectedTenantSlug('signature-global')}
              className={`p-5 rounded-xl border-2 cursor-pointer transition-all ${
                selectedTenantSlug === 'signature-global'
                  ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                  : 'border-gray-200 bg-gray-50/50 hover:bg-gray-50'
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs font-bold text-blue-700 bg-blue-100 px-2.5 py-0.5 rounded-full">
                  🏢 GURUGRAM (Sector 79B)
                </span>
                {selectedTenantSlug === 'signature-global' && (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <i className="fa fa-check"></i> ACTIVE IN WIDGET
                  </span>
                )}
              </div>
              <h4 className="font-bold text-gray-900 text-base">Signature Global City 79B</h4>
              <div className="text-xs text-gray-500 mb-1">Signature Global Developers</div>
              <div className="text-xs font-semibold text-emerald-800">₹1.15 Cr – ₹1.85 Cr • 2 & 3 BHK</div>
              <div className="text-[11px] text-gray-500 mt-2 flex items-center gap-1">
                <i className="fa fa-location-dot text-gray-400"></i>
                <span>SPR Sector 79B • Low-Rise Floors • HARERA Verified</span>
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-600 flex items-center gap-2">
            <span className="text-base">💡</span>
            <span>
              <strong>Active Grounding:</strong> The floating chat widget is grounded in <strong>{activeProject.name}</strong> ({activeTenant.city}). Click the blue button at the bottom-right to query live prices, floor plans, and book site visits.
            </span>
          </div>
        </div>
      </main>

      {/* Floating Website Chat Widget */}
      <ChatWidget
        key={selectedTenantSlug}
        projectName={activeProject.name}
        developerName={activeTenant.name}
        projectId={activeProject.id}
        tenantId={activeTenant.id}
      />
    </div>
  );
}
