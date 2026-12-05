# Real Estate Lead Conversion Agent
## Technical Design & Architecture Document

**Version:** 1.0  
**Project:** Lead Conversion Agent — India Market  
**Status:** Production Ready (whatsapp-simulation branch)  
**Stack:** NestJS + Next.js + PostgreSQL 16 + Redis + BullMQ + OpenAI + WhatsApp API

---

### Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Overview](#2-system-overview)
3. [End-to-End Flow (Buyer Journey)](#3-end-to-end-flow)
4. [Service-by-Service Deep Dive](#4-service-by-service-deep-dive)
5. [Database Schema](#5-database-schema)
6. [Options & Alternatives (with Recommendations)](#6-options--alternatives)
7. [Configuration & Environment](#7-configuration--environment)
8. [Assumptions & Limitations](#8-assumptions--limitations)

---

## 1. Executive Summary

The Real Estate Lead Conversion Agent is an AI-powered WhatsApp sales assistant designed for the Indian real estate market. It automates the entire lead lifecycle — from the first WhatsApp message to site visit booking — while keeping a human sales agent in control whenever needed.

### What the system does

- Receives buyer inquiries on WhatsApp (via Meta Cloud API or Gupshup)
- Qualifies buyers automatically using AI (budget, BHK, timeline, purpose, financing)
- Books and manages site visits
- Sends automated follow-ups and visit reminders
- Allows a human agent to take over any conversation at any time

### Who uses it

| User | Role |
|------|------|
| Home Buyer | Messages on WhatsApp, asks questions, books visits |
| Sales Agent | Monitors leads, approves visits, takes over chats manually |
| Admin | Manages projects, knowledge base, and team members |

---

## 2. System Overview

The system follows a **layered, event-driven architecture**. All communication passes through queues so that no message is lost and the API remains fast.

### High-level layers

1. **Client Layer** — Next.js web dashboard for agents and admins
2. **Edge Layer** — API Gateway / WAF (SSL, rate limiting, CORS)
3. **Application Layer** — NestJS backend with controllers, services, and BullMQ workers
4. **Data Layer** — PostgreSQL 16 (via Prisma) and Redis 7 (for queues and cache)
5. **External Layer** — WhatsApp providers (Meta/Gupshup), OpenAI, object storage (S3/Cloudinary)

### Core design principles

- **Multi-tenant ready:** Every core table has a `tenantId` so multiple real estate builders can share the same instance.
- **Queue-first:** Heavy work (AI replies, WhatsApp sending, follow-ups) runs asynchronously via BullMQ on Redis.
- **Graceful degradation:** If OpenAI is unavailable, the system falls back to rule-based replies. If WhatsApp credentials are missing, it runs in simulator mode.
- **Human-in-the-loop:** Agents can pause, resume, or fully take over any AI conversation.

---

## 3. End-to-End Flow (Buyer Journey)

Below is the complete lifecycle of a lead, explained in simple steps.

### Step 1: Buyer sends a message on WhatsApp
A home buyer sends "Hi, I am looking for a 2BHK in Mumbai under 2 crores" to the project's WhatsApp business number.

### Step 2: WhatsApp delivers it to your system
The message arrives as a webhook POST from Meta Cloud API or Gupshup. Your `WhatsAppController` receives it at `POST /whatsapp/webhook`.

### Step 3: Message is validated and queued
The controller parses the incoming payload, stores the raw webhook event in the database, and pushes the job into the **lead-processing queue** (BullMQ on Redis). The webhook immediately replies `200 OK` to WhatsApp so the connection does not time out.

### Step 4: Lead Processor picks up the job
A worker pulls the job from the queue. It looks up or creates a lead record (phone number as key), looks up or creates a conversation thread, and checks tenant/project context.

### Step 5: Conversation Engine takes control
The `ConversationEngineService` orchestrates everything. It checks if a human agent has paused the AI, cancels pending follow-ups, detects opt-out/escalation/visit intent, and determines the next conversation state.

### Step 6: Qualification & Knowledge lookup
The engine calls the Qualification Service to update the buyer profile, and the Knowledge Service to fetch approved project details.

### Step 7: AI generates a reply
The `AIService` builds a system prompt with project details, knowledge base items, buyer profile, and conversation history. It calls OpenAI (GPT-4o-mini) and gets a conversational reply. Falls back to rule-based replies if no API key.

### Step 8: Reply is dispatched back to WhatsApp
The reply is saved as an outbound message and pushed to the **whatsapp-outbound queue**. A worker sends it via Meta Cloud API or Gupshup.

### Step 9: Follow-up is scheduled
If the buyer does not reply, a follow-up job is scheduled (default: first nudge after 2 hours, second after 24 hours).

### Step 10: Site visit (if requested)
If the buyer wants to visit, the `VisitService` creates a visit request. The sales agent can `CONFIRM` or `DECLINE` it via dashboard or WhatsApp commands. Before the visit, an automatic reminder is sent.

---


## 4. Service-by-Service Deep Dive

### 4.1 WhatsApp Service

**Purpose:** Handles all WhatsApp communication — parsing incoming messages and sending outgoing replies.

**How it works:**
- Supports three input formats: Meta Cloud API webhook, Gupshup webhook, and a built-in simulator (for testing without a real phone number)
- Normalizes all formats into a single internal message object (`from`, `senderName`, `messageId`, `text`, `type`, `rawPayload`)
- Sends outbound text messages via Meta Cloud API (`graph.facebook.com`) or Gupshup API
- Verifies Meta webhook signatures (HMAC SHA256) for security
- Falls back to simulator mode (logs to console) if no API keys are configured

**Options:**

| Option | Pros | Cons | Recommendation |
|--------|------|------|----------------|
| Meta Cloud API | Official WhatsApp, global reach, no middleman | Requires Meta Business Verification | **Recommended** for production |
| Gupshup | Easier onboarding, good India coverage | Third-party dependency, per-message cost | Good alternative |
| Simulator | No setup needed, free | Not real WhatsApp | Dev/testing only |

---

### 4.2 Conversation Engine Service

**Purpose:** Central orchestrator. Every inbound message passes through here before any AI or database action.

**How it works:**
- Loads the conversation with full lead context (project, tenant, contact, assigned agent, qualification profile)
- Runs guardrails:
  - **Human takeover:** If `isAgentActive` is false, AI stays silent
  - **Opt-out:** Detects "stop", "unsubscribe", "mat karo" — closes conversation, marks lead as LOST
  - **Escalation:** Detects "human", "agent", "call me" — flags for handover
- Decides the next conversation state using keyword and regex matching
- Coordinates calls to Qualification, Knowledge, AI, Visit, and Follow-up services
- Dispatches the final AI reply to the outbound queue

**Alternatives:**

| Approach | When to use |
|----------|-------------|
| Single orchestrator (current) | Best for this use case — clear flow, easy to debug |
| Event-driven microservices | Overkill unless you scale to 100k+ messages/day |
| Rule-based only (no AI) | Cheaper but poor buyer experience |

**Recommendation:** Keep the current Conversation Engine pattern. It is simple, testable, and easy to extend.

---

### 4.3 AI Service

**Purpose:** Generates conversational replies and extracts structured buyer details from free-text messages.

**How it works:**
- Uses the OpenAI SDK (GPT-4o-mini by default)
- Builds a dynamic system prompt that includes project details, approved knowledge base items, buyer's current qualification profile, and recent conversation history
- Extracts structured data: budget, BHK, location, timeline, purpose, financing, lead score (HOT/WARM/COLD), next action
- Falls back to regex-based extraction and hardcoded replies if OpenAI key is missing or API fails

**Options:**

| Option | Pros | Cons | Recommendation |
|--------|------|------|----------------|
| OpenAI GPT-4o-mini | Best quality, fast, cheap | Requires API key, per-token cost | **Recommended** |
| OpenRouter | Access to multiple models, fallback options | Extra layer, pricing varies | Good backup |
| Azure OpenAI | Enterprise security, SLA | More setup, corporate agreement | For enterprise deployments |
| Rule-based only | Free, no external dependency | Poor conversation quality | Fallback only |

**Recommendation:** Use OpenAI GPT-4o-mini as primary, with rule-based fallback. Keep `OPENAI_BASE_URL` configurable so you can switch to OpenRouter or Azure easily.

---

### 4.4 Knowledge Base Service

**Purpose:** Stores and serves project-specific information (FAQs, prices, amenities, RERA details) that the AI uses to answer buyer questions accurately.

**How it works:**
- Admins add knowledge items via API: projectId, category, question, answer, priority
- Items must be `isApproved = true` before the AI can see them
- `getContextForProject()` combines all approved items into a text block injected into the AI system prompt
- Supports categories (pricing, location, amenities, legal, payments)

**Database table:** `knowledgeItem`

**Alternatives:**

| Option | Pros | Cons |
|--------|------|------|
| Database table (current) | Simple, queryable, works with Prisma | No semantic search |
| Vector database (Pinecone, pgvector) | Semantic search, better for large docs | More infrastructure, higher cost |
| Hardcoded prompts | Zero setup | Not maintainable at scale |

**Recommendation:** Start with the database table. Migrate to pgvector later if you have 1000+ knowledge items and need semantic search.

---


### 4.5 Lead Service

**Purpose:** Creates and manages lead records. A lead represents a potential buyer.

**How it works:**
- Identifies leads by phone number (E.164 format)
- Links leads to tenant, project, and assigned sales agent
- Tracks lead status (NEW, QUALIFIED, VISIT_BOOKED, VISIT_COMPLETED, LOST, etc.)
- Stores source (WhatsApp, Meta Ads, Google Forms, etc.)

---

### 4.6 Qualification Service

**Purpose:** Builds and updates the buyer's qualification profile incrementally as they chat.

**How it works:**
- Extracts fields from messages: budget, configuration (BHK), preferredLocation, purchaseTimeline, purpose, financingStatus, decisionMakers
- Assigns a lead score: HOT, WARM, or COLD
- Suggests next action: CONTINUE_DISCOVERY, PROPOSE_VISIT, ESCALATE_TO_HUMAN, CLOSE
- Merges new data with existing profile (does not overwrite known values)

---

### 4.7 Visit Service

**Purpose:** Manages site visit requests, scheduling, and outcomes.

**How it works:**
- Creates visit requests when a buyer expresses interest
- Tracks status: PENDING, CONFIRMED, DECLINED, COMPLETED, NOSHOW
- Stores scheduled date/time, property unit, and agent notes
- Agents can confirm/decline via WhatsApp commands (`CONFIRM <id>`, `DECLINE <id>`) or dashboard

---

### 4.8 Follow-up Service

**Purpose:** Automatically nudges silent buyers and sends visit reminders.

**How it works:**
- Schedules delayed jobs in BullMQ:
  - Step 1: 2 hours after last message (configurable)
  - Step 2: 24 hours after last message (configurable)
- Cancels pending follow-ups when the buyer replies
- Sends visit reminders before scheduled visits
- Uses exponential backoff and retries for failed message sends

---


## 5. Database Schema

The system uses **PostgreSQL 16** with **Prisma ORM**. All core tables support multi-tenancy via a `tenantId` field.

### 5.1 Core Tables

| Table | Purpose | Key Fields |
|-------|---------|------------|
| `Tenant` | Real estate builder / company | id, name, email, phone, createdAt |
| `Project` | A real estate project | id, tenantId, name, reraId, location, developerName |
| `Lead` | A potential buyer | id, tenantId, projectId, phone, name, source, status, assignedToId |
| `Conversation` | A chat thread | id, leadId, tenantId, isAgentActive, state, createdAt |
| `Message` | Individual messages | id, conversationId, direction (INBOUND/OUTBOUND), sender (BUYER/AI_AGENT/HUMAN), content, createdAt |
| `QualificationProfile` | Buyer qualification data | id, leadId, budget, configuration, preferredLocation, purchaseTimeline, purpose, financingStatus, score, scoreReason, suggestedNextAction |
| `VisitRequest` | Site visit booking | id, leadId, projectId, status (PENDING/CONFIRMED/DECLINED/COMPLETED/NOSHOW), scheduledAt, confirmedById |
| `KnowledgeItem` | Project FAQ / info | id, projectId, category, question, answer, priority, isApproved, createdById |
| `WebhookEvent` | Raw webhook audit | id, tenantId, source, rawPayload, status, processedAt, errorMessage |
| `User` | Sales agents / admins | id, tenantId, name, email, role (ADMIN/AGENT), phone |

### 5.2 Relationships

```
Tenant (1) -----< (many) Project
Tenant (1) -----< (many) Lead
Tenant (1) -----< (many) User
Tenant (1) -----< (many) Conversation
Tenant (1) -----< (many) WebhookEvent

Project (1) -----< (many) Lead
Project (1) -----< (many) VisitRequest
Project (1) -----< (many) KnowledgeItem

Lead (1) -----< (many) Conversation
Lead (1) -----< (many) Message (via conversation)
Lead (1) ------ (1) QualificationProfile
Lead (1) -----< (many) VisitRequest

Conversation (1) -----< (many) Message

User (1) -----< (many) Lead (assignedTo)
User (1) -----< (many) VisitRequest (confirmedBy)
User (1) -----< (many) KnowledgeItem (createdBy)
```

### 5.3 Multi-Tenancy Design

Every core table includes `tenantId`. This means:
- One database can serve multiple real estate builders
- Data is automatically isolated by tenant
- A sales agent from Builder A cannot see leads from Builder B
- Knowledge base items are scoped to a project within a tenant

### 5.4 Sample Schema Excerpt (Prisma)

```prisma
model Tenant {
  id        String   @id @default(cuid())
  name      String
  email     String   @unique
  phone     String
  projects  Project[]
  leads     Lead[]
  users     User[]
  createdAt DateTime @default(now())
}

model Lead {
  id            String   @id @default(cuid())
  tenantId      String
  projectId     String?
  phone         String
  name          String?
  source        String   @default("WHATSAPP")
  status        LeadStatus @default(NEW)
  assignedToId  String?
  tenant        Tenant   @relation(fields: [tenantId], references: [id])
  project       Project? @relation(fields: [projectId], references: [id])
  assignedTo    User?    @relation(fields: [assignedToId], references: [id])
  conversation  Conversation?
  qualification QualificationProfile?
  visits        VisitRequest[]
}

model Conversation {
  id          String   @id @default(cuid())
  leadId      String
  tenantId    String
  isAgentActive Boolean @default(true)
  state       ConversationState @default(GREETING)
  messages    Message[]
  lead        Lead     @relation(fields: [leadId], references: [id])
}

model QualificationProfile {
  id                String   @id @default(cuid())
  leadId            String   @unique
  budget            String?
  configuration     String?
  preferredLocation String?
  purchaseTimeline  String?
  purpose           String?
  financingStatus   String?
  score             String?   // HOT / WARM / COLD
  scoreReason       String?
  suggestedNextAction String?
  lead              Lead      @relation(fields: [leadId], references: [id])
}

model VisitRequest {
  id           String   @id @default(cuid())
  leadId       String
  projectId    String
  status       VisitStatus @default(PENDING)
  scheduledAt  DateTime?
  confirmedById String?
  lead         Lead     @relation(fields: [leadId], references: [id])
  project      Project  @relation(fields: [projectId], references: [id])
  confirmedBy  User?    @relation(fields: [confirmedById], references: [id])
}
```

---


## 6. Options & Alternatives (with Recommendations)

At every layer of the architecture, you have choices. Below is a summary of the recommended path and viable alternatives.

### 6.1 WhatsApp Provider

| Option | Recommended? | Why |
|--------|-------------|-----|
| **Meta Cloud API** | ✅ Yes | Official WhatsApp Business API, no third-party markup, global reach |
| Gupshup | Alternative | Easier signup, but adds cost per message |
| Twilio | Alternative | Reliable, but expensive for WhatsApp |
| Simulator | Dev only | Not real messaging |

**Recommendation:** Start with Meta Cloud API. Keep the code abstracted so you can switch to Gupshup later if needed.

---

### 6.2 AI Framework / Model

| Option | Recommended? | Why |
|--------|-------------|-----|
| **OpenAI GPT-4o-mini** | ✅ Yes | Best balance of quality, speed, and cost |
| OpenRouter | Alternative | Access to many models, but adds another dependency |
| Azure OpenAI | Alternative | For enterprises already in Microsoft ecosystem |
| Anthropic Claude | Alternative | Good quality, but different SDK needed |
| Local LLM (Llama) | Not recommended | High infrastructure cost, harder to maintain |

**Recommendation:** Use OpenAI GPT-4o-mini. Set `OPENAI_BASE_URL` so you can switch providers without code changes.

---

### 6.3 Database

| Option | Recommended? | Why |
|--------|-------------|-----|
| **PostgreSQL 16 + Prisma** | ✅ Yes | Mature, relational, excellent Prisma support, multi-tenant friendly |
| MongoDB | Alternative | Good for unstructured data, but weaker for relational lead data |
| MySQL | Alternative | Capable, but Prisma support is slightly less mature |

**Recommendation:** PostgreSQL 16 with Prisma. It handles relational data (leads, visits, conversations) naturally.

---

### 6.4 Queue / Background Jobs

| Option | Recommended? | Why |
|--------|-------------|-----|
| **Redis + BullMQ** | ✅ Yes | Already in the stack, reliable, supports delayed jobs and retries |
| AWS SQS | Alternative | Managed, but vendor lock-in and more expensive |
| RabbitMQ | Alternative | Mature, but more complex to operate |

**Recommendation:** Redis + BullMQ. It is already integrated and works well for delayed follow-ups and retries.

---

### 6.5 Frontend

| Option | Recommended? | Why |
|--------|-------------|-----|
| **Next.js (App Router)** | ✅ Yes | Already in the stack, React-based, SEO-friendly, easy to deploy |
| React + Vite | Alternative | Lighter, but need separate backend hosting |
| Vue / Angular | Alternative | Capable, but team would need to learn new framework |

**Recommendation:** Next.js App Router. Consistent with the existing codebase.

---

### 6.6 Authentication

| Option | Recommended? | Why |
|--------|-------------|-----|
| JWT (session cookies) | ✅ Yes | Simple, stateless, works well with NestJS |
| OAuth2 (Google, etc.) | Alternative | Good for social login, more complex |
| API Keys | Alternative | For service-to-service only |

**Recommendation:** JWT-based auth for the dashboard. Add OAuth2 later if you need social login.

---

### 6.7 File Storage (Property Images / Brochures)

| Option | Recommended? | Why |
|--------|-------------|-----|
| **AWS S3 / Cloudinary** | ✅ Yes | Scalable, reliable, CDN-backed |
| Local disk | Alternative | Simple, but does not scale across servers |
| Google Cloud Storage | Alternative | Comparable to S3, if already on GCP |

**Recommendation:** S3 or Cloudinary. Store only the URL in PostgreSQL; keep the actual files in object storage.

---

### 6.8 Deployment

| Option | Recommended? | Why |
|--------|-------------|-----|
| Docker Compose on VM | ✅ Yes | Simple, matches current `docker-compose.yml`, easy to start |
| Kubernetes (EKS/GKE) | Alternative | For large scale, but complex to manage |
| Serverless (Vercel + Lambda) | Alternative | Good for frontend, but tricky for long-running workers |

**Recommendation:** Docker Compose on a single VM for MVP. Move to Kubernetes only if you need multi-region or auto-scaling.

---


## 7. Configuration & Environment

### 7.1 Key Environment Variables

| Variable | Purpose | Example Value |
|----------|---------|---------------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/db` |
| `REDIS_URL` | Redis connection for BullMQ | `redis://localhost:6379` |
| `WHATSAPP_PROVIDER` | `meta` or `gupshup` | `meta` |
| `META_PHONE_NUMBER_ID` | Meta WhatsApp phone number ID | `123456789` |
| `META_ACCESS_TOKEN` | Meta WhatsApp access token | `EAAB...` |
| `META_VERIFY_TOKEN` | Webhook verification token | `lead_agent_verify_token_123` |
| `GUPSHUP_API_KEY` | Gupshup API key | `your-key` |
| `OPENAI_API_KEY` | OpenAI API key | `sk-...` |
| `OPENAI_BASE_URL` | OpenAI-compatible endpoint (optional) | `https://api.openrouter.ai` |
| `OPENAI_MODEL` | Model to use | `gpt-4o-mini` |
| `FOLLOWUP_STEP1_SECONDS` | First follow-up delay | `7200` (2 hours) |
| `FOLLOWUP_STEP2_SECONDS` | Second follow-up delay | `86400` (24 hours) |

### 7.2 How to Configure for Production

1. Copy `.env.example` to `.env`
2. Set real WhatsApp credentials (Meta or Gupshup)
3. Set OpenAI API key (or leave blank for rule-based fallback)
4. Run `npm run db:push` to create tables
5. Start with `npm run dev`

### 7.3 Simulator Mode (Development)

If you do not have WhatsApp API keys yet, set `WHATSAPP_PROVIDER` to use the simulator. You can test the full flow using:
```
POST /whatsapp/simulate-incoming
{
  "text": "Hi, I want a 2BHK",
  "name": "Test Buyer"
}
```

---

## 8. Assumptions & Limitations

### Assumptions

1. **WhatsApp Business Account** is available (Meta or Gupshup).
2. **PostgreSQL 16** and **Redis 7** are running (via Docker Compose).
3. Buyers communicate primarily via **WhatsApp text messages**.
4. The sales team uses the **Next.js dashboard** to monitor and manage leads.
5. Knowledge base content is maintained by an admin via API.

### Limitations (Current Version)

| Area | Limitation | Future Enhancement |
|------|-----------|-------------------|
| Media messages | Images/documents are parsed but not processed by AI | Add image understanding via GPT-4V |
| Voice messages | Not supported | Add speech-to-text integration |
| Multi-language | Hinglish supported via AI, but no explicit translation | Add language detection |
| Video calls | Not integrated | Add Zoom/Meet integration for virtual site visits |
| Payments | Not integrated | Add Razorpay/Stripe for booking deposits |
| Real-time dashboard | REST polling only | Add WebSockets for live lead updates |

### Production Readiness Checklist

- [ ] Configure real Meta/Gupshup WhatsApp credentials
- [ ] Configure OpenAI API key
- [ ] Set up PostgreSQL + Redis in production
- [ ] Configure SSL/TLS via API Gateway
- [ ] Set up rate limiting on webhooks
- [ ] Add monitoring (logs, alerts)
- [ ] Configure backup strategy for PostgreSQL
- [ ] Test simulator mode before going live

---

**Document Version:** 1.0  
**Branch:** `whatsapp-simulation`  
**Last Updated:** February 2026

