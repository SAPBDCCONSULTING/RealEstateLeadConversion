# Real Estate Lead Conversion Agent

An AI-powered lead conversion platform for the UAE real estate POC. Automates lead qualification, property information sharing, and site-visit scheduling via Website Chat and WhatsApp.

> 📖 **Key Documentation:**
> * **[Proof of Concept (POC) Overview](./POC_OVERVIEW.md)** — Executive summary, 5-tier guardrails, RERA grounding, CRM sync, and demo script.
> * **[Technical Architecture & Workflows](./fpa_real_estate.md)** — Inbound execution steps, sliding-window memory, lead scoring, and guardrails breakdown.

## Tech Stack

| Layer       | Technology                     |
|-------------|-------------------------------|
| Backend     | NestJS (Node.js + TypeScript) |
| Frontend    | Next.js (React + TypeScript)  |
| Database    | PostgreSQL 16                 |
| Cache/Queue | Redis 7 + BullMQ             |
| AI          | OpenAI GPT-4o-mini / GPT-4o  |
| WhatsApp    | Gupshup / Meta Cloud API     |
| ORM         | Prisma                        |

## UAE branch

See [UAE migration and POC guide](docs/uae-migration.md) for setup, synthetic-data disclosure, accounts, validation and pending work. This branch seeds 35 fictional properties for five example developers. WhatsApp QR is deferred. Older India documents are historical references.

## Prerequisites

- **Node.js** ≥ 18
- **npm** ≥ 9
- **Docker** & **Docker Compose**

## Quick Start

### 1. Clone & install dependencies

```bash
cd lead-conversion-agent
npm install
```

### 2. Start infrastructure (PostgreSQL + Redis)

```bash
docker compose up -d
```

### 3. Set up environment

```bash
cp .env.example .env
# Edit .env with your values (defaults work for local dev)
```

### 4. Run database migrations

```bash
# Generate Prisma client
npm run db:generate

# Push schema to database (dev)
npm run db:push

# Or run migrations (production-style)
npm run db:migrate
```

### 5. Start development servers

```bash
# Start both API and Web
npm run dev

# Or start individually
npm run dev:api   # http://localhost:3001
npm run dev:web   # http://localhost:3000
```

### 6. Explore the database

```bash
npm run db:studio  # Opens Prisma Studio at http://localhost:5555
```

## Project Structure

```
lead-conversion-agent/
├── apps/
│   ├── api/              # NestJS backend
│   │   ├── prisma/       # Prisma schema & migrations
│   │   └── src/
│   │       ├── modules/  # Feature modules
│   │       └── main.ts   # Entry point
│   └── web/              # Next.js frontend
│       └── src/
│           └── app/      # App router pages
├── packages/
│   └── shared/           # Shared types & constants
├── docker-compose.yml
├── .env.example
└── package.json
```

## Available Scripts

| Script          | Description                              |
|-----------------|------------------------------------------|
| `npm run dev`   | Start all dev servers                    |
| `npm run build` | Build all packages                       |
| `npm run dev:api` | Start API only                         |
| `npm run dev:web` | Start frontend only                    |
| `npm run db:generate` | Generate Prisma client              |
| `npm run db:migrate`  | Run database migrations             |
| `npm run db:push`     | Push schema to DB (dev)             |
| `npm run db:studio`   | Open Prisma Studio                  |
| `npm run clean` | Remove all build artifacts & node_modules |

## Architecture

The system follows a multi-tenant, event-driven architecture:

1. **Leads** arrive via WhatsApp, Meta Ads webhooks, Google Forms, etc.
2. **AI Agent** qualifies leads through natural conversation
3. **Qualification** profiles are built incrementally
4. **Site visits** are proposed, scheduled, and tracked
5. **Billing** events are generated per completed visit
