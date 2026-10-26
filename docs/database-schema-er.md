# Database Schema & Entity Relationship Overview

This document documents the multi-tenant relational schema implemented in Prisma (`schema.prisma`) for PostgreSQL.

## Entity Relationship Diagram

```mermaid
erDiagram
    Tenant ||--o{ Project : owns
    Tenant ||--o{ User : employs
    Tenant ||--o{ Contact : registers
    Tenant ||--o{ Lead : manages
    Tenant ||--o{ BillingEvent : bills
    Tenant ||--o{ Invoice : invoices

    Project ||--o{ Lead : receives
    Project ||--o{ KnowledgeItem : contains
    Project ||--o{ VisitRequest : targets
    Project ||--o{ Visit : hosts

    Contact ||--o{ Lead : generates
    User ||--o{ Lead : assigned_to
    User ||--o{ VisitRequest : handles
    User ||--o{ Visit : assigned_to

    Lead ||--o| QualificationProfile : has
    Lead ||--o{ Conversation : has
    Lead ||--o{ VisitRequest : makes
    Lead ||--o{ Visit : attends

    Conversation ||--o{ Message : contains
    VisitRequest ||--o| Visit : confirms_into
    Visit ||--o{ BillingEvent : triggers
    Invoice ||--o{ BillingEvent : aggregates
```

---

## Core Entities Summary

1. **Multi-Tenancy & Access**
   - `Tenant`: Top-level builder or developer entity.
   - `User`: Team members (`PLATFORM_ADMIN`, `CUSTOMER_ADMIN`, `SALES_MANAGER`, `SALES_EXECUTIVE`).

2. **Catalog & Knowledge**
   - `Project`: Specific real estate development (RERA ID, configurations, pricing, amenities, payment plans).
   - `KnowledgeItem`: Verified Q&A items used for grounded AI responses (prevents hallucinations).

3. **Lead & Qualification**
   - `Contact`: Deduplicated buyer contact info (phone + email per tenant).
   - `Lead`: Inbound enquiry tying a Contact to a Project and Lead Source.
   - `QualificationProfile`: Extracted buyer intent (budget, BHK, timeline, purpose, score: HOT/WARM/COLD).

4. **Omnichannel Messaging**
   - `Conversation`: Thread per lead per channel (WhatsApp, Website chat). Tracks conversation state and human takeover flag.
   - `Message`: Inbound and outbound messages with delivery metadata and content types.

5. **Scheduling & Billing**
   - `VisitRequest`: Slot booking request awaiting salesperson confirmation.
   - `Visit`: Confirmed site visit. Marked completed or no-show by sales exec.
   - `BillingEvent`: Per-visit billable event tracking.
   - `Invoice`: Monthly developer billing statement with 18% GST.
