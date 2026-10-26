# Conversation State Machine Specification

This document defines the conversation flow, state transitions, and guardrails for the Real Estate Lead Conversion Agent.

## State Transition Diagram

```mermaid
stateDiagram-v2
    [*] --> GREETING: Inbound Lead (Ad / WhatsApp / Webhook)
    
    GREETING --> DISCOVERY: Buyer responds / Inquires
    
    DISCOVERY --> QUALIFYING: Buyer states preference / asks questions
    DISCOVERY --> PROPERTY_DISCUSSION: Asks specific project specs (price, location)
    
    PROPERTY_DISCUSSION --> QUALIFYING: Property info shared, ask for budget/timeline
    
    QUALIFYING --> VISIT_PROPOSAL: Intent detected (Hot/Warm lead + requirements match)
    QUALIFYING --> DISCOVERY: Requirements mismatch / explore other options
    
    VISIT_PROPOSAL --> ACTIVE: Slot requested by buyer
    VISIT_PROPOSAL --> QUALIFYING: Buyer declines slot / has more questions
    
    ACTIVE --> [*]: Visit confirmed & completed
    
    GREETING --> HANDED_OFF: Human requested / angry buyer / complex negotiation
    DISCOVERY --> HANDED_OFF: Human requested
    QUALIFYING --> HANDED_OFF: Human requested
    PROPERTY_DISCUSSION --> HANDED_OFF: Non-knowledge base topic
    VISIT_PROPOSAL --> HANDED_OFF: Sales exec takes over chat
    
    HANDED_OFF --> ACTIVE: Sales rep releases chat back to AI
    
    GREETING --> CLOSED: Opt-out / Invalid number
    QUALIFYING --> CLOSED: Opt-out ("STOP" / Unsubscribe)
    ACTIVE --> CLOSED: Opt-out
    CLOSED --> [*]
```

---

## State Definitions

| State | Purpose | Typical Agent Actions | Transition Trigger |
|---|---|---|---|
| **GREETING** | Initial outreach within 60s of lead capture | Disclose AI identity, welcome lead, mention the project enquired about | Buyer sends first reply |
| **DISCOVERY** | Understand buyer's high-level goal | Ask purpose (self-use vs investment) and general area/configuration interest | Buyer expresses interest or asks property question |
| **PROPERTY_DISCUSSION** | Answer specific questions from knowledge base | Share RERA info, floor plans, pricing brackets, amenities, possession date | Buyer gets answers; prompt moves to qualification |
| **QUALIFYING** | Collect structured criteria (budget, timeline, BHK, financing) | Ask 1-2 conversational questions; score lead as Hot/Warm/Cold | Sufficient criteria collected (≥60% completeness) |
| **VISIT_PROPOSAL** | Pitch site visit and sample flat experience | Offer 2-3 specific time slots (e.g., Saturday 11 AM or 3 PM) | Buyer selects slot or proposes alternative |
| **ACTIVE** | Visit pending/confirmed, reminders scheduled | Send location pin, salesperson contact details, reminders at 24h & 2h | Visit completes or reschedules |
| **HANDED_OFF** | Human salesperson in control | AI pauses all automated messaging; agent acts in silent listener mode | Sales rep releases chat back to AI |
| **CLOSED** | Inactive or opted out | Send polite opt-out confirmation; cease messaging immediately | Buyer sends "STOP", "NO", or unsubscribes |

---

## Escalation Triggers (Automatic Handoff to Human)
1. **Direct Request**: Buyer asks for a call or human ("Mujhe kisi salesperson se baat karni hai", "Call me").
2. **Sentiment Alert**: Buyer expresses frustration or negative sentiment.
3. **Repeated Unknowns**: Buyer asks ≥ 2 questions not covered in the project knowledge base.
4. **Negotiation Request**: Buyer demands a price discount or payment scheme customization.
5. **High-Intent Fast Path**: Ultra-hot lead ready for booking.
