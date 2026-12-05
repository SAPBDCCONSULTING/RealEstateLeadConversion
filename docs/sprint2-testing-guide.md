# Phase 1 - Sprint 2: Testing & Verification Guide

This guide details how to verify the **Lead Qualification Engine, Site Visit Scheduling, Salesperson Confirmation, and Escalation Timers** built in Sprint 2.

---

## 1. Start Services & Database

Ensure Redis & PostgreSQL are running:
```bash
cd lead-conversion-agent
docker compose up -d
npm run dev:api
```

---

## 2. Test 1: Lead Qualification & Scoring (FR-3.x)

Send an incoming lead message specifying configuration, budget, and purpose:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "from": "+919811223344",
    "name": "Karan Malhotra",
    "text": "Hi, I am looking for a 3BHK luxury floor for my family self-use. My budget is around 1.7 Crore and I have a pre-approved loan."
  }'
```

### Expected Result:
1. **AI Extraction**: Extracted `configuration: "3BHK"`, `budget: "1.7 cr"`, `purpose: "SELF_USE"`, `financingStatus: "PRE_APPROVED"`.
2. **Deterministic Scoring**: Scored as **HOT** (scoreWeight ≥ 6).
3. **Lead Status**: Updated to `QUALIFIED`.
4. **AI Disclosure**: In the very first message, Priya introduces herself as an AI sales assistant with human fallback.

Check the qualification profile:
```bash
curl http://localhost:3001/api/v1/qualifications/lead/<LEAD_ID>
```

---

## 3. Test 2: Site Visit Scheduling & Salesperson Assignment (FR-4.x)

Send a message indicating visit intent:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "from": "+919811223344",
    "text": "Yes, I would like to schedule a site visit for tomorrow 11 AM."
  }'
```

### Expected Result:
1. State advances to `VISIT_PROPOSAL`.
2. `VisitRequest` created (`status: PENDING_CONFIRMATION`).
3. **Round-Robin Assignment**: Assigned to active Sales Executive (`Vikram Mehta`).
4. **Salesperson WhatsApp Alert**: WhatsApp notification dispatched to salesperson's phone with lead summary and confirmation link.
5. **Escalation Timer Started**: 15-minute delayed job queued in BullMQ.

---

## 4. Test 3: Salesperson Confirmation Flow

You can confirm the visit in two ways:

### Option A: One-Click Quick Confirm (Browser Link)
Open in browser:
```
http://localhost:3001/api/v1/visits/requests/<REQUEST_ID>/quick-confirm
```

### Option B: Salesperson WhatsApp Text Command
Simulate the salesperson texting confirmation back:
```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "from": "+919822233344",
    "text": "CONFIRM <REQUEST_ID>"
  }'
```

### What Happens Automatically Upon Confirmation:
1. `VisitRequest.status` updated to `CONFIRMED`.
2. `Visit` created with `status: UPCOMING`, `isBillable: true`.
3. `Lead.status` updated to `VISIT_BOOKED`.
4. **Confirmation message sent to Buyer**: Contains date, time, location name, Google Maps pin link, and Sales Executive contact details!

---

## 5. Test 4: Escalation Timer (FR-4.5)

If a salesperson does not confirm within the configured timeout (default: 15 minutes, or configured in `.env`):
1. BullMQ processor triggers `check-visit-confirmation-timeout`.
2. System checks if request is still `PENDING_CONFIRMATION`.
3. Dispatches high-priority escalation alert to the **Sales Manager / Admin**.
4. Dispatches reassurance message to the buyer.
