# Definition of Done (DoD)

> Quality gates, architectural standards, and verification criteria for MicroLedger deliverables.  
> This document governs release readiness for the **Frontend Application Release** and sets the acceptance standards for the subsequent backend integration phase.

---

## 1. Frontend Application Release Gate (Current Deliverable)

The **Frontend Single-Page Application (`client/`)** is considered **Done** and ready for GitHub presentation when every criterion below is verified:

## Frontend Checklist (reusable criteria for each UI task)

The unchecked boxes below are a per-task evidence template. They are not project backlog tasks; check them in the task record when that task is completed. Release-level completion is recorded in Sections 1.1–3 and the management tracker.
- [ ] Docs & System Design read: AGENTS.md, AI_CONTEXT.md, UI_UX_WIREFRAMES.md, SYSTEM_ARCHITECTURE.md, and the SRS/AC IDs for this task (list the IDs). Grounded in the system architecture to prevent disconnected code.
- [ ] grep output attached, zero violations (or each hit justified with a doc section) for:
      - font-size with px
      - <table, <tr, <td
      - <style scoped containing layout rules
      - box-shadow on resting elements
      - emoji or decorative symbols in text
      - gradients
      - hex colors outside the documented palette tokens
      - .vue files missing <script setup>
- [ ] Strict Domain Decoupling: Views are thin assembly containers; every distinct function (card, table, form dialog, slip) is separated into its own component in a domain folder (client/src/components/<domain>/); calculation, formatting and state live in composables.
- [ ] Money is never calculated with JS floats; the client never computes or sends prices; Staff never see cost data (AI_CONTEXT rules 6, 8, 10).
- [ ] Every function has a block comment; no one-liners or chained array methods; one statement per line (AI_CONTEXT §10-11).
- [ ] Typography uses only text-h5, text-h6, text-overline, text-body-2, text-caption; fonts per UI_UX §2.1 (DM Sans, Manrope).
- [ ] Touch targets are at least 44px; layout works at 360px width.
- [ ] Defect transparency & tracking: Any bugs, defects, visual glitches, or substandard patterns discovered during the work are explicitly stated in the response and recorded in TASK_BACKLOG.md / STATUS.md.
- [ ] Task completion marked: STATUS.md, TASK_BACKLOG.md, DEVELOPMENT_ROADMAP.md and DEFINITION_OF_DONE.md are updated, with completed items explicitly marked Done (AGENTS.md rules 13, 14, 15).
- [ ] No suppression comments without a cited doc section.

### 1.1 UI/UX & Component Architecture
- [x] **Strict Vuetify 3 Primitives**: All 19 route views (17 authenticated panels + 2 auth flows) use native Vuetify 3 components (`v-container`, `v-row`, `v-col`, `v-card`, `v-data-table` / `ResponsiveTable`, `v-btn`, `v-select`, `v-chip`, `v-dialog`). Zero raw HTML tables (`<table>`) and zero scoped CSS layout hacks.
- [x] **Universal Layout Wrapper**: All 17 authenticated views are wrapped in an identical `<v-container fluid class="pa-4 pa-md-6">` container, ensuring zero vertical jumps or header shifts during route navigation.
- [x] **Typographic Standardization**: Universal typography scale applied across all panels in strict compliance with `AI_CONTEXT.md`:
  - `text-h5 font-weight-bold` for Page Titles
  - `text-h6 font-weight-bold` for Card Headers & Modals
  - `text-overline font-weight-bold` for Table Headers & Eyebrows
  - `text-body-2` for Standard Data & Body Text
  - `text-caption` for Helper Text & Input Validation
- [x] **Component Decomposition**: Complex views are modularized into self-contained presentation subcomponents (`client/src/components/<feature>/`) and dedicated business logic composables (`client/src/composables/<feature>/`).
- [x] **Form Validation Encapsulation**: Form validation logic is contained directly within dialog components (`ProductFormDialog.vue`, `CustomerFormDialog.vue`, `InventoryMovementDialog.vue`), emitting validated payloads.
- [x] **Responsive Viewports**: Verified responsive behavior across mobile (< 600 px), tablet (600–1024 px), and desktop (> 1024 px):
  - POS terminal implements an 8:4 desktop catalog/checkout grid with independent panel scrolling.
  - Mobile checkout uses an ergonomic touch-friendly bottom sheet with 44 px touch targets.
  - Tables switch smoothly to card representations on mobile viewports via `ResponsiveTable.vue`.
- [x] **Resilient State & Error Handling**: Loading, empty, and error alert banners are handled across all panels; submission buttons disable during in-flight requests. Stale POS catalog searches are aborted to prevent out-of-order race conditions.

### 1.2 Frontend Build & Code Integrity
- [x] **Zero Build Errors**: Production build (`npm run build` in `client/`) passes cleanly in recorded local/CI builds without warnings or errors.
- [x] **Anti-Slop & Design Taste (`tasteskill v2`)**: Baseline client audit recorded 0 FAIL; flat achromatic ledger aesthetic, zero fuzzy drop shadows on resting elements, zero decorative UI emojis, zero radial gradients.
- [x] **ResponsiveTable Vuetify 3 Primitives**: Universal data grid wrapper built exclusively with Vuetify 3 components (`v-card`, `v-row`, `v-col`), with zero custom CSS grids and zero `px` font sizes.
- [x] **API-Only Client Data Access**: Removed standalone mock data, request interception, demo login shortcuts, and the `VITE_DEMO_MODE` switch. Browser application data is provided by the Express API, consistent with SRS §1.2.
- [x] **Clean Dependency Footprint**: Only authorized dependencies utilized (Vue 3, Vite 8, Vuetify 3, Pinia 4, Vue Router 4, @mdi/font).
- [x] **Clean Code Standards**: No squashed minified code, no dead code, and full compliance with academic Final Year Project readability standards.

---

## 2. Living Documentation Gate

The project documentation suite is considered **Done** and ready for repository presentation when:
- [x] **Categorized Organization**: All 27 repository-owned Markdown documents (root `README.md`, `docs/README.md`, `docs/diagrams/README.md`, and 24 domain documents across 6 subdirectories) organized cleanly with a master index at `docs/README.md`.
- [x] **Traceability & Consistency**: Specifications align 100% with the as-built reality (19 route views, 16 backend domain modules, 19 relational database tables, 3 sequences, append-only security on sales/items/returns/ledger/audit, container `TZ=Asia/Ho_Chi_Minh` timezone, locked VND currency, and calibrated audit claims; T-134, T-165).
- [x] **Zero Broken Links**: All internal Markdown hyperlinks validated and verified with 0 broken links.
- [x] **Clean Encoding**: All documents verified in 100% clean UTF-8 with zero mojibake or corrupted characters.
- [x] **Mandatory Management Synchronization**: All records in `docs/management/` (`STATUS.md`, `TASK_BACKLOG.md`, `DEVELOPMENT_ROADMAP.md`, `DEFINITION_OF_DONE.md`) updated synchronously with each commit.

---

## 3. Full-Stack Backend Integration Gate (Verified)

Criteria governing backend release readiness and automated CI verification:

### 3.1 Backend Business Logic & Database Invariants
- [x] **Service Layer Authority**: All business logic and transactional boundaries live exclusively in domain services (`server/src/modules/<feature>/service.js`).
- [x] **Role Authorization**: Admin vs Staff RBAC enforced on every API route; Staff responses strictly redact `cost_price` and profit margin data.
- [x] **Stock Ledger Invariant**: Every inventory change writes an immutable transaction in `inventory_transactions` within the same database transaction.
- [x] **Conditional Atomic Deductions**: POS sales decrement inventory using conditional atomic SQL queries (`WHERE stock_qty >= $qty`); negative stock mathematically impossible (`CHECK stock_qty >= 0`).
- [x] **Append-Only Database Security**: Verify `UPDATE`/`DELETE` on `audit_logs`, `inventory_transactions`, `sale_items`, `sale_returns`, `sale_return_items`, and `sale_return_item_serials` are revoked directly inside migrations and role-provisioning/reset scripts without default mutation leakage (`T-130`, `T-161`).
- [x] **Destructive Script Safety**: Reset and clean scripts (`reset.js`, `clean.js`) refuse production targets without explicit `ALLOW_DESTRUCTIVE_DB=true`, require production password configuration, and omit plaintext credentials from console logs (T-129).
- [x] **Backup and Recovery**: Scheduled backups cover all 19 system tables plus `PRODUCT_IMAGES_DIR` when local image storage is active, enforce seven-day retention, stage/validate image assets pre-flight, and restore DB + images with truthful rollback semantics (`T-065`, `T-131`, `T-153`, `T-162`).
- [x] **Authenticated Production Restore**: Production restore rejects snapshots without a valid keyed HMAC or authenticated AES-GCM envelope (T-152).
- [x] **Refund Estimate Parity**: The amount shown before manual refund confirmation matches server calculation at the configured store currency precision (`VND`, 0 decimals) (T-164).
- [x] **Production Hardening**: Production env schema fails closed if `APP_DATABASE_URL` or `JWT_SECRET` (min 32 chars) is missing; OWASP security headers (`nosniff`, `DENY`, `HSTS`, `CSP`) active on all responses (T-132).
- [x] **Dependency Review**: Moderate uuid dependency advisory resolved via `overrides` in `server/package.json`; `npm --prefix server audit --omit=dev` verifies 0 critical/high vulnerabilities (6 moderate transitive advisories in `exceljs -> archiver -> glob`) (T-133, T-160).
- [x] **Application Log Privacy**: Intercept application stdout/stderr streams during authentication and error handling to verify customer credentials, password hashes, and tokens are completely absent from logs (T-067).
- [x] **Server-Side File Processing**: Spreadsheet imports (`.xlsx`, `.csv`) processed in-memory via streaming ExcelJS with 60-minute preview TTL; export formulas neutralized.

### 3.2 Testing, CI & Verification
- [x] **Automated Acceptance Suite**: All 53 functional acceptance criteria (`AC-001` through `AC-053`) plus reliability, POS payment cleanup, and warranty lifecycle integrity (`T-166`–`T-176`) map to `18` server test suites (`90` cases across `17` DB integration suites + `seed-workflow.test.js` `8 / 8`; `T-178` remains `Open` pending isolated PostgreSQL verification) and `3` client unit test suites (`7` cases in `client/tests/`, `7 / 7` passing with `0` Vue lifecycle warnings; `T-180` remains `Open` pending live UI/API verification).
- [x] **Automated GitHub Actions CI**: Continuous integration workflow (`.github/workflows/ci.yml`) executes client test & build, Knex migrations, application role provisioning, `npm run seed` + non-destructive `npm run seed:pc` fixture provisioning, and server test suites on Ubuntu with PostgreSQL 16.
- [x] **Performance Benchmarks (Historical Baseline)**: P95 product search latency $\le 1,000$ ms and P95 sales latency $\le 2,000$ ms verified in recorded baseline runs via `scripts/load-test.js`.
- [x] **Authentic PC Hardware Seeds**: Database populated with authentic Vietnamese PC hardware store inventory (Intel, AMD, MSI, Corsair, WD, Kingston) across 500+ records (`seed:pc` / `seed:uat`).
- [x] **Historical Phase 1–2 UAT**: Recorded Phase 1–2 UAT (13 Oct 2026) with 1 Admin and 2 Staff over the 500-item catalog (`AC-001`–`AC-043`) achieved SUS `90.0/100` (target $\ge 68.0$); Phase 2.5 features (`AC-044`–`AC-053`) are covered by automated tests.
- [ ] **Production Cloud Deployment**: Final production cloud hosting verification scheduled for oral committee presentation.
- [ ] **Final Defense Rehearsal**: Actual live committee walkthrough and final release sign-off completed (pending under M4 as `T-177`; `T-128` only reconciled the M4 status tracking).
