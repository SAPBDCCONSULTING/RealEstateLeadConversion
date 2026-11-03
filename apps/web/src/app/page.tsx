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
          fetch(`${apiBaseUrl}/tenants`),
          fetch(`${apiBaseUrl}/projects`),
        ]);
        if (tRes.ok) setTenants(await tRes.json());
        if (pRes.ok) setProjects(await pRes.json());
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
    <div className="container">
      <div className="hero">
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className="badge">Phase 2 — Sprint 5 Complete</span>
          <span
            style={{
              fontSize: '12px',
              padding: '2px 8px',
              borderRadius: '12px',
              backgroundColor: '#dcfce7',
              color: '#166534',
              fontWeight: 600,
            }}
          >
            Multi-Tenant Isolation: Gurugram & Delhi Active
          </span>
        </div>

        <h1>Real Estate Lead Conversion Agent</h1>
        <p>
          Enterprise AI sales platform for Indian builders. Ingests leads from Meta, Google, 99acres & Web Chat, schedules site visits with salesperson confirmation, dispatches HOT lead alerts, and provides isolated dashboards for each developer.
        </p>

        {/* Console Action Bar */}
        <div style={{ display: 'flex', gap: '14px', margin: '8px 0 16px', flexWrap: 'wrap' }}>
          <Link
            href="/admin"
            style={{
              backgroundColor: '#1d4ed8',
              color: '#ffffff',
              padding: '12px 24px',
              borderRadius: '8px',
              fontWeight: 700,
              fontSize: '15px',
              textDecoration: 'none',
              boxShadow: '0 4px 14px rgba(29, 78, 216, 0.3)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            🔐 Open Admin Login & Dedicated Dashboards →
          </Link>
        </div>

        <div className="stats">
          <div className="stat-card">
            <h3>Active Developers</h3>
            <div className="value">2 Tenants</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              Gurugram (Signature) • Delhi (DLF)
            </p>
          </div>
          <div className="stat-card">
            <h3>Lead Sources</h3>
            <div className="value">5 Channels</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              WhatsApp • Meta • Google • Portals • Web Chat
            </p>
          </div>
          <div className="stat-card">
            <h3>Salesperson Inbox</h3>
            <div className="value">Live</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              Human takeover & 1-click visit confirmations
            </p>
          </div>
          <div className="stat-card">
            <h3>Billing Module</h3>
            <div className="value">18% GST</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              Per-visit fee + Monthly invoice generation
            </p>
          </div>
        </div>

        {/* Interactive Project Switcher for Grounded Chat */}
        <div
          style={{
            marginTop: '2rem',
            padding: '1.5rem',
            border: '1px solid #cbd5e1',
            borderRadius: '12px',
            backgroundColor: '#ffffff',
            maxWidth: '850px',
            width: '100%',
            textAlign: 'left',
            boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', margin: 0, color: '#0f172a', fontWeight: 700 }}>
                💬 Test AI Chat Agent by Developer & City
              </h3>
              <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0' }}>
                Select a developer project below to activate its dedicated RERA knowledge base and chat advisor in the bottom-right widget:
              </p>
            </div>
            <Link href="/admin" style={{ fontSize: '13px', color: '#2563eb', fontWeight: 600 }}>
              Admin Console Login →
            </Link>
          </div>

          {/* Project Selection Tabs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px', marginBottom: '1rem' }}>
            {/* Delhi Project Card */}
            <div
              onClick={() => setSelectedTenantSlug('dlf-delhi')}
              style={{
                padding: '14px 16px',
                borderRadius: '10px',
                border: `2px solid ${selectedTenantSlug === 'dlf-delhi' ? '#2563eb' : '#e2e8f0'}`,
                backgroundColor: selectedTenantSlug === 'dlf-delhi' ? '#eff6ff' : '#f8fafc',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e40af', backgroundColor: '#dbeafe', padding: '2px 8px', borderRadius: '4px' }}>
                  🏛️ DELHI (West Delhi)
                </span>
                {selectedTenantSlug === 'dlf-delhi' && (
                  <span style={{ fontSize: '12px', color: '#2563eb', fontWeight: 700 }}>✓ ACTIVE IN CHAT</span>
                )}
              </div>
              <h4 style={{ margin: '8px 0 2px', fontSize: '16px', color: '#0f172a' }}>DLF One Midtown</h4>
              <div style={{ fontSize: '12px', color: '#475569', marginBottom: '4px' }}>DLF Luxury Homes (Delhi)</div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#047857' }}>₹3.20 Cr – ₹7.10 Cr • 2, 3 & 4 BHK</div>
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>
                📍 Shivaji Marg, Moti Nagar • 3 Metro Lines • DLRERA2021P0007
              </div>
            </div>

            {/* Gurugram Project Card */}
            <div
              onClick={() => setSelectedTenantSlug('signature-global')}
              style={{
                padding: '14px 16px',
                borderRadius: '10px',
                border: `2px solid ${selectedTenantSlug === 'signature-global' ? '#2563eb' : '#e2e8f0'}`,
                backgroundColor: selectedTenantSlug === 'signature-global' ? '#eff6ff' : '#f8fafc',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#065f46', backgroundColor: '#d1fae5', padding: '2px 8px', borderRadius: '4px' }}>
                  🏢 GURUGRAM (Sector 79B)
                </span>
                {selectedTenantSlug === 'signature-global' && (
                  <span style={{ fontSize: '12px', color: '#2563eb', fontWeight: 700 }}>✓ ACTIVE IN CHAT</span>
                )}
              </div>
              <h4 style={{ margin: '8px 0 2px', fontSize: '16px', color: '#0f172a' }}>Signature Global City 79B</h4>
              <div style={{ fontSize: '12px', color: '#475569', marginBottom: '4px' }}>Signature Global Developers</div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#047857' }}>₹1.15 Cr – ₹1.85 Cr • 2 & 3 BHK</div>
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>
                📍 SPR Sector 79B • Low-Rise Independent Floors • HARERA Verified
              </div>
            </div>
          </div>

          <div style={{ backgroundColor: '#f1f5f9', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', color: '#334155' }}>
            💡 <strong>Current Chat Grounding:</strong> The chat widget is loaded with <strong>{activeProject.name}</strong> ({activeTenant.city}). Open the widget at the bottom right to query live prices, configurations, metro routes, and schedule site visits!
          </div>
        </div>
      </div>

      {/* Embeddable Website Chat Widget Grounded to the Selected Project */}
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
