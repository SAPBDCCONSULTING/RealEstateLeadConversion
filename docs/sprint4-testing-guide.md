# Phase 2 — Sprint 4: Testing & Verification Guide

This guide covers testing and verifying all capabilities implemented in **Sprint 4 (Lead Sources & CRM Integrations)**:
- **Task 2.1:** Meta Lead Ads webhook with automated <60s WhatsApp outreach
- **Task 2.2:** Google Lead Forms webhook with automated <60s WhatsApp outreach
- **Task 2.3:** Website chat widget & real-time conversation engine API
- **Task 2.4:** Portal email parser (99acres, MagicBricks, Housing.com)
- **Task 2.5:** CRM sync — Zoho CRM integration
- **Task 2.6:** CRM sync — Generic Webhook + Google Sheets export
- **Task 2.7:** Hot lead instant alert via WhatsApp push to salesperson

---

## 1. Prerequisites & Startup

Ensure Redis and the NestJS API server are running:

```bash
cd lead-conversion-agent
npm run dev:api
```

*(Optional)* Run Next.js frontend to test the interactive Chat Widget:
```bash
npm run dev:web
# Accessible at http://localhost:3000
```

---

## 2. Test 1: Meta Lead Ads Ingestion & WhatsApp Outreach (FR-1.2)

Submit a simulated Meta Lead Ad form response:

```bash
curl -X POST http://localhost:3001/api/v1/webhooks/meta-ads \
  -H "Content-Type: application/json" \
  -d '{
    "leadgen_id": "meta_lead_88291",
    "form_id": "form_luxury_79b",
    "field_data": [
      { "name": "full_name", "values": ["Aarav Singhania"] },
      { "name": "phone_number", "values": ["+919876543111"] },
      { "name": "email", "values": ["aarav.singhania@example.com"] },
      { "name": "project_name", "values": ["Signature Global City 79B"] }
    ],
    "campaign_name": "Delhi-NCR Luxury Floors Campaign"
  }'
```

### Verification:
1. **API Response**: Returns `{ status: "processed", leadId: "...", outreachSent: true }`.
2. **Contact & Lead Created**: Database creates contact for `+919876543111` with source `META_ADS`.
3. **Outbound Queue**: Automated outreach greeting is queued and sent within seconds:
   ```
   "Hello Aarav Singhania! 👋
   Thank you for your interest in Signature Global City 79B via our Facebook/Instagram ad.
   I am your official AI property assistant. Would you like me to share the 2BHK/3BHK brochure, pricing breakdown, or help schedule a VIP site visit?"
   ```
4. **CRM Sync**: Automated `lead.created` event is dispatched to Zoho, Google Sheets, and generic webhook.

---

## 3. Test 2: Google Lead Forms Ingestion & WhatsApp Outreach (FR-1.2)

Submit a Google Ads Lead Form webhook payload:

```bash
curl -X POST http://localhost:3001/api/v1/webhooks/google-forms \
  -H "Content-Type: application/json" \
  -d '{
    "lead_id": "g_lead_44012",
    "campaign_id": "google_search_gurgaon_prop",
    "user_column_data": [
      { "column_name": "Full Name", "string_value": "Neha Kapoor" },
      { "column_name": "User Phone", "string_value": "+919876543222" },
      { "column_name": "User Email", "string_value": "neha.k@example.com" }
    ]
  }'
```

### Verification:
1. **API Response**: Returns `{ status: "processed", leadId: "...", phone: "+919876543222", outreachSent: true }`.
2. **Lead Created**: Source set to `GOOGLE_ADS`.
3. **Automated WhatsApp Message**:
   ```
   "Hello Neha Kapoor! 👋
   Thank you for requesting information on Signature Global City 79B through Google Search.
   I'm your dedicated AI property advisor. How can I help you today? Would you like our latest price list, floor plans, or site visit timings?"
   ```

---

## 4. Test 3: Real Estate Portal Email Parser (FR-1.4)

Test parsing lead notification emails forwarded from **99acres** and **MagicBricks**:

### 3.1 99acres Lead Email
```bash
curl -X POST http://localhost:3001/api/v1/webhooks/portal-email \
  -H "Content-Type: application/json" \
  -d '{
    "sender": "leads@99acres.com",
    "subject": "Enquiry for Signature Global City 79B on 99acres",
    "body": "Dear Developer,\n\nYou have received a new verified lead:\nName: Rohan Deshmukh\nContact No: +919876543333\nEmail: rohan.deshmukh@example.com\nProject: Signature Global City 79B\nConfiguration: 3 BHK\nBudget: 1.65 Cr - 1.85 Cr\nComments: Looking for immediate site visit with family."
  }'
```

### 3.2 MagicBricks Lead Email
```bash
curl -X POST http://localhost:3001/api/v1/webhooks/portal-email \
  -H "Content-Type: application/json" \
  -d '{
    "sender": "alerts@magicbricks.com",
    "subject": "MagicBricks Buyer Enquiry Alert",
    "body": "Lead details:\nBuyer Name: Ananya Sen\nMobile: 9876543444\nEmail: ananya.sen@example.com\nProject: Signature Global City 79B\nLocality: Sector 79B, Gurgaon"
  }'
```

### Verification:
1. Structured parser extracts buyer name, normalized phone (`+919876543...`), project name, configuration, and budget.
2. Lead created with source `PORTAL` and portal tag (`99acres` / `magicbricks`).
3. Outbound WhatsApp message initiated immediately mentioning the portal name.

---

## 5. Test 4: Website Chat Widget & Engine (FR-1.3)

### 4.1 Inquire via Website Chat API
```bash
curl -X POST http://localhost:3001/api/v1/chat/message \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "test_web_session_001",
    "message": "Hi, what is the starting price for 2BHK and 3BHK flats at Signature Global City 79B?"
  }'
```

**Expected Response**:
```json
{
  "sessionId": "test_web_session_001",
  "conversationId": "...",
  "leadId": "...",
  "reply": "At Signature Global City 79B, 2BHK floors (1055 sq.ft) start at ₹1.15 Cr and 3BHK floors (1525 sq.ft) start at ₹1.65 Cr...",
  "state": "DISCOVERY"
}
```

### 4.2 Save Visitor Contact Details
```bash
curl -X POST http://localhost:3001/api/v1/chat/contact \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "test_web_session_001",
    "name": "Karan Malhotra",
    "phone": "+919876543555",
    "email": "karan.malhotra@example.com"
  }'
```

### 4.3 View In Browser
Navigate to `http://localhost:3000` to interact directly with the floating bottom-right **Chat with Property AI** widget!

---

## 6. Test 5: Hot Lead Instant Alert via WhatsApp (FR-6.3)

Simulate a conversation where the buyer qualifies with high budget, near-term timeline, and BHK preference:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919876543666",
    "name": "Vikram Oberoi",
    "text": "My budget is ₹1.8 Crore. I am looking for a 3BHK+3T floor for immediate booking. Loan is already pre-approved with HDFC."
  }'
```

### Verification:
1. **Qualification Engine**: Lead is scored as `HOT` (completeness > 70%).
2. **Salesperson Instant WhatsApp Alert**:
   Dispatched to salesperson Vikram Mehta (`+919822233344`):
   ```
   🔥 *HOT LEAD INSTANT ALERT* 🔥
   A high-intent buyer just reached HOT qualification!

   👤 *Buyer:* Vikram Oberoi (+919876543666)
   🏢 *Project:* Signature Global City 79B
   💰 *Budget:* ₹1.8 Crore
   📐 *Config:* 3BHK+3T
   ⏱️ *Timeline:* Immediate
   💡 *Financing:* Pre-approved bank loan
   🎯 *Reason:* High match with property requirements

   👉 *Action:* Reply *TAKEOVER +919876543666* to pause the AI and call or chat directly with this buyer!
   ```
3. **Audit Log**: Logged with action `HOT_LEAD_ALERT_SENT`.

---

## 7. Test 6: CRM Sync (Zoho, Sheets, Generic Webhook) (FR-6.1, FR-6.2)

### 7.1 Manually Trigger CRM Sync for Any Lead
```bash
curl -X POST http://localhost:3001/api/v1/crm/sync/<LEAD_ID> \
  -H "Content-Type: application/json" \
  -d '{ "event": "lead.qualified" }'
```

### 7.2 View CRM Sync Audit Logs
```bash
curl -X GET http://localhost:3001/api/v1/crm/logs
```

**Expected Output**:
Returns recent `CRM_SYNC_LEAD_QUALIFIED` and `CRM_SYNC_LEAD_CREATED` records detailing status for:
- Zoho CRM record upsert
- Generic webhook dispatch
- Google Sheets formatted row append
