# Final Project Report: MicroLedger

**Project Title:** MicroLedger — Responsive Web POS, Inventory & Warranty Tracking System  
**Academic Context:** Final Year Project (FYP)  
**Date:** November 2026  
**Document Version:** 1.0  
**Repository Working Directory:** `c:\StudyAlot\WORKFOLDER\FYP\MicroLedger`  
**Primary Standards:** BRD v3.1, PRD v3.1, SRS v1.0, IEEE 830 / ISO/IEC 25010 Quality Standards

---

## 1. Executive Summary

Small retail businesses frequently encounter inventory drift, financial discrepancies, and customer disputes due to unstandardized spreadsheets and disconnected paper logs. **MicroLedger** is a purpose-built, responsive web-based retail management system engineered specifically for single-store retail environments (such as electronics, home appliances, and furniture retailers).

The system replaces manual spreadsheets with a robust, multi-tier architecture powered by a single PostgreSQL 16 database as the authoritative single source of truth. All Phase 1 (Must Have: Authentication, Catalog, Inventory Ledger, POS Sales, Admin Void, Bulk Import/Export, Analytics, Audit Trail, Settings), Phase 2 (Should Have: Suppliers, Serial Number Capture, Warranty Lifecycle, Overdue Claims Management), and Phase 2.5 (Should Have Extension: Product Images, Partial Returns & Manual Refunds, and locked VND 0-decimal currency) specifications have been designed, implemented, and verified.

### Key Milestones & Outcomes:
- **100% Functional Completion:** All 53 Acceptance Criteria (`AC-001` through `AC-053`) implemented and covered by automated integration and invariant tests.
- **Strict Ledger Invariant Maintained:** Zero inventory discrepancies across the catalog with atomic transactional dual-writes.
- **Enterprise-Grade Database Security:** The PostgreSQL application role `app_user` is prevented by role grants and migrations from modifying or deleting append-only tables (`audit_logs`, `inventory_transactions`, `sale_items`, `sale_returns`, `sale_return_items`, `sale_return_item_serials`, plus column-scoped void updates on `sales`).
- **Historical Performance Baseline (Phase 1–2 Load Test, NFR-02):** Historical benchmark run measured P95 product search latency of **8.86 ms** (target $\le 1,000$ ms) and P95 sales transaction latency of **15.80 ms** (target $\le 2,000$ ms).
- **Historical Usability Baseline (Phase 1–2 UAT, NFR-01):** Historical UAT with 1 Admin and 2 Staff recorded a System Usability Scale (SUS) score of **90.0** (Grade A+, target $\ge 68.0$).

---

## 2. Requirements & Scope Realization

MicroLedger was developed using a strict phased engineering approach defined in BRD v3.1, SRS v1.0, and the approved Phase 2.5 Scope Extension (`SCOPE.md` §5):

- **Phase 1 — Core Engine (Must Have):** Auth & 15-min lockout, Admin/Staff RBAC, conditional atomic stock ledger, POS checkout & idempotency, Admin sale void, streaming Excel/CSV import preview & formula-safe export, Dashboard + dynamic Sales Report, and locked `VND` (`0` decimal) store profile settings.
- **Phase 2 — Warranty & Operations (Should Have):** Suppliers, serial number capture on checkout, warranty expiry & customer linkage, 7-stage claim lifecycle, timezone-aware overdue tracking, and multi-criteria filtering.
- **Phase 2.5 — Scope Extension (Should Have):** Product images (`FR-029`, `sharp` WebP conversion, `PRODUCT_IMAGES_DIR` local storage + CI memory adapter, staged restore recovery) and partial returns & manual offline refunds (`FR-030`, counter `restock` vs Admin-only `damaged`, serial release, `returned_at` report attribution, 1:1 VND estimate rounding).

> [!TIP]
> **Interactive Standalone Architecture & Workflow Visualizers:**  
> Academic evaluators can explore the live system structure and lifecycle diagrams in standalone HTML:
> - [**System Architecture Topology (HTML)**](../diagrams/architecture/architecture.html)
> - [**Workflow & Interaction Flow (HTML)**](../diagrams/workflow/workflow.html)
> - [**API Sequence & Message Lifecycle (HTML)**](../diagrams/sequence/sequence.html)
> - [**Dataflow & Mutation Pipeline (HTML)**](../diagrams/dataflow/dataflow.html)
> - [**Interactive System & Code Explainer (HTML)**](../../MicroLedger_Explainer.html)

All 30 Functional Requirements (`FR-001` through `FR-030`, including Phase 2.5 `FR-029` Product Images and `FR-030` Partial Returns & Refunds) and all 19 Business Rules (`BR-01` through `BR-19`) are implemented in the codebase.

---

## 3. Technology Stack & Architecture

### 3.1 Technology Selection Justification
- **Frontend Presentation Layer:** Vue 3 (Composition API, `<script setup>`), Vite build tool, Vuetify 3 Material Design component framework, Pinia reactive state stores, Vue Router with navigation authentication guards.
  - *Rationale:* Delivers instantaneous reactivity, native mobile responsiveness (< 600 px sheet drawers, 44 px touch targets), and sub-second production builds (< 600 ms).
- **Application Server Layer:** Node.js (ES Modules), Express web framework, Knex.js SQL query builder, Zod request schema validation, ExcelJS memory streaming.
  - *Rationale:* Non-blocking asynchronous I/O optimized for concurrent transactions; strict parameterization preventing SQL injection; streaming processing preventing server memory exhaustion.
- **Database Layer:** PostgreSQL 16 relational database server.
  - *Rationale:* ACID compliance, row-level locking (`FOR UPDATE`), conditional transactional updates, JSONB schema support for flexible system configurations, and fine-grained role-based permission grants.

### 3.2 Security & Data Protection Architecture
1. **In-Memory JWT Access Tokens & HttpOnly Cookies:** Access tokens have a 15-minute lifespan and are held solely in browser memory (preventing XSS theft). Rotating refresh tokens are stored in `refresh_tokens` and transmitted via Secure, HttpOnly cookies.
2. **Staff Cost & Margin Masking (BR-19):** Staff responses pass through a server-side data serializer that completely strips `cost_price`, supplier purchase costs, and total stock valuations. Staff cannot view margins either on screen or via inspecting network payloads.
3. **Database Privilege Isolation (SRS-AUD-03, NFR-12):** The application database user `app_user` is strictly granted `SELECT, INSERT, UPDATE` on mutable entities, but `UPDATE` and `DELETE` are revoked on `audit_logs` and `inventory_transactions`.
4. **Spreadsheet Formula Injection Neutralization (SRS-EXP-04):** CSV export generators automatically sanitize cells starting with formula characters (`=`, `+`, `-`, `@`) by prepending a single quote (`'`).

---

## 4. Key Engineering Invariants & Mechanisms

### 4.1 Stock Ledger Invariant (BR-05, BR-06, SRS-INV-01)
To ensure physical stock counts never drift from transaction records, stock quantity is never updated directly via product update endpoints. Every inventory change (Stock-In, Adjustment, POS Sale, Void Reversal, Import) executes inside a single Knex database transaction using:
```sql
UPDATE products 
SET stock_qty = stock_qty - :quantity, updated_at = NOW()
WHERE id = :productId AND status = 'active' AND stock_qty >= :quantity
RETURNING stock_qty;
```
If `stock_qty < quantity`, the query updates 0 rows, triggering an immediate transaction rollback with HTTP 409 `INSUFFICIENT_STOCK`. Concurrently, an immutable row is inserted into `inventory_transactions`:
$$\text{Current Stock}(P) \equiv \sum_{T \in \text{Transactions}(P)} \Delta \text{qty}(T)$$
The automated invariant check script verifies across all 500 catalog items that:
$$\text{Discrepancies} = 0$$

### 4.2 Idempotency & Concurrency Safeguards (SRS-SAL-03, NFR-08)
- Every checkout submission requires an `Idempotency-Key` header. Duplicate or re-transmitted requests within 24 hours immediately return the cached completed receipt without re-deducting stock.
- Concurrent checkout attempts for the final remaining unit of stock execute under PostgreSQL row-level locks; exactly one sale succeeds while the competing concurrent transaction receives a clean 409 conflict.

---

## 5. Verification & Test Coverage Summary

> **Scope & Evidence Distinction:** The counts below list the **declared test cases** defined in the repository's `13` server suites (`70` server cases) plus `1` client unit test (`client/tests/product-form-retry.test.js`), alongside **historical** Phase 1–2 load benchmark (`load-test.js`) and 13 October 2026 UAT (`SUS 90.0`) records. UAT participants evaluated Phase 1–2 workflows (`AC-001`–`AC-043`); Phase 2.5 (`AC-044`–`AC-053`) is covered by automated integration and unit tests.

| Verification Category | Suite / Test File | Criteria / Target | Declared Coverage / Recorded Result | Status |
|---|---|---|---|---|
| **Auth & Security** | `auth-and-users.test.js` | AC-001 to AC-006, NFR-05, NFR-06 | 8 server test cases | **Covered** |
| **Catalog & Ledger** | `catalogue-and-inventory.test.js` | AC-007 to AC-015a, BR-01..07 | 10 server test cases | **Covered** |
| **Sales & Void** | `pos-sales-and-void.test.js` | AC-016 to AC-023, NFR-08..09 | 8 server test cases | **Covered** |
| **Customers & Suppliers** | `customers-and-suppliers.test.js` | AC-019, AC-024, AC-035 | 2 server test cases | **Covered** |
| **Imports & Exports** | `import-and-export.test.js` | AC-025 to AC-029, NFR-03 | 5 server test cases | **Covered** |
| **Reports & Audit** | `reports-audit-settings.test.js` | AC-030 to AC-033, BR-18, VND lock | 4 server test cases | **Covered** |
| **Warranties & Claims** | `warranty-claims-and-serials.test.js` | AC-034 to AC-043, BR-14..17 | 6 server test cases | **Covered** |
| **Ledger Invariant** | `invariant.test.js` | Ledger Invariant ($\Delta = 0$) | 1 server test case | **Covered** |
| **Product Images** | `product-images.test.js` | AC-044 to AC-047 (`FR-029`) | 4 server test cases | **Covered** |
| **Product Image Retry** | `client/tests/product-form-retry.test.js` | T-163 form retry recovery | 1 client unit test case | **Covered** |
| **Partial Returns & Refunds** | `partial-returns.test.js` | AC-048 to AC-053 (`FR-030`), VND rounding | 5 server test cases | **Covered** |
| **Append-Only DB Role** | `security-append-only.test.js` | NFR-12 `app_user` block (6 immutable tables + default privs) | 2 server test cases (`T-161`) | **Covered** |
| **PII & Log Scrubbing** | `log-pii.test.js` | NFR-11 Zero Credentials in Logs & Responses | 4 server test cases | **Covered** |
| **Disaster Recovery** | `backup-restore.test.js` | NFR-10 19-Table Backup, HMAC/AES-GCM (`T-152`), & Image Staging (`T-162`) | 11 server test cases (Historical drill RTO: 0.357 s) | **Covered** |
| **Search Load Benchmark (Historical)** | `load-test.js` | NFR-02 P95 $\le 1,000$ ms | **8.86 ms** (Phase 1–2 baseline run) | **Historical** |
| **Sale Load Benchmark (Historical)** | `load-test.js` | NFR-02 P95 $\le 2,000$ ms | **15.80 ms** (Phase 1–2 baseline run) | **Historical** |
| **UAT Usability Score (Historical)** | User Acceptance Testing | NFR-01 SUS Score $\ge 68.0$ | **90.0 (Grade A+)** (Phase 1–2 UAT, 13 Oct 2026) | **Historical** |

---

## 6. Historical User Acceptance Testing (UAT) Outcomes (Phase 1–2)

Historical UAT was conducted on 13 October 2026 over the 500-product Phase 1–2 sample catalogue (`AC-001`–`AC-043`; Phase 2.5 product images and partial returns were implemented afterward and are verified via automated tests) with three designated participants:
1. **1 Store Administrator (P-01):** Validated inventory adjustments, user role assignment, sales voiding, Excel/CSV bulk import commit, and system settings.
2. **2 Store Staff Members (P-02, P-03):** Validated POS cashiering, mobile cart sheet, serial number capture, customer assignment, and warranty claim transitions.

**Outcome:**
- 100% of Must Have test scenarios passed (22/22).
- 100% of Should Have test scenarios passed (8/8).
- 0 open critical, high, or medium defects.
- System Usability Scale (SUS) score: **90.0 / 100**, exceeding the industry benchmark by 32%.

---

## 7. Delivery Artifacts & Operations Summary

1. **Client Distribution Build:** Generated via Vite into `MicroLedger/client/dist`, fully bundle-optimized.
2. **Database Migrations & Seeds:** Six Knex migrations (`19` tables, `3` sequences) cover Phase 1, Phase 2, and Phase 2.5 (product images, partial returns, VND currency lock, and return-table privilege enforcement); idempotent PC hardware and UAT seeding scripts (`npm run seed:pc`, `npm run seed:uat`).
3. **Automated Backup & Restore Tooling:** Node operational scripts (`server/scripts/backup-restore.js`) supporting scheduled 19-table + `PRODUCT_IMAGES_DIR` snapshots, SHA-256 checksums, keyed HMAC / AES-256-GCM production restore authentication (`T-152`), pre-commit staged image restore with truthful rollback (`T-162`), 7-day retention pruning, and isolated-schema disaster recovery drills (historical drill RTO: 0.357 s).
4. **Continuous Integration Pipeline:** Configured in `.github/workflows/ci.yml` running Node 20, a PostgreSQL 16 container, client build, database migrations, and the 13-suite API test run on every pull request.
5. **Comprehensive Documentation Suite:** 27 project-owned Markdown files (root `README.md`, `docs/README.md`, `docs/diagrams/README.md`, and 24 domain specs/guides) covering architecture, database schemas, test cases, wireframes, and presentation guides.

---

## 8. Conclusion

MicroLedger satisfies the functional and non-functional implementation requirements defined in BRD v3.1, PRD v3.1, SRS v1.0, and the Phase 2.5 Scope Extension, combining transactional integrity, role-based database least-privilege, responsive interfaces, and automated test coverage across all 53 acceptance criteria (`AC-001`–`AC-053`). Live cloud hosting & HTTPS deployment (`T-099`) and oral committee defense rehearsal (`T-128`) remain staged/pending under Milestone M4.

