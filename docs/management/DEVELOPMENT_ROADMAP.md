# Development Roadmap

> Weeks are **relative** (week 1 = project start). Fix real dates once the FYP calendar is known. Sprints are 2 weeks. Plan includes one buffer week.

## 1. Phases

| Phase | Weeks | Goal |
|---|---|---|
| 0 — Setup | 1 | Repo, CI, database, migrations, auth skeleton |
| 1 — Core (Must) | 2–11 | All Must Have features working and tested |
| 2 — Warranty (Should) | 12–15 | Low stock, suppliers, warranty, claims, serials, filtering |
| 3 — UAT and delivery | 16–18 | UAT, defect fixing, hardening, final documents and demo |

## 2. Sprint plan

| Sprint | Weeks | Scope | Backlog epics |
|---|---|---|---|
| Setup | 1 | Git repo, folders, linting, CI, local and staging database, first migrations, seed script, health endpoint | E0 |
| S1 | 2–3 | Login, token refresh, lockout, role middleware, user management, settings | E1 |
| S2 | 4–5 | Categories, products (search, CRUD), inventory ledger, stock-in, adjustment | E2, E3 |
| S3 | 6–7 | Customers, POS API and screen, sale transaction, idempotency, sales history, void | E4, E5 |
| S4 | 8–9 | Import (template, parse, preview, commit), export | E6 |
| S5 | 10–11 | Dashboard, reports, audit log screen, hardening, concurrency and rollback tests, backup restore drill | E7, E8 |
| S6 | 12–13 | Low-stock alert, suppliers, warranty records, claims create and transitions | E9, E10 (part) |
| S7 | 14–15 | Return tracking and overdue, serial numbers, advanced filtering, warranty report | E10, E11 |
| S8 (Polish) | 16 | Frontend decomposition, API-only data flow, anti-slop audit, Vuetify table refactoring | E13 |
| S9 (Integration) | 17 | Backend Express integration, CI PostgreSQL workflow, load benchmarks | E14, E15 |
| S10 (Extension) | 18 | Product images (persistent data dir + CI memory store) and partial returns/refunds | E16 |
| UAT | 17 | UAT with at least 1 Admin and 2 Staff over 500-item catalog, SUS evaluation | E12 |
| Final | 18 | Final fixes, living documentation sync, committee demo rehearsal | E12 |

## 3. Milestones and exit gates

| Milestone | Week | Gate | Status |
|---|---|---|:---:|
| **M0 Setup done** | 1 | CI runs; app starts; migrations apply to an empty database | **ACHIEVED** |
| **M1 Phase 1 complete** | 11 | AC-001 to AC-033 pass; concurrent-sale and rollback tests pass; backup restore tested | **ACHIEVED** |
| **M2 Phase 2 complete** | 15 | AC-034 to AC-043 pass; claim tracked from creation to collection | **ACHIEVED** |
| **M3 Backend Release & UAT** | 17 | 100% Must and at least 90% Should cases pass; no open critical/high defects; SUS 68 or higher; full-stack CI passing on PostgreSQL 16 | **ACHIEVED** |
| **M4 Final delivery** | 18 | Documents, code, deployed system and demo ready; committee defense rehearsal | **IN PROGRESS** |

## 4. Recent Completed Work

- Standalone demo engine removal completed; browser data access now follows the API-only boundary (SRS §1.2; T-125).
- Claims form reference-data failures now surface to users instead of being silently ignored (T-126).
- Updated the architecture diagram to show API configuration instead of the removed demo engine (T-127).
- Reconciled T-091 (report & presentation preparation) with the active M4 oral defense milestone (T-128).
- Codified system design consultation, task completion marking, and defect disclosure tracking rules (T-124).
- Completed frontend rule alignment: report calculations and view state now live in composables, product icons remain retail-neutral, and date formatting follows the store timezone (T-136).
- Completed POS checkout and sales register component decomposition into focused sub-components (T-137).
- Addressed all backend findings: guarded destructive scripts (`clean.js`, `reset.js`; T-129); enforced immutable grants on runtime role for `sales`, `sale_items`, `audit_logs`, `inventory_transactions` (T-130); verified 16-table backup, true restore drill, and 7-day retention (T-065, T-131); added OWASP security headers and fail-closed env validation (T-132); resolved uuid vulnerability advisory (T-133); corrected documentation claims in README, UAT script, and final report (T-134).
- Closed all remaining security, migration, restore, and form-recovery follow-ups (`T-145–T-152`, `T-161–T-163`): enforced HMAC/AES-GCM production restore authentication (`T-152`), migration-time append-only grants and default-privilege safety on return tables (`T-161`), pre-flight staged product-image restore with truthful rollback (`T-162`), and product-create/image-upload retry preservation (`T-163`).
- Completed backend reliability, cleanup & workload hardening (`T-166`–`T-173`) and POS payment/header alignment (`T-174`): bounded graceful HTTP + Knex pool shutdown (`shutdown.js`), Zod validation of `DB_POOL_MAX` (`1..50`, default `10`) in `env.js`, evidence-backed `inv_tx_created_at_idx` index (`1.136 ms` → `0.046 ms` via `EXPLAIN ANALYZE`), streaming CSV/XLSX dataset exports (`stream-writer.js`) with disconnect/error listener cleanup (`T-170`), shared `validateBody` middleware (`T-171`), centralized `getStoreTimeZone` (`T-172`), `imports/file-parser.js` split (`T-173`), POS `Other` payment mapping, and Vuetify heading layout utilities.
- Seed workflow safety remains open (`T-178`) pending live isolated PostgreSQL verification: `npm run seed` is scoped to `001_initial_admin.js`; `003_pc_hardware_catalog.js` is non-destructive by default (preserving existing users, historical actor attribution, products, stock, and sales), requires env-based passwords (`INITIAL_ADMIN_*`, `PC_DEMO_ADMIN_PASSWORD`, `PC_DEMO_STAFF_PASSWORD`), uses `BigInt` minor-unit math, and confines destructive cleanup to `PC_SEED_WIPE=YES` + `PC_SEED_WIPE_TARGET=<db_name>` + `assertDestructiveOperationAllowed`. `002_uat_catalog.js` uses realistic PC hardware names and requires `UAT_SEED_CONFIRM=YES` + `assertDestructiveOperationAllowed`. Focused unit tests (`8 / 8` in `server/tests/seed-workflow.test.js`) pass.
- Completed warranty lifecycle integrity (`T-175`, `T-176`): enforced shared `sales` → `warranties` → `products` (ascending) lock order across claim creation, partial returns, and sale voiding (`T-175`) while preserving manual warranties, and blocked `tracks_serial` changes (`false -> true` and `true -> false`) in product updates and imports once `sale_items` history exists (`409 PRODUCT_HAS_SALE_HISTORY`, `T-176`). All `17` server suites (`82` tests) passed against isolated `microledger_test_isolated`; the two client suites (`3` tests) passed.

## 5. Dependencies (Resolved)

- Real sample Excel files and PC hardware catalog (O-03) verified in S4 with import/export templates.
- Container architecture, PostgreSQL 16 integration, and immutable DB grants (`app_user`) established (`T-130`, `T-161`); live cloud hosting & HTTPS verification remain staged for M4 committee presentation (`O-04`, `T-099`).
- Daily backup, seven-day retention, and complete 19-table + product-image restore verified with sequence resets and pre-commit staging (`T-065`, `T-131`, `T-162`).
- Locked domestic currency (`VND`, `0` decimals, read-only) and time zone (`Asia/Ho_Chi_Minh` via container `TZ`) (`O-01`, `O-02`, `T-165`) aligned for receipts and reports.
- Historical Phase 1–2 UAT participants (1 Admin, 2 Staff) (`O-06`) recorded with SUS 90/100 score (`13 Oct 2026`); Phase 2.5 covered by automated tests.
## 6. Risk buffer rules

- If Phase 1 slips past week 11, drop Should items first (never Must). Phase 2 items are cut from the end: filtering, serials, then advanced reports.
- Could Have items start only after the UAT gate is passed.
- Any scope change follows the rule in `../foundation/SCOPE.md`.
- **Approved Scope Extension (7 Dec 2026):** User approved promoting **Product Images** (`FR-029`, `SRS-IMG-01..06`) and **Partial Returns & Refunds** (`FR-030`, `SRS-RET-01..10`) to **Phase 2.5 (`Should`, Epic E16)**. Persistent local `PRODUCT_IMAGES_DIR` (with CI `memory` adapter and Render persistent storage), Admin-only `damaged` return disposition, and `returned_at` refund attribution in reports are locked. M4 Final Delivery (`T-099`, `T-177`; `T-128` status reconciliation Done) is scheduled after E16 completion.

## 7. Working rhythm

- Start each sprint by choosing backlog tasks (`TASK_BACKLOG.md`); end it with a demo and a `STATUS.md` update.
- Each task follows `DEFINITION_OF_DONE.md`.
- Run the full test suite before merging to the main branch.
- **Mandatory Management Synchronization:** Update all records in `docs/management/` immediately whenever code changes are committed. Management documentation must never lag behind the codebase.
