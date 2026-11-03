'use client';

import ChatWidget from '../components/ChatWidget';

export default function Home() {
  return (
    <div className="container">
      <div className="hero">
        <span className="badge">Phase 2 — Sprint 4 Ready</span>
        <h1>Real Estate Lead Conversion Agent</h1>
        <p>
          Omnichannel AI agent for Indian developers: Ingest leads from Meta Ads, Google Ads,
          99acres, MagicBricks & Website Chat — qualifies via natural conversation, books site visits,
          alerts sales reps for HOT leads, and syncs to Zoho CRM & Google Sheets.
        </p>

        <div className="stats">
          <div className="stat-card">
            <h3>Lead Sources</h3>
            <div className="value">5</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              WhatsApp • Meta • Google • Portals • Web Chat
            </p>
          </div>
          <div className="stat-card">
            <h3>CRM Integrations</h3>
            <div className="value">3</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              Zoho CRM • Generic Webhook • Google Sheets
            </p>
          </div>
          <div className="stat-card">
            <h3>Response SLA</h3>
            <div className="value">&lt;60s</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              Instant automated outreach on lead creation
            </p>
          </div>
          <div className="stat-card">
            <h3>Hot Lead Alerts</h3>
            <div className="value">🔥 Instant</div>
            <p style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              WhatsApp push with one-click takeover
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
          <h3 style={{ fontSize: '1.1rem', marginBottom: '0.75rem', color: '#1e3a8a' }}>
            ⚡ Interactive Live Website Chat Widget
          </h3>
          <p style={{ fontSize: '14px', color: '#475569', marginBottom: '1rem' }}>
            Try the official floating chat widget in the bottom-right corner! Ask questions about
            Signature Global City 79B (pricing, BHK configurations, possession, payment plans)
            or test booking a visit.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-1.2 Meta/Google Ads
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-1.3 Website Chat
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-1.4 99acres/MagicBricks
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-6.1 Zoho CRM
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#dbeafe', color: '#1e40af', borderRadius: '4px' }}>
              FR-6.2 Sheets & Webhook
            </span>
            <span style={{ fontSize: '12px', padding: '4px 8px', background: '#fee2e2', color: '#991b1b', borderRadius: '4px' }}>
              FR-6.3 Hot Lead Alert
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
