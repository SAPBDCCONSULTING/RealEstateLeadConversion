> Historical India implementation reference. For the UAE branch, use [the UAE migration guide](docs/uae-migration.md).

# Real Estate Lead Conversion Agent — Architecture & Execution Guide

---

## 1. What Is Happening in Your Terminal Log

Here is the exact step-by-step breakdown of the sequence in your log:

```log
[ChatController] Website chat message received: "🚇 How is the metro connectivity?" (Session: web_...)
```

### Step 1: Inbound Message
A visitor clicked or typed `"🚇 How is the metro connectivity?"` in the website chat widget on `http://localhost:3000`. The frontend sent a `POST /api/v1/chat/message` request.

---

### Step 2: First LLM Call — Parameter Extraction & Qualification

```log
OpenAI:DEBUG:request https://openrouter.ai/api/v1/chat/completions
  model: 'cohere/north-mini-code:free', temperature: 0.1, response_format: { type: 'json_object' }
```

* **Why temperature 0.1 and `json_object`?**  
  This call does not generate the conversational response yet. Instead, it extracts structured buyer parameters from the message (BHK, budget in INR, purchase timeline, buying purpose, financing).
* **The Result:**  
  Because the buyer only asked about metro connectivity and hasn't mentioned their budget or BHK yet, the qualification engine logs:
  ```log
  [QualificationService] Lead cmw5... scored COLD (0% complete). Reason: Early discovery phase or missing budget/timeline details.
  ```

---

### Step 3: Omnichannel CRM Synchronization (Sprint 4 Integration)

```log
[CrmService] Dispatching CRM sync [lead.qualified]
[ZohoCrmService] [SIMULATOR ZOHO CRM SYNC] Lead: +919999917940 | Score: COLD
[GenericWebhookService] [SIMULATOR GENERIC WEBHOOK] Event: "lead.qualified"
[GoogleSheetsService] [SIMULATOR GOOGLE SHEETS] Appended Row for +919999917940 | Score: COLD | Budget: N/A
```

* Every time a lead's qualification profile updates, `CrmService` dispatches updates to:
  1. **Zoho CRM**: Upserts the lead contact and qualification tier into Zoho Leads module.
  2. **Generic Webhook**: Sends real-time JSON payloads to external endpoints (Zapier / Make / custom ERP).
  3. **Google Sheets**: Logs the lead row to the shared sales spreadsheet.
  *(These execute live if API credentials/URLs are set in tenant settings; otherwise, they run in safe simulator mode).*

---

### Step 4: Second LLM Call — Grounded Conversational Response

```log
OpenAI:DEBUG:request https://openrouter.ai/api/v1/chat/completions
  model: 'cohere/north-mini-code:free', temperature: 0.7, max_tokens: 2048, content-length: 4591
```

* **Why `content-length: 4591` and `temperature: 0.7`?**  
  This is the actual user-facing reply. The backend:
  1. Retrieves the approved RERA knowledge items for the active project (e.g., proximity to Moti Nagar / Shivaji Marg metro lines for DLF Midtown, or SPR / NH-48 / CPR metro links for Signature Global).
  2. Injects them into the system prompt with Indian real estate instructions (polite Indian English, Namaste greeting, RERA factual grounding).
  3. The model generates the response, which is returned to the chat widget on the visitor's screen.

---

## 2. How Multi-Turn Conversation Context is Managed

Multi-turn conversations run through a 3-tier memory system so the AI retains past context across turns without exceeding token limits or hallucinating:

```
[Inbound Message]
       │
       ▼
 1. Identify Session & Lead ───────────► (DB: Contact, Lead, Conversation)
       │
       ▼
 2. Fetch Sliding Window ──────────────► (Last 10–12 messages from DB)
       │
       ▼
 3. Continuous Qualification Extraction ─► (Extract Budget, BHK, Timeline into DB Profile)
       │
       ▼
 4. Assemble LLM Prompt ───────────────► [System Prompt + Knowledge Base + Known Profile + History]
       │
       ▼
 5. Save & Advance State ──────────────► (Save reply, update state machine GREETING -> DISCOVERY)
```

### A. Session Identification & Persistence
* **Web Widget**: In `ChatService.processWidgetMessage`, the frontend sends a `sessionId` (e.g., `web_1794...`). The service upserts a `Contact`, associates or creates a `Lead`, and links to a persistent `Conversation` record in PostgreSQL.
* **WhatsApp**: In `ConversationEngineService`, the session is keyed by the buyer's phone number (`+9198...`), which is unique per tenant.

### B. Sliding Window (Short-Term Context)
Rather than passing an infinitely growing list of past messages (which causes high latency and token overflow), the engine queries the last 10–12 messages from the database:

```typescript
const history = await this.prisma.message.findMany({
  where: { conversationId: conversation.id },
  orderBy: { createdAt: 'asc' },
  take: 12,
});
```

These are formatted into standard `{ role: 'user' | 'assistant', content: string }` turns and appended to the chat completion payload.

### C. Persistent Buyer Profile (Long-Term Memory)
To prevent the AI from "forgetting" what the buyer said earlier in the conversation (e.g., if a buyer said *"My budget is 1.5 Cr"* 15 messages ago):

1. **Extraction on Every Turn**: `QualificationService.extractAndScoreFromConversation` analyzes recent dialogue and extracts structured JSON:
   ```json
   {
     "budget": "₹1.5 Cr",
     "configuration": "2BHK",
     "purchaseTimeline": "Immediate",
     "purpose": "SELF_USE",
     "financingStatus": "LOAN_NEEDED"
   }
   ```
2. **Profile Merging**: These attributes are persisted in the `QualificationProfile` table in PostgreSQL.
3. **Injection into System Context**: In `AIService.buildSystemMessage`, this data is injected directly into the system prompt:
   ```
   --- BUYER PROFILE (Known details) ---
   { "budget": "₹1.5 Cr", "configuration": "2BHK", ... }
   ```
   Even if the sliding window drops older messages, the AI never forgets the buyer's budget or configuration preference.

### D. Grounded Knowledge Base & Guardrails
* **Factual Grounding**: Project knowledge (RERA ID, price list, amenity list, unit sizes) is fetched from `KnowledgeService` and attached under `--- PROPERTY KNOWLEDGE BASE ---`.
* **State Machine & Human Takeover**: If the buyer requests a human (*"let me talk to an agent"*), `conversation.isAgentActive` is set to `false`. The AI goes silent, allowing a human agent to reply directly from the Admin Dashboard inbox without the AI interfering.

---

## 3. How Conversation Guardrails Function

### A. The Decision Gate in ChatService
In `apps/api/src/modules/conversation/chat.service.ts:166-171`, every incoming message first passes through a guardrail check before any AI service is even considered:

```typescript
// 1. Check if the guardrail has a local, instant answer
const localReply = this.guardrails.localReply(rawText, project?.name || 'our project', isFirstMessage);

// 2. If a local reply exists, USE IT DIRECTLY and skip the LLM!
if (localReply || faqReply) {
  reply = localReply;
} else {
  // ONLY if no local reply exists does it call OpenAI / OpenRouter!
  const aiResponse = await this.aiService.generateReply(...);
  reply = aiResponse.reply;
}
```

Because `localReply` returns a response for `"hi"` and `"ok"`, the code never enters the `else` block, completely bypassing both LLM calls (`generateReply` and `extractQualificationData`).

---

### B. How GuardrailsService Matches "hi" and "ok"
Inside `apps/api/src/modules/guardrails/guardrails.service.ts:57-70`, the service uses fast regex pattern matching running directly in Node.js CPU memory:

#### When you sent "hi":
The service evaluated this regex:
```typescript
if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))[!,.\s]*$/i.test(lower)) {
  return `Namaste! I am Priya, the AI sales assistant for ${projectName}. I can help with project details and site visits, or connect you with a human advisor. How can I help?`;
}
```
* **Result**: `"hi"` matched the pattern `^(hi|hello|hey)...`.
* **Action**: Injected the project name (`DLF One Midtown`) and returned the pre-built greeting.
* **LLM Calls**: **0** (took ~0.1 ms, $0.00 cost).

#### When you sent "ok":
The service evaluated this regex:
```typescript
if (/^(ok(ay)?|k|sure|thanks|thank you|great|cool|got it|fine)[!,.\s]*$/i.test(lower) ||
/^[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D\s]+$/u.test(lower)) {
  return `Glad to help! Let me know if you would like floor plans, pricing details, or to book a site visit.`;
}
```
* **Result**: `"ok"` matched `^(ok(ay)?|k|sure...)` (it also matches emojis like `👍` or `🙏`).
* **Action**: Returned a polite acknowledgment and steered the user back to asking about floor plans or site visits.
* **LLM Calls**: **0** (took ~0.1 ms, $0.00 cost).

---

### C. What Happened on the 3rd Message?
> *"what all floor plans do you have 2bhk, 3bhk , what is the highest and rates too."*

1. **`localReply` check**: Did not match `"hi"`, `"ok"`, or an attack keyword &rarr; returned `undefined`.
2. **`faqReply` check**: No 100% exact pre-stored FAQ match for this specific multi-part question &rarr; returned `undefined`.
3. **Fallback to LLM**: Because neither local check resolved it, it entered the `else` block:
   * Called `extractAndScoreFromConversation` (LLM Call #1)
   * Called `generateReply` (LLM Call #2)

---

## 4. How the Guardrail Handles Gibberish & Junk Inputs

### A. What is Blocked LOCALLY (0 LLM Calls — $0 Cost):
* **Blank or whitespace**: Rejected immediately with `"Please send a property question so I can help."`
* **Over 500 characters**: Rejected with `"Please keep your query brief (maximum 500 characters)."`
* **Repeated character spam**: Matches `/(.)\1{14,}/u` (e.g. `"aaaaaaaaaaaaaaa"`).
* **Repeated word spam**: Matches `/(?:\b(\w+)\s+)(?:\1\s+){5,}/i` (e.g. `"price price price price price price"`).
* **Keyboard row mashes**: Matches `/^(asdfghjkl|qwerty|zxcvbnm)+[!?.]*$/i` (e.g. `"asdfghjkl"`, `"qwerty"`).
* **Punctuation/Symbols only**: If no letters or numbers exist (e.g. `"???!!!!..."`).
* **Rate-limiting**: Maximum 6 messages per minute per session. 7th message is blocked locally.

### B. What Happens on Random Letter Jumbles (e.g., `"xzkjhsdf"` or `"plmqwer"`):
1. **Qualification Call is SKIPPED**: The filter `shouldExtract(text)` checks for numbers or buying keywords (`cr`, `lakh`, `bhk`, `budget`, `timeline`). Since random letters do not match, **LLM Call #1 is avoided entirely**.
2. **Conversational LLM Call IS Made**: Because arbitrary random letters are not in the hardcoded regex list, **1 LLM call is made** so the assistant can politely respond: *"I'm sorry, I didn't quite understand that. Could you please specify what property details you are looking for?"*

---

## 5. Key Platform Workflows You Need to Know

### A. Lead Qualification & Scoring Matrix
As conversations progress, leads are scored dynamically based on 7 key fields:
1. **Budget** (e.g., 1.5 Cr)
2. **Configuration** (e.g., 2BHK, 3BHK)
3. **Preferred Location**
4. **Purchase Timeline** (Immediate, 3–6 months)
5. **Purpose** (Self-use or Investment)
6. **Financing Status** (Loan needed, Pre-approved, Cash)
7. **Decision Makers** (Self, Family)

* **COLD (0%–39% completeness)**: Just browsing or early discovery.
* **WARM (40%–69% completeness)**: Budget or configuration confirmed.
* **HOT (70%+ completeness)**: Budget, timeline, and site visit interest confirmed.
  * **Automated Action on HOT**: Triggers an **instant WhatsApp push alert** to the assigned sales executive's personal phone with lead details and a one-click `TAKEOVER` command.

---

### B. Site Visit Scheduling & Human Escalation
1. **Buyer Requests Visit**: When a buyer says *"Can I visit this Saturday?"*, the conversation engine detects the intent, creates a `VisitRequest` linked to the lead, and sends confirmation details.
2. **Buyer Requests Human**: When a buyer types *"connect me to an agent"* or *"talk to a human"*, the system immediately sets `conversation.isAgentActive = false`.
3. **Split-Pane Admin Inbox**: The human salesperson sees the lead turn orange/red in the Admin Dashboard, reads the transcript, and replies directly. The AI remains paused until the salesperson clicks **Resume AI**.

---

### C. Ghosting & Follow-Up Automation (WhatsApp)
If a buyer stops responding mid-conversation:
* **Step 1 Nudge** (Default 2h / fast-test 20s): Sends a polite check-in: *"Hi! Are you still interested in exploring floor plans for [Project]?"*
* **Step 2 Nudge** (Default 24h / fast-test 40s): Sends a final re-engagement offer with site visit slots.
* **Smart Cancellation**: The moment the buyer sends any new message, pending follow-up timers are instantly cancelled.

---

### D. Omnichannel CRM Synchronization (Live vs. Simulation)
Every time a lead is created, qualified, or books a visit, `CrmService` broadcasts the event:
* **Zoho CRM**: Upserts into `Leads` and `Events` modules.
* **Google Sheets**: Appends a row with lead timestamp, score, budget, and assigned rep.
* **Generic Webhooks**: Pushes full JSON payload to any external webhook URL.
* **Mode Detection**: If external OAuth tokens or webhook URLs are present in `.env` / Tenant settings, calls execute **live over HTTPS**. If credentials are blank, the engine switches to **Simulator Mode**, logging outputs to the terminal without failing.

---

### Summary of Request Handling

| Incoming Message | Handling Layer | Tokens Used | Action |
| :--- | :--- | :--- | :--- |
| **"hi" / "namaste"** | Local Regex | 0 | Returns project introduction greeting |
| **"ok" / "thanks" / 👍** | Local Regex | 0 | Returns acknowledgment & visit prompt |
| **"asdfghjkl" (row mash)** | Local Guardrail | 0 | Rejects keyboard spam |
| **"xzkjhsdf" (random text)** | LLM Chat Only | ~300 | Skips qualification; asks for clarification |
| **"2BHK price and visit"** | LLM Extraction + Chat | ~1,200 | Qualifies lead, updates CRM, answers query |
