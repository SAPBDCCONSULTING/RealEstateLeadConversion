# Real Estate Lead Conversion Agent
## Build Specification, Architecture & Scenario Guide

**Version:** 1.0  
**Purpose:** Complete technical specification for what to build  
**Branch:** `whatsapp-simulation`  
**Stack:** NestJS + Next.js + PostgreSQL 16 + Redis + BullMQ + OpenAI + WhatsApp API

---

## 1. What to Build (Executive Summary)

You are building an AI-powered WhatsApp sales assistant for Indian real estate. The system has **two entry points**:

1. **External Flow** — Buyer messages on WhatsApp (or submits Meta Ads / Google Forms lead). System auto-responds, qualifies, books visits, and follows up.
2. **UI Flow** — Sales agent or admin logs into a Next.js dashboard to monitor leads, take over conversations, confirm visits, and manage knowledge base.

### Core Deliverables

| Deliverable | Description |
|-------------|-------------|
| NestJS Backend | API controllers, services, BullMQ workers/processors |
| Next.js Frontend | Admin dashboard for leads, conversations, visits, knowledge, settings |
| PostgreSQL 16 + Prisma | Multi-tenant database schema |
| Redis + BullMQ | Async job queues for lead processing, outbound WhatsApp, follow-ups, reminders |
| OpenAI Integration | GPT-4o-mini for conversational AI with rule-based fallback |
| WhatsApp Integration | Meta Cloud API + Gupshup support + simulator mode |
| Knowledge Base | Admin-managed FAQs injected into AI prompts |

## 2. System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          EXTERNAL LAYER                              │
│  Buyer (WhatsApp)  Meta Cloud API  Gupshup  Meta Ads  Google Forms  │
└─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        EDGE / GATEWAY                                │
│         WAF | SSL Termination | Rate Limiting | CORS                 │
└─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      NESTJS BACKEND (apps/api)                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                  │
│  │ Controllers │  │  Services   │  │ Processors  │                  │
│  │ WhatsApp    │  │ WhatsApp    │  │ Lead        │                  │
│  │ Webhook     │  │ Conversation│  │ WhatsApp    │                  │
│  │ Lead        │  │ AI          │  │ Outbound    │                  │
│  │ Visit       │  │ Qualification│ │ Followup    │                  │
│  │ Knowledge   │  │ Followup    │  │ Visit       │                  │
│  │ Auth        │  │ Visit       │  │             │                  │
│  │ Conversation│  │ Knowledge   │  │             │                  │
│  └─────────────┘  └─────────────┘  └─────────────┘                  │
└─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        DATA LAYER                                    │
│  PostgreSQL 16 (Prisma ORM)         Redis 7 (BullMQ + Cache)        │
│  • Leads, Conversations, Messages   • Queues: lead-processing       │
│  • QualificationProfiles            • whatsapp-outbound             │
│  • VisitRequests                    • followup-queue                │
│  • KnowledgeItems                   • visit-queue                   │
│  • Tenants, Projects, Users         • visit-queue                   │
│  • WebhookEvents                                                  │
└─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       EXTERNAL SERVICES                              │
│  OpenAI (GPT-4o-mini)   Meta/Gupshup WhatsApp   S3/Cloudinary       │
└─────────────────────────────────────────────────────────────────────┘
```

### Multi-Tenancy Design
Every core table includes `tenantId`. One database instance can serve multiple real estate builders. Data is isolated by tenant automatically.


## 3. Complete Buyer Flow (External Trigger)

This is the automatic flow when a buyer messages on WhatsApp.

### Step 1: Buyer Sends Message
Buyer (Rahul Sharma, +919876543210) sends: *"Hi, I want a 2BHK in Bandra under 1.5 crore."*

**Destination:** WhatsApp Business (Meta Cloud API or Gupshup)

---

### Step 2: WhatsApp Webhook Receives Message
WhatsApp POSTs the payload to `POST /whatsapp/webhook`.

**Your `WhatsAppController` does:**
1. Verifies webhook signature (Meta HMAC SHA256) — dev mode bypasses if no secret.
2. Parses payload into normalized format: `from`, `senderName`, `messageId`, `text`, `type`, `rawPayload`.
3. Creates `webhook_event` record (status: `RECEIVED`).
4. Pushes job to **lead-processing queue** (Redis).
5. Returns `200 OK` immediately to WhatsApp.

---

### Step 3: Lead Processor Picks Up Job
BullMQ worker pulls job from `lead-processing` queue.

**Actions:**
1. Looks up lead by phone number (`+919876543210`).
2. If not found, creates lead record: `status = NEW`, `source = WHATSAPP`.
3. Creates/finds conversation thread: `state = GREETING`, `isAgentActive = true`.
4. Links lead to tenant and project.

---

### Step 4: Conversation Engine Orchestrates
`ConversationEngineService` is the central brain. It runs guardrails:

1. **Human takeover check:** If `isAgentActive = false`, AI stays silent — return immediately.
2. **Cancel follow-ups:** Buyer just replied, so cancel any pending nudge jobs for this conversation.
3. **Opt-out detection:** Keywords `stop`, `unsubscribe`, `mat karo`, `dont message`. If found → close conversation, mark lead `LOST`.
4. **Escalation detection:** Keywords `human`, `agent`, `call me`, `baat karni hai`. If found → flag for handover.
5. **Visit booking intent:** Keywords `site visit`, `schedule visit`, `book visit`. If found → state → `VISIT_PROPOSAL`.
6. **State transition:** Based on keywords, move conversation state (`GREETING` → `DISCOVERY` → `QUALIFYING` → `VISIT_PROPOSAL`).

---

### Step 5: Qualification Service Extracts Buyer Data
Runs regex-based extraction on the buyer's message text:

| Field | Regex Pattern | Example Match |
|-------|--------------|---------------|
| Configuration | `([1-5])\s*(bhk|bedroom|rk)/i` | "2BHK" → `2BHK` |
| Budget | `(\d+(?:\.\d+)?)\s*(cr|crore|lakh|lac|l)/i` | "1.5 crore" → `1.5 Cr` |
| Timeline | keyword match | "immediate" → `Immediate (< 1 month)` |
| Purpose | keyword match | "investment" → `INVESTMENT` |
| Financing | keyword match | "loan" → `LOAN_NEEDED` |

**Result:** Structured `qualification_profiles` record saved/updated. Score assigned: `HOT` / `WARM` / `COLD`. Suggested next action: `CONTINUE_DISCOVERY` / `PROPOSE_VISIT` / `ESCALATE_TO_HUMAN` / `CLOSE`.

---

### Step 6: Knowledge Service Fetches Project Info
Queries `knowledge_items` where `projectId = current project` AND `isApproved = true`.

Returns combined text block:
```
[Pricing] Q: What is the price of 2BHK?
A: 2BHK apartments start at ₹1.15 Cr.

[Amenities] Q: Is there a swimming pool?
A: Yes, rooftop infinity pool.
```

---

### Step 7: AI Service Generates Reply (OpenAI SDK)
`AIService.generateReply()` builds a system prompt and calls OpenAI.

**System Prompt Components:**
- Project name, developer name, RERA number
- Approved knowledge base text
- Buyer's qualification profile (known details)
- Conversation history (last N messages)
- Mandatory disclosure for first message

**OpenAI SDK Call:**
```javascript
await openai.chat.completions.create({
  model: 'gpt-4o-mini',
  max_tokens: 2048,
  temperature: 0.7,
  messages: [
    { role: 'system', content: '<built system prompt>' },
    ...conversationHistory
  ]
});
```

**Fallback:** If no OpenAI API key or API error → `getFallbackReply()` returns hardcoded Hinglish replies.

---

### Step 8: Outbound Queue Sends Reply
AI reply saved as outbound message (`direction = OUTBOUND`, `sender = AI_AGENT`).

Pushed to `whatsapp-outbound` queue. Worker calls Meta Cloud API or Gupshup to deliver SMS/WhatsApp to buyer's phone.

---

### Step 9: Follow-up Scheduled
If buyer does not reply, `FollowupService` schedules:
- Step 1: 2 hours after last message
- Step 2: 24 hours after last message

If buyer replies at any point, pending nudges are cancelled.


## 4. UI Flow (Sales Agent / Admin)

The Next.js dashboard (`apps/web`) allows humans to oversee and intervene.

### Sales Agent Capabilities

| Action | Trigger | Data Change |
|--------|---------|-------------|
| View all leads | Dashboard / Leads tab | Reads `leads` + `qualification_profiles` |
| Read conversation | Click a lead → Conversations view | Reads `messages` |
| Human Takeover | Click "Take Over" button | `conversations.isAgentActive = false` |
| Resume AI | Click "Resume AI" button | `conversations.isAgentActive = true` |
| Confirm Visit | Click `CONFIRM` on visit request | `visit_requests.status = CONFIRMED` |
| Decline Visit | Click `DECLINE` | `visit_requests.status = DECLINED` |
| Mark Completed / No-Show | Update visit outcome | `visit_requests.status = COMPLETED / NOSHOW` |
| Assign Lead | Change assigned agent | `leads.assignedToId = agentId` |

### Admin Capabilities

| Action | Trigger | Data Change |
|--------|---------|-------------|
| Add Knowledge Item | Knowledge Base tab | Insert into `knowledge_items` |
| Approve Knowledge | Click approve | `knowledge_items.isApproved = true` |
| Configure WhatsApp | Settings tab | Env config (Meta/Gupshup keys) |
| Configure AI | Settings tab | Env config (OpenAI key, model) |
| Set Follow-up Timing | Settings tab | Config: step1 delay, step2 delay |
| View System Health | Settings tab | Reads service status |


## 5. Scenarios (How the System Handles Each)

### Scenario A: Buyer says only "Hi"

**Flow:**
1. Webhook → Queue → Lead Processor creates lead + conversation (`state = GREETING`).
2. Conversation Engine: no opt-out, no escalation, no visit intent.
3. Qualification: regex finds nothing → profile empty, `score = COLD`.
4. Knowledge: returns project FAQs.
5. AI (OpenAI): system prompt includes "first interaction disclosure". Reply: *"Namaste! I am Priya, your AI sales assistant for Luxury Towers. How can I assist you with pricing, configurations, or site visits?"*
6. Outbound queue sends reply.
7. Follow-up scheduled (2h / 24h).

**Database:** Lead `NEW`, Conversation `GREETING`, Qualification empty, Score `COLD`.

---

### Scenario B: Buyer says "I want to buy a flat" (vague)

**Flow:**
1. Same intake as above.
2. Qualification: regex finds no BHK, budget, location → profile stays empty.
3. State: `GREETING` → `DISCOVERY`.
4. AI: *"Great! To help you better, could you share: budget, preferred location, BHK (2BHK/3BHK), and timeline?"*
5. Follow-up scheduled.

**Database:** Lead `NEW`, Conversation `DISCOVERY`, Qualification partially empty.

---

### Scenario C: Buyer sends unrelated info ("What's the weather?")

**Flow:**
1. Webhook → Queue → Processor.
2. Conversation Engine: no guardrail triggers.
3. Qualification: no matches → profile unchanged.
4. State: stays in current state (does NOT advance).
5. AI: *"I'm here to help with property details and site visits. Would you like to know about pricing or book a visit?"*
6. No state advancement.

**Database:** Conversation state unchanged. No false data written.

---

### Scenario D: Partial info across multiple messages

**Message 1:** "Hi"  
→ State: `GREETING`, Profile: empty

**Message 2:** "2BHK in Bandra"  
→ Regex: `configuration = 2BHK`, `preferredLocation = Bandra`  
→ State: `QUALIFYING`  
→ Profile saved: `{configuration: "2BHK", preferredLocation: "Bandra", score: "COLD"}`

**Message 3:** "Under 1.5 crore"  
→ Regex: `budget = 1.5 Cr`  
→ Profile merged: `{budget: "1.5 Cr", configuration: "2BHK", preferredLocation: "Bandra", score: "WARM", suggestedNextAction: "PROPOSE_VISIT"}`

**Message 4:** "I want to visit Saturday"  
→ Visit intent detected → `VisitService` creates `visit_requests` record (`status = PENDING`)  
→ State: `VISIT_PROPOSAL`  
→ AI: "Saturday works. Shall I book 11 AM or 3 PM?"

---

### Scenario E: Buyer asks for human ("Talk to salesperson")

**Flow:**
1. Conversation Engine detects escalation keyword (`human`, `agent`, `call me`).
2. Flags conversation for handover.
3. AI reply: *"Let me connect you with our sales advisor. They will chat with you shortly."*
4. Agent sees notification in dashboard.
5. Agent clicks "Human Takeover" → `isAgentActive = false`.
6. AI stays silent. Agent chats directly via WhatsApp or dashboard.

---

### Scenario F: Buyer opts out ("Stop messaging me")

**Flow:**
1. Conversation Engine detects opt-out keyword (`stop`, `unsubscribe`, `mat karo`).
2. `conversations.state = CLOSED`.
3. `leads.status = LOST`.
4. Cancels all pending follow-up jobs.
5. AI stays silent forever for this conversation.

---

### Scenario G: Buyer goes silent after 2 messages

**Flow:**
1. Last reply sent at 10:00 AM.
2. Follow-up Service schedules:
   - Step 1: 12:00 PM (2 hours later) → *"Hi Rahul, still interested in 2BHK in Bandra?"*
   - Step 2: 10:00 AM next day (24 hours later) → *"Hi Rahul, any questions about Luxury Towers?"*
3. If buyer replies at 11:30 AM → Step 1 job cancelled. New nudge scheduled from latest reply time.


## 6. Service-by-Service Deep Dive

### 6.1 WhatsApp Service
- Parses Meta Cloud API, Gupshup, and simulator payloads.
- Normalizes to common format.
- Sends outbound via Meta/Gupshup API.
- Falls back to simulator mode (logs to console) when no API keys.
- Verifies Meta webhook signatures.

### 6.2 Conversation Engine Service
- Central orchestrator for every inbound message.
- Runs guardrails (human takeover, opt-out, escalation).
- Determines conversation state transitions.
- Coordinates Qualification, Knowledge, AI, Visit, Follow-up services.
- Dispatches outbound replies.

### 6.3 AI Service
- OpenAI SDK (`gpt-4o-mini`).
- Builds dynamic system prompt with project + knowledge + buyer profile + history.
- Rule-based fallback when no API key.
- Temperature 0.7, max tokens 2048.

### 6.4 Qualification Service
- Regex-based field extraction (budget, BHK, location, timeline, purpose, financing).
- Lead scoring: HOT / WARM / COLD.
- Suggested next action.
- Merges new data with existing (never overwrites known values).

### 6.5 Knowledge Service
- CRUD for knowledge items (category, question, answer, priority).
- `isApproved` flag — only approved items sent to AI.
- `getContextForProject()` combines FAQs into text block.

### 6.6 Lead Service
- CRUD for leads (phone, name, source, status, assigned agent).
- Multi-tenant via `tenantId`.

### 6.7 Visit Service
- CRUD for site visit requests (status: PENDING / CONFIRMED / DECLINED / COMPLETED / NOSHOW).
- Agent confirm/decline commands.

### 6.8 Follow-up Service
- BullMQ delayed jobs (2h, 24h).
- Cancels pending nudges on new message.
- Visit reminders before scheduled visits.


## 7. Database Schema

### Core Tables

| Table | Key Fields |
|-------|------------|
| `Tenant` | id, name, email, phone |
| `Project` | id, tenantId, name, reraId, location, developerName |
| `Lead` | id, tenantId, projectId, phone, name, source, status, assignedToId |
| `Conversation` | id, leadId, tenantId, isAgentActive, state |
| `Message` | id, conversationId, direction, sender, content, createdAt |
| `QualificationProfile` | id, leadId, budget, configuration, preferredLocation, purchaseTimeline, purpose, financingStatus, score, scoreReason, suggestedNextAction |
| `VisitRequest` | id, leadId, projectId, status, scheduledAt, confirmedById |
| `KnowledgeItem` | id, projectId, category, question, answer, priority, isApproved, createdById |
| `WebhookEvent` | id, tenantId, source, rawPayload, status, processedAt, errorMessage |
| `User` | id, tenantId, name, email, role, phone |

### Relationships
```
Tenant (1) -----< Project
Tenant (1) -----< Lead
Tenant (1) -----< User
Project (1) -----< Lead
Project (1) -----< VisitRequest
Project (1) -----< KnowledgeItem
Lead (1) -----< Conversation
Lead (1) ------ (1) QualificationProfile
Lead (1) -----< VisitRequest
Conversation (1) -----< Message
```


## 8. API Endpoints

### WhatsApp
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/whatsapp/webhook` | Meta webhook verification |
| POST | `/whatsapp/webhook` | Receive inbound WhatsApp messages |
| POST | `/whatsapp/simulate-incoming` | Test simulator (dev only) |
| POST | `/whatsapp/send` | Manual send test |

### Webhooks
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/webhooks/meta-ads` | Meta Ads lead forms |
| POST | `/webhooks/google-forms` | Google Forms leads |
| POST | `/webhooks/generic` | Generic portal webhooks |
| GET | `/webhooks/events` | List recent events (admin) |

### Leads
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/leads` | List leads (with filters) |
| GET | `/leads/:id` | Get lead detail |
| PATCH | `/leads/:id` | Update lead |

### Visits
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/visits` | List visit requests |
| POST | `/visits` | Create visit |
| PATCH | `/visits/:id` | Confirm/decline/complete |

### Knowledge
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/knowledge` | Create knowledge item |
| GET | `/knowledge/project/:id` | Get project FAQs |
| PATCH | `/knowledge/:id/approve` | Approve item |
| DELETE | `/knowledge/:id` | Delete item |


## 9. Environment Configuration

| Variable | Purpose | Example |
|----------|---------|---------|
| `DATABASE_URL` | PostgreSQL connection | `postgresql://user:pass@localhost:5432/db` |
| `REDIS_URL` | Redis for BullMQ | `redis://localhost:6379` |
| `WHATSAPP_PROVIDER` | `meta` or `gupshup` | `meta` |
| `META_PHONE_NUMBER_ID` | Meta phone number ID | `123456789` |
| `META_ACCESS_TOKEN` | Meta access token | `EAAB...` |
| `META_VERIFY_TOKEN` | Webhook verify token | `lead_agent_verify_token_123` |
| `GUPSHUP_API_KEY` | Gupshup API key | `your-key` |
| `OPENAI_API_KEY` | OpenAI API key | `sk-...` |
| `OPENAI_BASE_URL` | OpenAI-compatible endpoint | `https://api.openrouter.ai` |
| `OPENAI_MODEL` | Model name | `gpt-4o-mini` |
| `FOLLOWUP_STEP1_SECONDS` | First nudge delay | `7200` |
| `FOLLOWUP_STEP2_SECONDS` | Second nudge delay | `86400` |


## 10. Implementation Checklist (What to Build)

### Phase 1: Backend Core
- [ ] NestJS project setup with Prisma + PostgreSQL
- [ ] Database schema (all 11 tables)
- [ ] Redis + BullMQ setup (4 queues)
- [ ] WhatsApp Service (parse + send + simulator)
- [ ] WhatsApp Controller (webhook + simulate endpoints)
- [ ] Lead Processor (BullMQ worker)
- [ ] Lead Service + Controller

### Phase 2: AI & Conversation
- [ ] AI Service (OpenAI SDK + fallback)
- [ ] Qualification Service (regex extraction + scoring)
- [ ] Knowledge Service (CRUD + approval)
- [ ] Conversation Engine (orchestrator + guardrails)
- [ ] Conversation Service + Controller

### Phase 3: Visit & Follow-up
- [ ] Visit Service + Controller + Processor
- [ ] Follow-up Service + Processor
- [ ] Visit reminders

### Phase 4: Frontend
- [ ] Next.js dashboard setup
- [ ] Leads table view
- [ ] Conversations view (chat window)
- [ ] Site Visits table
- [ ] Knowledge Base management
- [ ] Settings (WhatsApp, AI, follow-up)

### Phase 5: Testing & Deployment
- [ ] Simulator mode testing (no real WhatsApp needed)
- [ ] Real WhatsApp webhook testing (Meta/Gupshup)
- [ ] OpenAI API integration
- [ ] Docker Compose production setup
- [ ] Environment variables configured


## 11. Alternatives & Trade-offs

| Decision | Recommended | Alternative | When to Choose Alternative |
|----------|-------------|-------------|---------------------------|
| WhatsApp Provider | Meta Cloud API | Gupshup | If Meta verification is difficult |
| AI Framework | OpenAI SDK | OpenRouter / Azure | If enterprise requires Azure |
| Database | PostgreSQL + Prisma | MongoDB | If schema is highly unstructured |
| Queue | Redis + BullMQ | AWS SQS | If fully serverless / no Redis |
| Frontend | Next.js | React + Vite | If separate backend hosting preferred |
| Auth | JWT | OAuth2 | If social login required |
| Storage | S3 / Cloudinary | Local disk | If multi-server deployment |

---

## 12. Quick Start Commands

```bash
# Install dependencies
npm install

# Setup database
npm run db:generate
npm run db:push

# Start infrastructure
docker compose up -d

# Start development
npm run dev          # API + Web
npm run dev:api      # API only (port 3001)
npm run dev:web      # Web only (port 3000)

# Test WhatsApp simulator
curl -X POST http://localhost:3001/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{"text": "Hi, I want a 2BHK in Bandra", "name": "Rahul"}'
```

---

**Document Version:** 1.0  
**Branch:** `whatsapp-simulation`  
**Next Step:** Begin Phase 1 implementation with NestJS backend setup.

