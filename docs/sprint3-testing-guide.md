# Phase 1 — Sprint 3: Testing & Verification Guide

This guide covers testing and verifying all capabilities implemented in **Sprint 3 (Follow-ups, Reminders, Human Takeover & No-Show Recovery)**.

---

## 1. Prerequisites & Startup

Ensure Redis and the NestJS API server are running:

```bash
cd lead-conversion-agent
npm run dev:api
```

In another terminal, ensure Redis is active:
```bash
redis-cli ping
# Expected: PONG
```

---

## 2. Test 1: Auto-Escalation & Salesperson Alert (FR-6.6)

Simulate a buyer who explicitly requests a human consultant:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919876543299",
    "text": "Can I please speak to your manager or a real person? I want to negotiate prices.",
    "name": "Kavita Rao"
  }'
```

### Verification:
1. **Buyer Receives Reassurance**:
   ```
   "I understand. I have notified our dedicated property consultant right away. They will reach out to you shortly to assist you personally."
   ```
2. **Salesperson Receives Urgent WhatsApp Alert**:
   - Sent to `Vikram Mehta` (`+919822233344`):
   ```
   🚨 *URGENT LEAD ESCALATION*
   Lead: Kavita Rao (+919876543299)
   Project: Signature Global City 79B
   Reason: Buyer requested human assistance / complex discussion
   Trigger Message: "Can I please speak to your manager or a real person? I want to negotiate prices."

   👉 Reply TAKEOVER +919876543299 to pause the AI and take over direct chatting.
   ```
3. **Conversation State**:
   - `isAgentActive: false`
   - `state: HANDED_OFF`

---

## 3. Test 2: Salesperson WhatsApp Takeover & Resume (FR-6.5)

### Step 2.1: Salesperson Takes Over
The sales representative sends a WhatsApp command to pause AI:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919822233344",
    "text": "TAKEOVER +919876543299"
  }'
```
**Expected Response**:
```
"🤖 AI agent paused for Kavita Rao (+919876543299). You are now chatting directly. Reply "RESUME +919876543299" to re-enable AI."
```

### Step 2.2: Verify AI Stays Silent While Paused
Send an incoming message from the buyer:
```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919876543299",
    "text": "Hello, is anyone there?"
  }'
```
**Observation**: Message is saved to database messages history, but **no automated AI reply is sent** (`Conversation is currently handed off to human. AI is silent.`).

### Step 2.3: Salesperson Resumes AI
Salesperson sends resume command:
```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919822233344",
    "text": "RESUME +919876543299"
  }'
```
**Expected Response**:
```
"🤖 AI agent resumed for Kavita Rao (+919876543299). Automated replies are active."
```

---

## 4. Test 3: Opt-Out / DND Handling (FR-5.3)

Simulate a buyer requesting DND:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919876543299",
    "text": "STOP don'\''t message me again"
  }'
```

### Verification:
1. **Immediate Unsubscribe Confirmation**:
   ```
   "You have been unsubscribed from updates. If you ever wish to reconnect, simply send us a message anytime. Thank you!"
   ```
2. **Lead & Conversation Status**:
   - Conversation state: `CLOSED`
   - Lead status: `LOST`
   - Pending follow-up jobs and visit reminders for this lead are automatically cancelled from BullMQ.

---

## 5. Test 4: Automated Visit Reminders (T-24h & T-2h) (FR-4.7)

1. When a site visit is confirmed (via quick-confirm link or `CONFIRM <requestId>`), BullMQ automatically registers:
   - `visit-reminder-24h`
   - `visit-reminder-2h`
   - `visit-post-check`

2. For rapid simulation testing without waiting 24 hours, you can configure fast reminder delays in `.env`:
   ```env
   VISIT_REMINDER_24H_SECONDS=5
   VISIT_REMINDER_2H_SECONDS=10
   VISIT_POST_CHECK_SECONDS=15
   ```
   Restart the server and confirm a visit. You will observe:
   - At +5s: T-24h friendly reminder delivered to buyer.
   - At +10s: T-2h live Google Maps directions delivered to buyer, and reception alert delivered to salesperson.
   - At +15s: Post-visit status check prompt delivered to salesperson.

---

## 6. Test 5: No-Show Recovery & Visit Completion (FR-4.9, FR-9.1)

### Option A: Mark Visit NO_SHOW (Triggers Rebooking Flow)
If the buyer missed their appointment, the salesperson sends:

```bash
# Replace <visitId> with the real visit ID from database or previous confirmation
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919822233344",
    "text": "NOSHOW <visitId>"
  }'
```

**Verification**:
- Salesperson receives:
  ```
  "⚠️ Visit (<visitId>) marked NO_SHOW. Automated rebooking message sent to buyer."
  ```
- Buyer automatically receives warm rebooking outreach:
  ```
  "Namaste! We missed you today for your scheduled tour of Signature Global City 79B! We understand that unexpected plans or commitments come up.
  Would you like to reschedule for this coming weekend? Simply reply with your preferred day or time and we will gladly arrange it for you."
  ```

### Option B: Mark Visit COMPLETED (Creates Billing Record)
If the visit was successful, the salesperson sends:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919822233344",
    "text": "COMPLETED <visitId>"
  }'
```

**Verification**:
- Visit status updated to `COMPLETED`.
- Lead status updated to `VISIT_COMPLETED`.
- Billable event (`BillingEvent`) created in PostgreSQL with `VISIT_FEE` (₹500).
- Buyer receives thank-you message with follow-up promises.

---

## 7. Test 6: Scheduled Follow-ups for Silent Buyers (FR-5.1)

To test silent buyer nudges rapidly:
1. In `.env`:
   ```env
   FOLLOWUP_STEP1_SECONDS=10
   ```
2. Send an initial enquiry message:
   ```bash
   curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
     -H "Content-Type: application/json" \
     -d '{
       "phone": "+919812345678",
       "text": "What is the price of 2 BHK?",
       "name": "Rohan Verma"
     }'
   ```
3. Do not send any further replies.
4. **Observation**: After 10 seconds, the AI automatically dispatches Step 1 Follow-up:
   ```
   "Namaste Rohan Verma! Just following up to see if you had any questions regarding Signature Global City 79B (2BHK), or if you would like me to share the detailed floor plans and brochure?"
   ```
5. If Rohan sends any reply before the timer, the pending follow-up job is automatically cancelled.
