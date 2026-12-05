# Inbound chat guardrails

Website ChatService and WhatsApp ConversationEngineService share GuardrailsService.
The defaults require no new environment variables, migrations, or paid services.

1. Reject empty/non-string messages, inputs over 500 Unicode code points, obvious repeated-character/word spam and keyboard mashes. Each tenant + website session/phone or WhatsApp phone gets six attempts in a rolling minute, including duplicates and rejected input. Rejections use a local reply. Website clients should keep the returned sessionId; anonymous users can bypass this POC limit by creating new sessions, so this is not an IP/network abuse control.
2. Serialize turns per sender and reuse completed results for identical trimmed messages within 30 seconds (including concurrent duplicates). Duplicate results are scoped to project/session or conversation so replies cannot cross projects. Failed processing is not cached. Maps expire idle sessions after two minutes and cap at 10,000 sessions.
3. Respond locally to greetings, acknowledgments, emojis, common prompt-extraction attacks and a short list of unrelated topics. Existing opt-out and human handoff behavior runs before FAQ/model processing; the website now supports opt-out and handoff too. A human-controlled conversation does not call the LLM. These regex checks reduce common unwanted calls; they do not detect every jailbreak or unrelated topic.
4. Look up current approved knowledge items for the selected project. Canonical matching normalizes punctuation and a few synonyms; it preserves numbers, BHKs, and negations. It intentionally avoids matching personal buyer statements. This is a DB-backed FAQ shortcut, not an embedding-based semantic cache or a generated-answer cache: answers are re-read from the DB so edits, deletions, and approval changes take effect immediately. Ambiguous paraphrases fall through to the model. FAQ-only turns skip qualification extraction.
5. On a remaining turn, extract qualification only for numeric or buyer-related keywords; otherwise preserve the existing profile and generate one reply. Use the latest ten history messages in chronological order, exclude intercepted inbound messages from later prompts, bound each prompt history item to 1,500 characters and knowledge context to 6,000 characters. Reply output defaults to and is hard-capped at 250 tokens even when an existing environment setting is 2048. Structured JSON extraction has a separate 350-token cap.

The rate limiter, duplicate cache and serialization are process-local. They reset on restart and are not shared by API replicas or separate worker processes. Before scaling out, replace this state with atomic Redis counters/locks and shared cached results. WhatsApp inbound records are stored upstream of the engine, so rejected messages remain visible for auditing but do not call an LLM. Model-history filtering prevents common blocked content from reaching the model on later turns.

No percentage savings or sub-millisecond latency are guaranteed. Measure actual token usage and shortcut hit rates against your traffic. The offline LLM fallback no longer invents fixed project prices or available visit slots.

## Verification

From the repository root:

```sh
TS_NODE_PROJECT=apps/api/tsconfig.json TS_NODE_COMPILER_OPTIONS='{"rootDir":"."}' node -r ts-node/register apps/api/test/guardrails.spec.ts
npm run build -w apps/api
```

The tests use fake clocks and mocked DB/LLM/provider methods; they send no WhatsApp messages, call no external APIs and do not change the database.
