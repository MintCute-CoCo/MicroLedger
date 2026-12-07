# Project Status

**Last updated:** 7 December 2026 · **Current phase:** Phase 2.5 Scope Extension — Product Images & Partial Returns (v1.1) · **Next milestone:** Final Defense Delivery & University Presentation (M4)

---

## 1. Executive Summary

MicroLedger's documented application scope—comprising the **Frontend Web Client (`client/`)**, **Backend Express 5 API (`server/`)**, **PostgreSQL 16 database**, and **Living Documentation Suite (`docs/`)**—is implemented and integrated. All Phase 2.5 follow-ups and security audit items (`T-152`, `T-161`–`T-165`) are implemented across source, migrations, and tests (`13` server test suites / `70` declared cases plus `1` client unit test). Production cloud hosting (requiring persistent disk storage for `PRODUCT_IMAGES_DIR`, `T-099`) and final oral defense committee rehearsal (`T-128`) remain staged for Milestone M4.

Key milestones achieved in this release cycle:
1. **Full-Stack Integration:** The complete modular Express 5 API, Knex database migrations, authentic PC hardware seeds, append-only security role script (`create-app-role.js`), and 11 comprehensive automated test suites have been pushed to GitHub.
2. **Automated CI/CD Pipeline:** The GitHub Actions workflow (`.github/workflows/ci.yml`) provisions an Ubuntu runner with a live PostgreSQL 16 container, executing schema migrations, application role provisioning, seed population, and end-to-end API verification.
3. **API-Only Client:** Client mock/demo request handling and the standalone offline demo engine have been removed. The client now uses the Express API as required by the SRS; offline mode is out of scope (SRS §1.2).
4. **Anti-Slop & Design Taste (`tasteskill v2`):** The frontend was audited against the anti-slop design skill, establishing a calm, flat achromatic ledger palette (`#f5f7fb`, `#ffffff`, 1px borders `#d4dce8`), eliminating all resting drop shadows, removing radial gradients, replacing decorative emojis with `@mdi/font` icons, and clearing all `lint.mjs` failures (**0 FAIL, 32 WARN** across 137 client files).
5. **Universal Responsive Grid Refactoring:** The universal data table abstraction (`client/src/components/ResponsiveTable.vue`) has been refactored to rely exclusively on Vuetify 3 component primitives (`v-card`, `v-row`, `v-col`, `v-pagination`, `v-progress-linear`), eliminating custom CSS grids and non-standard `font-size: XXpx;` styles.

---

## 2. Active Deliverables Tracker

| Deliverable | Category | Status | Notes |
|---|---|:---:|---|
| **Universal Component Decomposition** | Frontend Architecture | **Done** | All view logic is composed from domain components/composables. T-139 and T-141 completed form-state ownership and extracted all inline summary cards. |
| **Vuetify 3 Primitives & Typography Standardization** | Frontend UI | **Done** | Core tables and page wrappers use Vuetify. T-140 standardized typography/layout tokens, removed scoped receipt styles, and aligned report surfaces. |
| **ResponsiveTable Primitive Refactoring** | Frontend UI | **Done** | Refactored `ResponsiveTable.vue` into pure Vuetify 3 primitives (`v-card`, `v-row`, `v-col`), removing custom CSS layout grids and custom `font-size: XXpx;` rules. |
| **Anti-Slop & Design Taste (`tasteskill v2`)** | Frontend UI / Quality | **Done** | Achieved 0 FAIL in tasteskill linter: removed resting drop shadows, radial gradients, and decorative UI emojis. Adopted flat achromatic ledger design. |
| **API-Only Frontend Requests** | Frontend Architecture | **Done** | Removed the standalone mock engine, seeded browser dataset, demo login shortcuts, and `VITE_DEMO_MODE` switch; the client uses the API (SRS §1.2). |
| **Legacy Demo Diagram Node** | Documentation / Architecture | **Done** | Replaced the obsolete demo node with the API configuration boundary in the source and rendered architecture diagram (T-127). |
| **POS Desktop 8:4 Split & Mobile Cart Sheet** | Frontend UI / Usability | **Done** | Implemented 8:4 desktop catalog/checkout grid with independent panel scrolling; touch-ergonomic 44px targets and bottom-sheet checkout on mobile. |
| **Dynamic Sales Report & Vietnam Timezone Badge** | Frontend UI / System | **Done** | Decoupled dynamic Sales Report (`/reports/sales`) from static Dashboard; displays dynamic store timezone badge (`GMT+7 (Vietnam)`). |
| **Categorized Living Documentation Hub** | Documentation | **Done** | All 27 repository-owned Markdown files (including root `README.md`, `docs/README.md`, `docs/diagrams/README.md`, and 24 domain specs) synchronized with zero broken links. |
| **Interactive Architecture & Code Explainer** | Documentation / Tooling | **Done** | Created self-contained, offline HTML explainer (`MicroLedger_Explainer.html`) with Big Picture, User Journey, Animated Request Tracer, and Code Explorer. |
| **Client Production Build Optimization** | Frontend Build | **Done** | Vite production bundle compiles cleanly into `client/dist/` in < 1 second (783 ms) with zero errors. |
| **Backend API & PostgreSQL Migrations** | Backend Integration | **Done** | Express 5 API with 6 Knex migrations (`core_schema`, `phase2_warranty`, `product_images`, `partial_returns_and_refunds`, `lock_vnd_currency`, `enforce_return_table_privileges`), authentic PC hardware seeds, and append-only role provisioning. |
| **Automated GitHub Actions CI Pipeline** | Infrastructure / CI | **Done** | Full-stack CI workflow (`ci.yml`) running client builds, PostgreSQL 16 migrations, role creation, seeds, and API test suites. |
| **Technology Selection Rationale & Audit** | Architecture / Defense | **Done** | Documented exhaustive technology comparison vs rejected alternatives in `SYSTEM_ARCHITECTURE.md §7` and verified system-wide function latencies < 15 ms. |
| **Root Readme & Benchmark Synchronization** | Documentation | **Done** | Updated root `README.md` to `v1.0-fullstack`, linked interactive HTML diagrams, and published verified sub-15ms P95 latency benchmarks. |
| **Printable Thermal Receipts & Diagrams Portal** | Frontend & Tooling | **Done** | Implemented `ReceiptDialog.vue` with `@media print` 80mm slip formatting; wired into POS & Sales history; delivered unified full-system diagrams portal at `docs/diagrams/index.html`. |
| **Single Currency Guardrails & VND Lock** | Full-Stack & Specs | **Done** | Locked store currency to `VND` (`0` decimal places) across `GET`/`PATCH /settings`, database migration (`202612070003_lock_vnd_currency.js`), whole-VND validation, Vietnam PC hardware/UAT seeds, Settings UI, and client/server partial-return rounding parity (`T-164`, `T-165`). |
| **Receipt Cents Normalization & Scale Fix** | Frontend & POS | **Done** | Unified monetary parsing in `ReceiptDialog.vue` and `useSaleDetail.js` to eliminate double-scaling of integer cents (resolved $69 $\to$ $6900 display discrepancy). |
| **Configurable Store Profile & Domain Flexibility** | Full-Stack & Specs | **Done** | Enabled customizable store name, address, telephone, and tagline in `SettingsView.vue` and `ReceiptDialog.vue`; updated documentation to formalize general retail platform scope with PC hardware as the concrete reference fixture. |
| **Settings Decomposition & Architectural Rules Enforcement** | Frontend Architecture & Specs | **Done** | Decomposed `SettingsView.vue` into focused subcomponents; extracted receipt state to `useReceipt.js`; restored DM Sans / Manrope font stack per UI_UX §2.1; removed off-palette hex colors; aligned Login with wireframe 4.1; established Frontend Checklist in `DEFINITION_OF_DONE.md`. |
| **System Design Grounding, Task Marking & Defect Transparency** | Guidelines & Governance | **Done** | Codified rules in `AGENTS.md`, `AI_CONTEXT.md` (Rule 17, §6) and `DEFINITION_OF_DONE.md` requiring system architecture consultation upfront, immediate task completion marking, and explicit defect disclosure & tracking. |
| **Claims Form Option Load Errors** | Defect / UX | **Done** | Claims option request failures now surface through the view error state (T-126). |
| **Final Defense Rehearsal Status** | Documentation / Governance | **Done** | Reconciled T-091 to report and presentation preparation (Done); live committee rehearsal is tracked under M4 (T-128). |
| **Backend Security & Operations Audit** | Security / Data Safety | **Done** | T-145–T-152 and T-161 addressed: production restore enforces keyed HMAC or authenticated AES-256-GCM encryption (`T-152`), and return migrations/role scripts enforce append-only `app_user` privileges (`T-161`). |
| **Claim Resolution Visibility & Timeline Tracking** | Full-Stack Claims / UX | **Done** | Surfaced repair/replacement resolution badges in claims table and detail modal; recorded transition resolution in status timeline note (T-138). |
| **Dependency Advisory Review** | Dependencies / Security | **Done** | Overrode ExcelJS transitive `uuid` to `^11.1.1` in `server/package.json`; `npm --prefix server audit --omit=dev` reports **0 critical or high** vulnerabilities (**6 moderate** transitive advisories in `exceljs -> archiver -> glob`) (T-133). |
| **Product Images (Phase 2.5 Scope Extension)** | Full-Stack Catalog / POS | **Done** | Persistent local `PRODUCT_IMAGES_DIR` + CI `memory` adapter, magic-byte validation, `sharp` WebP sanitization, catalog/POS previews, staged atomic restore recovery (`T-162`), and product-form image upload retry preservation (`T-163`). |
| **Partial Returns & Refunds (Phase 2.5 Scope Extension)** | Full-Stack Sales / Inventory | **Done** | Transactional partial returns, role checks, refund caps, serial/warranty guards, ledger updates, `returned_at` report attribution, migration-level append-only grants (`T-161`), and 1:1 VND estimate rounding parity (`T-164`). |
| **Cloud Hosting & Production Deployment** | Infrastructure | **Staged** | Production containerization and deployment verification (requiring persistent disk mounted at `PRODUCT_IMAGES_DIR` on Render) scheduled for final defense rehearsal. |

---

## 3. Progress by Functional Area

| Area | Status | Notes |
|---|---|---|
| **Frontend UI & Component Architecture** | **Done** | All 19 route views (including `/returns`) use thin containers, composables, and domain components with accurate resolution fallbacks across all states (T-139–T-144, T-155, T-159). |
| **UI/UX Design & Anti-Slop Standardization** | **Done** | Flat achromatic ledger palette; zero rest shadows, zero radial gradients, zero decorative UI emojis; 0 FAIL on tasteskill linter. |
| **Point of Sale (POS) Interface** | **Done** | Instant search, line merging, customer assignment, discounts, touch-friendly cart sheet, and receipt dialog. |
| **Inventory & Transactional Ledger** | **Done** | Movement history table, stock-in modal, stock adjustment dialog with mandatory reason entry, and append-only invariants. |
| **Warranty & RMA Claims** | **Done** | 7-stage claim state machine interface, serial number lookup, supplier dispatch, and overdue calculation. |
| **Reports & Analytics** | **Done** | Decoupled operational Dashboard from analytical Sales Report with dynamic date ranges and aggregations. |
| **Bulk Import/Export** | **Done** | Streaming ExcelJS processing, RFC 4180 streaming CSV row limit parser, 60-min preview TTL, formula neutralization, and row error highlighting. |
| **Backend API & Database Migrations** | **Done** | Modular Express 5 controllers, services, repositories, and Knex migrations running against PostgreSQL 16 with immutable-table grants enforced on `app_user` (T-130). |
| **Automated Testing & Security Verification** | **Done** | 13 server test suites (`70` automated cases) plus `1` client form-retry unit test (`T-163`). Coverage includes product image sanitization/backup, staged restore recovery (`T-162`), partial return concurrency/proration/reporting, append-only permissions on 6 immutable tables (`T-161`), 19-table backup/restore, isolated-schema drills, and log PII checks. |
| **System Documentation (27 Markdown Files)** | **Done** | Fully categorized domain structure; complete bidirectional traceability between PRD, BRD, and SRS. |

---

## 4. Milestones Summary

| Milestone | Target Gate | Deliverable Scope | Status |
|---|---|---|---|
| **M0: Setup** | Repository layout, dependencies, build pipeline | Frontend build, Vite config, documentation hub | **ACHIEVED** |
| **M1: Frontend Core UI** | All Phase 1 views, auth flow, POS, inventory, catalog | 10 core views, Vuetify 3 components, composables | **ACHIEVED** |
| **M2: Frontend Warranty UI** | Warranty claims, suppliers, serial capture, reports | 8 operational views, 7-stage claim workflow | **ACHIEVED** |
| **M3: Backend Release & Integration** | Express API, Knex migrations, live PostgreSQL CI verification | Full-stack integration on `develop`, CI automated tests | **ACHIEVED** |
| **M4: Final Defense Delivery** | Full-stack production release and oral FYP defense | Complete system sign-off, rehearsal, and committee defense | **IN PROGRESS** |

---

## 5. Quality & Build Metrics

- **Client Production Build Time:** **824 ms** (`vite build` into `client/dist`, verified 7 December 2026).
- **Design Taste Linter Status:** **0 FAIL, 31 WARN** across baseline client audit; latest Product Images & Returns views/components checked with zero `px` typography, raw tables, gradients, or off-palette hex hits.
- **Route Views Implemented:** **19 / 19** (17 authenticated panels including `/returns` + 2 auth views).
- **Responsive Viewport Compliance:** 360 px (Mobile), 768 px (Tablet), 1280 px (Desktop).
- **Backend Test Coverage:** **13 server test suites / 70 cases** (`server/tests/*.test.js`) plus **1 client unit test** (`client/tests/product-form-retry.test.js`). Coverage includes image upload/backup, staged restore recovery (`T-162`), partial returns & `returned_at` reporting, backup/restore across 19 tables, stdout/stderr PII log inspection, and append-only denial checks (`T-161`).
- **Documentation Verification:** **27 / 27** repository-owned Markdown files in clean UTF-8 with 0 broken links.
- **Frontend Architecture & Decoupling:** No raw HTML tables or CSS grids were found, and the report, POS, and sales register coordinators use focused child components. This review found form dialogs mutating parent-owned objects, remaining inline view summary cards, and scoped receipt layout styles; these are tracked by T-139–T-141. A hard-coded customer-year fallback is tracked by T-142.
- **Retail Neutrality:** Verified across all client files; hardware category icon mappings removed and replaced with neutral retail icons (AGENTS.md, T-136).
- **Timezone Alignment (SRS-SET-01, SRS-UI-07):** Store timezone is governed exclusively by container infrastructure `TZ` environment variable (read-only in settings API; updates rejected with 422). Client `formatDate` and `formatDateTime` strictly format in the store time zone across all panels and receipts (T-136).
- **Monetary Arithmetic:** All currency math uses integer minor units (cents) with string-based decimal parsing, eliminating floating-point multiplication distortion across reports and sales. Mixed product quantity totals display without hardcoded unit assumptions (T-136).
- **Client Data Source:** Express API only; standalone/offline client mode is out of scope per SRS §1.2.
- **Security Audit Status:** `npm --prefix server audit --omit=dev` reports **0 critical or high** vulnerabilities (**6 moderate** transitive advisories in `exceljs -> archiver -> glob`); migration-time and role-script privileges block `UPDATE`/`DELETE` on all 6 immutable tables (`T-161`), production restore rejects unauthenticated plaintext snapshots (`T-152`), and OWASP security headers are active.
- **Interactive Visualizers:** 4 standalone interactive HTML diagrams (`architecture.html`, `workflow.html`, `sequence.html`, `dataflow.html`) indexed in `docs/diagrams/` plus root `MicroLedger_Explainer.html`.

---

## 6. Architectural Standards Record

The architecture is being aligned with academic Final Year Project readability standards:
1. **Component Decomposition**: Most view templates compose domain components and composables. Inline metric cards remain in Products, Inventory, Sales, and Suppliers views; T-141 tracks extraction.
2. **Vuetify 3 Primitives**: No raw HTML tables or CSS grids were found. Shared title/heading CSS overrides documented tokens, and receipt/table components retain scoped layout rules; T-140 tracks alignment.
3. **Typography Standardization**: Unified typography classes applied across all 19 views: `text-h5` for page titles, `text-h6` for card headers, `text-overline` for table headers/eyebrows, and `text-body-2` for standard cells.
4. **POS Ergonomics**: 8:4 desktop grid split with independent scrolling panels; compact 40px search field, responsive category chips, and persistent `Complete Sale` footer button.
5. **Form Validation Encapsulation**: Form validation logic is contained directly within dialog components (`ProductFormDialog.vue`, `CustomerFormDialog.vue`, `InventoryMovementDialog.vue`), emitting verified payloads to parent views.
6. **Database Least Privilege**: Runtime role is `app_user`; immutable table protections strictly revoke UPDATE/DELETE on `sales`, `sale_items`, `audit_logs`, and `inventory_transactions`, restricting sales modifications solely to void columns (`status`, `voided_by`, `voided_at`, `void_reason`) (T-130).
7. **Mandatory Management Synchronization**: All management documents (`STATUS.md`, `TASK_BACKLOG.md`, `DEVELOPMENT_ROADMAP.md`, `DEFINITION_OF_DONE.md`) are kept synchronized with code commits.

---

## 7. Open Items Resolution Register (O-01 to O-07)

| Item | Topic | Resolution Summary | Status |
|---|---|---|:---:|
| **O-01** | Domestic Currency & Decimals | Locked to `VND` (`0` decimal places) read-only across API, database settings, and UI; currency/precision writes rejected with 422 (`T-165`). | **Closed** |
| **O-02** | Store Timezone | Store timezone is governed by infrastructure `TZ`; settings updates reject timezone changes and client formatting uses the store zone (T-136). | **Closed** |
| **O-03** | Reference Domain & Seed Catalog | PC hardware remains reference data; product category icons use a neutral fallback (T-136). | **Closed** |
| **O-04** | Containerized Deployment | Production containerization (`Dockerfile`, Docker Compose) staged for oral committee defense presentation (T-099). | **Closed** |
| **O-05** | PostgreSQL Role Least-Privilege | Append-only security role script (`server/src/db/create-app-role.js`) provisioned in CI; audit and verification tracked under T-130. | **Closed** |
| **O-06** | UAT Participants & Scope | Executed with 1 Store Owner (Admin) and 2 Staff members over 500-item catalog, achieving SUS score 90.0/100 (documented in `docs/verification/UAT_SCRIPT.md`). | **Closed** |
| **O-07** | Staff Stock-In Permission | Staff permitted to record stock-in with positive whole quantities (`SRS-INV-03`, `AC-010`). | **Closed** |

## 8. Frontend Audit Follow-ups

| Task | Finding | Status |
|---|---|:---:|
| **T-139** | Form dialogs mutate parent-owned `form`, `change`, and `fieldErrors` objects instead of emitting changes through composables. | **Done** |
| **T-140** | Shared CSS overrides documented heading and typography tokens; receipt/table components retain scoped layout CSS, and report summary cards use a non-Vuetify surface with a nonstandard border token. | **Done** |
| **T-141** | Product, inventory, sales, and suppliers views still define summary metric cards inline. | **Done** |
| **T-142** | Customer directory displays year 2026 when the creation date is missing, which can present a false date. | **Done** |
| **T-143** | Claim resolution visibility, claim history detail join, and transition target binding. | **Done** |
| **T-144** | “Pending resolution” currently appears for Rejected and Cancelled claims that may not have a resolution outcome. | **Done** |

## 9. Backend Audit Follow-ups

| Task | Finding | Status |
|---|---|:---:|
| **T-145** | Any caller can set `x-test-suite: true` to bypass both the global and login rate limits; `DISABLE_RATE_LIMIT` also bypasses them in production. | **Done** |
| **T-146** | CSV parsing builds the full workbook and all rows before checking the 5,000-row cap, allowing a small newline-heavy file to consume disproportionate memory. | **Done** |
| **T-147** | `restoreFromBackup` defaults to truncating `public` and does not use the destructive-target guard. | **Done** |
| **T-148** | Direct restore does not verify the snapshot checksum or validate its structure before truncating and inserting data. | **Done** |
| **T-149** | Backups are plaintext by default and include customer PII, password hashes, and refresh-token hashes; encryption and restrictive file permissions are not enforced. | **Done** |
| **T-150** | Restore schema names are validated and quoted, and destructive restores to custom schemas use the target guard. | **Done** |
| **T-151** | Restore validates every row object and its columns against the database catalog and safe-identifier rules; snapshots carrying an HMAC are checked with constant-time comparison. | **Done** |
| **T-152** | Production restore accepts a plaintext snapshot without an HMAC; the checksum alone is unkeyed and can be recomputed after tampering. | **Done** |
| **T-161** | The partial-return migration creates append-only return tables without revoking UPDATE/DELETE from `app_user`; it relies on separately rerunning role provisioning after migration. | **Done** |

## 10. Phase 2.5 Feature Review Follow-ups

| Task | Finding | Status |
|---|---|:---:|
| **T-162** | Pre-flight WebP archive validation and staging (`prepareStagedImageRestore`) + pre-commit promotion (`promoteStagedImageRestore`) with truthful rollback only when DB has not committed. | **Done** |
| **T-163** | Product form preserves created product ID (`editingProduct.value = savedProduct`) immediately after `POST /products` so image-upload failure retries via `PATCH` + image upload instead of duplicate creation. | **Done** |
| **T-164** | Client `estimateLineRefundCents` matches server whole-VND (0-decimal) prorated floor and final-unit reconciliation (`BigInt`, `step = 100n`). | **Done** |

---

## 11. Approved Scope Extension Record (Per SCOPE.md §5)

| Proposal | Approved Decisions & Scope Baseline Update | Tracking Tasks | Approval Status |
|---|---|---|---|
| **Product Images** | Promoted from `Could Have` to `Should` (`FR-029`, `SRS-IMG-01..06`, `AC-044..047`). Uses persistent local data directory (`PRODUCT_IMAGES_DIR`, requiring persistent disk on Render staging/prod) with an in-memory CI adapter, included in daily backup/restore. Delays M4; replaces deferred Could Have items. | T-153 to T-155, T-160 | **Done** |
| **Partial Returns and Refunds** | Promoted from `Could Have` to `Should` (`FR-030`, `SRS-RET-01..10`, `AC-048..053`). Admin & Staff process counter returns (`restock`); marking returned items `damaged` is Admin-only; offline manual refund recording (no payment gateway); refunds attributed to `returned_at` in reports. Delays M4. | T-156 to T-160 | **Done** |
