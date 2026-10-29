# Phase 1 - Sprint 1: Testing & Verification Guide

This guide explains how to test the **WhatsApp Ingestion & AI Conversation Engine** pipeline built in Sprint 1.

---

## 1. Quick Local Test (Zero External Dependencies)

You can test the entire pipeline (Webhook → Queue → Contact/Lead Deduplication → State Machine → Knowledge Base Grounding → AI Reply → Outbound Queue) using the built-in simulator.

### Step 1: Start Docker Services (Postgres & Redis)
```bash
cd lead-conversion-agent
docker compose up -d
```

### Step 2: Push Database Schema & Seed Project Data
```bash
npm run db:push
npm run db:seed
```
*This populates the database with a demo Gurgaon luxury project ("Signature Global City 79B") and verified knowledge base items.*

### Step 3: Start the Backend API
```bash
npm run dev:api
```
*(Runs on `http://localhost:3001` with prefix `/api/v1`)*

### Step 4: Simulate an Incoming WhatsApp Message
Open another terminal or use Postman/curl:

```bash
curl -X POST http://localhost:3001/api/v1/whatsapp/simulate-incoming \
  -H "Content-Type: application/json" \
  -d '{
    "from": "+919876543210",
    "name": "Rahul Verma",
    "text": "Hi, what is the starting price for 3BHK floors?"
  }'
```

### What Happens Automatically:
1. Webhook receives the payload and logs it to `WebhookEvent`.
2. Job is pushed to BullMQ `lead-processing` queue.
3. Contact is created/deduplicated for `+919876543210`.
4. Lead is registered for the project.
5. Inbound message is saved to `messages` table.
6. Conversation engine retrieves verified facts about 3BHK from `knowledge_items`.
7. AI generates a grounded reply.
8. Outbound reply is queued to `whatsapp-outbound` and dispatched!

---

## 2. Using Your OpenRouter API Key

In `.env`, simply configure:

```env
LLM_PROVIDER=openai
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_API_KEY=sk-or-v1-your-actual-openrouter-key
OPENAI_MODEL=openai/gpt-4o-mini
```

The system automatically routes completion requests to OpenRouter.

---

## 3. Meta Cloud Sandbox (WhatsApp on Your Real Phone)

If you want real WhatsApp messages to arrive on your personal WhatsApp number:

1. Go to [developers.facebook.com](https://developers.facebook.com/) and create a free developer app (type: **Business**).
2. Add the **WhatsApp** product.
3. Under **API Setup**:
   - You get a free **Test Phone Number**.
   - Add your personal phone number under "To" and verify it with a 6-digit OTP.
   - Copy the **Phone Number ID** and **Temporary Access Token**.
4. In your `.env` file:
   ```env
   WHATSAPP_PROVIDER=meta
   META_PHONE_NUMBER_ID=your_copied_phone_number_id
   META_ACCESS_TOKEN=your_copied_access_token
   META_VERIFY_TOKEN=lead_agent_verify_token_123
   ```
5. Run ngrok to expose your local port:
   ```bash
   npx ngrok http 3001
   ```
6. In the Meta Dashboard under **Configuration**:
   - Set Callback URL to: `https://<your-ngrok-subdomain>.ngrok-free.app/api/v1/whatsapp/webhook`
   - Set Verify Token to: `lead_agent_verify_token_123`
   - Subscribe to the `messages` webhook field.

Now, whenever you send a WhatsApp message to the Meta test number from your phone, the AI agent will converse with you on WhatsApp!
