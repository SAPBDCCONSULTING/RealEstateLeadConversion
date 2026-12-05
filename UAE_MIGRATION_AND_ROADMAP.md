# UAE Demo Preparation — Changes & Features

## Changes Required

1. **UAE Seed Data** — Replace India-based data with 5 UAE developers (Emaar, DAMAC, Sobha, Nakheel, Azizi), each with 6–7 real Dubai projects. Use AED pricing, DLD permit numbers, +971 phone format, and UAE-appropriate lead names and conversations.

2. **Remove Demo/POC Wording** — Rename "Visitor Chat Demo" to "Website Chat". Remove "Quick developer sign-in" buttons from the login page so demo credentials are not exposed to the client.

3. **Remove Hardcoded Data from Frontend** — Landing page and chat widget currently contain stale hardcoded project IDs, ₹ price ranges, and RERA numbers. They should render live data from the API. Change phone placeholder from +91 to +971.

4. **Update AI System Prompt** — Replace Hinglish/RERA references with English (light Arabic greetings), AED currency, DLD compliance rules, and UAE qualification targets.

5. **Update Qualification Engine** — Budget regex should support AED/million/dirham patterns, and location matching should use Dubai areas (Marina, Downtown, JVC, Business Bay, etc.) instead of Gurugram/Delhi.

6. **UAE Knowledge Base** — Add project FAQs covering Golden Visa eligibility, service charges, payment plans, handover dates, 4% DLD transfer fee, and off-plan escrow status.

7. **Re-seed & Test** — Re-seed the database and run a full end-to-end test (chat → qualification → visit → admin takeover → transcripts) with UAE data.

## Features to be Implemented

1. **WhatsApp QR Pairing** — Let the client scan a QR code and chat with the live WhatsApp bot during the demo, instead of only using the simulator.

2. **Lead Timeline View** — A single screen per lead showing the full journey (inquiry → qualification → site visit → CRM sync) with timestamps.

3. **AI Response Quality Flags** — Mark transcripts where the AI used a fallback reply or deflected a question, so admins can review response quality.

4. **Agent Performance Leaderboard** — Rank sales reps by response time, confirmed visits, and conversions using existing analytics data.

5. **Golden Visa Qualification Checker** — Automatically flag leads with a budget of AED 2M+ as Golden Visa eligible, a key UAE selling point.

6. **Multi-Language Support** — Add Arabic and Hindi alongside English, starting with a language switch in the system prompt.

7. **Off-Plan vs Ready Filtering** — Add "off-plan" vs "ready" as a structured qualification field, since it is a common Dubai buyer question.

8. **Mortgage Pre-Qualification Hook** — Integrate indicative mortgage checks with UAE banks/DSA partners for financing-ready leads.
