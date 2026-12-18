# Graph Report - MicroLedger  (2026-12-18)

## Corpus Check
- 332 files · ~488,007 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 47 file(s) not represented in the graph (top: (none) 34, .css 11, .example 2)

## Summary
- 1941 nodes · 4464 edges · 99 communities (97 shown, 2 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 248 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b533a78e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- usePosCheckout.js
- useClaims.js
- InventoryMovementSection.vue
- useSettings
- apiRequest
- ReportDataGrid.vue
- useUsers
- format.js
- UserAccessDialogs.vue
- auth/controller.js
- useSalesReportPage
- products/service.js
- HttpError
- vue
- InventoryMovementDialog.vue
- useReturns
- ClaimCreateDialog.vue
- WarrantyDialogs.vue
- products/routes.js
- users/routes.js
- 003_pc_hardware_catalog.js
- SaleDetailDialog.vue
- backup-restore.js
- formatDateTime
- SupplierFormDialog.vue
- reset.js
- knex.js
- shutdown-and-config.test.js
- vue
- HttpError
- useCategories
- image-storage.js
- Project Status
- express
- Development Roadmap
- useClaimTransitions
- sales/service.js
- hashPassword
- StoreProfileCard.vue
- useInventory.js
- useSalesFilters.js
- claims/service.js
- env
- requireDatabase
- auth/service.js
- app.js
- returns/service.js
- inventory/service.js
- helpers.js
- users/service.js
- MicroLedger ⚡
- 4. Screen Wireframes
- Business Requirements Document (BRD)
- customers/service.js
- Task Backlog
- server/package.json
- ClaimRegisterSection.vue
- useReports.js
- ReportFilterBar.vue
- 7.2 In-Depth Rationale vs. Alternatives
- useCustomers
- CategoryFormDialog.vue
- useWarranties
- 5. Data Requirements
- 4. Test Scenarios & Step-by-Step Test Cases
- client/package.json
- SaleReturnDialog.vue
- 3. Functional Requirements
- 2. Timed Demonstration Walkthrough
- useSuppliers
- Final Project Report: MicroLedger
- Project Charter
- AGENTS.md
- AI Context — read this first
- 4. Key Performance Queries & Invariant Verifications
- MicroLedger Documentation Hub 📚
- Acceptance Criteria
- audit/controller.js
- toMinorUnits
- 3. Executing the UAT Seeds
- Scope
- Definition of Done (DoD)
- User Stories
- Problem Statement
- Software Requirements Specification (SRS)
- MicroLedger — Project Overview
- 2. Overall Description
- SalesRegisterCard.vue
- PRD & SRS Alignment Document
- 1. Introduction
- ReturnRegisterSection.vue
- User Roles and Permissions
- ResponsiveTable.vue
- MicroLedger Interactive Diagrams Hub
- Objectives
- 3.12 Processing Sequences
- 4. External Interface Requirements
- 7. State Models

## God Nodes (most connected - your core abstractions)
1. `HttpError` - 119 edges
2. `requireDatabase()` - 112 edges
3. `apiRequest()` - 110 edges
4. `vue` - 71 edges
5. `fieldErrorsFrom()` - 36 edges
6. `formatMoney()` - 34 edges
7. `useAuthStore` - 30 edges
8. `apiDownload()` - 28 edges
9. `createPartialReturn()` - 28 edges
10. `dotenv` - 24 edges

## Surprising Connections (you probably didn't know these)
- `4. Backend: Node.js + Express 5 vs. NestJS, Python (Django), & Java (Spring Boot)` --references--> `validateBody()`  [INFERRED]
  docs/architecture/SYSTEM_ARCHITECTURE.md → server/src/middleware/validate.js
- `10. Phase 2.5 Feature Review Follow-ups` --references--> `estimateLineRefundCents()`  [INFERRED]
  docs/management/STATUS.md → client/src/composables/returns/useSaleReturnForm.js
- `5. Quality & Build Metrics` --references--> `formatDateTime()`  [INFERRED]
  docs/management/STATUS.md → client/src/utils/format.js
- `9. Backend Audit Follow-ups` --references--> `restoreFromBackup()`  [INFERRED]
  docs/management/STATUS.md → server/scripts/backup-restore.js
- `4. Recent Completed Work` --references--> `getStoreTimeZone()`  [INFERRED]
  docs/management/DEVELOPMENT_ROADMAP.md → server/src/config/timezone.js

## Import Cycles
- None detected.

## Communities (99 total, 2 thin omitted)

### Community 0 - "usePosCheckout.js"
Cohesion: 0.06
Nodes (48): resolveApiAssetUrl(), emit, formRef, props, submitForm(), updateField(), usePos(), parseCents() (+40 more)

### Community 1 - "useClaims.js"
Cohesion: 0.08
Nodes (20): emit, props, emit, props, updateField(), useClaimDetail(), showDetail(), formatWarrantyLabel() (+12 more)

### Community 2 - "InventoryMovementSection.vue"
Cohesion: 0.38
Nodes (5): activeFilterChips, clearAllFilters(), emit, movementTypes, props

### Community 3 - "useSettings"
Cohesion: 0.18
Nodes (7): props, useSettings(), executeSave(), loadSettings(), previewAmount(), applyDisplaySettings(), {
  form,
  busy,
  message,
  error,
  fieldErrors,
  previewAmount,
  updateForm,
  clearFieldError,
  revertSettings,
  executeSave,
}

### Community 4 - "apiRequest"
Cohesion: 0.10
Nodes (27): apiDownload(), apiRequest(), baseUrl, createRequestTimeout(), expiredHandler(), readPayload(), refreshHandler(), requestTimeoutError() (+19 more)

### Community 5 - "ReportDataGrid.vue"
Cohesion: 0.19
Nodes (11): {
  dynamicTableHeaders,
  voidedTableHeaders,
  returnsTableHeaders,
  financialSummary,
  voidedSummary,
  returnsSummary,
}, props, props, props, props, toCents(), useSalesReport(), VOIDED_SALES_HEADERS (+3 more)

### Community 6 - "useUsers"
Cohesion: 0.18
Nodes (10): getUserInitials(), readableError(), USER_TABLE_HEADERS, useUsers(), createUser(), loadUsers(), resetPassword(), toggleUserStatus() (+2 more)

### Community 7 - "format.js"
Cohesion: 0.07
Nodes (26): emit, props, props, props, props, emit, props, emit (+18 more)

### Community 8 - "UserAccessDialogs.vue"
Cohesion: 0.67
Nodes (3): emit, props, updateField()

### Community 9 - "auth/controller.js"
Cohesion: 0.27
Nodes (12): accessResponse(), changePasswordController(), clearRefreshCookie(), cookieOptions(), loginController(), logoutController(), refreshController(), setRefreshCookie() (+4 more)

### Community 10 - "useSalesReportPage"
Cohesion: 0.29
Nodes (8): formatDateInStoreTimeZone(), useSalesReportPage(), applyQuickPreset(), fetchSalesReport(), handleResetFilters(), initializeDefaultDateBoundaries(), loadFilterReferenceData(), {
  fromDate,
  toDate,
  activeGroup,
  activePaymentMethod,
  activeCategoryId,
  activeUserId,
  availableCategories,
  availableUsers,
  reportGroups,
  voidedSales,
  returnEntries,
  isBusy,
  errorMessage,
  applyQuickPreset,
  handleResetFilters,
  fetchSalesReport,
  dismissError,
}

### Community 11 - "products/service.js"
Cohesion: 0.23
Nodes (25): buildProductImageUrl(), deleteProductImageBinary(), applyProductFilters(), countProductsQuery(), findCategory(), hasProductSaleHistory(), insertOpeningMovement(), insertProduct() (+17 more)

### Community 12 - "HttpError"
Cohesion: 0.17
Nodes (19): commitController(), csvText(), errorsController(), formatCsvBody(), getPreviewController(), RFC-4180, listImportsController(), previewController() (+11 more)

### Community 13 - "vue"
Cohesion: 0.18
Nodes (9): useChangePassword(), submit(), getResolutionColor(), RESOLUTION_LABELS, useInventoryDialogs(), saveMovement(), fieldErrorsFrom(), {
  currentPassword,
  newPassword,
  confirmPassword,
  error,
  fieldErrors,
  busy,
  submit,
} (+1 more)

### Community 14 - "InventoryMovementDialog.vue"
Cohesion: 0.47
Nodes (5): emit, formRef, props, submitForm(), updateField()

### Community 15 - "useReturns"
Cohesion: 0.43
Nodes (8): useReturns(), applyFilters(), buildFilterParams(), exportReturns(), loadReturns(), onTableOptions(), openReturnDetail(), resetFilters()

### Community 16 - "ClaimCreateDialog.vue"
Cohesion: 0.50
Nodes (3): emit, props, updateField()

### Community 17 - "WarrantyDialogs.vue"
Cohesion: 0.60
Nodes (4): emit, props, updateAttachCustomerId(), updateField()

### Community 18 - "products/routes.js"
Cohesion: 0.15
Nodes (20): createProductController(), getProductController(), getProductImageController(), listProductsController(), lookupProductsController(), queryValue(), removeProductImageController(), updateProductController() (+12 more)

### Community 19 - "users/routes.js"
Cohesion: 0.31
Nodes (7): parseId(), router, createUserSchema, passwordSchema, resetPasswordSchema, updateUserSchema, usernameSchema

### Community 20 - "003_pc_hardware_catalog.js"
Cohesion: 0.17
Nodes (18): 2. Active Deliverables Tracker, CATEGORY_DEFS, seed(), VARIANTS, assertPcSeedWipeConfirmed(), AUTHENTIC_CATEGORIES, AUTHENTIC_CUSTOMERS, AUTHENTIC_PRODUCTS (+10 more)

### Community 21 - "SaleDetailDialog.vue"
Cohesion: 0.43
Nodes (6): canProcessReturn, closeDialog(), emit, props, updateOpen(), updateVoidReason()

### Community 22 - "backup-restore.js"
Cohesion: 0.20
Nodes (16): 10. Phase 2.5 Feature Review Follow-ups, backupProductImagesDirectory(), __dirname, escapeIdentifier(), __filename, prepareStagedImageRestore(), promoteStagedImageRestore(), pruneOldBackups() (+8 more)

### Community 23 - "formatDateTime"
Cohesion: 0.13
Nodes (11): emit, props, updateAction(), updateEntity(), props, props, props, props (+3 more)

### Community 24 - "SupplierFormDialog.vue"
Cohesion: 0.67
Nodes (3): emit, props, updateField()

### Community 25 - "reset.js"
Cohesion: 0.16
Nodes (12): knex, pg, knex@^3.3.0, provisionAppUserRole(), quoteIdentifier(), quoteLiteral(), clean(), db (+4 more)

### Community 26 - "knex.js"
Cohesion: 0.22
Nodes (7): config, envSchema, parsed, db, handleShutdown, server, createGracefulShutdown()

### Community 28 - "vue"
Cohesion: 0.09
Nodes (20): pinia@^4.0.3, configureApiSession(), {
  auth,
  notifications,
  drawer,
  mobile,
  title,
  standalone,
  profileName,
  profileRole,
  profileInitials,
  toastVisible,
  primaryRoutes,
  adminRoutes,
  dismissToast,
  signOut,
}, useLogin(), ADMIN_ROUTES, PRIMARY_ROUTES, useAppNavigation(), signOut() (+12 more)

### Community 29 - "HttpError"
Cohesion: 0.16
Nodes (27): cellValue(), clean(), decodeFile(), IMPORT_COLUMNS, RFC-4180, parseBoolean(), parseCsvWithRowLimit(), parseNumber() (+19 more)

### Community 30 - "useCategories"
Cohesion: 0.20
Nodes (5): useCategories(), load(), save(), toggleStatus(), {
  categories,
  activeCategoryCount,
  loading,
  saving,
  dialog,
  error,
  editing,
  draft,
  fieldErrors,
  tableHeaders,
  openCreate,
  openEdit,
  save,
  toggleStatus,
  load,
  updateDraft,
  clearFieldError,
}

### Community 31 - "image-storage.js"
Cohesion: 0.27
Nodes (9): detectImageFormat(), MAX_IMAGE_BYTES, MAX_IMAGE_DIMENSION, memoryImageStore, readProductImageBinary(), resolveLocalImagePath(), SAFE_IMAGE_KEY_REGEX, sanitizeAndEncodeProductImage() (+1 more)

### Community 32 - "Project Status"
Cohesion: 0.22
Nodes (9): 11. Approved Scope Extension Record (Per SCOPE.md §5), 1. Executive Summary, 3. Progress by Functional Area, 4. Milestones Summary, 6. Architectural Standards Record, 7. Open Items Resolution Register (O-01 to O-07), 8. Frontend Audit Follow-ups, 9. Backend Audit Follow-ups (+1 more)

### Community 33 - "express"
Cohesion: 0.09
Nodes (41): Epic Progress Overview, validateBody(), createCategoryController(), listCategoriesController(), updateCategoryController(), countActiveProducts(), findCategory(), insertCategory() (+33 more)

### Community 34 - "Development Roadmap"
Cohesion: 0.25
Nodes (8): 1. Phases, 2. Sprint plan, 3. Milestones and exit gates, 4. Recent Completed Work, 5. Dependencies (Resolved), 6. Risk buffer rules, 7. Working rhythm, Development Roadmap

### Community 35 - "useClaimTransitions"
Cohesion: 0.33
Nodes (3): useClaimTransitions(), requestTransition(), transition()

### Community 36 - "sales/service.js"
Cohesion: 0.10
Nodes (52): completeSaleController(), getSaleController(), listSalesController(), listSalesFilterUsersController(), parseId(), parseListQuery(), voidSaleController(), applySaleFilters() (+44 more)

### Community 37 - "hashPassword"
Cohesion: 0.60
Nodes (4): seed(), hashPassword(), prehash(), verifyPassword()

### Community 38 - "StoreProfileCard.vue"
Cohesion: 0.67
Nodes (3): emit, handleFieldInput(), props

### Community 39 - "useInventory.js"
Cohesion: 0.15
Nodes (13): useInventory(), loadApiData(), onInventoryOptions(), onMovementOptions(), displayType(), INVENTORY_LEDGER_HEADERS, useInventoryLedger(), INVENTORY_STOCK_HEADERS (+5 more)

### Community 46 - "useSalesFilters.js"
Cohesion: 0.08
Nodes (38): emit, handleClose(), props, { receiptData, handlePrint }, saleRef, activeAdvancedCount, activeFilterChips, clearAllFilters() (+30 more)

### Community 52 - "claims/service.js"
Cohesion: 0.11
Nodes (40): createClaimController(), extractClaimId(), getClaimController(), listClaimsController(), parseSchema(), transitionClaimController(), buildClaimsFilterQuery(), countClaims() (+32 more)

### Community 56 - "env"
Cohesion: 0.05
Nodes (42): runs-on, services, steps, APP_DATABASE_URL, APP_DB_ROLE_PASSWORD, CORS_ORIGIN, DATABASE_URL, IMAGE_STORAGE_DRIVER (+34 more)

### Community 58 - "requireDatabase"
Cohesion: 0.05
Nodes (56): requireDatabase(), exportController(), fetchClaimsExportRows(), fetchProductsExportRows(), fetchReturnsExportRows(), fetchSalesExportRows(), findStoreTimeZone(), writeExportAudit() (+48 more)

### Community 59 - "auth/service.js"
Cohesion: 0.22
Nodes (22): findRefreshTokenForUpdate(), findUserById(), findUserByUsername(), insertRefreshToken(), recordSuccessfulLogin(), revokeRefreshToken(), revokeRefreshTokenByHash(), revokeUserRefreshTokens() (+14 more)

### Community 64 - "app.js"
Cohesion: 0.20
Nodes (15): express, app, authenticate(), jwtKey(), requireRole(), errorHandler(), notFoundHandler(), sanitizeForLogs() (+7 more)

### Community 66 - "returns/service.js"
Cohesion: 0.09
Nodes (49): zod, createReturnController(), getReturnController(), listReturnsController(), listSaleReturnsController(), parseListQuery(), parseReturnId(), validateCreateReturn() (+41 more)

### Community 68 - "inventory/service.js"
Cohesion: 0.14
Nodes (32): adjustmentController(), listInventoryController(), listMovementsController(), listProductMovementsController(), parseQuery(), stockInController(), applyInventoryFilters(), countMovements() (+24 more)

### Community 70 - "helpers.js"
Cohesion: 0.24
Nodes (16): dotenv, percentile(), runLoadTest(), createTestCustomer(), api(), BASE_URL, checkInvariant(), closeKnex() (+8 more)

### Community 72 - "users/service.js"
Cohesion: 0.26
Nodes (18): createUserController(), listUsersController(), resetPasswordController(), updateUserController(), findUser(), insertUser(), listUsers(), lockActiveAdmins() (+10 more)

### Community 83 - "MicroLedger ⚡"
Cohesion: 0.06
Nodes (32): 1. Setup Backend Server & Database, 2. Setup Frontend Client, 📦 Append-Only Inventory Ledger, 🏗️ Architecture & Invariants, 🧪 Automated Testing & Benchmarks, 🛠️ Available Scripts, Backend (`server/`), 📥 Bulk Import & Export (+24 more)

### Community 95 - "4. Screen Wireframes"
Cohesion: 0.07
Nodes (28): 1.1 Strict Vuetify 3 Exclusivity, 1.2 Unified Vertical Alignment & Global Wrapper, 1.3 Universal Typography Scale, 1.4 Responsive Breakpoints & Accessibility, 1. Design System & Typography Rules, 2.1 Brand Personality & Design Philosophy, 2.2 Core Vuetify Theme Palette, 2.3 Neutral Canvas, Surface Hierarchy & Borders (+20 more)

### Community 96 - "Business Requirements Document (BRD)"
Cohesion: 0.07
Nodes (27): 10. Warranty Workflow (Should Have), 11. Risks & Controls, 12. Success Criteria, 13. Decisions Log, 14. SRS Additions Sync (Appendix A), 1. Executive Summary, 2. Problem Statement, 3. Objectives (+19 more)

### Community 97 - "customers/service.js"
Cohesion: 0.17
Nodes (22): createCustomerController(), listCustomersController(), parseCustomerId(), updateCustomerController(), customerCountQuery(), customerListQuery(), customerSalesSummary(), findCustomer() (+14 more)

### Community 103 - "Task Backlog"
Cohesion: 0.05
Nodes (62): E0 — Setup (Sprint Setup), E10 — Warranty & RMA Claims (Sprints 6–7), E11 — Serials & Advanced Filtering (Sprint 7), E12 — UAT & Academic Delivery (Sprint 8), E13 — Frontend Quality & Usability Polish, E14 — Backend Integration & Deployment Staging, E15 — Security & Operations Audit, E16 — Product Images & Partial Returns (Phase 2.5 Scope Extension) (+54 more)

### Community 104 - "server/package.json"
Cohesion: 0.06
Nodes (41): bcryptjs, cookie-parser, cors, exceljs, express-rate-limit, jose, multer, sharp (+33 more)

### Community 113 - "ClaimRegisterSection.vue"
Cohesion: 0.14
Nodes (14): emit, props, activeAdvancedCount, activeFilterChips, clearAllFilters(), emit, props, showAdvancedFilters (+6 more)

### Community 114 - "useReports.js"
Cohesion: 0.11
Nodes (20): emit, props, emit, props, STOCK_MOVEMENTS_HEADERS, useInventoryReport(), useReports(), loadReport() (+12 more)

### Community 122 - "ReportFilterBar.vue"
Cohesion: 0.18
Nodes (13): activeAdvancedCount, activeFilterChips, categoryDropdownOptions, emit, groupingOptions, handleApply(), handlePreset(), handleReset() (+5 more)

### Community 123 - "7.2 In-Depth Rationale vs. Alternatives"
Cohesion: 0.09
Nodes (22): 1. Context and Components, 1. Frontend: Vue 3 (Composition API) vs. React & Angular, 2. Architectural Principles, 2. UI System: Vuetify 3 vs. Tailwind CSS & Utility Libraries, 3. API Layering, 3. Architecture: Pure Client SPA (Vite) vs. SSR / Full-Stack Frameworks (Next.js / Nuxt), 4.1 Complete a POS Sale, 4.2 Spreadsheet Import with Preview (+14 more)

### Community 126 - "useCustomers"
Cohesion: 0.15
Nodes (13): emit, formRef, props, submitForm(), updateField(), CUSTOMER_TABLE_HEADERS, getCustomerInitials(), toCents() (+5 more)

### Community 139 - "CategoryFormDialog.vue"
Cohesion: 0.67
Nodes (3): emit, props, updateField()

### Community 140 - "useWarranties"
Cohesion: 0.25
Nodes (8): useWarranties(), attach(), create(), load(), loadCustomers(), loadProducts(), onTableOptions(), openAttach()

### Community 141 - "5. Data Requirements"
Cohesion: 0.11
Nodes (18): 5.10 import_logs, 5.11 audit_logs, 5.12 settings, 5.13 suppliers (Should), 5.14 warranties (Should), 5.15 warranty_claims (Should), 5.16 claim_status_history (Should), 5.17 Retention, Seed Data and Migrations (+10 more)

### Community 142 - "4. Test Scenarios & Step-by-Step Test Cases"
Cohesion: 0.11
Nodes (18): 1. UAT Overview & Objectives, 2. Participant Profiles & Credentials, 3. Test Setup & Pre-conditions, 4. Test Scenarios & Step-by-Step Test Cases, 5. System Usability Scale (SUS) Evaluation, 6. UAT Summary & Acceptance Sign-off, Individual & Aggregate SUS Scores:, Key Acceptance Targets (BRD §12 & NFR-01) (+10 more)

### Community 147 - "client/package.json"
Cohesion: 0.10
Nodes (24): dependencies, @mdi/font@^7.4.47, vue@^3.5.43, vue-router@^4.6.4, vuetify@^3.13.6, devDependencies, vite@^8.3.4, vite-plugin-vuetify@^2.1.3 (+16 more)

### Community 148 - "SaleReturnDialog.vue"
Cohesion: 0.16
Nodes (12): emit, handleClose(), handleSubmit(), {
  lineEntries,
  refundMethod,
  refundReference,
  reason,
  notes,
  confirmRefundRecorded,
  submitting,
  formError,
  fieldErrors,
  totalSelectedUnits,
  estimatedRefundCents,
  refundMethodOptions,
  dispositionOptions,
  setLineSelected,
  setLineQuantity,
  setLineDisposition,
  setLineSerials,
  submitReturn,
}, props, DISPOSITION_OPTIONS, estimateLineRefundCents(), REFUND_METHOD_OPTIONS (+4 more)

### Community 149 - "3. Functional Requirements"
Cohesion: 0.12
Nodes (17): 3.10 Reports and Dashboard, 3.11 Audit Log and Store Settings, 3.13 Suppliers (Should), 3.14 Warranty and Claims (Should), 3.15 Low-Stock Alert and Advanced Filtering (Should), 3.16 Product Images (Phase 2.5 Scope Extension — Should), 3.17 Partial Returns and Refunds (Phase 2.5 Scope Extension — Should), 3.1 Authentication and Authorization (+9 more)

### Community 156 - "2. Timed Demonstration Walkthrough"
Cohesion: 0.12
Nodes (16): 1. Demo Objectives & Pre-Flight Checklist, 2. Timed Demonstration Walkthrough, 3. Potential Defense Questions & Model Answers, 4. Conclusion & Closing Statement, MicroLedger FYP Defense: Demonstration Script, Objectives, Part 1: Problem Statement & Value Proposition (2 Mins), Part 2: Role Security & Staff Cost-Masking (2 Mins) (+8 more)

### Community 159 - "useSuppliers"
Cohesion: 0.22
Nodes (5): useSuppliers(), load(), save(), toggle(), {
  isAdmin,
  rows,
  activeSupplierCount,
  error,
  busy,
  open,
  editing,
  fieldErrors,
  form,
  tableHeaders,
  start,
  save,
  toggle,
  updateForm,
  clearFieldError,
}

### Community 164 - "Final Project Report: MicroLedger"
Cohesion: 0.14
Nodes (14): 1. Executive Summary, 2. Requirements & Scope Realization, 3.1 Technology Selection Justification, 3.2 Security & Data Protection Architecture, 3. Technology Stack & Architecture, 4.1 Stock Ledger Invariant (BR-05, BR-06, SRS-INV-01), 4.2 Idempotency & Concurrency Safeguards (SRS-SAL-03, NFR-08), 4. Key Engineering Invariants & Mechanisms (+6 more)

### Community 177 - "Project Charter"
Cohesion: 0.15
Nodes (13): 10. Success criteria, 11. Milestones (relative weeks), 12. Approval, 1. Background, 2. Purpose, 3. Objectives, 4. Scope summary, 5. Deliverables (+5 more)

### Community 178 - "AGENTS.md"
Cohesion: 0.15
Nodes (12): 1. Project foundation (`docs/foundation/`), 2. Requirements & specifications (`docs/requirements/`), 3. Technical design & architecture (`docs/architecture/`), 4. Development management & verification (`docs/management/` & `docs/verification/`), 5. Context & Guidelines (`docs/guidelines/`), Change Discipline, Conflict Handling, Documentation Map (+4 more)

### Community 179 - "AI Context — read this first"
Cohesion: 0.15
Nodes (13): 10. FYP Coding Style (Student Requirements), 11. Frontend Vue Coding Style (Student Requirements), 12. Test Data & Database Seeding, 1. What this project is, 2. Stack (decided), 3. Hard rules (never break), 4. Business rules in one place, 5. Conventions (+5 more)

### Community 186 - "4. Key Performance Queries & Invariant Verifications"
Cohesion: 0.17
Nodes (12): 1. Entity Relationships, 2. Relational Schema (DDL), 3. Database Role & Append-Only Security, 4.1 Conditional Atomic Stock Deduction, 4.2 Stock Adjustment with Row Locking, 4.3 Ledger Invariant Check (Must Return 0 Discrepancy Rows), 4.4 Store Timezone Sales Aggregation (Store Timezone `$1`), 4.5 Low-Stock Monitoring Query (+4 more)

### Community 198 - "MicroLedger Documentation Hub 📚"
Cohesion: 0.18
Nodes (11): 📂 1. Project Foundation (`docs/foundation/`), 📂 2. Requirements & Specifications (`docs/requirements/`), 📐 3.1. Standalone Interactive Diagrams Hub (`docs/diagrams/`), 📂 3. Technical Design & Architecture (`docs/architecture/`), 📂 4. Project Management & Progress (`docs/management/`), 📂 5. Verification, UAT & Defense (`docs/verification/`), 📂 6. Development Guidelines (`docs/guidelines/`), 📂 7. Interactive Architecture & Process Diagrams (`docs/diagrams/`) (+3 more)

### Community 199 - "Acceptance Criteria"
Cohesion: 0.18
Nodes (11): A — Authentication and users, Acceptance Criteria, B — Catalogue, C — Inventory, D — POS and sales, E — Customers, F — Import and export, G — Reports, audit and settings (+3 more)

### Community 200 - "audit/controller.js"
Cohesion: 0.35
Nodes (6): listAuditLogsController(), buildAuditLogsFilterQuery(), countAuditLogs(), findAuditLogs(), auditQuerySchema, listAuditLogs()

### Community 207 - "toMinorUnits"
Cohesion: 0.42
Nodes (6): useDashboard(), useDashboardCharts(), useDashboardFeeds(), loadDashboard(), useDashboardMetrics(), toMinorUnits()

### Community 209 - "3. Executing the UAT Seeds"
Cohesion: 0.20
Nodes (10): 1. Strict Test Data & Seeding Rules, 2. Referential Integrity & Surgical Wipe Protocol, 3. Executing the UAT Seeds, 500-Item Enterprise UAT Catalog Seed, Authentic PC Hardware Catalog Seed (6-Product Demo), Complete Database Reset & Fresh Seed, Domain-Specific Realism Requirements, Hard Prohibitions (+2 more)

### Community 223 - "Scope"
Cohesion: 0.22
Nodes (9): 1. In scope, 2. Out of scope, 3. Assumptions and constraints, 4. Phase exit criteria, 5. Scope change rule, Could Have (only if time remains), Phase 1 — Must Have (Core), Phase 2 — Should Have (+1 more)

### Community 224 - "Definition of Done (DoD)"
Cohesion: 0.22
Nodes (9): 1.1 UI/UX & Component Architecture, 1.2 Frontend Build & Code Integrity, 1. Frontend Application Release Gate (Current Deliverable), 2. Living Documentation Gate, 3.1 Backend Business Logic & Database Invariants, 3.2 Testing, CI & Verification, 3. Full-Stack Backend Integration Gate (Verified), Definition of Done (DoD) (+1 more)

### Community 225 - "User Stories"
Cohesion: 0.22
Nodes (9): Epic A — Authentication and users, Epic B — Catalogue, Epic C — Inventory, Epic D — POS and sales, Epic E — Customers, Epic F — Import and export, Epic G — Reports, audit and settings, Epic H — Low stock, suppliers and warranty (Phase 2) (+1 more)

### Community 231 - "Problem Statement"
Cohesion: 0.25
Nodes (8): 1. Situation today, 2. Problems, 3. Who is affected, 4. Root causes, 5. Desired outcome, 6. Why not an ERP or a spreadsheet template?, 7. Evidence and verification, Problem Statement

### Community 233 - "Software Requirements Specification (SRS)"
Cohesion: 0.25
Nodes (8): 6. Non-Functional Requirements and Verification, 8. Error Catalogue, 9.1 Verification Approach, 9.2 Traceability Matrix, 9. Verification and Traceability, Appendix A. Items Added by This SRS, Appendix B. Open Items, Software Requirements Specification (SRS)

### Community 246 - "MicroLedger — Project Overview"
Cohesion: 0.29
Nodes (7): 1. What is MicroLedger?, 2. Who is it for?, 3. Feature summary by phase, 4. Technology (selected), 5. Key design principles, 6. Document map, MicroLedger — Project Overview

### Community 247 - "2. Overall Description"
Cohesion: 0.29
Nodes (7): 2.1 Product Perspective, 2.2 Product Functions, 2.3 User Classes, 2.4 Operating Environment, 2.5 Design and Implementation Constraints, 2.6 Assumptions and Dependencies, 2. Overall Description

### Community 258 - "SalesRegisterCard.vue"
Cohesion: 0.25
Nodes (4): emit, props, emit, props

### Community 259 - "PRD & SRS Alignment Document"
Cohesion: 0.33
Nodes (6): 1. Overview & Purpose, 2. Traceability Matrix: SRS Appendix A (A-01 to A-10), 3. Business Rule Traceability (BR-01 through BR-19), 4. Reporting Architecture: Dashboard vs. Sales Report Alignment, 5. Conclusion & Scope Alignment Note, PRD & SRS Alignment Document

### Community 260 - "1. Introduction"
Cohesion: 0.33
Nodes (6): 1.1 Purpose, 1.2 Scope, 1.3 Definitions, 1.4 References, 1.5 Conventions, 1. Introduction

### Community 281 - "ReturnRegisterSection.vue"
Cohesion: 0.17
Nodes (10): emit, handleClose(), props, props, emit, props, formatRefundMethodLabel(), RETURN_REFUND_METHOD_OPTIONS (+2 more)

### Community 282 - "User Roles and Permissions"
Cohesion: 0.40
Nodes (5): 1. Roles, 2. Permission Matrix, 3. Enforcement Architecture, 4. Session & Security Rules, User Roles and Permissions

### Community 311 - "ResponsiveTable.vue"
Cohesion: 0.08
Nodes (20): emit, props, countLabels, emit, props, emit, props, attrs (+12 more)

### Community 312 - "MicroLedger Interactive Diagrams Hub"
Cohesion: 0.50
Nodes (3): 🧭 Master Diagrams Portal, MicroLedger Interactive Diagrams Hub, 🛠️ Regeneration & Authoring

### Community 313 - "Objectives"
Cohesion: 0.40
Nodes (4): 1. Business objectives, 2. Measurable targets, 3. Non-objectives, Objectives

### Community 314 - "3.12 Processing Sequences"
Cohesion: 0.50
Nodes (4): 3.12.1 Complete a sale, 3.12.2 Void a sale, 3.12.3 Commit an import, 3.12 Processing Sequences

### Community 315 - "4. External Interface Requirements"
Cohesion: 0.50
Nodes (4): 4.1 User Interface, 4.2 API Interface, 4.3 Software and Communication Interfaces, 4. External Interface Requirements

### Community 316 - "7. State Models"
Cohesion: 0.50
Nodes (4): 7.1 Sale, 7.2 Import, 7.3 Warranty Claim (Should), 7. State Models

## Knowledge Gaps
- **3 isolated node(s):** `RFC-4180`, `RFC-4180`, `./src/config/env.js`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 695 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vue` connect `vue` to `usePosCheckout.js`, `useClaims.js`, `InventoryMovementSection.vue`, `apiRequest`, `ReportDataGrid.vue`, `useUsers`, `format.js`, `useSalesReportPage`, `InventoryMovementDialog.vue`, `client/package.json`, `SaleReturnDialog.vue`, `SaleDetailDialog.vue`, `ReturnRegisterSection.vue`, `vue`, `useInventory.js`, `useSalesFilters.js`, `ResponsiveTable.vue`, `helpers.js`, `toMinorUnits`, `ClaimRegisterSection.vue`, `useReports.js`, `ReportFilterBar.vue`, `useCustomers`?**
  _High betweenness centrality (0.317) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `RFC-4180`, `./src/config/env.js` to the rest of the system?**
  _3 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `usePosCheckout.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06057945566286216 - nodes in this community are weakly interconnected._
- **Why does `HttpError` connect `HttpError` to `app.js`, `express`, `customers/service.js`, `returns/service.js`, `inventory/service.js`, `sales/service.js`, `Task Backlog`, `audit/controller.js`, `users/service.js`, `products/service.js`, `products/routes.js`, `users/routes.js`, `claims/service.js`, `requireDatabase`, `auth/service.js`, `HttpError`, `image-storage.js`?**
  _High betweenness centrality (0.163) - this node is a cross-community bridge._
- **Should `useClaims.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08021390374331551 - nodes in this community are weakly interconnected._
- **Why does `validateBody()` connect `express` to `customers/service.js`, `Development Roadmap`, `inventory/service.js`, `sales/service.js`, `Task Backlog`, `auth/controller.js`, `HttpError`, `products/routes.js`, `users/routes.js`, `7.2 In-Depth Rationale vs. Alternatives`?**
  _High betweenness centrality (0.109) - this node is a cross-community bridge._
- **Should `apiRequest` be split into smaller, more focused modules?**
  _Cohesion score 0.1039136302294197 - nodes in this community are weakly interconnected._