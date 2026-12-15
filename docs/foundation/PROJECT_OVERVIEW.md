# MicroLedger — Project Overview

> Responsive Web POS, Inventory & Warranty Tracking for small retail stores
> Baseline: BRD v3.1 · PRD v3.1 · SRS v1.0 · Phase 2.5 Extension (v1.1) · Last updated: December 2026

## 1. What is MicroLedger?

MicroLedger is a lightweight web application for small retail businesses that run on Excel and manual processes today. It is **one responsive app** (PC, tablet, mobile browser) that combines:

- product and category management
- inventory with a full stock-movement ledger
- simple POS sales that deduct stock automatically and safely
- printable 80mm thermal receipts with configurable store branding (store name, physical address, contact telephone)
- basic customer records
- Excel/CSV import (with preview) and export
- dashboard, reports and an audit log
- a warranty and claim tracking workflow (Phase 2)

**Retail Domain Flexibility:** MicroLedger is engineered as a general-purpose retail management system adaptable for diverse single-store retail sectors (electronics, lifestyle hardware, accessories, specialty retail). An authentic PC hardware and components catalog (Intel, MSI, Corsair, Western Digital, Kingston) is utilized as the concrete reference implementation and UAT domain fixture for academic evaluation.

It is deliberately **not** an ERP, an accounting system or a repair-shop system.

## 2. Who is it for?

| Role | Typical person | Main use |
|---|---|---|
| Admin | Store owner / manager | Configure store profile (name, address, phone), import, adjust stock, void sales, handle damaged returns, reports, users |
| Staff | Counter employee | Sell, receive stock, look up customers, handle claims, print receipts |

## 3. Feature summary by phase

| Phase | Content |
|---|---|
| **Phase 1 — Core (Must)** | Login and users, roles, products, categories, inventory and movement history, stock-in and adjustment, POS sales (payment method, optional discount), printable thermal receipts, sale void, customers, Excel/CSV import with preview, export, dashboard and reports, search, audit log, store settings (store profile; single domestic currency locked to `VND` with `0` decimals) |
| **Phase 2 — Warranty (Should)** | Low-stock alert, suppliers, per-product warranty, claims with 7 statuses, supplier/return tracking with overdue calculation, serial numbers, advanced filtering |
| **Phase 2.5 — Scope Extension (Should)** | Product images (Admin upload/replace/remove, `sharp` WebP conversion, `PRODUCT_IMAGES_DIR` local storage + CI memory adapter, backup sync) and partial returns & manual offline refunds (`R-000001`, Staff counter `restock`, Admin-only `damaged`, serial release, `returned_at` report attribution) |
| **Phase 3 / M4 — Verification & Delivery** | Historical Phase 1–2 UAT completed (`SUS 90.0`); Phase 2.5 implemented and covered by automated tests; production cloud hosting (`T-099`) and oral defense rehearsal (`T-128`) staged for Milestone M4 |
| **Could Have** | Barcode scanning, purchase orders, price override with approval, expiry notifications, profit analytics |

## 4. Technology (selected)

| Layer | Technology |
|---|---|
| Frontend | Vue 3 (Composition API) + Vite, Vue Router, Pinia, Vuetify 3 |
| API | Node.js + Express, REST/JSON, Zod validation |
| Database | **PostgreSQL 16** (managed), node-postgres + Knex migrations |
| Auth | App-managed username/password, argon2id (or bcrypt), JWT access + refresh cookie |
| Excel/CSV | ExcelJS, server-side only, streaming |
| Tests | Node.js native test runner (`node --test`), native `fetch` HTTP integration, and load-test scripts |
| Hosting | Managed Node.js + managed PostgreSQL |

## 5. Key design principles

1. Browser talks only to the API, never to the database.
2. All business rules live in the API service layer; database constraints are the backstop.
3. Every stock change happens inside one database transaction and writes one ledger row.
4. Negative stock is impossible (`CHECK (stock_qty >= 0)`).
5. Money is stored as `NUMERIC(12,2)` in PostgreSQL and serialized as 2-decimal strings in JSON under a locked single-currency `VND` (`0` decimal places, no FX conversion) policy; timestamps are UTC `TIMESTAMPTZ`. Store timezone (GMT+7) is anchored via container `TZ=Asia/Ho_Chi_Minh`. Store profile metadata (name, address, telephone) is customizable in Settings.
6. Sales, sale items, returns, ledger and audit records are append-only; database role `app_user` has `UPDATE` and `DELETE` revoked on `audit_logs`, `inventory_transactions`, `sale_items`, `sale_returns`, `sale_return_items`, and `sale_return_item_serials` (with column-scoped void updates on `sales`).
7. Frontend strictly uses Vuetify 3 component primitives (`v-container`, `v-row`, `v-col`, `v-card`, `v-data-table` / `ResponsiveTable`, `v-btn`, etc.); raw HTML tables and scoped CSS layout hacks are prohibited.
8. Operational Dashboard (Today + 7-Day snapshot) is decoupled from analytical Sales Report (`/reports/sales`, dynamic date ranges, aggregations, net revenue).
9. Authentic reference domain fixtures (PC hardware catalog seeds: Intel, MSI, Corsair, WD, Kingston); zero Faker.js or random string hashes.

## 6. Document map

The documentation suite is structured into dedicated domain folders:

| Domain | File | Purpose |
|---|---|---|
| **Foundation** | [PROJECT_CHARTER.md](PROJECT_CHARTER.md) | Why the project exists, who is involved, success |
| **Foundation** | [PROBLEM_STATEMENT.md](PROBLEM_STATEMENT.md) | The problem being solved |
| **Foundation** | [OBJECTIVES.md](OBJECTIVES.md) | Measurable objectives |
| **Foundation** | [SCOPE.md](SCOPE.md) | In scope / out of scope |
| **Foundation** | [BSR.md](BSR.md) | Business requirements (from BRD v3.1) |
| **Requirements** | [SRS.md](../requirements/SRS.md) | Software requirements (from SRS v1.0) |
| **Requirements** | [USER_STORIES.md](../requirements/USER_STORIES.md) | Stories per feature |
| **Requirements** | [ACCEPTANCE_CRITERIA.md](../requirements/ACCEPTANCE_CRITERIA.md) | Given/When/Then checks |
| **Requirements** | [USER_ROLES.md](../requirements/USER_ROLES.md) | Roles and permission matrix |
| **Architecture** | [SYSTEM_ARCHITECTURE.md](../architecture/SYSTEM_ARCHITECTURE.md) | Components, flows, folders |
| **Architecture** | [DATABASE_DESIGN.md](../architecture/DATABASE_DESIGN.md) | Schema, SQL, invariants |
| **Architecture** | [UI_UX_WIREFRAMES.md](../architecture/UI_UX_WIREFRAMES.md) | Navigation and wireframes |
| **Diagrams** | [architecture.html](../diagrams/architecture/architecture.html) | Interactive standalone architecture visualizer |
| **Management** | [DEVELOPMENT_ROADMAP.md](../management/DEVELOPMENT_ROADMAP.md) | Sprints and milestones |
| **Management** | [TASK_BACKLOG.md](../management/TASK_BACKLOG.md) | Fine-grained tasks and dependencies |
| **Management** | [STATUS.md](../management/STATUS.md) | Current phase, decisions, open items |
| **Management** | [DEFINITION_OF_DONE.md](../management/DEFINITION_OF_DONE.md) | Quality checklist |
| **Verification** | [UAT_SETUP.md](../verification/UAT_SETUP.md) | Catalog fixture setup & authentic seed specifications |
| **Verification** | [UAT_SCRIPT.md](../verification/UAT_SCRIPT.md) | UAT scenarios, execution results, and SUS evaluation |
| **Verification** | [FINAL_REPORT.md](../verification/FINAL_REPORT.md) | Comprehensive academic report & project outcomes |
| **Verification** | [DEMO_SCRIPT.md](../verification/DEMO_SCRIPT.md) | Step-by-step presentation script for university defense |
| **Guidelines** | [AI_CONTEXT.md](../guidelines/AI_CONTEXT.md) | AI coding rules and project constraints |
| **Guidelines** | [AGENTS.md](../guidelines/AGENTS.md) | Coding discipline and quality rules |
| **Index** | [README.md](../README.md) | Central entry point |

Open items O-01 (`VND`/0 decimals locked), O-02 (container `TZ=Asia/Ho_Chi_Minh`), O-03 (authentic PC hardware catalog), O-05 (PostgreSQL 16 role permissions), O-06 (historical Phase 1–2 UAT: 1 Admin + 2 Staff), and O-07 (Staff stock-in confirmed) are closed in [`../management/STATUS.md`](../management/STATUS.md). For O-04, containerization architecture is defined, while production cloud deployment (`T-099`) and committee defense rehearsal (`T-128`) remain staged for Milestone M4.
