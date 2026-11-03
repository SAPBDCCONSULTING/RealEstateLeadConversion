# Real Estate Lead Conversion Agent — Architecture & Workflow Deep Dive

This document provides a comprehensive architectural blueprint and end-to-end execution walkthrough of the **Real Estate Lead Conversion Agent (LCA)** codebase as implemented through **Phase 2 Sprint 4**.

---

## 1. High-Level System Architecture

```mermaid
flowchart TD
    subgraph CHANNELS["1. Omnichannel Ingress"]
        C_WA["📱 WhatsApp\n(Meta Cloud / Gupshup / Simulator)"]
        C_META["📘 Meta Lead Ads\n(Facebook / Instagram forms)"]
        C_GOOG["🔍 Google Ads\n(Lead Form Extensions)"]
        C_PORTAL["📧 Portals (Email Parser)\n(99acres / MagicBricks / Housing)"]
        C_WEB["💻 Website Chat Widget\n(Next.js 14 Floating Widget)"]
    end

    subgraph INGRESS["2. Ingress & Controllers (apps/api)"]
        W_CTRL["WebhookController\n/webhooks/*"]
        WA_CTRL["WhatsAppController\n/whatsapp/*"]
        CHAT_CTRL["ChatController\n/chat/*"]
    end

    subgraph QUEUES["3. Reliable Queues Layer (Redis + BullMQ)"]
        Q_IN["lead-processing Queue"]
        Q_OUT["whatsapp-outbound Queue"]
        Q_FOL["followup-queue"]
        Q_VIS["visit-reminders"]
    end

    subgraph WORKERS["4. Asynchronous Queue Workers"]
        W_LEAD["LeadProcessor\n(Inbound chats & Sales commands)"]
        W_OUT["WhatsAppOutboundProcessor\n(Retries & Delivery Receipts)"]
        W_FOL["FollowupProcessor\n(Silent buyer nudges)"]
        W_VIS["VisitProcessor\n(24h / 2h Reminders)"]
    end

    subgraph CORE["5. Core Intelligence & Business Services"]
        CONV_ENG["ConversationEngineService\n(State Machine + Context Builder)"]
        QUAL_SVC["QualificationService\n(7-parameter Extractor + Scorer)"]
        KNOW_SVC["KnowledgeService\n(RERA-grounded FAQ & Unit Specs)"]
        VISIT_SVC["VisitService\n(Slot Booking & Salesperson Rep Assignment)"]
        AI_SVC["AIService\n(OpenRouter / OpenAI Gateway)"]
    end

    subgraph CRM_OUT["6. CRM & Notification Outbox"]
        CRM_SVC["CrmService Orchestrator"]
        ZOHO["Zoho CRM Integration"]
        SHEETS["Google Sheets Export"]
        GEN_WH["Generic Signed Webhook"]
        HOT_ALERT["🔥 Instant WhatsApp Alert\n(Dispatched to Sales Rep)"]
    end

    subgraph DATA["7. Data Stores & External APIs"]
        PG[("Neon Cloud PostgreSQL\n(15 Prisma Models)")]
        REDIS[("Redis Cache\n(BullMQ & Locks)")]
        LLM["OpenRouter / OpenAI\n(Cohere / GPT-4o-mini)"]
    end

    %% Connections
    C_WA --> WA_CTRL
    C_META --> W_CTRL
    C_GOOG --> W_CTRL
    C_PORTAL --> W_CTRL
    C_WEB --> CHAT_CTRL

    WA_CTRL -->|Enqueue| Q_IN
    Q_IN --> W_LEAD
    W_LEAD --> CONV_ENG

    CHAT_CTRL -->|Synchronous Realtime| CORE
    W_CTRL -->|Async Lead Outreach| Q_OUT
    W_CTRL -->|Lifecycle Event| CRM_SVC

    CONV_ENG <--> QUAL_SVC
    CONV_ENG <--> KNOW_SVC
    CONV_ENG <--> VISIT_SVC
    CONV_ENG <--> AI_SVC
    QUAL_SVC --> AI_SVC

    CORE --> PG
    QUEUES --> REDIS
    AI_SVC --> LLM

    QUAL_SVC -->|Scored HOT/WARM/COLD| CRM_SVC
    QUAL_SVC -->|HOT Score Trigger| HOT_ALERT
    CRM_SVC --> ZOHO
    CRM_SVC --> SHEETS
    CRM_SVC --> GEN_WH

    CONV_ENG -->|Queue Outbound Reply| Q_OUT
    VISIT_SVC -->|Schedule 24h/2h Reminders| Q_VIS
    CONV_ENG -->|Schedule Nudge Step 1-3| Q_FOL

    Q_OUT --> W_OUT
    W_OUT -->|WhatsApp API| C_WA
```

---

## 2. Walkthrough: What Happened in Your Terminal Log

When you typed `"💰 What is the 2BHK starting price?"` into the website chat widget, here is the exact step-by-step workflow that executed:

```mermaid
sequenceDiagram
    autonumber
    actor Visitor as Website Buyer
    participant Web as Next.js Widget
    participant API as ChatController & ChatService
    participant DB as PostgreSQL (Prisma)
    participant AI as AIService (OpenRouter)
    participant Qual as QualificationService
    participant CRM as CrmService
    participant Know as KnowledgeService

    Visitor->>Web: Clicks "💰 What is the 2BHK starting price?"
    Web->>API: POST /api/v1/chat/message { sessionId, message }
    
    Note over API,DB: 1. Contact & Lead Deduplication
    API->>DB: Upsert Contact & find/create Lead (source: WEBSITE)
    API->>DB: Find or create Conversation (channel: WEBSITE_CHAT)
    API->>DB: Save Inbound Message to DB
    API->>DB: Load last 12 chat messages (conversation history)

    Note over API,Qual: 2. Qualification & Extraction (LLM Call #1)
    API->>Qual: extractAndScoreFromConversation(messages)
    Qual->>AI: extractQualificationData(messages)
    AI->>AI: OpenRouter API: cohere/north-mini-code (JSON format)
    AI-->>Qual: Extracted: { configuration: "2BHK", budget: null, timeline: null }
    Qual->>Qual: computeScore() -> Score: COLD (14% complete)
    Qual->>DB: Upsert QualificationProfile (score: COLD, completeness: 14%)
    Qual-->>API: Profile updated

    Note over Qual,CRM: 3. CRM Lifecycle Synchronization
    Qual->>CRM: syncLeadLifecycle('lead.qualified', leadId)
    CRM->>CRM: ZohoCrmService (synced or simulation logged)
    CRM->>CRM: GenericWebhookService (dispatched with HMAC)
    CRM->>CRM: GoogleSheetsService (appended flat qualification row)
    CRM->>DB: Record AuditLog (CRM_SYNC_LEAD_QUALIFIED)

    Note over API,AI: 4. RERA Grounded Generation (LLM Call #2)
    API->>Know: getContextForProject(projectId)
    Know->>DB: Fetch approved Knowledge Items
    DB-->>Know: [PRICING] 2BHK floors start at ₹1.15 Cr (1055 sq.ft)...
    API->>AI: generateReply(prompt + knowledgeContext + history)
    AI->>AI: OpenRouter API: cohere/north-mini-code (Prompt generation)
    AI-->>API: "At Signature Global City 79B, 2BHK independent floors start at ₹1.15 Cr..."

    Note over API,Visitor: 5. Persistence & Delivery
    API->>DB: Save Outbound Message (status: DELIVERED)
    API-->>Web: Return JSON { reply, sessionId, score, state }
    Web-->>Visitor: Displays AI message with RERA pricing facts
```

---

## 3. Omnichannel Ingress Workflow

Every channel is ingested through dedicated endpoints, deduplicated against existing contacts by phone number, and linked to the active real estate project:

```mermaid
flowchart LR
    subgraph INGRESS_FLOW["Omnichannel Ingestion Matrix"]
        M1["📘 Meta Ads Webhook\nPOST /webhooks/meta-ads"]
        M2["🔍 Google Forms Webhook\nPOST /webhooks/google-forms"]
        M3["📧 Portal Email Webhook\nPOST /webhooks/portal-email"]
        M4["📱 WhatsApp Webhook\nPOST /whatsapp/webhook"]
        M5["💻 Website Chat\nPOST /chat/message"]
    end

    subgraph NORMALIZER["Normalization & Resolution"]
        NORM["Phone Normalizer (+91 E.164)\nProject & Tenant Resolver"]
    end

    subgraph STORAGE["Database Records"]
        CONTACT["Contact (Deduplicated by phone)"]
        LEAD["Lead (Source tagged: META, GOOGLE, PORTAL, WHATSAPP, WEBSITE)"]
        CONV["Conversation (channel: WHATSAPP or WEBSITE_CHAT)"]
    end

    subgraph OUTREACH["Immediate Outreach SLA (<60s)"]
        GREET["Automated Personalized Greeting\nEnqueued to whatsapp-outbound"]
    end

    M1 --> NORM
    M2 --> NORM
    M3 --> NORM
    M4 --> NORM
    M5 --> NORM

    NORM --> CONTACT
    CONTACT --> LEAD
    LEAD --> CONV
    LEAD -.->|For Meta / Google / Portals| GREET
```

---

## 4. Conversation State Machine & Visit Scheduling

The AI guides the buyer through a structured state machine with strict safety guardrails:

```mermaid
stateDiagram-v2
    [*] --> GREETING: First message received
    GREETING --> DISCOVERY: AI disclosure + Greeting sent
    DISCOVERY --> QUALIFYING: Buyer states preference / asks project questions
    QUALIFYING --> PROPERTY_DISCUSSION: Budget, configuration & timeline captured
    PROPERTY_DISCUSSION --> VISIT_PROPOSAL: Buyer expresses visit intent or high score
    
    VISIT_PROPOSAL --> VISIT_CONFIRMED: Sales rep confirms slot
    VISIT_PROPOSAL --> VISIT_PROPOSAL: Sales rep declines (offers new slots)

    state "HUMAN TAKEOVER" as HANDED_OFF
    DISCOVERY --> HANDED_OFF: Buyer requests human / angry
    QUALIFYING --> HANDED_OFF: Objection / Out of scope question
    PROPERTY_DISCUSSION --> HANDED_OFF: Salesperson sends 'TAKEOVER <phone>'

    HANDED_OFF --> DISCOVERY: Salesperson sends 'RESUME <phone>'

    VISIT_CONFIRMED --> FOLLOW_UP: Post-visit feedback or no-show rebooking
    FOLLOW_UP --> CLOSED: Deal closed or buyer opts out
```

### Salesperson WhatsApp Command Control
A salesperson can manage everything directly from their own WhatsApp without logging into an admin portal:
- `CONFIRM <visitId>`: Approves site visit. System sends location pin + Google Maps link to buyer.
- `DECLINE <visitId> [reason]`: Rejects slot. AI asks buyer for an alternate date.
- `TAKEOVER <phone>`: Pauses AI immediately. Salesperson chats directly with the buyer.
- `RESUME <phone>`: Re-enables automated AI responses.
- `COMPLETED <visitId>`: Marks visit attended (records billable visit event).
- `NOSHOW <visitId>`: Marks buyer absent; triggers automated rebooking offer.

---

## 5. Hot Lead Instant Alert & CRM Handoff (Sprint 4)

When a lead qualifies with high purchasing intent (e.g. Budget > ₹1.5 Cr, 3BHK, immediate timeline, pre-approved loan):

```mermaid
flowchart TD
    QUAL_CHECK{"Is Qualification Score == HOT?"}
    
    QUAL_CHECK -->|YES| HOT_FLOW["🔥 Hot Lead Protocol"]
    QUAL_CHECK -->|NO (WARM/COLD)| STD_FLOW["Standard CRM Sync"]

    subgraph HOT_PROTOCOL["Instant Sales Notification"]
        HOT_FLOW --> REP_RESOLVE["Lookup Assigned Sales Executive\n(e.g., Vikram Mehta: +919822233344)"]
        REP_RESOLVE --> WA_PUSH["WhatsApp Push Alert:\n• Buyer Name & Phone\n• Budget & BHK config\n• Timeline & Financing\n• 'Reply TAKEOVER <phone>' shortcut"]
        WA_PUSH --> AUDIT["Record AuditLog: HOT_LEAD_ALERT_SENT"]
    end

    subgraph CRM_HANDOFF["Multi-Destination CRM Sync"]
        STD_FLOW --> CRM_DISPATCH["CrmService.syncLeadLifecycle('lead.qualified')"]
        HOT_FLOW --> CRM_DISPATCH
        
        CRM_DISPATCH --> Z1["Zoho CRM: Upsert Lead to Leads Module"]
        CRM_DISPATCH --> Z2["Generic Webhook: POST with HMAC-SHA256 signature"]
        CRM_DISPATCH --> Z3["Google Sheets: Append formatted 17-column row"]
    end
```

---

## 6. Codebase Directory & Module Map

| Module | Location | Primary Responsibilities |
|---|---|---|
| **`webhook`** | `apps/api/src/modules/webhook/` | Meta Lead Ads, Google Forms, and Portal Email parsers (`99acres`, `MagicBricks`, `Housing`). Triggers <60s WhatsApp outreach. |
| **`conversation`** | `apps/api/src/modules/conversation/` | State machine, prompt construction, website chat engine (`ChatService` & `ChatController`), and outbound dispatcher. |
| **`qualification`** | `apps/api/src/modules/qualification/` | 7-parameter buyer extraction, deterministic scoring (`HOT`, `WARM`, `COLD`), and hot alert trigger. |
| **`crm`** | `apps/api/src/modules/crm/` | Integration orchestrator for **Zoho CRM**, **Generic Webhooks (HMAC)**, and **Google Sheets**. |
| **`ai`** | `apps/api/src/modules/ai/` | OpenAI/OpenRouter gateway, Hinglish system prompts, RERA compliance checks, and JSON response extractors. |
| **`knowledge`** | `apps/api/src/modules/knowledge/` | Project pricing, configurations, possession dates, payment plans, and amenities retrieval. |
| **`visit`** | `apps/api/src/modules/visit/` | Site visit booking, round-robin salesperson assignment, confirmation workflow, and reminder queues. |
| **`whatsapp`** | `apps/api/src/modules/whatsapp/` | Meta Cloud API / Gupshup connector, HMAC signature validation, and dev simulator. |
| **`followup`** | `apps/api/src/modules/followup/` | BullMQ delayed jobs for silent lead nudges (configurable count & intervals). |
| **`web`** | `apps/web/src/` | Next.js 14 frontend featuring the embeddable `<ChatWidget />` floating UI component. |
