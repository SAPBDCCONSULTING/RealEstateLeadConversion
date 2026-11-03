# Phase 2 — Sprint 5: Testing & Verification Guide

This guide covers testing and verifying all capabilities implemented in **Sprint 5 (Admin Dashboard, Multi-Tenant Support & Reporting)**:
- **Multi-Tenant Operations:** Gurugram (`Signature Global`) vs. Delhi (`DLF Luxury Homes`)
- **Task 2.8:** Admin project management CRUD (FR-7.1)
- **Task 2.9:** Operational configuration & working hours (FR-7.2)
- **Task 2.10:** Team & user role management (FR-7.3)
- **Task 2.11:** Salesperson web inbox & direct human takeover (FR-6.4)
- **Task 2.12:** Funnel metrics dashboard (FR-8.1)
- **Task 2.13:** Performance reporting by source & salesperson (FR-8.2, FR-8.3)
- **Task 2.14:** Searchable conversation transcript viewer (FR-8.4)
- **Task 2.15:** Billing module, verified billable visits & GST invoice generation (FR-9.1 to FR-9.3)

---

## 1. Startup & Web Dashboard Access

Start the API and Web apps:

```bash
cd lead-conversion-agent

# Terminal 1: Start API server (port 3001)
npm run dev:api

# Terminal 2: Start Web Dashboard (port 3000)
npm run dev:web
```

Open your browser to:
- **Home & Live Chat Widget:** `http://localhost:3000`
- **Admin & Operations Console:** `http://localhost:3000/admin`

---

## 2. Test 1: Multi-Tenant Switching (Gurugram vs Delhi)

### In the Web UI:
1. At the top of `http://localhost:3000/admin`, click the **Select City / Developer** dropdown:
   - 🏙️ **Signature Global Developers (Gurugram)**
   - 🏛️ **DLF Luxury Homes (Delhi)**
   - 🌐 **All Developers (Platform Admin)**
2. Observe how the KPIs, assigned leads, projects, team members, and billing metrics update instantly to reflect that developer's isolated data.

### Via API:
```bash
# List all active tenants
curl -X GET http://localhost:3001/api/v1/tenants

# Filter projects by Gurugram tenant
curl -X GET "http://localhost:3001/api/v1/projects?tenantId=<GURUGRAM_TENANT_ID>"

# Filter projects by Delhi tenant
curl -X GET "http://localhost:3001/api/v1/projects?tenantId=<DELHI_TENANT_ID>"
```

---

## 3. Test 2: Funnel Dashboard & Analytics (Tasks 2.12 & 2.13)

### Via API:
```bash
# 1. Fetch Funnel Conversion (Leads -> Replied -> Qualified -> Visits Requested -> Confirmed -> Completed)
curl -X GET http://localhost:3001/api/v1/analytics/funnel

# 2. Performance by lead source (WhatsApp, Meta, Google, Portals, Website)
curl -X GET http://localhost:3001/api/v1/analytics/performance

# 3. Salesperson conversion leaderboard
curl -X GET http://localhost:3001/api/v1/analytics/sales-team
```

### Verification:
- Returns stage-by-stage counts and conversion percentages.
- Calculates overall funnel conversion from ingested lead to completed visit.

---

## 4. Test 3: Salesperson Web Inbox & Human Takeover (Task 2.11)

### 4.1 View Inbox Items
```bash
curl -X GET http://localhost:3001/api/v1/conversations/inbox
```
Returns active leads, buyer phone numbers, qualification scores (`HOT`, `WARM`, `COLD`), and latest visit request status.

### 4.2 Pause AI Agent (Takeover) via Web
```bash
curl -X PATCH http://localhost:3001/api/v1/conversations/<CONVERSATION_ID>/handoff
```
**Verification**: Conversation state updates to `HANDED_OFF`, `isAgentActive: false`. When the buyer sends further messages, the AI remains silent.

### 4.3 Resume AI Agent
```bash
curl -X PATCH http://localhost:3001/api/v1/conversations/<CONVERSATION_ID>/resume
```
**Verification**: `isAgentActive: true`, AI automated replies resume.

### 4.4 Send Direct Salesperson Message
```bash
curl -X POST http://localhost:3001/api/v1/conversations/<CONVERSATION_ID>/messages \
  -H "Content-Type: application/json" \
  -d '{
    "direction": "OUTBOUND",
    "sender": "HUMAN_AGENT",
    "content": "Hello! Vikram from Signature Global here. I will personally guide you through the 3BHK sample flat this Saturday."
  }'
```

---

## 5. Test 4: Project Management CRUD (Task 2.8)

### 5.1 Create a New Project
```bash
curl -X POST http://localhost:3001/api/v1/projects \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "<TENANT_ID>",
    "name": "DLF Cyber Independent Floors",
    "reraId": "DLRERA2024P0088",
    "city": "Delhi",
    "state": "Delhi",
    "location": "Near Aerocity & NH-48",
    "configurations": [
      { "type": "3BHK", "priceRange": "₹2.8 Cr - ₹3.1 Cr", "area": "1850 sq.ft" }
    ],
    "amenities": ["Clubhouse", "Gated Security", "EV Charging"]
  }'
```

### 5.2 Update Configuration & Pricing
```bash
curl -X PUT http://localhost:3001/api/v1/projects/<PROJECT_ID> \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Updated luxury specifications and club access included."
  }'
```

---

## 6. Test 5: Operational Rules & Escalation Timers (Task 2.9)

Update tenant operational settings:

```bash
curl -X PATCH http://localhost:3001/api/v1/tenants/<TENANT_ID>/settings \
  -H "Content-Type: application/json" \
  -d '{
    "workingHours": {
      "start": "09:00",
      "end": "20:00",
      "timezone": "Asia/Kolkata"
    },
    "qualificationRules": {
      "hotThreshold": 8
    },
    "escalationTimers": {
      "salespersonConfirmationTimeoutMinutes": 25
    }
  }'
```

---

## 7. Test 6: Searchable Transcripts Viewer (Task 2.14)

Search conversation history across all messages:

```bash
# Search transcripts mentioning pricing or flats
curl -X GET "http://localhost:3001/api/v1/conversations/transcripts?query=price"

# Filter flagged escalations (human takeover active)
curl -X GET "http://localhost:3001/api/v1/conversations/transcripts?flaggedOnly=true"
```

---

## 8. Test 7: Billing Module & 18% GST Invoicing (Task 2.15)

### 8.1 View Billing Summary
```bash
curl -X GET http://localhost:3001/api/v1/billing/summary
```
**Expected Output**:
```json
{
  "totalVisitsCount": 3,
  "pendingVisitFees": 1500,
  "subscriptionPlan": "Developer Pro Tier",
  "subscriptionMonthlyFee": 49999,
  "currency": "INR",
  "gstRate": "18%",
  "estimatedCurrentMonthTotal": 60769
}
```

### 8.2 Generate Monthly Invoice
```bash
curl -X POST http://localhost:3001/api/v1/billing/invoices/generate \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "<TENANT_ID>",
    "periodStart": "2026-11-01T00:00:00.000Z",
    "periodEnd": "2026-11-30T23:59:59.000Z"
  }'
```

**Verification**: Computes total completed visits × ₹500 fee + 18% GST and returns structured invoice with `status: DRAFT`.
