# AI Context — read this first

> For AI coding assistants (Claude Code, Copilot, Cursor, etc.) and for new contributors. Keep this file short and current. If anything here conflicts with `SRS.md`, the SRS wins; then fix this file.

## 1. What this project is

MicroLedger: a responsive web POS, inventory and warranty-tracking app for **one small retail store**. Final year project. Users: **Admin** and **Staff**. Phase 1 (Must) = core POS/inventory/import. Phase 2 (Should) = warranty, suppliers, serials, filtering. Phase 2.5 (Should) = product images, partial returns & manual offline refunds. Not an ERP, not accounting, not a repair-shop system.

## 2. Stack (decided)

- Client: Vue 3 (Composition API, `<script setup>`), Vite, Vue Router, Pinia, Vuetify 3
- Server: Node.js LTS, Express, Zod, node-postgres + Knex (migrations, query building)
- Database: PostgreSQL 16 (managed)
- Auth: own login; argon2id (or bcrypt cost ≥ 12); JWT access token (15 min) + rotating refresh token in httpOnly cookie (8 h)
- Excel/CSV: ExcelJS, **server only**
- Tests: Node.js native test runner (`node --test`) with native `fetch` against a real PostgreSQL test DB
- Do **not** introduce Firebase, MongoDB, Prisma, or client-side Excel parsing (PapaParse) unless the decision log is changed first.

## 3. Hard rules (never break)

1. The browser calls only the API; never the database.
2. **Strict Separation of Concerns & Modular Decoupling:** Every functional capability on both backend and frontend must be separated into its own domain module or folder so maintaining or adding features later is isolated and predictable. Backend: All business rules live in **services**. Controllers do HTTP only. Repositories do SQL only. Never mix distinct domain features into generic catch-alls. Frontend: Route views are thin layout containers; every functional piece (cards, forms, tables, slips) must be separated into focused subcomponents under `client/src/components/<feature>/`; all state, data fetching, and calculation algorithms must live in `client/src/composables/<feature>/`. Never build all-in-one monolithic files.
3. Any change to stock happens in **one DB transaction** that also writes one `inventory_transactions` row and (where required) an audit row.
4. Reduce stock with a **conditional update**: `UPDATE products SET stock_qty = stock_qty - $q WHERE id = $id AND status='active' AND stock_qty >= $q RETURNING ...`. Zero rows → reject the sale.
5. **Negative stock is impossible** (service check + `CHECK (stock_qty >= 0)`).
6. The client **never sends prices**. The server uses the current `selling_price` and stores a snapshot on `sale_items`.
7. Sales, sale items, `inventory_transactions` and `audit_logs` are **never edited or deleted** by the app. The only change to a sale is a void.
8. Money = `NUMERIC(12,2)` in DB and serialized as 2-decimal strings in JSON responses (via `fromMinorUnits` / `pg`); never use JS floats for calculations (use integer minor units or `BigInt`). Single-store, single-currency policy (BSR §4.6, SRS-SET-01, T-165): `currency_code` and `currency_decimals` are permanently locked read-only to `VND` (`0` decimals, no FX conversion; currency/precision writes return HTTP 422, and fractional VND inputs are rejected). Client UI formats monetary amounts with `0` decimal places; historical sales and ledger rows are strictly immutable.
9. Timestamps `TIMESTAMPTZ` (UTC). The store timezone (GMT+7 / `Asia/Ho_Chi_Minh`) is handled strictly at the infrastructure level via the Node.js Docker container's `TZ` environment variable. There is no dynamic database-driven timezone setting.
10. Every endpoint declares allowed roles; the server checks them. The system uses a strict two-role architecture (**Admin** and **Staff**). **Staff responses never contain `cost_price`, stock value or profit data.**
11. Excel/CSV: parse and validate **only on the server**, streaming, never write uploads to disk. Exports neutralise text starting with `=`, `+`, `-`, `@`, tab, CR.
12. Documentation precedence: SRS.md > BSR.md > AGENTS.md / AI_CONTEXT.md > UI_UX_WIREFRAMES.md > tool output. Linters and design tools never override documented tokens, and suppression comments must cite a doc section.
13. No secrets in Git. Config from environment variables.
14. Seeds and test fixtures use authentic PC hardware catalog data (Intel, MSI, Corsair, WD, Kingston). This is reference data only. Application code, UI labels, icons, validation and error messages must be retail-neutral and must not assume PC hardware. Faker.js and random hash strings are prohibited.
15. Frontend strictly uses Vuetify 3 components (`v-container`, `v-row`, `v-col`, `v-card`, `v-data-table` / `ResponsiveTable`, `v-btn`, `v-select`, `v-chip`, etc.) for all layouts, grids, and UI elements. Raw HTML tables (`<table>`, `<tr>`, `<td>`) and custom scoped CSS for layout purposes are strictly prohibited.
16. **Reporting Scope & Profit/Margin:** The Dashboard is strictly a static "Today / 7-Day" operational performance snapshot. Dynamic date-range boundaries and multidimensional groupings (`day`, `product`, `category`, `user`, `payment`) are exclusively handled by the dedicated Sales Report module (`/reports/sales`, `SalesReportView.vue`). Profit and margin calculations and cost-price tracking in sales reports are out of scope (Could Have); sales reports evaluate units sold, subtotal, discounts, and net revenue.
17. **System Design Grounding, Immediate Task Marking & Defect Transparency:** Always review the system design and architecture specifications (`docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/architecture/DATABASE_DESIGN.md`, `docs/architecture/UI_UX_WIREFRAMES.md`) before writing code so you never lose orientation in the codebase or build incompatible designs. When any task or sub-item is completed, immediately mark it as `Done` in `STATUS.md`, `TASK_BACKLOG.md`, and `DEVELOPMENT_ROADMAP.md`. When any bug, defect, visual inconsistency, or substandard code pattern is discovered, explicitly call it out to the user and log it into `TASK_BACKLOG.md` / `STATUS.md` as an open task, reminding the user until it is verified and finished.

## 4. Business rules in one place

- SKU unique among **active** products (trimmed, case-insensitive). Reactivation blocked on conflict.
- Products and customers are deactivated/kept, never deleted.
- Sale: ≤ 100 lines, merge repeated products, discount between 0 and subtotal, payment ∈ cash/card/bank_transfer/other, `Idempotency-Key` required, number `S-000001` from a sequence.
- Void: Admin only, reason required, restores stock via `void_reversal` rows, once only; blocked if the sale has an active claim (Phase 2).
- Import: preview first (stored in `import_logs`, expires after 60 min); commit is one transaction; existing SKU updates fields but **never stock**; opening stock for new products only; limits 5,000 rows / 5 MB.
- Export: Admin only; max 50,000 rows; CSV UTF-8 with BOM.
- Warranty (Phase 2): expiry = sale date + product `warranty_months` (month-end clamped); claim needs a customer with phone; 7 statuses; transitions enforced in one endpoint; **overdue is calculated, never stored** (status With Supplier, no actual return date, expected date before today).
- Claim transitions: Submitted → With Supplier | Ready for Customer | Rejected* | Cancelled*; With Supplier → Returned | Cancelled*; Returned → Ready for Customer; Ready for Customer → Completed. (*Admin only.) Completed/Rejected/Cancelled are final and read-only.
- Lockout: 5 failed logins → locked 15 min.

## 5. Conventions

| Area | Convention |
|---|---|
| DB names | `snake_case`, plural tables, `BIGINT` identity keys |
| JS | `camelCase` variables, `PascalCase` Vue components, ES modules |
| API | `/api/v1`, REST/JSON, errors `{ code, message, details }` with codes from SRS §8 |
| Lists | `page` (default 1), `pageSize` (default 25, max 100), filters, sort |
| Module layout | `routes.js`, `controller.js`, `service.js`, `repository.js`, `schema.js` (Zod), tests beside code |
| Migrations | One Knex migration per change; never edit an applied migration |
| Commits | Small, imperative; reference the task ID (for example `T-040`) |
| Tests | Every business rule BR-01…BR-19 has a test; integration tests use a real PostgreSQL |

## 6. How to work on a task

1. Find the task in `TASK_BACKLOG.md` and its requirement IDs in `SRS.md` / `BSR.md`.
2. **Consult System Design & Architecture:** Read `docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/architecture/DATABASE_DESIGN.md`, and `docs/architecture/UI_UX_WIREFRAMES.md` to ground the change in the existing topology, interfaces, and component hierarchy before writing code so you never lose context or invent conflicting designs.
3. Read the matching acceptance criteria in `ACCEPTANCE_CRITERIA.md`.
4. Write or update tests first for the business rule.
5. Implement service → repository → controller → route → client (strictly adhering to module decoupling).
6. **Defect Callout & Tracking:** If any bug, defect, visual inconsistency, or substandard code pattern is detected during development or auditing, immediately report it to the user and log a backlog task in `TASK_BACKLOG.md` / `STATUS.md` to track its resolution.
7. Check against `DEFINITION_OF_DONE.md`.
8. **Mark Done Immediately:** Update `docs/management/STATUS.md`, `TASK_BACKLOG.md`, `DEVELOPMENT_ROADMAP.md`, and `DEFINITION_OF_DONE.md` immediately, explicitly marking completed items as `Done`. Management documentation must never lag behind code reality.

## 7. When unsure

- Do not guess a business rule. Check `SRS.md`, then `BSR.md`. If still unclear, list the question under "Open questions" in `STATUS.md` and ask.
- Open items status: O-01 (`VND`/0 decimals locked), O-02 (container `TZ=Asia/Ho_Chi_Minh`), O-03 (authentic PC hardware catalog), O-05 (PostgreSQL 16 role permissions), O-06 (historical Phase 1–2 UAT: 1 Admin + 2 Staff), and O-07 (Staff stock-in confirmed) are closed in `STATUS.md`. O-04 containerization architecture is defined while production cloud deployment (`T-099`) remains staged in M4.

## 8. Common mistakes to avoid

- Updating `stock_qty` without writing the ledger row.
- Reading stock, checking in JS, then writing (race condition). Use the conditional update.
- Trusting a price, role or user id from the request body.
- Hiding a button and calling it "security".
- Parsing Excel in the browser or saving uploads on the server disk.
- Computing "today" in server local time instead of the store time zone.
- Returning cost data to Staff.
- Storing overdue as a status or column.
- Deleting rows instead of deactivating or voiding.
- Assuming store currency or decimal precision can be changed or converted via exchange rates (currency is locked read-only to `VND` / `0` decimals with no FX conversion per BSR §4.6 and SRS-SET-01).

## 9. Document map

- **Knowledge Graph (`graphify-out/`):** Generated code & architecture graph (`graphify-out/graph.json`, `graphify-out/GRAPH_REPORT.md`, `graphify-out/graph.html`). Query this first (`.venv\Scripts\graphify.exe query "<question>"`) to inspect architecture and relationships without reading all docs.
All project documentation is structured in `docs/`:
- **Foundation (`docs/foundation/`)**: `PROJECT_OVERVIEW.md`, `PROJECT_CHARTER.md`, `PROBLEM_STATEMENT.md`, `OBJECTIVES.md`, `SCOPE.md`, `BSR.md`
- **Requirements (`docs/requirements/`)**: `SRS.md` (authoritative), `USER_STORIES.md`, `ACCEPTANCE_CRITERIA.md`, `USER_ROLES.md`, `PRD_ALIGNMENT.md`
- **Architecture (`docs/architecture/`)**: `SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `UI_UX_WIREFRAMES.md`
- **Management (`docs/management/`)**: `DEVELOPMENT_ROADMAP.md`, `TASK_BACKLOG.md`, `STATUS.md`, `DEFINITION_OF_DONE.md`
- **Verification (`docs/verification/`)**: `UAT_SETUP.md`, `UAT_SCRIPT.md`, `FINAL_REPORT.md`, `DEMO_SCRIPT.md`
- **Guidelines (`docs/guidelines/`)**: `AI_CONTEXT.md`, `AGENTS.md`, and master index `docs/README.md`.

## 10. FYP Coding Style (Student Requirements)

Because this is an academic Final Year Project, the codebase must be easily readable and explainable. You must strictly adhere to the following coding style:
- **No One-Liners:** Avoid clever, dense one-liners, nested ternaries, or heavy method chaining. 
- **Explicit Separation:** Break complex logic down into discrete, step-by-step intermediate variables. Prioritize readability over brevity.
- **Mandatory Comments:** Every single function must have a block comment above it explaining its purpose, inputs, and expected output. Add inline comments for any complex logic.
- **Avoid Enterprise Over-Engineering:** Do not introduce complex design patterns (like factories, abstract classes, or aggressive DRY abstractions) unless absolutely necessary. Keep the service, repository, and controller layers straightforward and explicit.

## 11. Frontend Vue Coding Style (Student Requirements)

The frontend codebase must follow strict readability rules for academic evaluation:
- **Component-Based Architecture & Domain Separation:** Do not build massive, monolithic `.vue` files in the `views/` directory or in `components/`. Every distinct application function (cards, filters, tables, modals, slips) MUST be separated into focused, bite-sized components in its own domain-dedicated folder (`client/src/components/<domain>/`). Views act solely as clean assembly containers importing these components, and all state and business calculations are separated into `client/src/composables/<domain>/`. This strict separation ensures that adding or modifying any function later is isolated, predictable, and simple.
- **Vuetify 3 Exclusivity & No Raw HTML Tables:** The UI strictly uses Vuetify 3 component primitives (`v-container`, `v-row`, `v-col`, `v-card`, `v-data-table` / `ResponsiveTable`, `v-btn`, `v-select`, etc.) for all layouts, grids, and UI elements. Raw HTML tables (`<table>`, `<thead>`, `<tbody>`, `<tr>`, `<td>`) and custom ad-hoc scoped CSS layout hacks (such as custom CSS grids or absolute positioning for structural layouts) are strictly banned.
- **No Minified-Style Code:** Absolutely no squashing multiple statements onto a single line. Every variable declaration, `if` statement, HTML tag, and function call must be on its own line with proper vertical indentation.
- **Deconstruct Array Methods:** Do not chain complex `.filter().map().reduce()` operations on a single line. Break them down into intermediate variables with explicit `return` statements so the logic is easy to explain during a defense.
- **Template Formatting:** Vue `<template>` tags must be formatted with standard HTML indentation. Limit the number of attributes per line to ensure the DOM structure is highly readable.
- **Pixel-Perfect Consistency & Responsive UI:** All views must maintain exact vertical alignment and typography across the entire application. Use identical Vuetify spacing classes (e.g., `<v-container fluid class="pa-4 pa-md-6">`) for all main view wrappers so page headers never jump up or down when navigating. Enforce strict Vuetify typography (`text-h5` for titles, `text-body-2` for standard text). Strictly avoid custom CSS `px` sizes. Always protect mobile layouts by using `d-flex flex-wrap` and mobile-specific column sizing (`cols="12" sm="6"`) for action buttons and filters.
- **Strict Typography & Font Size Guide:** Absolutely no custom `font-size: XXpx;` rules are allowed in CSS. You must strictly use the following Vuetify 3 typography classes to ensure perfect visual parity across all panels:
  - **Page Titles:** `text-h5` (e.g., "Products", "Sales Report").
  - **Card Headers & Modal Titles:** `text-h6`.
  - **Table Headers & Eyebrows:** `text-overline`.
  - **Standard Data & Body Text:** `text-body-2` (compact and readable).
  - **Helper Text & Validation:** `text-caption`.
  - **Print exception:** Inside @media print rules of the receipt dialog only, fixed print units (pt or mm) may be used so the receipt fits the paper width. This never applies to screen styles. If the receipt feature is not required by SRS, SCOPE or an AC, there is no exception.
- **Anti-Slop & Taste Skill Compliance (`tasteskill v2`):** Adhere strictly to the flat achromatic ledger design language. All cards and panels use flat `variant="outlined"` with 1px border (`#d4dce8`) and zero fuzzy resting drop shadows. Decorative emojis (such as `✦` or `⚡`) as UI text are strictly banned; use `@mdi/font` icons exclusively. Background gradients are forbidden in favor of clean neutral surfaces (`#f5f7fb`, `#ffffff`). All interactive touch targets on mobile must maintain at least 44px height/width.

## 12. Test Data & Database Seeding

To preserve the realism, professional presentation, and academic integrity of this project:
- **No Random Generators:** Absolutely no Faker.js, random string hashes (e.g., `Product_1792...`, `SKU_179...`), or generic placeholder text (`Test Customer`, `Supplier A`, `Reject Customer`) may be used in this project.
- **Domain-Specific Realism:** All seed data, UAT data, and test cases model an authentic retail store fixture (using PC hardware as the primary reference domain: e.g., real brands like Intel, MSI, Corsair, Western Digital, Kingston, and authentic Vietnamese customer and supplier names). MicroLedger is an adaptable retail platform whose store identity, address, and phone can be tailored via Settings.
- **Strict Invariant Maintenance:** All test fixtures and seeds that introduce or modify stock records must preserve the Stock Ledger Invariant (`SRS-INV-02`, `AC-015a`) where current `stock_qty` strictly equals `SUM(inventory_transactions.quantity_change)`.