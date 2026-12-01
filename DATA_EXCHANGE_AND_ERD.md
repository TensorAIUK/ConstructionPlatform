# Data Exchange, Initial Database ERD & Repository Governance

**Reference:** Response to `CP-DEV-004` (P01)  
**Deliverables Covered:** Initial Database ERD, WP01/WP02/WP13 Import & Validation Workflow, Repository & Controlled Registers Structure

---

## 1. Initial Database Entity-Relationship Diagram (ERD)

The PostgreSQL schema separates **Master Reference Templates** (populated from Founder Work Packages `WP01–WP14`, versioned, and gated by `approval_status`) from **Live Project Records** (created as immutable snapshots at project onboarding so template updates never silently alter active customer projects).

```mermaid
erDiagram
    USERS ||--o{ ORG_MEMBERSHIPS : belongs_to
    ORGANISATIONS ||--o{ ORG_MEMBERSHIPS : has
    USERS ||--o{ PROJECT_MEMBERSHIPS : participates_in
    PROJECTS ||--o{ PROJECT_MEMBERSHIPS : has
    PROJECT_ROLES ||--o{ PROJECT_MEMBERSHIPS : assigned_role
    PROJECT_ROLES ||--o{ MODULE_PERMISSIONS : defines

    MAIN_CATEGORIES ||--o{ SUBCATEGORIES : contains
    MAIN_CATEGORIES ||--o{ CATEGORY_STAGE_MAP : maps
    MASTER_STAGES ||--o{ CATEGORY_STAGE_MAP : mapped_in
    QUESTIONNAIRES ||--o{ QUESTIONS : contains
    QUESTIONS ||--o{ ANSWER_OPTIONS : has
    QUESTIONS ||--o{ BRANCHING_RULES : controls

    PROJECTS ||--o{ PROJECT_CLASSIFICATIONS : tagged_with
    PROJECTS ||--o{ PROGRAMME_ACTIVITIES : schedules
    PROGRAMME_ACTIVITIES ||--o{ ACTIVITY_DEPENDENCIES : links
    PROJECTS ||--o{ DOCUMENTS : stores
    DOCUMENTS ||--o{ DOCUMENT_REVISIONS : versions
    PROJECTS ||--o{ FINANCIAL_RECORDS : tracks
    PROJECTS ||--o{ VARIATIONS : controls
    VARIATIONS ||--o{ FINANCIAL_RECORDS : updates
    PROJECTS ||--o{ TENDER_PACKAGES : issues
    TENDER_PACKAGES ||--o{ TENDER_RETURNS : receives
    PROJECTS ||--o{ PROCUREMENT_ITEMS : tracks
    PROJECTS ||--o{ FLOOR_PLANS : hosts
    FLOOR_PLANS ||--o{ DESIGN_SYMBOLS : overlays
    PROJECTS ||--o{ AUDIT_LOGS : records
```

### Key Architectural Guarantees in the Schema
* **Multi-Tenant & Role Isolation:** Every live project table carries `project_id`. Organisation-private commercial tables (`org_private_costs`, `org_templates`) carry `organisation_id` and are excluded from homeowner query paths.
* **Draft vs. Approved Separation:** Master tables (`main_categories`, `master_stages`, `questions`, `module_permissions`) store `version` and `approval_status` (`Draft | In Review | Approved | Retired`). Customer-facing onboarding only queries `approval_status = 'Approved'`.
* **Snapshot Isolation:** When a customer creates a project, the rules engine copies applicable master stages, activities, and procurement items into `project_*` tables stamped with `source_template_version`.

---

## 2. Information Exchange & Import Validation Workflow

Ben authors construction IP in the Excel workbooks (`templates/wp01/`, `templates/wp02/`, `templates/wp13/`). No coding is required.

### Step-by-Step Exchange Cycle
1. **Authoring (Founder):** Edit the `.xlsx` workbook (starting at Row 3; Row 1 = column name, Row 2 = required/FK hints). Set `approval_status` to `Draft`, `In Review`, or `Approved`.
2. **Submission:** Commit or upload the updated `.xlsx` (or exported `.csv` files) into `/data/founder-packages/wpXX/`.
3. **Automated Import Validator (`pnpm import:wp`):**
   * **Schema Check:** Verifies all `[REQUIRED]` columns are non-empty and match expected types (`TRUE/FALSE`, integers, valid enums).
   * **Referential Integrity Check:** Verifies every foreign key (e.g. `category_id` in `02_Subcategories`, `question_id` in `03_Answer_Options`, `role_id` in `02_Module_Permissions`) resolves to a valid parent ID.
   * **Logic Check:** Detects duplicate primary keys, duplicate `dedup_key` conflicts, or circular branching/stage dependencies.
   * **Environment Routing:**
     * `Draft` & `In Review` rows → loaded into **Staging / Admin Preview** only (never visible to live homeowners).
     * `Approved` rows → promoted to **Production Reference Tables** with an increment in `version`.

---

## 3. Proposed Repository & Governance Structure

To support parallel workstreams and maintain full auditability (Section 5 of `CP-DEV-004`), the shared repository will follow this layout:

```text
constructionplatform/
├── apps/
│   ├── web/                  # Next.js App Router + PWA + 2D Planner UI
│   └── worker/               # BullMQ async jobs (PDFs, alerts, virus scan, AI drafts)
├── packages/
│   ├── domain/               # Rules engine, DAG scheduler, finance ledger, RBAC
│   └── db/                   # Drizzle ORM schema, migrations, seed/import scripts
├── data/
│   └── founder-packages/     # Versioned WP01–WP15 spreadsheets, CSVs & Markdown
│       ├── wp01/
│       ├── wp02/
│       └── wp13/
└── docs/
    ├── adr/                  # Architecture Decision Records (ADR-001, ADR-002...)
    ├── erd/                  # Database diagrams
    └── registers/            # Controlled Governance Registers (CSV / Markdown)
        ├── 01_functional_requirements.csv
        ├── 02_technical_requirements.csv
        ├── 03_founder_work_packages.csv
        ├── 04_outstanding_decisions.csv
        ├── 05_development_backlog.csv
        ├── 06_risk_register.csv
        ├── 07_change_control.csv
        └── 08_acceptance_testing.csv
```

### Controlled Registers Mapping
All 9 governance items from `CP-DEV-004` Section 5 live under `docs/adr/` and `docs/registers/`, cross-referencing `CP-SPEC-001` requirement IDs (`7.1–7.202`) and `WP01–WP15` package IDs so both product and engineering workstreams share a single source of truth.
