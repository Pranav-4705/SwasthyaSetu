# SwasthyaSetu SMC (Hackathon MVP)

Production-ready MVP monorepo for **Solapur Municipal Corporation**: Smart Public Health Management System for admins, medical officers, ASHA/field workers, hospital staff, and citizens.

## Monorepo layout

- `apps/web`: Next.js 15 + Tailwind + shadcn/ui + Recharts
- `apps/api`: NestJS + PostgreSQL + Prisma + Redis + BullMQ + JWT Auth
- `apps/ai-service`: FastAPI (Python) for risk scoring & early warning
- `packages/ui`: shared UI components (shadcn/ui wrappers)
- `packages/types`: shared TypeScript types + API contracts
- `packages/config`: shared ESLint/Prettier/TS configs

## Quick start (Docker)

1. Install Node.js 20+ and pnpm.
2. Install Docker Desktop (recommended for Postgres + Redis).
3. Create environment files from examples:
   - `apps/api/.env` (copy from `apps/api/.env.example`)
   - `apps/web/.env.local` (copy from `apps/web/.env.example`)
4. Start infra:

```bash
pnpm install
docker compose up -d
```

5. Prepare DB and seed demo data:

```bash
pnpm -C apps/api prisma:generate
pnpm -C apps/api prisma:migrate
pnpm -C apps/api db:seed
```

6. Run apps locally:

```bash
pnpm -C apps/api start:dev
pnpm -C apps/web dev
```

API docs: `http://localhost:3001/api/docs`

## Phase 3 Intelligence (AI + analytics)

This MVP uses **simple, explainable scoring** in `apps/ai-service` (FastAPI) and integrates it via NestJS:

- `GET /api/intelligence/outbreak`: Outbreak Early Warning Engine (risk score + reasons + suggestions)
- `GET /api/intelligence/beneficiaries`: Vulnerable Beneficiary Prioritization Engine (priority score + tags + scheme matches)
- `GET /api/intelligence/action-cards`: Action Card System (downloadable intervention cards)
- `GET /api/intelligence/heatmap`: Risk Heatmap Data API (map-ready ward risk data + legend)
- `GET /api/intelligence/forecast`: 7/14-day lightweight forecasting widget (with uncertainty bands)

Web integration:
- Admin dashboard AI panels: `apps/web/src/app/(app)/admin/page.tsx`
- Heatmap page: `apps/web/src/app/(app)/admin/heatmap/page.tsx`

AI service endpoints (FastAPI):
- `POST /outbreak/early-warning`
- `POST /beneficiaries/prioritize`
- `POST /forecast`
- `POST /action-cards`

Run AI service via Docker:

```bash
docker compose up -d --build ai-service
```

## Roles

- `SUPER_ADMIN`
- `ADMIN`
- `MEDICAL_OFFICER`
- `ASHA_WORKER`
- `HOSPITAL_STAFF`
- `CITIZEN`

## Implemented MVP modules (wired end-to-end)

- **Admin Command Center**: `apps/web/src/app/(app)/admin/page.tsx`
  - Calls: `GET /api/dashboard/overview`, `GET /api/geo/zones`, `GET /api/geo/wards`
- **Field Health Worker Portal**: `apps/web/src/app/(app)/worker/*`
  - Calls: `GET /api/worker/households`, `GET /api/worker/households/:id`, `POST /api/worker/visits`, `GET /api/worker/next-followups`
  - Offline-friendly draft saving via `localforage` in the household visit form
- **Citizen Services**: `apps/web/src/app/(app)/citizen/page.tsx`
  - Calls: `GET /api/citizen/facilities`, `POST /api/citizen/appointments`, `POST /api/citizen/telemedicine`, `POST /api/citizen/vaccination-reminders`, `POST /api/citizen/emergency`, `GET /api/citizen/tips`
- **Infrastructure Monitoring**: `apps/web/src/app/(app)/infrastructure/page.tsx`
  - Calls: `GET /api/facilities`, `GET /api/facilities/:id/inventory`, `GET /api/facilities/alerts/low-stock`
- **Alerts & Interventions**: `apps/web/src/app/(app)/alerts/page.tsx`
  - Calls: `GET /api/alerts`, `POST /api/alerts/:id/status`, `POST /api/alerts/:id/interventions`

## Tests

```bash
pnpm -C apps/api test
pnpm -C apps/web test
```

