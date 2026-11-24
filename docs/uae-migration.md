# UAE migration — implementation and POC guide

Branch: `uae-migration`. Base: `whatsapp-simulation`.

## Agreed scope

UAE POC using five example developer tenants: Emaar, DAMAC, Sobha, Nakheel and Azizi. Each has seven **fictional** properties. Names of developers are examples, not evidence of affiliation. Prices, permit references, payment plans, service charges, contacts and conversations are synthetic. No regulatory approval or escrow verification is claimed.

## Implementation phases

1. **Catalogue and foundation:** UAE schema fields, AED/Dubai settings, deterministic seed with 35 properties, 420 approved POC FAQs and 35 leads; preserve original India seed as `seed.india.ts`.
2. **Conversation migration:** database-backed routing, tenant/project consistency checks, UAE and international phone normalization, AED budgets/ranges, Dubai areas, English/Arabic/Hindi prompts, configurable token budgets and review flags.
3. **Buyer and admin UI:** API-backed developer/property selection, ready/off-plan filter, Website Chat, remove credential shortcut buttons and stale India rows; database FAQs, working human takeover/resume and website human-reply polling.
4. **Operations:** JWT-protected `/uae` endpoints and dashboard panel for lead timeline, quality review, agent leaderboard, buyer property preference, potential visa-interest flags and consent-based mortgage simulation.
5. **Verification and rollout:** generate client, build API/web, run guardrail/UAE regressions, push schema without reset, seed twice and verify stable counts, exercise buyer qualification/viewing/takeover/transcripts and protected operations.

## Setup

Use a separate PostgreSQL database or Neon database branch for UAE. Git branches do not isolate the database, `.env`, Redis, or generated build files. Renaming the app does not change the database target. `apps/api/.env` links to the root `.env` in this checkout.

Set `DATABASE_URL` to the UAE database. Preserve OpenAI/OpenRouter credentials privately. For POC testing use:

```dotenv
WHATSAPP_PROVIDER=simulator
OPENAI_MAX_TOKENS=1200
OPENAI_EXTRACTION_MAX_TOKENS=1000
VISIT_FEE_AED=500
BILLING_TAX_RATE=0
```

Zero tax is an illustrative POC setting, not a statement of UAE tax treatment. `Invoice.gstAmount` remains the existing storage field for calculated tax to avoid an unrelated destructive rename.

```bash
npm run db:generate
npm run db:push
npm run seed
npm test
npm run build:api
npm run build:web
```

`db:push` must succeed before seeding. No `--force-reset` or `--accept-data-loss` is needed. The seed uses upserts and sends no messages. It does not delete existing India tenants; use a separate UAE database for a clean catalogue.

Run API and web in separate terminals (`npm run dev:api`, `npm run dev:web`). Existing `npm run dev` runs workspace scripts sequentially and is not recommended for launching both long-running processes.

## Local POC accounts

- `admin@emaar.example.com` (likewise `damac`, `sobha`, `nakheel`, `azizi`).
- `sales@emaar.example.com` (likewise other developers).
- Platform administrator: `platform@uae.example.com`.
- Password: value of `SEED_ADMIN_PASSWORD`, otherwise local-only default `UaePoc!2026`. Seeded passwords are bcrypt hashes. No password is embedded in the login UI.

## Walkthrough and acceptance checks

1. Open `/`, select a developer and property, and ask `What is the starting price?`. The knowledge base should answer with synthetic AED prices.
2. Send `My budget is AED 2.5 million. I want a 2 bedroom off-plan property in Business Bay for investment with mortgage.` Check numeric budget, preference and profile preservation. Try `AED 1.5m to 2m` as well.
3. Select Arabic or Hindi in Website Chat. For WhatsApp simulator, send `Arabic`, `Hindi`, or `English` to switch subsequent model replies.
4. Request `Please book a site visit`. Confirm a request is created; the assistant must not claim consultant confirmation. Dubai times must be shown explicitly.
5. In `/admin`, open the inbox, take over, and send a salesperson message. Website chat polls for human replies; AI remains silent until resumed. WhatsApp replies use the configured provider.
6. Inspect transcripts, database-backed knowledge, lead timeline and quality flags. Fallback, empty or truncated model replies must be reviewable.
7. Review leaderboard. Ranking is all-time conversions, confirmed visits, then response time. First human response is measured on conversations of currently assigned leads; historical salesperson attribution is not available. Missing samples display as missing, not zero.
8. AED 2M+ buyer budgets show *potential visa interest requiring review*, never confirmed eligibility.
9. Choose a lead and submit the mortgage form with consent. The simulator returns property value minus deposit. It performs no affordability scoring, sends nothing to a bank and creates an audit event.
10. Verify `/uae` endpoints reject missing/invalid JWTs and another tenant's selection. Legacy endpoints retain their existing authentication limitations; this POC is not a production security certification.
11. Run seed twice and verify counts remain five UAE tenants, 35 properties, 420 FAQs and 35 leads on a fresh UAE database. Existing buyer activity is preserved.

## Verification results

- UAE schema applied successfully using `npm run db:push`; no reset or data-loss override.
- Seed completed twice for all five developers without duplicate fixtures. Final database counts verified: 35 fictional properties, 420 approved FAQs, 35 leads, 35 conversations, 10 visits and 11 users.
- API and frontend production builds passed.
- All 17 individual regression tests passed using the explicit TypeScript test loader.
- Transactional buyer workflow passed: greeting, AED qualification, visit request, takeover, human reply/history, resume, Arabic fallback, transcripts and quality flags. External services were simulated and all verification data was rolled back.
- Read-only HTTP checks passed for seeded admin login, missing JWT rejection, cross-tenant rejection, off-plan filtering, leaderboard, quality query and timeline.
- Re-run read-only checks with `node scripts/verify-uae.cjs` after building the API. The workflow check `node scripts/verify-uae-workflow.cjs` uses a transaction that rolls back and simulates external services.

## Remaining work / reminder

- **WhatsApp QR access/pairing: DEFERRED at the user's request. Remind the user before the next live WhatsApp setup.** No timed reminder has been scheduled.
- Live mortgage partner: waiting for a chosen bank/DSA, API contract and credentials; only the simulator is implemented.
- Multilingual POC uses model prompts and localized fallback replies. English knowledge remains the source; buyer opt-out and handoff replies, follow-up nudges and scheduled visit reminders use the conversation language.
- Generic webhook includes the UAE qualification fields. Zoho/Sheets custom-field provisioning requires the destination account mappings.
- Legacy API authentication/authorization hardening and distributed guardrails remain production follow-up work.
- Detailed response-quality deflection detection is heuristic and needs review; it is not a factual correctness classifier.
