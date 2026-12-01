# Construction Platform — Technical Architecture & Build Plan

**Reference:** Response to `CP-DEV-002` (P01)  
**Target Market:** UK Residential Construction (Homeowners & Construction Professionals)  
**Architecture Style:** Modular Monolith + Async Worker Service (TypeScript Full-Stack)

---

## 1. Executive Summary & Feasibility Assessment

The platform described in `CP-DEV-002` is **technically feasible** to build with modern web technologies and can be delivered incrementally without a costly rewrite—provided the foundation is built as a **strictly modular monolith** with a relational, multi-tenant data model from day one.

### Feasibility Breakdown
* **Straightforward to Build:** Authentication, multi-tenant organisations/projects, RBAC permissions, document registers with revisioning, deterministic financial ledgers, variation workflows, RFIs/questions, snagging lists, and Stripe subscription billing.
* **Moderately Complex (Core Differentiators):**
  * **Configurable Rules & Template Engine (Section 29):** Combining multiple project categories (e.g. Rear Extension + Kitchen Renovation) without duplicating activities or overwriting live customer projects.
  * **Construction Programme & Dependency Engine (Section 11):** DAG-based scheduling with circular dependency detection, working calendars, baseline vs. live revisions, and downstream delay impact calculation.
  * **Interactive 2D Design & Installation Planner (Section 17):** Rendering uploaded PDF/image floor plans as locked base layers with rotatable, room-linked vector symbols and trade schedule generation.
* **Highest Risk if Mis-scoped:**
  * **Intelligent Project Companion (Section 24 & 33):** Must never hallucinate financial figures, bypass project/contractor permissions, or execute consequential state changes without explicit human approval.

---

## 2. Recommended Technical Stack

The stack is chosen for **rapid solo/small-team velocity**, **strict type safety across frontend and backend**, **UK GDPR data residency**, and **zero vendor lock-in** on core IP.

| Layer | Recommended Technology | Rationale |
| :--- | :--- | :--- |
| **Language** | **TypeScript** (end-to-end) | Single language across UI, API, rules engine, scheduling math, and background workers; shares Zod validation schemas directly. |
| **Monorepo** | **pnpm + Turborepo** | Cleanly separates `apps/web`, `apps/worker`, and shared `packages/domain` (rules, finance, scheduling, DB schema). |
| **Frontend / UI** | **Next.js (App Router) + React + Tailwind CSS + shadcn/ui** | Fast responsive web app, SSR/RSC for dashboards, accessible components (WCAG 2.2 AA baseline), and PWA support (`@serwist/next`) for mobile site use. |
| **API Layer** | **tRPC** (internal) + **REST/OpenAPI** (webhooks/external) | End-to-end type safety between Next.js client and server; strict server-side authorisation middleware on every procedure. |
| **Database** | **PostgreSQL 16** (with `pgvector`) + **Drizzle ORM** | Strong relational integrity for interconnected construction entities, deterministic decimal arithmetic (`numeric`), Row-Level Security (RLS) support, and `pgvector` for Knowledge Base RAG. |
| **Authentication** | **Better Auth** (self-hosted in Postgres) *or* **Clerk** | **Better Auth** keeps all user/org/session data in your own UK Postgres DB (zero per-MAU cost at scale, full IP ownership) with built-in MFA, orgs, and invitations. *(Clerk is a faster alternative if you want zero auth maintenance early on.)* |
| **File & Drawing Storage** | **Cloudflare R2** or **AWS S3 (`eu-west-2` London)** | S3-compatible object storage with zero egress fees (R2) or strict UK London residency (S3), accessed exclusively via short-lived server-signed URLs. |
| **Background Jobs** | **BullMQ + Redis** (or **Trigger.dev**) | Handles email/push notifications, PDF handover pack generation, image thumbnailing, virus scanning, and AI draft report generation. |
| **2D Design Planner** | **Konva.js (`react-konva`) + `pdfjs-dist`** | Renders PDF/image floor plans onto an HTML5 Canvas as an immutable background layer; stores placed symbols, rotations, and metadata as versioned JSON coordinates. |
| **Programme / Gantt** | **Custom DAG Engine (TS) + TanStack Table + SVG/Canvas Gantt** | Off-the-shelf Gantt widgets rarely handle UK construction working calendars, baseline locking, and variation impact cleanly; a lightweight custom SVG timeline over a rock-solid TypeScript DAG engine avoids fighting library limits. |
| **AI / Companion** | **Vercel AI SDK** (provider-agnostic) + **pgvector** | Abstracts Anthropic Claude, OpenAI, and Google Gemini behind one interface; enforces permission-filtered retrieval and structured JSON tool-calling with human confirmation gates. |
| **Billing** | **Stripe** (Billing + Checkout + Customer Portal) | Handles Homeowner & Pro tiers, active-project/seat entitlements via webhooks, and one-off professional services (bespoke programmes, tender reviews). |
| **Email & Push** | **Resend** (or Postmark) + **Web Push API** | Reliable UK/EU transactional emails for invitations, RFI alerts, and drawing issues; PWA web push for mobile site updates. |
| **Hosting & Infra** | **AWS ECS / Railway / Fly.io (`eu-west-2` / EU)** + **Managed Postgres** | Simple container deployment for `web` + `worker` without Kubernetes overhead; scales vertically and horizontally as active users grow. |
| **Observability** | **Sentry** (errors) + **Pino** (structured logs) + **PostHog** (analytics) | Full visibility into API errors, AI token spend, and user onboarding drop-off. |

---

## 3. System Architecture

### 3.1 Modular Monolith Design
Rather than microservices (which add network latency, deployment complexity, and distributed transaction headaches), the system should be built as a **Modular Monolith** with strict internal domain boundaries:

```mermaid
flowchart TB
    Client["Web & Mobile PWA (Next.js / React / Konva)"]
    API["Modular Monolith API (Next.js Server + tRPC)"]
    Worker["Async Worker (BullMQ: PDFs, Alerts, AI Drafts)"]
    
    subgraph Domain["Domain Modules (packages/domain)"]
        Auth["Identity, Orgs & RBAC"]
        Onboard["Onboarding & Rules Engine"]
        Prog["Programme & DAG Scheduler"]
        Fin["Deterministic Finance & Variations"]
        Docs["Documents & Revision Control"]
        Plan["2D Design Planner & Schedules"]
        AI["Intelligent Project Companion"]
    end

    DB[("PostgreSQL 16 + pgvector (UK/EU)")]
    Obj[("Object Storage: R2 / S3 (Drawings, Photos)")]
    Redis[("Redis (Queues & Rate Limits)")]
    LLM["External LLM Providers (Claude / GPT / Gemini)"]
    Stripe["Stripe Billing"]

    Client -->|"HTTPS + Session"| API
    Client -->|"Presigned Upload/Download"| Obj
    API --> Domain
    Domain --> DB
    API --> Redis
    Redis --> Worker
    Worker --> Domain
    Worker --> Obj
    AI -->|"Permission-Scoped Context"| LLM
    API --> Stripe
```

### 3.2 Core Data Architecture Principles
* **Project-Centric Tenant Isolation:** Every project-scoped table carries `project_id`. Organisation-scoped private data (e.g., contractor internal labour rates, profit margins) carries `organisation_id` and is never exposed in homeowner queries.
* **Immutable Financial & Audit Records:** Financial records use exact `NUMERIC(12,2)` (never floating-point). Approved variations append ledger entries and update committed expenditure deterministically; an `audit_logs` table records `(actor_id, action, entity_type, entity_id, before_json, after_json, created_at)` for all consequential actions.
* **Template Snapshot Isolation:** When a project is generated from master templates (WP01–WP10), the rules engine copies and merges the applicable stages, activities, and procurement items into project-owned rows with a `source_template_version`. Updating a master template in the Admin Portal **never** silently alters active customer projects.
* **Deduplication Keys:** Master activities and procurement items carry a canonical `dedup_key` (e.g. `elec-first-fix`, `kitchen-sink-supply`). When a homeowner selects multiple categories (e.g., *Rear Extension* + *Kitchen Renovation*), the merge engine deduplicates overlapping items automatically.

---

## 4. Security, Permissions & AI Guardrails

1. **Server-Side Enforcement:** Every tRPC procedure/API route passes through an authorisation context that resolves `(userId, organisationId, projectId, projectRole)` and verifies capabilities before querying the database. URL/ID guessing (IDOR) is blocked by scoping all queries to `project_id` + membership checks.
2. **Private Professional Data Isolation:** Contractors and homeowners share project records (drawings, programmes, RFIs, snagging), while contractor internal costs, subcontractor quotes, and margins live in separate `org_private_*` tables inaccessible to homeowner roles.
3. **File Upload Security:** Uploads go directly to object storage via short-lived presigned URLs (capped by MIME type and file size), are scanned asynchronously before being marked `clean`, and are served via time-limited signed URLs—never public buckets.
4. **AI Security & Reliability (Section 33):**
   * **Zero Privilege Escalation:** The Companion only receives context fetched through the *current user's* authorised query layer.
   * **Prompt Injection Defence:** Uploaded PDFs/contractor notes are treated as untrusted data, separated from system instructions, and never allowed to trigger tool calls autonomously.
   * **Human-in-the-Loop:** AI can *propose* a variation draft, procurement item, or programme adjustment, but deterministic backend rules validate and require explicit authorised human click-confirmation to commit.
   * **Graceful Degradation:** If an LLM provider is unavailable, all core project management, programme, finance, and document features remain 100% operational.

---

## 5. Phased Delivery Plan & MVP Scope

To reach a commercially viable first release quickly while supporting progressive delivery of Founder Work Packages (**WP01–WP15**), development should be structured into **5 practical phases**:

### Phase 0: Technical Discovery & Architecture Lock (2 Weeks)
* Finalise entity-relationship diagram (ERD) and permission matrix (WP13).
* Set up monorepo, CI/CD, UK/EU staging environment, PostgreSQL schema, and Better Auth / Stripe sandboxes.
* Define the JSON schema for WP01–WP04 (Project categories, onboarding questions, programme templates, dependencies) so founder content can be authored/imported as data.

### Phase 1: Core Foundations & Guided Onboarding (Weeks 3–6)
* Multi-role authentication, email verification, MFA, project invitations, and server-side RBAC.
* Admin Portal foundations (manage categories, subcategories, onboarding questions, and template versions without code deploys).
* Guided conditional onboarding wizard (WP01, WP02) + "Professionally Prepared Project" internal staff setup mode.
* Role-personalised Project Dashboard ("What requires your attention next").

### Phase 2: Core Construction Management — MVP Core (Weeks 7–12)
* **Document Management:** Categorised folders, version history, Draft vs. Issued vs. Superseded drawing states, controlled issue + acknowledgement tracking.
* **Programme Management:** Deterministic DAG scheduler, dependency & circular-check validation, working calendars, baseline locking, list view + interactive Gantt chart, and downstream delay impact flagging.
* **Financial & Variation Control:** Original/revised budget, contract values, provisional sums, contingency, deterministic variation workflow (`Draft -> Submitted -> Approved -> Implemented`), and payment tracking (record-only).
* **Communication & Quality:** Structured RFIs (linked to cost/programme), decision log, snagging register (mobile photo upload), and notification engine (in-app + email).

### Phase 3: Differentiators, Basic Tendering & Consultancy Commerce — MVP Feature-Complete (Weeks 13–19)
* **Interactive 2D Design & Installation Planner (v1):** Upload PDF/image floor plan -> place/rotate/label electrical, plumbing, and heating symbols -> room-by-room checklists -> export trade-specific schedules (Electrical, Plumbing, Heating, Finishes) linked to procurement.
* **Procurement Tracker:** Scope-generated items, homeowner vs. contractor supply responsibility, configurable lead times, and automatic late-order warnings against programme dates.
* **Basic Tendering & Quotation Comparison (v1):** Generate standard project-relevant tender packages (WP08), manage invited contractor lists, upload returned quotes, and compare quotes side-by-side (total value, exclusions, provisional sums, VAT, proposed durations, and omissions).
* **Intelligent Project Companion (v1):** Context-aware Q&A ("What should I be doing next?", "What decisions are missing?"), RAG over the founder's Knowledge Library (WP11), and draft progress report generation.
* **Subscriptions & Consultancy Service Purchasing:** Stripe Billing for Homeowner Free / Project / Project Plus tiers, plus **Stripe Checkout for one-off Professional Consultancy Services** (Project Setup, Bespoke Programme, Tender Review, Practical Contract Review) routed into an Admin Portal fulfilment queue.
* **Handover Pack:** Downloadable PDF/ZIP handover pack.

### Phase 4: Pre-Launch Security Audit, Pilot Testing & Launch Gate (Weeks 20–23)
* **Independent Security & Penetration Testing:** Third-party OWASP/API penetration test focused on multi-tenant isolation, RBAC/IDOR prevention, presigned file URLs, and AI prompt-injection boundaries—all high/critical findings resolved before public launch.
* **Closed Pilot Cohort:** Run 5–10 real residential projects (homeowners + invited contractors) through onboarding, programme tracking, variations, and the 2D planner; fix UX friction and edge cases.
* **Accessibility & Load Verification:** WCAG 2.2 AA spot-check on core homeowner flows, backup/restore drill, and production monitoring sign-off.

> **Public Commercial Launch Gate:** Public launch occurs at the end of **Phase 4** (approx. Week 23), once pilot feedback and independent security testing are signed off.

### Phase 5: Professional Workspaces & B2B Expansion (Weeks 24–29)
* Construction company accounts, employee seats, company branding (logo/colours), reusable company templates, private internal costings, and multi-project company dashboards.
* Professional subscription tiers (3 / 5 / 10 / 20 active projects + extra seats) and direct online contractor tender submissions.

### Phase 6: Scale & Future Marketplace (Post-Launch)
* Contractor Directory, Tender Marketplace, Supplier Purchasing, Integrated Payments, and cross-industry workflow expansion (Phase G).

---

## 6. Founder Work Packages (`WP01–WP15`) — Format & Parallel Workflow

To allow construction content and software development to run in parallel without rework, Founder Work Packages should be delivered as **structured, versioned data files** rather than prose documents. You do not need to write any code—authoring in **Excel / Google Sheets (exported as `.csv`)** and **Markdown (`.md`)** lets our import scripts load and update your IP directly into PostgreSQL and the Admin Portal.

| Work Package(s) | Recommended Format | Required Columns / Structure |
| :--- | :--- | :--- |
| **WP01** Categories & Stages | **CSV / Spreadsheet** | `category_id`, `category_name`, `subcategory_id`, `subcategory_name`, `stage_code`, `stage_name`, `stage_order` |
| **WP02 & WP06** Onboarding & Room/Trade Questionnaires | **CSV / Spreadsheet** | `question_id`, `scope` (`onboarding`/`room`/`trade`), `category_or_room`, `question_text`, `answer_type` (`single`/`multi`/`yes_no`/`number`), `options`, `condition_rule` (e.g. `if q01 == 'extension'`), `unsure_guidance` |
| **WP03 & WP04** Programme Templates & Dependencies | **CSV / Spreadsheet** | `activity_id`, `dedup_key`, `category_id`, `stage_code`, `activity_name`, `default_duration_days`, `predecessor_ids`, `dependency_type` (`FS`/`SS`), `lag_days`, `trade_role`, `is_milestone` |
| **WP05** 2D Design Planner Symbols | **SVG icons + CSV** | `symbol_id`, `category` (`electrical`/`plumbing`/`heating`), `label`, `trade_schedule`, `svg_filename`, `default_width_mm` |
| **WP07** Procurement & Lead Times | **CSV / Spreadsheet** | `item_id`, `dedup_key`, `category_or_room`, `product_category`, `description`, `default_lead_time_weeks`, `linked_activity_id`, `typical_supply_by` (`homeowner`/`contractor`) |
| **WP08** Tender Packages & Scopes | **Markdown + CSV** | Standard scope templates per category/trade (`scope_id`, `trade`, `markdown_body`, `standard_exclusions`, `pricing_schedule_items`) |
| **WP09 & WP13** Financial Rules & Permissions Matrix | **CSV / Spreadsheet** | Role-by-entity permission grid (`role`, `module`, `can_view`, `can_edit`, `can_approve`, `hidden_fields`) + financial state transition rules |
| **WP10** Quality & Snagging Checklists | **CSV / Spreadsheet** | `checklist_id`, `stage_code`, `activity_id`, `check_item`, `guidance_note`, `photo_required` (`true`/`false`), `is_statutory_reminder` |
| **WP11 & WP12** Knowledge Library & Companion Rules | **Markdown (with YAML header)** | One `.md` file per article with frontmatter (`id`, `title`, `categories`, `stages`, `last_reviewed`) + structured Companion trigger rules (`trigger_condition`, `warning_message`, `knowledge_ref`) |
| **WP14** Notifications & Warnings | **CSV / Spreadsheet** | `notification_id`, `trigger_event`, `recipient_role`, `channel` (`in_app`/`email`), `lead_days_before`, `subject_template`, `body_template` |
| **WP15** Example Projects & Acceptance Tests | **CSV / Word / Markdown** | 5–7 end-to-end test scenarios (`scenario_id`, `selected_categories`, `expected_stages`, `expected_key_activities`, `sample_variations`, `expected_totals`) |

### Parallel Delivery Cadence
1. **Batch 1 (Needed by Week 2):** `WP01`, `WP02` (for 2–3 pilot categories first, e.g. *Rear Extension*, *Kitchen*, *Bathroom*), and `WP13` (Permissions Matrix).
2. **Batch 2 (Needed by Week 6):** `WP03`, `WP04`, `WP09`, `WP10`, `WP14` (core programme, finance, checklists, and alerts).
3. **Batch 3 (Needed by Week 12):** `WP05`, `WP06`, `WP07`, `WP08`, `WP11`, `WP12`, `WP15` (design planner symbols, procurement, tender scopes, knowledge articles, and acceptance test packs).

---

## 7. Indicative Cost & Scaling Estimates

*Note: Figures below are indicative GBP estimates for planning purposes; exact development cost depends on team structure (solo developer + AI-assisted tooling vs. agency).*

### 7.1 Initial Build, Security & Third-Party Tooling
* **Development Effort (Phases 0–4 to Public Launch):** ~20–23 weeks for a senior full-stack engineer using AI-assisted workflows (Cursor / Antigravity / Claude Code) with automated testing and code review.
* **Independent Pre-Launch Penetration Test:** ~£3,000 – £6,000 (one-off external UK CREST-aligned web/API security assessment in Phase 4).
* **Third-Party SaaS (Pre-launch / Staging):** ~£50–£120/month (Cloud hosting, managed Postgres, Redis, R2/S3, Resend, Sentry, domain/DNS). Stripe takes standard UK card fees (~1.5% + 20p).

### 7.2 Indicative Monthly Operating Costs by Scale

**Assumptions:**
* Average active project stores **500 MB** of drawings/photos (compressed thumbnails + original PDFs).
* **30%** of active customers are on paid/AI-enabled tiers, averaging **40 Companion queries/month** (~3,000 input + 800 output tokens per query using a mix of fast/frontier models).
* **1.3** active projects per customer on average.

| Cost Component | 100 Active Customers (~130 projects, ~65 GB) | 1,000 Active Customers (~1,300 projects, ~650 GB) | 10,000 Active Customers (~13,000 projects, ~6.5 TB) |
| :--- | :---: | :---: | :---: |
| **App + Worker Hosting** | £40 – £80 | £150 – £300 | £800 – £1,800 |
| **Managed Postgres + Redis** | £30 – £60 | £100 – £220 | £500 – £1,200 |
| **Object Storage (R2/S3)** | £2 – £5 | £12 – £25 | £100 – £180 |
| **AI / LLM API Usage** | £15 – £40 | £120 – £350 | £1,000 – £3,000 |
| **Email, Monitoring & Logs** | £20 – £40 | £60 – £120 | £250 – £500 |
| **Estimated Monthly Total** | **£107 – £225 / mo** | **£442 – £1,015 / mo** | **£2,650 – £6,680 / mo** |

*(AI costs are the most variable line item and should be protected via per-tier monthly token/query quotas, prompt caching, and routing simple lookups to smaller/faster models.)*

---

## 8. Key Risks, IP Ownership & Next Steps

### Top Technical Risks & Mitigations
1. **Scope Creep Before Validation:** *Mitigation:* Lock MVP to Phases 0–4 (keeping tendering v1 and consultancy checkout lean); defer full B2B white-labelling, tender marketplaces, and integrated payments until post-launch traction is proven.
2. **Rules & Template Complexity:** *Mitigation:* Start with 2–3 core categories (e.g. Extension, Kitchen, Bathroom) in Batch 1 and validate with `WP15` acceptance scenarios before scaling to all 13 categories.
3. **2D Drawing Performance on Mobile:** *Mitigation:* Pre-render uploaded PDF floor plans to high-DPI WebP/PNG tiles on the worker so mobile browsers don't struggle parsing heavy architectural PDFs in-browser.

### Ownership, Governance & Maintenance
* **100% Business Ownership:** GitHub organisation, cloud accounts (AWS/Cloudflare/Railway), domain registrar, Stripe, and AI provider accounts must be registered under the **company's** corporate entity—never a developer's personal account.
* **Maintainability:** Strict TypeScript, automated Vitest/Playwright acceptance tests (covering Section 41.1 scenarios), Drizzle SQL migrations, and Architecture Decision Records (ADRs) in the repo ensure any future developer can onboard smoothly.
* **Backups & Recovery:** Automated daily point-in-time Postgres backups (30-day retention) with quarterly restore drills, plus object versioning on R2/S3.

### Immediate Next Steps to Commence
1. **Sign off on MVP Scope & Programme:** Confirm Phases 0–4 scope (including basic tendering, consultancy checkout, pre-launch security audit, and closed pilot).
2. **Confirm Commercial & IP Terms:** Agree development budget/rate, milestone payment schedule, and written IP/source-code ownership terms.
3. **Kick off Parallel Work:** Set up the corporate GitHub/cloud accounts and share the Batch 1 CSV templates so `WP01`, `WP02`, and `WP13` authoring can begin immediately alongside Phase 0.
