'use client';

import Link from 'next/link';
import ChatWidget from '../components/ChatWidget';

export default function Home() {
  return (
    <div className="container">
      <div className="hero">
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className="badge">Phase 2 — Sprint 5 Complete</span>
          <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '12px', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 600 }}>
            Multi-Tenant: Gurugram & Delhi Active
          </span>
        </div>

        <h1>Real Estate Lead Conversion Agent</h1>
        <p>
          Enterprise AI sales platform for Indian builders. Automates lead qualification from Meta, Google, 99acres & Web Chat, schedules site visits with salesperson confirmation, dispatches HOT lead alerts, and provides a multi-tenant operations dashboard with billing.
        </p>

        {/* Console Action Bar */}
        <div style={{ display: 'flex', gap: '14px', margin: '8px 0 16px' }}>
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
            📊 Open Admin & Operations Console →
          </Link>
        </div>

        <div className="stats">
          <div className="stat-card">
            <h3>Developers / Tenants</h3>
            <div className="value">2 Active</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              Gurugram (Signature) • Delhi (DLF)
            </p>
          </div>
          <div className="stat-card">
            <h3>Lead Sources</h3>
            <div className="value">5</div>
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

        <div
          style={{
            marginTop: '2rem',
            padding: '1.5rem',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            backgroundColor: '#f8fafc',
            maxWidth: '800px',
            width: '100%',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 style={{ fontSize: '1.1rem', margin: 0, color: '#1e3a8a' }}>
              ⚡ Interactive Website Chat Widget (Multi-Tenant Grounded)
            </h3>
            <Link href="/admin" style={{ fontSize: '13px', color: '#2563eb', fontWeight: 600 }}>
              View Sales Inbox →
            </Link>
          </div>
          <p style={{ fontSize: '14px', color: '#475569', marginBottom: '1rem' }}>
            Try asking questions about either project in the bottom-right chat widget:
            <br />
            • <strong>Gurugram:</strong> "What is the 2BHK starting price at Signature Global City 79B?"
            <br />
            • <strong>Delhi:</strong> "Tell me about 3BHK prices and metro connectivity for DLF One Midtown in Delhi!"
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-7.1 Project CRUD
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-7.2 Operational Config
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-7.3 RBAC Team Roles
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-6.4 Salesperson Inbox
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-8.1 Funnel Dashboard
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-8.4 Transcripts
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dcfce7', color: '#166534', borderRadius: '4px' }}>
              FR-9.1 to 9.3 Billing with GST
            </span>
          </div>
        </div>
      </div>

      {/* Embeddable Website Chat Widget */}
      <ChatWidget
        projectName="Signature Global City 79B"
        developerName="Signature Global Developers"
      />
    </div>
  );
}
