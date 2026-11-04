# Real Estate Lead Conversion Agent
## Technical Design & Architecture Document — Phase 2 (Sprints 4 & 5)

**Version:** 2.0  
**Project:** Lead Conversion Agent — India Market  
**Scope:** Phase 2 (Sprint 4: Omnichannel & CRMs, Sprint 5: Multi-Tenancy, Operations, Analytics & Billing)  
**Status:** Implemented & Verified (whatsapp-simulation branch)  
**Stack:** NestJS + Next.js 14 + PostgreSQL 16 (Neon) + Redis + BullMQ + OpenRouter/OpenAI + Meta WhatsApp Cloud API

---

### Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Overview & Architecture](#2-system-overview--architecture)
3. [End-to-End Flows (Execution Walkthroughs)](#3-end-to-end-flows)
   - [Flow A: Omnichannel Ingestion → <60s WhatsApp Outreach](#flow-a-omnichannel-ingestion--60s-whatsapp-outreach)
   - [Flow B: Grounded Website Chat Widget](#flow-b-grounded-website-chat-widget)
   - [Flow C: CRM Sync & Instant HOT Lead Alert](#flow-c-crm-sync--instant-hot-lead-alert)
   - [Flow D: Salesperson Live Inbox & Human Takeover](#flow-d-salesperson-live-inbox--human-takeover)
   - [Flow E: Site Visit Execution, Billable Audit & 18% GST Invoicing](#flow-e-site-visit-execution-billable-audit--18-gst-invoicing)
   - [Flow F: Isolated Multi-Tenant Admin Console](#flow-f-isolated-multi-tenant-admin-console)
4. [Service-by-Service Deep Dive](#4-service-by-service-deep-dive)
   - [4.1 Webhook Service & Portal Email Parser](#41-webhook-service--portal-email-parser)
   - [4.2 Website Chat Service](#42-website-chat-service)
   - [4.3 CRM Dispatcher Services (Zoho, Sheets, Webhook, HOT Alerts)](#43-crm-dispatcher-services)
   - [4.4 Admin & Project Management Service](#44-admin--project-management-service)
   - [4.5 Salesperson Inbox & Transcript Service](#45-salesperson-inbox--transcript-service)
   - [4.6 Analytics & Funnel Reporting Service](#46-analytics--funnel-reporting-service)
   - [4.7 Billing & GST Audit Service](#47-billing--gst-audit-service)
   - [4.8 Authentication Service & Multi-Tenant Separation](#48-authentication-service--multi-tenant-separation)
5. [Database Schema (All 15 Models)](#5-database-schema)
6. [Architectural Decisions & Trade-Offs](#6-architectural-decisions--trade-offs)
7. [Configuration & Environment](#7-configuration--environment)
8. [Assumptions & Limitations](#8-assumptions--limitations)

---

## 1. Executive Summary

While **Phase 1 (Sprints 1–3)** established the core WhatsApp conversational engine, lead qualification, and appointment scheduling, **Phase 2 (Sprints 4 & 5)** transforms the system from an isolated WhatsApp bot into an **Enterprise Omnichannel Sales Platform with Multi-Tenant Isolation, CRM Synchronization, Sales Operations, Analytics, and GST Billing**.

### What Phase 2 Adds

- **Omnichannel Lead Ingestion (Sprint 4):** Ingests leads from Meta Lead Ads (Facebook/Instagram), Google Search Lead Extensions, Property Portals (99acres, MagicBricks, Housing.com email parser), and an interactive Website Chat Widget.
- **Speed-to-Lead Guarantee:** Triggers automated, personalized WhatsApp re-engagement within **<60 seconds** of form submission across all external ad sources.
- **Bi-Directional CRM Sync (Sprint 4):** Automatically synchronizes qualified buyer profiles and scheduled visits to external systems (Zoho CRM, Salesforce/Generic Webhook, Google Sheets live audit).
- **Instant Salesperson Push Alerts (Sprint 4):** Dispatches high-priority WhatsApp alerts to assigned sales executives the moment a lead scores `HOT` (score ≥ 7/10).
- **True Multi-Tenancy (Sprint 5):** Partitions data across independent real estate builders and cities (e.g., **Signature Global in Gurugram** vs. **DLF Luxury Homes in Delhi**).
- **Dedicated Admin & Sales Console (Sprint 5):** Provides isolated login dashboards (`/admin`), a live Salesperson Inbox with split-screen conversation takeover, RERA project management, operational SLA configurations, full-text transcript search, and 18% GST invoicing.

### User Roles & Workspaces

| Persona | Access | Key Responsibilities |
|---------|--------|----------------------|
| **Home Buyer** | WhatsApp / Website Widget | Inquires about pricing, amenities, receives <60s outreach, books visits |
| **Sales Executive** | Web Inbox (`/admin`) & WhatsApp | Receives HOT alerts, confirms/declines visits, takes over chats from AI |
| **Developer Admin** | Isolated Portal (`/admin`) | Manages tenant projects, working hours, team roles, transcripts, and GST invoices |
| **Platform SuperAdmin** | Global Console (`/admin`) | Cross-developer performance reporting, system-wide billing, and tenant provisioning |

---

## 2. System Overview & Architecture

Phase 2 introduces a layered, event-driven architecture connecting external ad platforms, lead portals, and CRMs through queue workers and strict multi-tenant database partitions.

```mermaid
flowchart TD
    subgraph INGRESS["1. Omnichannel Ingress Layer"]
        C_WA["📱 WhatsApp Inbound\n(Meta Cloud / Gupshup / Simulator)"]
        C_META["📘 Meta Lead Ads\n(POST /webhooks/meta-leads)"]
        C_GOOG["🔍 Google Lead Forms\n(POST /webhooks/google-leads)"]
        C_PORTAL["📧 Portal Parser\n(POST /webhooks/portal-lead)"]
        C_WEB["💻 Website Chat Widget\n(POST /chat/message)"]
    end

    subgraph API_GATEWAY["2. Controllers & Ingress Routing (apps/api)"]
        W_CTRL["WebhookController"]
        WA_CTRL["WhatsAppController"]
        CHAT_CTRL["ChatController"]
        AUTH_CTRL["AuthController & RBAC"]
    end

    subgraph QUEUES["3. Redis 7 + BullMQ Queues"]
        Q_LEAD["lead-processing Queue"]
        Q_OUT["whatsapp-outbound Queue"]
        Q_FOL["followup-queue"]
        Q_VIS["visit-reminders"]
    end

    subgraph WORKERS["4. Asynchronous Queue Workers"]
        W_LEAD["LeadProcessor\n(Inbound chat, Ad forms, Opt-out)"]
        W_OUT["WhatsAppOutboundProcessor\n(Outreach within <60s & Alerts)"]
        W_FOL["FollowupProcessor\n(2h / 24h Nudges)"]
        W_VIS["VisitProcessor\n(T-24h / T-2h Reminders)"]
    end

    subgraph INTELLIGENCE["5. Core Intelligence & Multi-Tenant Services"]
        CONV_ENG["ConversationEngineService\n(State Machine & Guardrails)"]
        QUAL_SVC["QualificationService\n(7-parameter Extractor & Scorer)"]
        KNOW_SVC["KnowledgeService\n(RERA-grounded Project FAQs)"]
        AI_SVC["AIService\n(OpenRouter / OpenAI Gateway)"]
        VISIT_SVC["VisitService\n(Slot Booking & Two-Way Confirmation)"]
    end

    subgraph CRM_OUTBOX["6. CRM Sync & Push Notifications"]
        CRM_SVC["CrmService Orchestrator"]
        ZOHO["Zoho CRM Integration"]
        SHEETS["Google Sheets Export"]
        GEN_WH["HMAC Signed Webhook"]
        HOT_PUSH["🔥 Instant WhatsApp Alert\n(Dispatched to Sales Rep)"]
    end

    subgraph OPERATIONS["7. Operations, Admin & Billing Console (apps/web)"]
        ADMIN_UI["Isolated /admin Console\n(Gurugram vs. Delhi)"]
        INBOX_UI["Salesperson Live Inbox\n(Direct AI Takeover / Resume)"]
        FUNNEL_UI["Funnel & SLA Analytics\n(Attribution & Leaderboard)"]
        BILLING_UI["Billing & GST Invoices\n(18% Tax Calculation)"]
    end

    subgraph PERSISTENCE["8. Persistence Layer"]
        PG[("Neon Cloud PostgreSQL\n(15 Multi-Tenant Models)")]
        REDIS[("Redis 7 Cache\n(Locks & State)")]
    end

    INGRESS --> API_GATEWAY
    API_GATEWAY --> QUEUES
    API_GATEWAY --> INTELLIGENCE
    QUEUES --> WORKERS
    WORKERS --> INTELLIGENCE
    INTELLIGENCE --> CRM_OUTBOX
    INTELLIGENCE --> PERSISTENCE
    CRM_OUTBOX --> PERSISTENCE
    OPERATIONS --> API_GATEWAY
```

---

## 3. End-to-End Flows

### Flow A: Omnichannel Ingestion → <60s WhatsApp Outreach

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Home Buyer (Facebook / Google / 99acres)
    participant WH as WebhookController
    participant Queue as Redis (lead-processing)
    participant Worker as LeadProcessor
    participant CRM as CrmService
    participant OutQueue as Redis (whatsapp-outbound)
    participant OutWorker as WhatsAppOutboundProcessor
    participant WA as WhatsApp API (Meta Cloud)

    Buyer->>WH: Submits Lead Form (Meta/Google/Portal)
    WH->>WH: Validate signature / verify token
    WH->>Queue: Push raw lead event (source, campaign, contact)
    WH-->>Buyer: 200 OK (Instant HTTP ACK <100ms)
    
    Queue->>Worker: Consume lead-processing job
    Worker->>Worker: Upsert Contact & Lead (Deduplication by phone)
    Worker->>Worker: Resolve Tenant & Project (City/Campaign matching)
    Worker->>CRM: Trigger initial CRM sync (lead.ingested)
    Worker->>OutQueue: Schedule immediate WhatsApp outreach template (<60s)
    
    OutQueue->>OutWorker: Consume whatsapp-outbound job
    OutWorker->>WA: Send personalized WhatsApp template with project brochure link
    WA-->>Buyer: Delivers message: "Namaste Amit! Thank you for inquiring about Signature Global..."
```

1. **Submission:** A prospect submits a Facebook Lead Ad form or Google Lead Form.
2. **Immediate Ingress:** `WebhookController` receives `POST /webhooks/meta-leads` or `POST /webhooks/google-leads`.
3. **Contact Deduplication:** `Contact` table upserts by `[tenantId, phone]`. If the buyer submitted before, it links to the existing contact.
4. **Tenant & Project Routing:** The processor resolves the project and tenant ID using form metadata or city tags (`delhi` vs `gurgaon`).
5. **Speed-to-Lead Outreach:** Within `<60 seconds`, an outbound WhatsApp greeting message is queued with project highlights and an invitation to chat.

---

### Flow B: Grounded Website Chat Widget

1. **Visitor Landing:** A visitor arrives at the project landing page (`/`). They select either **DLF One Midtown (Delhi)** or **Signature Global (Gurugram)**.
2. **Contextual Widget:** `<ChatWidget />` dynamically loads the selected project's branding, welcome greeting, and quick prompt pills.
3. **Inbound Message:** The visitor clicks *"💰 What is the 4BHK starting price?"*.
4. **Chat Ingress:** `ChatController` receives `POST /chat/message` with `{ sessionId, tenantId, projectId, message }`.
5. **RERA Grounding:** `ChatService` queries `KnowledgeItem` where `projectId = project.id AND isApproved = true`.
6. **AI Response:** `AIService` generates an answer grounded strictly in verified unit pricing and metro connectivity, returning the reply to the widget within 1–2 seconds.

---

### Flow C: CRM Sync & Instant HOT Lead Alert

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Buyer
    participant Engine as ConversationEngineService
    participant Qual as QualificationService
    participant CRM as CrmService
    participant Zoho as Zoho CRM
    participant Sheets as Google Sheets
    participant OutQueue as whatsapp-outbound Queue
    actor Rep as Assigned Sales Rep

    Buyer->>Engine: "I want a 4BHK, budget 7 Cr, cash deal, ready to visit tomorrow"
    Engine->>Qual: Extract profile & score lead
    Qual-->>Engine: Score = HOT (Score: 9/10, Budget: 7 Cr, Timeline: 1 mo)
    
    Engine->>CRM: dispatchLeadQualified(leadId)
    par Parallel CRM Dispatches
        CRM->>Zoho: Push lead record to Zoho CRM API
        CRM->>Sheets: Append row to Google Sheets audit sheet
        CRM->>CRM: Emit generic signed webhook event
    end
    
    Engine->>OutQueue: Push instant HOT alert for sales rep (+919877112233)
    OutQueue->>Rep: 🚨 WhatsApp: "HOT LEAD ALERT! Siddharth Malhotra (4BHK, 7 Cr, Cash). Tap to call or take over chat."
```

---

### Flow D: Salesperson Live Inbox & Human Takeover

1. **Inquiry Display:** In the `/admin` console under **Salesperson Inbox**, active conversations are displayed with real-time lead score badges (`HOT`, `WARM`, `COLD`) and channel icons.
2. **Split-Screen View:** Clicking an inquiry loads the full dialogue transcript between the AI and the buyer.
3. **1-Click Takeover:** The salesperson clicks **"✋ Take Over from AI"**.
4. **AI Suppression:** Backend executes `POST /conversations/:id/takeover` setting `isAgentActive = false`. BullMQ pending follow-up timers are halted.
5. **Direct Human Messaging:** The salesperson types a message in the console reply box. It is dispatched to the buyer's WhatsApp as `sender: SALES_REP`.
6. **Resume AI:** When finished, the salesperson clicks **"🤖 Resume AI Agent"**, returning conversation control back to the AI.

---

### Flow E: Site Visit Execution, Billable Audit & 18% GST Invoicing

1. **Visit Booking:** A site visit is scheduled for DLF One Midtown on Wednesday at 3:00 PM.
2. **Attendance Verification:** Two hours post-visit, the sales executive confirms attendance via WhatsApp command (`COMPLETED cm...`) or via dashboard.
3. **Execution Record:** `VisitService` sets `Visit.status = COMPLETED`, `Visit.completedAt = now()`, and `Visit.isBillable = true`.
4. **Audit Trail:** A `BillingEvent` is created with `type: VISIT_FEE`, `amount: ₹2,000`, and `status: INVOICED`.
5. **Invoice Generation:** At the end of the monthly billing cycle, the developer admin clicks **"Generate Monthly Invoice"** (`POST /billing/invoices/generate`).
6. **GST Calculation:**
   $$\text{Visit Fees} = ₹2,000$$
   $$\text{18\% GST} = ₹2,000 \times 0.18 = ₹360 \quad (\text{CGST 9\%: ₹180} + \text{SGST 9\%: ₹180})$$
   $$\text{Total Invoice Amount} = ₹2,360$$
   An `Invoice` record is created in status `SENT`.

---

### Flow F: Isolated Multi-Tenant Admin Console

1. **Accessing `/admin`:** A user arrives at `/admin` without an active session.
2. **Role-Based Login Screen:** The login portal provides 1-click prefilled logins:
   - 🏢 **Signature Global (Gurugram Admin):** `admin@signatureglobal.in`
   - 🏛️ **DLF Luxury Homes (Delhi Admin):** `admin@dlfmidtown.in`
   - 👑 **Platform SuperAdmin:** `superadmin@platform.com`
3. **Strict Scoping:**
   - When signed in as **Rajesh Sharma (Gurugram Admin)**:
     - The top developer dropdown switcher is **completely hidden**.
     - All queries (`/analytics/funnel`, `/conversations/inbox`, `/projects`, `/users`, `/billing`) permanently filter by `tenantId = signature-global`.
     - Gurugram admins **cannot** see DLF leads, projects, or invoices.
   - When signed in as **Priya Narang (Delhi Admin)**:
     - The console is locked to `tenantId = dlf-delhi`.
   - When signed in as **Platform SuperAdmin**:
     - Global aggregate view across all developers, with optional developer filter dropdown.

---

## 4. Service-by-Service Deep Dive

### 4.1 Webhook Service & Portal Email Parser

**Module Path:** `apps/api/src/modules/webhook/`  
**Controllers:** [`WebhookController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/webhook/webhook.controller.ts)  
**Services:** [`WebhookService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/webhook/webhook.service.ts)

- **Meta Lead Ads:** Validates `hub.challenge` during verification. Handles `POST /webhooks/meta-leads` by extracting leadgen ID, retrieving form field answers (Full Name, Phone, Email, Budget), and queuing immediate outreach.
- **Google Lead Forms:** Ingests `POST /webhooks/google-leads` with `google_key` validation. Normalizes Google form question columns into standard contact and qualification objects.
- **Portal Email Parser:** Ingests inquiry formats from 99acres, MagicBricks, and Housing.com at `POST /webhooks/portal-lead`. Parses unstructured email text bodies using regular expressions to extract applicant phone, email, project name, and configuration requested.

---

### 4.2 Website Chat Service

**Module Path:** `apps/api/src/modules/conversation/`  
**Controllers:** [`ChatController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/conversation/chat.controller.ts)  
**Services:** [`ChatService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/conversation/chat.service.ts)

- Manages anonymous and registered visitor web conversations via `sessionId`.
- Extracts visitor contact details (`POST /chat/contact`) and dynamically links the web thread to a `Contact` and `Lead` entity.
- Grounds AI replies with the project's approved FAQs and unit pricing bands.
- Enforces conversation history truncation (last 12 messages) to optimize prompt token usage and latency.

---

### 4.3 CRM Dispatcher Services

**Module Path:** `apps/api/src/modules/crm/`  
**Services:** [`CrmService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/crm/crm.service.ts), [`ZohoCrmService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/crm/zoho-crm.service.ts), [`GoogleSheetsService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/crm/google-sheets.service.ts), [`GenericWebhookService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/crm/generic-webhook.service.ts)

- **Central Orchestrator:** `CrmService.dispatchSync(event, leadId)` acts as the event dispatcher triggered whenever a lead is qualified, scored, or books a site visit.
- **Zoho CRM:** Handles OAuth2 token refresh against `accounts.zoho.in` and `accounts.zoho.com`. Upserts lead records into Zoho's Leads module with qualification score, budget, and timeline.
- **Google Sheets:** Appends live tabular audit rows with timestamp, buyer name, phone, lead score, BHK, and visit status.
- **Generic Webhook:** Dispatches signed HMAC-SHA256 payloads to builder-configured webhooks for LeadSquared or custom internal ERPs.
- **HOT Alert Push:** Formats and queues a high-priority WhatsApp template sent to the assigned sales executive's personal phone number upon qualification score ≥ 7.

---

### 4.4 Admin & Project Management Service

**Module Path:** `apps/api/src/modules/admin/`  
**Controllers:** [`TenantController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/admin/tenant.controller.ts), [`ProjectController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/admin/project.controller.ts), [`UserController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/admin/user.controller.ts)  
**Services:** [`AdminService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/admin/admin.service.ts)

- **Tenant Settings (FR-7.2):** CRUD endpoints for builder business profiles, WhatsApp business numbers, and operational working hours (e.g., `09:00 - 19:00 IST`).
- **Project CRUD (FR-7.1):** Endpoints managing real estate developments, configurations (`type`, `area`, `priceRange`), amenities, payment schemes, and RERA IDs.
- **Team & RBAC (FR-7.3):** Manages user accounts, active statuses, and assignment roles (`PLATFORM_ADMIN`, `CUSTOMER_ADMIN`, `SALES_MANAGER`, `SALES_EXECUTIVE`).

---

### 4.5 Salesperson Inbox & Transcript Service

**Module Path:** `apps/api/src/modules/conversation/`  
**Controllers:** [`ConversationController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/conversation/conversation.controller.ts)  
**Services:** [`ConversationService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/conversation/conversation.service.ts)

- **Sales Inbox (`GET /conversations/inbox`):** Returns active conversation queues with associated contact names, qualification scores, channel source, and human takeover flags.
- **Human Takeover (`POST /conversations/:id/takeover`):** Sets `isAgentActive` flag to false, safely pausing automated AI responses.
- **Searchable Transcripts (`GET /conversations/transcripts`):** Multi-tenant full-text search filtering across contact phone, name, and message strings using case-insensitive PostgreSQL matching.

---

### 4.6 Analytics & Funnel Reporting Service

**Module Path:** `apps/api/src/modules/analytics/`  
**Controllers:** [`AnalyticsController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/analytics/analytics.controller.ts)  
**Services:** [`AnalyticsService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/analytics/analytics.service.ts)

- **Funnel Metrics (FR-8.1):** Aggregates conversion stages (`Total Leads -> Replied -> Qualified -> Visit Requested -> Confirmed -> Completed`).
- **Source Breakdown (FR-8.2):** Performance attribution across WhatsApp, Meta Ads, Google Ads, Portals, and Website Chat.
- **Sales Rep Leaderboard (FR-8.3):** Tracks assigned leads, upcoming visits, completed visits, and conversion percentages per salesperson.
- **Overview SLA KPIs:** Monitors `<6 second` first-response compliance and qualification rates.

---

### 4.7 Billing & GST Audit Service

**Module Path:** `apps/api/src/modules/billing/`  
**Controllers:** [`BillingController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/billing/billing.controller.ts)  
**Services:** [`BillingService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/billing/billing.service.ts)

- **Billable Visit Auditing (FR-9.2):** Automatically logs billable events only for verified completed site visits (`VisitStatus.COMPLETED`).
- **GST Invoicing Engine (FR-9.1, FR-9.3):** Computes monthly invoices:
  $$\text{Subtotal} = \text{Completed Visits} \times \text{Visit Fee}$$
  $$\text{GST (18\%)} = \text{Subtotal} \times 0.18$$
  $$\text{Total Payable} = \text{Subtotal} + \text{GST}$$
- **Simulated PDF Generation:** Generates downloadable invoice summaries with line-item breakdowns, tax details, and status tracking (`DRAFT`, `SENT`, `PAID`).

---

### 4.8 Authentication Service & Multi-Tenant Separation

**Module Path:** `apps/api/src/modules/auth/`  
**Controllers:** [`AuthController`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/auth/auth.controller.ts)  
**Services:** [`AuthService`](file:///mnt/e/FPA/Real_Estate/lead-conversion-agent/apps/api/src/modules/auth/auth.service.ts)

- Signs JWT tokens containing `{ sub, email, role, tenantId }`.
- Returns user profile along with nested tenant metadata (`slug`, `name`, `city`, `state`).
- Supports 1-click prefilled logins for demo testing while enforcing database-level tenant isolation in production.

---

## 5. Database Schema

The production schema runs on **PostgreSQL 16 (Neon Cloud)** with **Prisma ORM** across 15 models.

### Entity Relationship Diagram

```mermaid
erDiagram
    Tenant ||--o{ Project : owns
    Tenant ||--o{ User : employs
    Tenant ||--o{ Contact : maintains
    Tenant ||--o{ Lead : manages
    Tenant ||--o{ BillingEvent : bills
    Tenant ||--o{ Invoice : invoices
    Tenant ||--o{ WebhookEvent : logs
    Tenant ||--o{ AuditLog : records

    Project ||--o{ Lead : associates
    Project ||--o{ VisitRequest : schedules
    Project ||--o{ Visit : hosts
    Project ||--o{ KnowledgeItem : contains

    Contact ||--o{ Lead : initiates
    
    User ||--o{ Lead : assigned
    User ||--o{ VisitRequest : confirms
    User ||--o{ Visit : attends
    
    Lead ||--o| QualificationProfile : qualifies
    Lead ||--o{ Conversation : holds
    Lead ||--o{ VisitRequest : requests
    Lead ||--o{ Visit : executes
    
    Conversation ||--o{ Message : contains
    
    VisitRequest ||--o| Visit : fulfills
    Visit ||--o{ BillingEvent : generates
    Invoice ||--o{ BillingEvent : aggregates
```

### Models Summary

| Model | Purpose | Key Fields | Introduced In |
|-------|---------|------------|---------------|
| `Tenant` | Real estate builder account | `id`, `name`, `slug`, `settings` (JSON) | Phase 1 |
| `Project` | Property development | `id`, `tenantId`, `name`, `reraId`, `configurations`, `status` | Phase 1 |
| `User` | Internal sales rep / admin | `id`, `tenantId`, `email`, `role`, `isActive` | Phase 1 |
| `Contact` | Deduplicated individual buyer | `id`, `tenantId`, `phone`, `email`, `name`, `source` | **Phase 2** |
| `Lead` | Project inquiry instance | `id`, `tenantId`, `contactId`, `projectId`, `source`, `status` | Phase 1 |
| `QualificationProfile` | AI-extracted buyer attributes | `id`, `leadId`, `budget`, `configuration`, `score`, `completeness` | Phase 1 |
| `Conversation` | Dialogue thread | `id`, `leadId`, `channel`, `isAgentActive`, `state` | Phase 1 |
| `Message` | Individual chat record | `id`, `conversationId`, `direction`, `sender`, `content` | Phase 1 |
| `VisitRequest` | Site visit booking request | `id`, `leadId`, `projectId`, `status`, `requestedSlot` | Phase 1 |
| `Visit` | Executed site visit record | `id`, `leadId`, `projectId`, `status`, `isBillable`, `completedAt` | **Phase 2** |
| `BillingEvent` | Per-visit fee audit entry | `id`, `tenantId`, `visitId`, `amount`, `status` | **Phase 2** |
| `Invoice` | Monthly tax invoice | `id`, `tenantId`, `visitFeeTotal`, `gstAmount`, `totalAmount`, `status` | **Phase 2** |
| `KnowledgeItem` | RERA FAQ knowledge item | `id`, `projectId`, `category`, `question`, `answer`, `isApproved` | Phase 1 |
| `WebhookEvent` | Inbound webhook audit log | `id`, `tenantId`, `source`, `rawPayload`, `status` | Phase 1 |
| `AuditLog` | System audit ledger | `id`, `tenantId`, `action`, `entityId`, `details` | **Phase 2** |

---

## 6. Architectural Decisions & Trade-Offs

### 6.1 Multi-Tenant Data Isolation

| Approach | Pros | Cons | Recommendation |
|----------|------|------|----------------|
| **Shared Database, Shared Schema (`tenantId` column)** | Efficient pooling, low cost, easy cross-tenant migrations | Requires strict application-level query scoping | **Adopted.** Used with Prisma query filters to guarantee tenant separation. |
| **Schema-per-Tenant** | Stronger isolation, separate table spaces | High migration complexity as tenant count scales past 50 | Not needed for current stage. |
| **Database-per-Tenant** | Total physical isolation | Cost-prohibitive for 100+ small developers, complex connection pooling | Overkill for MVP & Pilot. |

---

### 6.2 Speed-to-Lead (<60s WhatsApp Outreach)

| Approach | Pros | Cons | Recommendation |
|----------|------|------|----------------|
| **Asynchronous BullMQ Queue** | Webhooks return `200 OK` in <100ms; outbound worker retries with backoff | Requires Redis dependency | **Adopted.** Prevents webhook timeouts from Meta/Google and guarantees delivery. |
| **Synchronous In-Request Call** | Simpler code | Webhook timeout causes Meta to retry duplicate leads; API hangs during LLM generation | Strongly discouraged. |

---

### 6.3 Commercial Model (Outcome-Based Billing)

| Model | Pricing Basis | Real Estate Builder Acceptance | Recommendation |
|-------|---------------|-------------------------------|----------------|
| **Software SaaS Fee Only** | Fixed ₹50,000 / month | High friction; builders hesitant to pay without guaranteed leads | Difficult to sell initially. |
| **Per-Lead Fee** | ₹100 per raw lead | Low trust; builders complain of junk leads from Facebook | High dispute rate. |
| **Verified Site Visit Fee + 18% GST** | ₹1,500 – ₹2,500 per attended site visit | **Highest builder alignment.** Builders pay only when a verified buyer arrives at the site. | **Adopted.** Matches Indian real estate sales cycle. |

---

## 7. Configuration & Environment

### Complete Environment Variable Reference

```ini
# Core Environment
ENVIRONMENT=development
DEBUG=true
PORT=3001
API_PREFIX=api/v1
CORS_ORIGINS=["http://localhost:3000","http://localhost:3001"]

# Database & Cache
DATABASE_URL="postgresql://user:pass@host/neondb?sslmode=require&connect_timeout=30"
REDIS_URL="redis://localhost:6379/0"

# Authentication
JWT_SECRET="dev-only-change-me"
JWT_EXPIRATION="7d"

# LLM Gateway (OpenRouter or Direct OpenAI)
LLM_PROVIDER=openai
OPENAI_BASE_URL="https://openrouter.ai/api/v1"
OPENAI_API_KEY="sk-or-v1-..."
OPENAI_MODEL="cohere/north-mini-code:free"
OPENAI_MAX_TOKENS=2048

# WhatsApp Provider Configuration ('meta' | 'gupshup' | 'simulator')
WHATSAPP_PROVIDER=meta
META_PHONE_NUMBER_ID="1430962890096934"
META_ACCESS_TOKEN="EAAV..."
META_VERIFY_TOKEN="lead_agent_verify_token_123"

# Google Lead Forms Key
GOOGLE_LEAD_SECRET_KEY="google_lead_secret_key_123"

# CRM Credentials (Live or Simulator)
ZOHO_CLIENT_ID="1000.XXXX"
ZOHO_CLIENT_SECRET="xxxx"
ZOHO_REFRESH_TOKEN="1000.xxxx"
GOOGLE_SHEETS_SPREADSHEET_ID="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
GENERIC_WEBHOOK_URL="https://webhook.site/test"
GENERIC_WEBHOOK_SECRET="whsec_realestate_secret"
```

---

## 8. Assumptions & Limitations

### Assumptions
1. **WhatsApp Meta Business Verification:** Builders have approved Meta WhatsApp Business Accounts (WABA) or use registered Gupshup BSPs.
2. **Indian Tax Compliance:** All invoicing conforms to the 18% GST standard (9% CGST + 9% SGST for intra-state, 18% IGST for inter-state).
3. **Operating Hours:** Site visit appointments are strictly constrained between `09:00` and `19:30` IST unless overridden in tenant settings.

### Current Limitations & Phase 3 Roadmap
| Feature Area | Current Status | Phase 3 Target |
|--------------|----------------|----------------|
| **WhatsApp Templates** | Text-based notifications via simulator/Meta API | Submit formal Meta HSM approval templates for 24h outreach |
| **Voice Inquiries** | Incoming voice notes are ignored | Integrate OpenAI Whisper for Hinglish voice note transcription |
| **Payment Gateway** | Simulated GST invoice generation | Direct Razorpay integration for online booking token payments |
| **CRM OAuth UI** | Configuration via environment variables | Self-serve OAuth connection buttons within `/admin` Settings |

---

**Document Version:** 2.0  
**Status:** Phase 2 Complete (Sprints 4 & 5 Verified)  
**Maintained By:** Lead Conversion Agent Team
