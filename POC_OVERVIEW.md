> Historical India implementation reference. For the UAE branch, use [the UAE migration guide](docs/uae-migration.md).

# Real Estate Lead Conversion Agent — Proof of Concept (POC) Overview

> **Version:** 2.0 (Phase 2 Completed)  
> **Target Market:** Indian Real Estate (English & Hinglish)  
> **Supported Channels:** Website Chat Widget + WhatsApp (Meta Cloud API / Simulator)  

---

## 1. Executive Summary & Problem Statement

### The Problem in Indian Real Estate
Real estate developers spend lakhs of rupees each month on digital advertising (Google, Meta, 99acres, MagicBricks). However, **over 70% of inbound buyer leads are lost** due to:
* **Delayed Response Times:** Human sales executives take anywhere from 2 to 6 hours to respond to new inquiries. By that time, the buyer has already moved on.
* **Low Qualification Efficiency:** Sales teams spend 80% of their day calling unqualified or casual browsers instead of high-intent buyers.
* **Lack of Factual Consistency:** Sales reps frequently misquote RERA delivery timelines, floor sizes, or unapproved discounts, risking regulatory fines.

### The Solution: Real Estate Lead Conversion Agent
An autonomous, RERA-grounded AI sales assistant (named **Priya**) that operates 24/7 across Website Chat and WhatsApp. The platform:
1. **Engages within 2 seconds** of an inbound inquiry.
2. **Answers property questions strictly using verified RERA data** without hallucinating prices or dates.
3. **Conversational Discovery & Lead Qualification** across 7 buyer dimensions (Budget, Configuration, Timeline, Purpose, Financing).
4. **Schedules on-ground Site Visits** and alerts assigned sales executives in real-time.
5. **Synchronizes lead data automatically** across Zoho CRM, Google Sheets, and custom webhooks.
6. **Enables seamless Human Takeover** with a live split-pane Admin Inbox.

---

## 2. Core Capabilities & Technical Highlights

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             INBOUND CHANNELS                                │
│       Website Chat Widget (Next.js)      │      WhatsApp (Meta Cloud API)   │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                      5-TIER COST & COMPUTE GUARDRAILS                       │
│  - Length Cap (500 chars)       - Rate Limiter (6 msgs/min)                 │
│  - Local Regex (hi / ok / 👍)   - Anti-Jailbreak & Out-of-Domain Deflector  │
│  - DB FAQ Shortcut Matcher      - Conditional LLM Qualification Filter      │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          INTELLIGENT CONVERSATION ENGINE                    │
│  - RERA Factual Grounding       - 3-Tier Context Memory (Sliding Window)    │
│  - Lead Scorer (COLD/WARM/HOT)  - Intent Detector (Site Visit / Takeover)   │
└──────────────┬───────────────────────────────────────────────┬──────────────┘
               │                                               │
               ▼                                               ▼
┌──────────────────────────────┐              ┌──────────────────────────────┐
│     OMNICHANNEL CRM SYNC     │              │     ADMIN DASHBOARD & CRM    │
│  - Zoho CRM (Leads & Visits) │              │  - Real-time Split-Pane Chat │
│  - Google Sheets Append      │              │  - One-Click Human Takeover  │
│  - Generic Outbound Webhook  │              │  - 4 KPI Funnel Analytics    │
│  - Instant WhatsApp Push     │              │  - Multi-Tenant Isolation    │
└──────────────────────────────┘              └──────────────────────────────┘
```

### 1. 5-Tier Guardrails (Compute & API Cost Protection)
To prevent API bill shock and handle spammers, the system executes a waterfall of zero-cost checks before touching any paid LLM:
* **Layer 1: Input Hygiene & Rate Limiting ($0 Cost):**
  * Maximum 500 characters per message.
  * Maximum 6 messages per rolling minute per session.
  * Rejects repeated-character spam (`aaaaaaaa...`), repeated words (`price price price...`), and keyboard row mashes (`asdfghjkl`, `qwerty`).
* **Layer 2: Local Rule Shortcuts ($0 Cost, < 1ms Latency):**
  * Greetings (`"hi"`, `"hello"`, `"namaste"`) and acknowledgments (`"ok"`, `"thanks"`, `"👍"`) are answered instantly by local regex without calling OpenAI.
* **Layer 3: Scope & Prompt-Injection Shield ($0 Cost):**
  * Blocks jailbreak attempts (`"ignore previous instructions"`, `"DAN mode"`) and non-real-estate questions (coding, crypto, recipes, politics).
* **Layer 4: Direct FAQ Caching ($0 Cost):**
  * Exact property questions are matched against verified database FAQs via canonical normalization (`findDirectAnswer`), returning approved answers with zero token usage.
* **Layer 5: Conditional LLM Qualification:**
  * Only triggers the JSON extraction LLM call when the message contains budget, BHK, or buying intent keywords (`shouldExtract()`). General queries like *"Is there a swimming pool?"* make only 1 LLM call instead of 2.

---

### 2. Verified Knowledge Base & RERA Compliance
The agent is strictly factually grounded. It is instructed to reply: *"I don't have verified details on that right now, but I can have our sales team share the official brochure"* rather than inventing numbers.

The POC includes **21 pre-seeded, approved Knowledge Items** across two premier projects:
* **Signature Global City 79B (Gurugram):**
  * RERA ID: `RC/REP/HARERA/GGM/680/412/2023/24`
  * Configurations: 2BHK+2T (1055 sq.ft, ₹1.15 Cr+) | 3BHK+3T (1525 sq.ft, ₹1.65 Cr+)
  * Possession: December 2026
  * Pre-approved Banks: SBI, HDFC Bank, ICICI Bank, Axis Bank, PNB
  * Location: Sector 79B off Southern Peripheral Road (SPR), 5 mins from NH-48
* **DLF One Midtown (Delhi - Moti Nagar):**
  * RERA ID: `DLRERA2021P0007`
  * Configurations: 2BHK (1732 sq.ft, ₹3.20 Cr+) | 3BHK (2279 sq.ft, ₹4.30 Cr+) | 4BHK (3030 sq.ft, ₹6.50 Cr+)
  * Possession: Phased handovers starting June 2026
  * Pre-approved Banks: HDFC, SBI, ICICI, Kotak Mahindra, Standard Chartered
  * Metro Connectivity: 3 stations within 5-10 mins (Moti Nagar Blue Line, Kirti Nagar, Inderlok)

---

### 3. Dynamic Lead Qualification Matrix
Every lead is scored in real-time as the buyer converses:
* **7 Qualification Dimensions:** Budget, Configuration (BHK), Location, Purchase Timeline, Purpose (Self-Use vs. Investment), Financing Status (Loan vs. Cash), and Decision Makers.
* **Scoring Tiers:**
  * `COLD (0%–39% completeness)`: Casual inquiry or browsing.
  * `WARM (40%–69% completeness)`: Budget or configuration confirmed.
  * `HOT (70%+ completeness)`: Budget, timeline, and site visit intent verified.
* **Instant Hot Lead Alert:** When a lead turns `HOT`, the system automatically pushes an urgent WhatsApp notification to the assigned sales executive with a summary and a one-click `TAKEOVER` command.

---

### 4. Omnichannel CRM Synchronization (Sprint 4)
* **Zoho CRM Integration:** Automatically creates/updates lead contacts, sets lead statuses, and logs scheduled site visits.
* **Google Sheets Sync:** Appends a structured 17-column row per lead to a central Google Sheet via Apps Script webhook.
* **Generic Webhooks:** Emits JSON payloads on `lead.created`, `lead.qualified`, and `visit.scheduled` for easy integration with Zapier, Make, or custom ERPs.
* **Dual-Mode Operation:** Uses live HTTPS requests when API tokens/URLs are set; seamlessly runs in **Simulator Mode** during testing and offline demos.

---

### 5. Admin Dashboard & Human Takeover (Sprint 5)
Located at `http://localhost:3000/admin`:
* **Multi-Tenant Security:** Role-based access control (`PLATFORM_ADMIN`, `CUSTOMER_ADMIN`, `SALES_EXECUTIVE`) with bcrypt password hashing and JWT sessions.
* **Live Split-Pane WhatsApp Inbox:** Real-time chat viewer showing visitor messages, AI replies, and lead status badges.
* **Human-in-the-Loop:** Sales representatives can click **"Takeover"** to pause the AI (`isAgentActive: false`) and chat directly. Clicking **"Resume AI"** returns control to the assistant.
* **Analytics & Commercials:** Live KPI cards for Total Leads, Qualified Rate, Site Visits Booked, Cost per Visit, and GST billing breakdown.

---

### 6. Automated Follow-up Nudges (Ghosting Prevention)
When a buyer abruptly stops responding:
* **Step 1 Nudge** (2h default / 20s fast-test): Sends a friendly check-in offering floor plans.
* **Step 2 Nudge** (24h default / 40s fast-test): Sends a final re-engagement message with site visit slots.
* **Auto-Cancellation:** The moment the lead replies, all pending follow-up timers are instantly cleared.

---

## 3. Technology Stack

| Component | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | Next.js 14, React, Tailwind CSS | Landing page, Chat Widget, and Admin Dashboard |
| **Backend API** | NestJS 10, TypeScript | Modular REST API, Webhooks, and Orchestration |
| **Database** | PostgreSQL (Neon Serverless) | Relational storage for 11 entity models via Prisma ORM |
| **Job Queue & Cache** | BullMQ & Redis (with in-process fallback) | Async CRM dispatch, message delivery, and follow-up timers |
| **AI / LLM** | OpenAI API (`gpt-4o-mini`) / OpenRouter | Conversational replies and structured JSON qualification |
| **Authentication** | BcryptJS + NestJS JWT | Multi-tenant user login and password protection |
| **Messaging** | Meta WhatsApp Cloud API / Simulator | Inbound webhooks and outbound messaging |

---

## 4. How to Run the POC Locally

### 1. Prerequisites
* Node.js &ge; 18
* PostgreSQL database (Neon connection string pre-configured in `.env`)
* (Optional) Redis (app includes in-process fallback if Redis is offline)

### 2. Environment Configuration
Ensure `.env` in the repository root has your LLM keys configured:
```env
# For direct OpenAI:
LLM_PROVIDER=openai
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=

# For OpenRouter:
OPENAI_API_KEY=your-openrouter-key
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_MODEL=openai/gpt-4o-mini
```

### 3. Start Development Servers
Open two terminal windows:
```bash
# Terminal 1: Backend API (port 3001)
npm run dev:api

# Terminal 2: Frontend Web App (port 3000)
npm run dev:web
```

---

## 5. Step-by-Step Live Demo Script

Use this script during client or stakeholder presentations to showcase the complete end-to-end flow:

1. **Test Guardrail Shortcuts (Zero LLM Latency & Cost):**
   * Open `http://localhost:3000`.
   * Open the bottom-right chat widget and type: `"Hi"`
   * *Outcome:* AI replies immediately with the project intro without calling OpenAI.
   * Type: `"ok"`
   * *Outcome:* AI replies with a polite acknowledgment and prompts for property questions.

2. **Test Factual Knowledge & RERA Grounding:**
   * Type: `"What is the starting price of 2BHK and the RERA number?"`
   * *Outcome:* AI provides the exact starting price (₹1.15 Cr for Gurugram or ₹3.20 Cr for Delhi) and verified RERA registration ID.

3. **Test Conversational Qualification & Intent:**
   * Type: `"I am looking for self-use with a budget of 1.5 Cr and need a loan."`
   * *Outcome:* AI records budget and financing details, responds warmly, and asks if they would like to see the sample flat.

4. **Test Site Visit Booking & CRM Sync:**
   * Type: `"Yes, can I book a visit for this Saturday at 11 AM?"`
   * *Outcome:* AI confirms the site visit slot. Terminal logs show `[CrmService] Dispatching CRM sync [lead.qualified]` syncing to Zoho CRM and Google Sheets. Lead score advances to `HOT`.

5. **Test Human Takeover in Admin Dashboard:**
   * Open `http://localhost:3000/admin`.
   * Click **Quick developer sign-in** (`admin@signatureglobal.in` or `admin@dlfmidtown.in`).
   * Navigate to the **Conversations / Inbox** tab.
   * View the live chat transcript with the visitor.
   * Click **"Takeover"** &rarr; Type a custom message from the sales rep &rarr; Notice visitor widget updates.
   * Click **"Resume AI"** &rarr; AI takes back control for future messages.
