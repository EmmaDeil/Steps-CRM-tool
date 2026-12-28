# Ping

Enterprise resource management platform built with React, Express, and MongoDB.

## Overview

Ping combines operations across HR, procurement, finance, payroll, inventory, maintenance, security, analytics, and admin controls in one system.

Current implementation highlights:

- Multi-module workspace with role-based access
- Approval workflow engine with configurable multi-level routing
- End-to-end Material Request to RFQ, Purchase Order, Payment Gate, and Stock Receiving workflow
- Payment Gate Security enforcing minimum payment before inventory item receiving
- Phase 2 Workflow Enhancements: File Attachments, PDF Report Generation, Vendor Analytics, WebSocket Real-Time Sync, and Bulk Payment Processing
- Direct purchase order creation and approval controls
- Accounts payable tracking including partial and full payment flow
- Centralized unit of measure setup used across Inventory, Material Requests, and Purchase Orders
- Notification center and activity timelines
- Audit-oriented admin capabilities

## Core Modules & Functional Scope

The Ping platform encompasses 15 integrated operational suites:

1. **Procurement & Material Request Workflow**
   - 5-stage material request lifecycle: Material Request -> RFQ -> Vendor Quotes -> Purchase Order -> Payment Gate -> Goods Receipt (GRN) -> Stock Restock
   - Payment Gate Security: Strict validation requiring PO payment (`partly_paid` or `paid`) prior to receiving store items into inventory
   - Document PDF Generator: Built-in `pdfkit` report engine for RFQs, POs, Payment Receipts, and GRN notes
   - Vendor Performance Analytics: Scorecards tracking quote response rates, quality scores (good vs damaged ratio), and spend
   - Multi-file Attachment Uploader: Drag-and-drop document upload and base64 preview for RFQs, Payments, and Receipts
   - Bulk Payment Processing: Batch payment execution for multiple pending POs in a single transaction

2. **Sales & Customer Management**
   - Quotation and Sales Order lifecycle management
   - Customer CRM contacts, payment tracking, and status progression
   - Real-time sales pipeline analytics and revenue reporting

3. **Finance, Accounts Payable & Receivables**
   - Invoicing and Accounts Receivable (AR) management with payment state tracking
   - Accounts Payable (AP) vendor invoice matching with partial/full payment workflows
   - Bank Statement CSV/Excel Import & automated transaction reconciliation
   - Journal Entries & Journal Audit History tracking
   - Advance requests, expense retirement, and refund workflows

4. **Inventory & Warehouse Management**
   - Centralized Unit of Measure (UOM) setup with conversion context (e.g., `Carton of 24`)
   - Inventory item catalog, SKU manager, and low-stock reorder thresholds
   - Multi-warehouse Store Location management
   - Stock Movements audit log and internal warehouse-to-warehouse Stock Transfers
   - Camera-based barcode scanner integration (`html5-qrcode` & `bwip-js`)

5. **HRM & Employee Management**
   - Comprehensive Employee Profiles with department, job title, and manager hierarchy
   - Leave Request management with automated leave balances and accrual rules
   - Official Travel Request workflow with expense estimation and approval integration

6. **Attendance & Time Tracking**
   - Online self check-in/check-out, administrator-approved corrections, admin-only location audit, and configurable schedule (see [Attendance and Connectivity](#attendance-and-connectivity))

7. **Payroll Processing**
   - Payroll runs, salary structure definitions, allowances, deductions, and automated payslip generation

8. **Budget Management**
   - Departmental and project budget allocation
   - Real-time budget vs actual expenditure tracking and variance alerts

9. **DocSign (Digital Signature Engine)**
   - Digital document signature request workflow
   - Interactive document template creation, field positioning, and signature verification

10. **Facilities & Maintenance (FM)**
    - Work order management for equipment and facility maintenance
    - Scheduled preventive maintenance tasks and asset downtime tracking

11. **Physical Security & Incident Reporting**
    - Visitor sign-in logs and badge management
    - Physical security duty rosters and checkpoint logs
    - Incident Reporting system with severity classification, investigation notes, and status tracking

12. **Approval Rule & Workflow Engine**
    - Multi-level configurable approval chains by module type (Material Requests, Leave, Advances, POs)
    - Condition evaluator supporting amount thresholds, roles, and policy rules
    - Approver role resolution (Manager, HR Director, Finance Manager, Admin)

13. **CRM Contacts & Vendors**
    - Vendor registry with performance scoring, bank details, and contact person tracking
    - Customer and business client contact directories

14. **System Security & Audit Controls**
    - JWT-based authentication, password strength validation, and email OTP verification
    - Role-Based Access Control (RBAC) across all system modules
    - Real-time WebSocket security logs and system activity audit trail (`AuditLog`)

15. **Admin Controls & System Settings**
    - System setup, database backup & restore tools, API Key configurations, and system parameter controls

## Material Request Workflow & Phase 2 Enhancements (September 2026)

The platform includes a 5-stage procurement workflow system bridging Material Requests, RFQs, Purchase Orders, Payment Gateways, Goods Receipts, and Stock Inventory.

```text
Step 1: MATERIAL REQUEST (Status: "approved")
   ↓
Step 2: RFQ GENERATION (Multi-vendor quotation request)
   ↓
Step 3: QUOTATION MANAGEMENT (Receive & compare vendor quotes)
   ↓
Step 4: PO CREATION (Accept winning quote → Auto-generate PO)
   ↓
Step 5: PAYMENT PROCESSING ⚠️ PAYMENT GATE SECURITY
   ├── Must be "partly_paid" or "paid"
   └── Cannot receive goods into inventory without payment!
   ↓
Step 6: ITEM RECEIVING (GRN generated → Stock added to store location)
   ↓
Step 7: WORKFLOW COMPLETE ✅
```

### Key Business Rules & Enhancements:

1. **Payment Gate Security**: Items cannot be received into warehouse inventory unless the Purchase Order has a valid payment record (`partly_paid` or `paid`).
2. **File Attachment Support**: Attach documents, quote PDFs, and proof-of-payment receipts directly to RFQs, Payments, and Receipts via `AttachmentModal`.
3. **PDF Report Engine**: Download PDF documents generated via `pdfkit` for:
   - Purchase Orders (`/api/workflow/pos/:id/pdf`)
   - Request for Quotations (`/api/workflow/rfqs/:id/pdf`)
   - Payment Receipts (`/api/workflow/payments/:id/pdf`)
   - Goods Receipt Notes / GRN (`/api/workflow/receipts/:id/pdf`)
4. **Vendor Performance Analytics**: Scorecard calculating vendor quote response rates, quality scores (good vs damaged items ratio), and total spend (`VendorAnalyticsModal`).
5. **WebSocket Real-Time Updates**: Socket.IO integration (`workflow:updated`) pushing live workflow stage updates to connected clients without page reloads.
6. **Bulk Payment Processing**: Process payments for multiple pending Purchase Orders simultaneously in a single transaction (`BulkPaymentModal`).

## Unit of Measure Standardization (March 2026)

The platform now uses a single Unit Setup source for all quantity unit selection in Inventory, Material Requests, and Purchase Orders.

What changed:

- Admin users can create and manage units in Unit Setup (name, symbol, category, base quantity, base unit label, display order, active status).
- Inventory item create/update now accepts only active configured units (no free-text unit drift).
- Material Request line item unit options are fetched from Unit Setup.
- Purchase Order line item unit options are fetched from Unit Setup.
- Unit labels in request forms can show conversion context (example: `Carton (1 carton = 24 pcs)`).
- Unit Setup includes a live preview to confirm conversion intent before saving.

Field notes:

- `baseQuantity` and `baseUnitLabel` describe how one selected unit maps to its base unit.
- `displayOrder` controls list ordering in dropdowns and setup tables only; it does not affect calculations.
- `isActive=false` hides a unit from operational forms while preserving historical records.

Example conversion model:

- `Pack of 12`: name = Pack, baseQuantity = 12, baseUnitLabel = pcs
- `Carton of 24`: name = Carton, baseQuantity = 24, baseUnitLabel = pcs
- `Gallon of 50 liters`: name = Gallon, baseQuantity = 50, baseUnitLabel = liters

## Approval Workflow (Current Routing)

Approval rules are defined in the approval settings area and stored in the ApprovalRule model.

High-level flow:

1. Request is submitted from a source module (for example Material Requests, Leave Requests, Advance Requests).
2. Server matches an active rule for that module and condition set.
3. Server builds an approvalChain with level-based approvers.
4. Current approver sees the request as pending.
5. Approve action advances to next level or finalizes request.
6. Reject action stops the chain and marks request rejected.

Notable behavior in procurement:

- Material request final approval can trigger purchase order creation.
- Purchase orders also support their own approval chain and status progression.

## Approval Workflow Diagrams

### 1) Request Submission to Approval Execution Flow

```text
┌─────────────────────────────────────────────────────────────────────┐
│  REQUESTOR SUBMITS REQUEST                                          │
│  (User fills form: Leave, Advance, Material, Purchase, Travel)      │
└────────────────────┬────────────────────────────────────────────────┘
           │
           ↓
┌─────────────────────────────────────────────────────────────────────┐
│  FRONTEND POSTS TO API                                              │
│  POST /api/approval/leave-requests                                  │
│  POST /api/advance-requests                                         │
│  POST /api/material-requests                                        │
└────────────────────┬────────────────────────────────────────────────┘
           │
           ↓
┌─────────────────────────────────────────────────────────────────────┐
│  BACKEND: FIND MATCHING RULE                                        │
│  findMatchingApprovalRule(moduleType, requestData)                  │
│  • Search ApprovalRule collection by moduleType                     │
│  • Evaluate conditions: amount, duration, policy, etc.              │
│  • Return first matching rule (or null)                             │
└────────────────────┬────────────────────────────────────────────────┘
           │
           ├─── NO RULE FOUND ───────┐
           │                          ↓
           │              Request stored without approval
           │              (direct approval or draft state)
           │
           └─── RULE FOUND ──────────┐
                      ↓
┌─────────────────────────────────────────────────────────────────────┐
│  BACKEND: BUILD APPROVAL CHAIN                                      │
│  buildApprovalChain(moduleType, requestData)                        │
│  For each level in ApprovalRule.levels:                             │
│    • Get approver role (e.g., "Manager", "Finance Manager")        │
│    • Resolve to actual User via getApproverByRole()                 │
│    • Create chain entry with status="pending"/"awaiting"            │
└────────────────────┬────────────────────────────────────────────────┘
           │
           ↓
┌─────────────────────────────────────────────────────────────────────┐
│  SAVE REQUEST WITH APPROVAL CHAIN                                   │
│  • approvalChain[] populated                                         │
│  • currentApprovalLevel = 1                                         │
│  • status = "pending" (or module-specific pending state)            │
│  • activities[] logged: "requested", started with Level 1 pending   │
└────────────────────┬────────────────────────────────────────────────┘
           │
           ↓
┌─────────────────────────────────────────────────────────────────────┐
│  SEND EMAIL NOTIFICATION                                            │
│  sendApprovalEmail(level1Approver)                                  │
│  • Email to: approvalChain[0].approverEmail                         │
│  • Subject: "Approval Needed: [Request Type]"                       │
│  • Deep link to approval action URL                                 │
└────────────────────┬────────────────────────────────────────────────┘
           │
           ↓
┌─────────────────────────────────────────────────────────────────────┐
│  CREATE NOTIFICATION RECORD                                         │
│  Notification collection:                                           │
│  • targetUser = approvalChain[0].approverId                         │
│  • title = "New Approval Pending"                                   │
│  • metadata = { requestId, type, amount, ... }                      │
└────────────────────┬────────────────────────────────────────────────┘
           │
           ↓
   ┌────────────────────────────┐
   │   APPROVER Dashboard       │
   │   Approval.jsx             │
   │ Shows pending requests     │
   │ [Approve] [Reject]  BTN    │
   └────────────┬───────────────┘
           │
     ┌──────────┴──────────┐
     ↓                     ↓
    ┌───────────────┐     ┌────────────────┐
    │   APPROVED    │     │    REJECTED    │
    └───────┬───────┘     └────────┬───────┘
       │                      │
       ↓                      ↓
    ┌───────────────────┐  ┌──────────────────────┐
    │ POST .../approve  │  │ POST .../reject      │
    │ {comment?}        │  │ {rejectionReason}    │
    └───────┬───────────┘  └──────────┬───────────┘
       │                         │
       ↓                         ↓
    UPDATE CHAIN ITEM          UPDATE CHAIN ITEM
    .status="approved"          .status="rejected"
    .approvedAt=now()           request.status="rejected"
       │                         │
       ├─ Has Next Level? ───┐  │
       │                      │  └─→ APPROVAL COMPLETE (REJECTED)
       │                      │
       └─ NO ─────────────────┤
               │
          ┌──────────────┘
          ↓
   ┌─────────────────────────┐
   │  YES - MORE LEVELS      │
   │  Move to next level     │
   │  Notify Level 2 Approver│
   └──────────┬──────────────┘
         │
         ↓
   ┌─────────────────────────┐
   │ CYCLE REPEATS FOR       │
   │ NEXT APPROVAL LEVEL     │
   └─────────────────────────┘
```

### 2) Approval Chain Status Progression

```text
REQUEST CREATED
    ↓
┌───────────────────────────────────────────────────────────────────┐
│ Approval Chain Populated by Rule                                  │
│                                                                   │
│  Level 1: Manager                  status: "pending"   ← START    │
│  Level 2: Department Head          status: "awaiting"             │
│  Level 3: Finance Manager          status: "awaiting"             │
│  Level 4: Admin                    status: "awaiting"             │
└────────────────┬──────────────────────────────────────────────────┘
       │
    ┌────────────────────────────────┬────────────────────────────┐
    │ Approver 1 (Manager) ACTION    │          OR                │
    ↓                                ↓                            ↓
APPROVE                        REJECT                        TIMEOUT
    │                            │                               │
    │                            ↓                               │
    │                       ┌──────────────┐                     │
    │                       │ REJECTED     │                     │
    │                       │ status=rej   │                     │
    │                       │ COMPLETE ✗   │                     │
    │                       └──────────────┘                     │
    │                                                            │
    ├─ NOT LAST LEVEL ──┐
    │                   ↓
    │         ┌─────────────────────────────────────┐
    │         │ Update Chains:                      │
    │         │ Level 1: approved, approvedAt=now() │
    │         │ Level 2: pending   ← MOVE HERE      │
    │         │ Level 3: awaiting                   │
    │         │ Level 4: awaiting                   │
    │         │                                     │
    │         │ Notify Level 2 Approver             │
    │         │ Send email + notification           │
    │         └─────────────────────────────────────┘
    │                   │
    │                   ↓
    │         ┌─────────────────────┐
    │         │ CYCLE FOR LEVEL 2   │
    │         └─────────────────────┘
    │
    └─ LAST LEVEL ──────┐
         ↓
      ┌──────────────────────┐
      │ APPROVED             │
      │ status="approved"    │
      │ COMPLETE ✓           │
      │                      │
      │ Post-Approval:       │
      │ • Update inventory   │
      │ • Deduct payroll     │
      │ • Create PO          │
      │ • Send confirmation  │
      └──────────────────────┘
```

### 3) Module-Specific Approval Rules

```text
APPROVAL RULE CONFIGURATION
┌──────────────────────────────────────┐
│ Module Type: "Leave Requests"        │
│ Conditions: ["All Requests"]         │
│ Levels:                              │
│  ├─ Level 1: Direct Manager          │
│  └─ Level 2: HR Director             │
│ Status: Active                       │
└────────────────┬─────────────────────┘
       │
    ┌────────────┴─────────────────┐
    ↓                              ↓
LEAVE REQUEST               TRAVEL REQUEST
Resolver:                   Resolver:
 EMP.managerId              EMP.managerId
    → User                      → User
    │                           │
    └─→ Manager                 └─→ Manager
                + Booking team


APPROVAL RULE CONFIGURATION
┌──────────────────────────────────────┐
│ Module Type: "Advance Requests"      │
│ Conditions: ["Amount > 5000"]        │
│ Levels:                              │
│  ├─ Level 1: Manager                 │
│  ├─ Level 2: Finance Manager         │
│  └─ Level 3: Admin                   │
│ Status: Active                       │
└────────────────┬─────────────────────┘
       │
    ┌────────────┴──────────────┐
    ↓                           ↓
ADVANCE REQUEST        REFUND REQUEST
Resolver:              Resolver:
 EMP.managerId         EMP.managerId
    → User                → User
    │                     │
 User.role="FM"        User.role="FM"
    │                     │
    │                  Admin
    └─────┬┬┬─────────────────
     ││└→ Finance Processing
     │└──→ Payroll Deduction
     └───→ Retirement Setup


APPROVAL RULE CONFIGURATION
┌──────────────────────────────────────┐
│ Module Type: "Material Requests"     │
│ Conditions: ["Amount > 1000"]        │
│ Levels:                              │
│  ├─ Level 1: Department Head         │
│  ├─ Level 2: Finance Manager         │
│  └─ Level 3: Admin                   │
│ Status: Active                       │
└────────────────┬─────────────────────┘
       │
    ┌────────────┴──────────────┐
    ↓                           ↓
MATERIAL REQUEST        PURCHASE ORDER
Resolver:               Resolver:
 Department.               Manager
 headEmployeeId            +
    → User                  Finance Manager
    │                       +
    └─ Finance              Vendor Contact
       Manager
       +
       Admin
       │
       ├─→ Internal Transfer?
       │   └─ Auto StockTransfer
       │   └─ Update Inventory
       │
       └─→ Purchase Req?
      └─ Link to PO
      └─ Vendor Mgmt
```

### 4) Approver Resolution Logic

```text
REQUEST: LeaveRequest from Employee (EMP123)
Employee Record:
  _id: EMP_OBJ_123
  employeeId: "EMP123"
  managerId: "EMP456"
  department: "Marketing"
  firstName: "John"

APPROVAL RULE: "Leave Requests"
Levels: [
  { level: 1, approverRole: "Manager" },
  { level: 2, approverRole: "Department Head" }
]

RESOLUTION:

┌─────────────────────────────────────────────────────┐
│ RESOLVE LEVEL 1: "Manager"                          │
│                                                    │
│ 1. Get Employee(EMP123)                            │
│ 2. Get Employee.managerId = "EMP456"               │
│ 3. Find Employee by id "EMP456"                    │
│    ├─ userRef → User._id                           │
│    ├─ email → "john.manager@company.com"           │
│    ├─ fullName → "John Manager"                    │
│    └─ role → "Manager"                             │
│                                                    │
│ Result:                                            │
│  approverId: "USER_OBJ_ID_456"                     │
│  approverName: "John Manager"                      │
│  approverEmail: "john.manager@company.com"         │
│  approverRole: "Manager"                           │
└─────────────────────────────────────────────────────┘
   │
   ↓
┌─────────────────────────────────────────────────────┐
│ RESOLVE LEVEL 2: "Department Head"                  │
│                                                    │
│ 1. Get requestData.department = "Marketing"        │
│ 2. Find Department(Marketing)                      │
│    └─ headEmployeeId → "EMP789"                    │
│ 3. Find Employee("EMP789")                         │
│    ├─ userRef → User._id                           │
│    ├─ email → "dept.head@company.com"              │
│    ├─ fullName → "Jane HeadOfMarketing"            │
│    └─ role → "Manager" (or Department Head)        │
│                                                    │
│ Result:                                            │
│  approverId: "USER_OBJ_ID_789"                     │
│  approverName: "Jane HeadOfMarketing"              │
│  approverEmail: "dept.head@company.com"            │
│  approverRole: "Department Head"                   │
└─────────────────────────────────────────────────────┘
   │
   ↓
┌─────────────────────────────────────────────────────┐
│ APPROVAL CHAIN BUILT:                               │
│ [                                                  │
│   {                                                │
│     level: 1,                                      │
│     approverRole: "Manager",                       │
│     approverId: "USER_OBJ_ID_456",                 │
│     approverName: "John Manager",                  │
│     approverEmail: "john.manager@company.com",     │
│     status: "pending"  ← Ready for action           │
│   },                                               │
│   {                                                │
│     level: 2,                                      │
│     approverRole: "Department Head",               │
│     approverId: "USER_OBJ_ID_789",                 │
│     approverName: "Jane HeadOfMarketing",          │
│     approverEmail: "dept.head@company.com",        │
│     status: "awaiting" ← Waiting for L1            │
│   }                                                │
│ ]                                                  │
└─────────────────────────────────────────────────────┘
```

### 5) Cross-Module Request Flow: Material Request to Purchase Order

```text
┌─────────────────────────┐
│ Material Request        │
│ (PROCUREMENT MODULE)    │
└──────────┬──────────────┘
      │
      │ POST /api/material-requests
      ├─ requestType: "Purchase Request"
      ├─ lineItems: [...items...]
      ├─ amount: 15000
      └─ requestedBy: "John Procurement"
      │
      ↓
┌──────────────────────────────────────────────────┐
│ APPROVAL FLOW                                    │
│ Rule: "Material Requests" + "Amount > 10000"     │
│                                                  │
│ Level 1: Department Head  [PENDING]              │
│ Level 2: Finance Manager  [AWAITING]             │
│ Level 3: Admin            [AWAITING]             │
└──────────┬───────────────────────────────────────┘
      │
      ↓ (All 3 levels approve)
      │
┌──────────────────────────────────────────────────┐
│ POST /api/material-requests/:id/approve          │
│ (Called by Admin)                                │
│                                                  │
│ Status Changes:                                  │
│  Level 3: status = "approved" ✓                  │
│  Request.status = "approved"                     │
│  Request.currentApprovalLevel = null             │
└──────────┬───────────────────────────────────────┘
      │
      ↓
┌──────────────────────────────────────────────────┐
│ CHECK REQUEST TYPE                               │
│                                                  │
│ requestType = "Purchase Request"?                │
│       └─ YES                                     │
└──────────┬───────────────────────────────────────┘
      │
      ↓
┌──────────────────────────────────────────────────┐
│ FRONTEND CONVERSION                              │
│ User clicks: "Convert to Purchase Order"         │
│                                                  │
│ POST /api/purchase-orders                        │
│ {                                                │
│   poNumber: "PO-2026-00123",                     │
│   vendor: "TechSupplies Ltd",                    │
│   lineItems: [...from MR...],                    │
│   totalAmount: 15000,                            │
│   sourceFromMaterialRequestId: "MR-ID"           │
│ }                                                │
└──────────┬───────────────────────────────────────┘
      │
      ↓
┌──────────────────────────────────────────────────┐
│ NEW PURCHASE ORDER CREATED                       │
│                                                  │
│ PurchaseOrder Record:                            │
│  _id: "PO_OBJ_ID"                                │
│  poNumber: "PO-2026-00123"                       │
│  vendor: "TechSupplies Ltd"                      │
│  status: "draft"           ← New PO              │
│  approvalChain: [...]      ← New chain per PO    │
│  sourceFromMaterialRequest: "MR-ID" ← Link back  │
└──────────┬───────────────────────────────────────┘
      │
      ↓
┌──────────────────────────────────────────────────┐
│ PO GOES THROUGH OWN APPROVAL                     │
│                                                  │
│ Separate rule for Purchase Orders                │
│ Level 1: Finance Manager  [PENDING]              │
│ Level 2: Vendor Manager   [AWAITING]             │
│                                                  │
│ Notifications sent to Finance & Vendor contacts  │
└──────────────────────────────────────────────────┘
      │
      ↓
   ... (PO approval cycle)
      │
      ↓
┌──────────────────────────────────────────────────┐
│ PO APPROVED                                      │
│                                                  │
│ status = "approved"                              │
│ Marked ready for payment processing              │
│ Linked back to original Material Request         │
└──────────────────────────────────────────────────┘
```

### 6) Internal Transfer to Auto Stock Transfer

```text
┌──────────────────────────────┐
│ Material Request             │
│ Type: "Internal Transfer"    │
├──────────────────────────────┤
│ sourceLocationId: "LOC_A"    │
│ sourceLocationName: "Store A"│
│ destLocationId: "LOC_B"      │
│ destLocationName: "Store B"  │
│ lineItems: [                 │
│   { itemName: "Widget",      │
│     quantity: 100 }          │
│ ]                            │
└──────────┬───────────────────┘
      │
    (Approval chain completes)
      │
      ↓
┌──────────────────────────────────────────────┐
│ POST .../approve (last level)                │
│                                              │
│ System checks:                               │
│  ✓ Is this Internal Transfer?                │
│  ✓ Do all items exist in inventory?         │
│  ✓ Is stock sufficient at source location?  │
└──────────┬───────────────────────────────────┘
      │
   (Validations pass)
      │
      ↓
┌──────────────────────────────────────────────┐
│ AUTO-GENERATE STOCK TRANSFER                 │
│                                              │
│ 1. Create StockTransfer record:              │
│    ├─ fromLocationId: "LOC_A"                │
│    ├─ toLocationId: "LOC_B"                  │
│    ├─ lineItems: [100 Widgets, ...]          │
│    ├─ status: "completed"                    │
│    ├─ linkedToMaterialRequestId: "MR_ID"     │
│    └─ waybillNumber: "WB-2026-00456"         │
│                                              │
│ 2. Update InventoryItem:                     │
│    ├─ Deduct from Store A locations          │
│    ├─ Add to Store B locations               │
│    ├─ Create StockMovement record            │
│    └─ Update lastUpdated timestamp           │
│                                              │
│ 3. Log Movement:                             │
│    logs.push({                               │
│      type: "transfer",                       │
│      fromLocation: "Store A",                │
│      toLocation: "Store B",                  │
│      quantity: -100,                         │
│      reason: "Internal Transfer MR-..."      │
│    })                                        │
└──────────┬───────────────────────────────────┘
      │
      ↓
┌──────────────────────────────────────────────┐
│ UPDATE MATERIAL REQUEST                      │
│                                              │
│ PR Status: "approved" → "fulfilled"          │
│ linkedStockTransferId: "TRANSFER_OBJ_ID"     │
│ activities.push({                            │
│   type: "auto_action",                       │
│   text: "Stock transfer created: WB-...",    │
│   linkedTransfer: "TRANSFER_ID"              │
│ })                                           │
└──────────────────────────────────────────────┘
      │
      ↓
   COMPLETE
└─ All inventory movements logged
└─ Waybill generated & accessible
└─ Both request types linked & auditable
```

## Tech Stack

Frontend:

- React (Vite)
- React Router
- Tailwind CSS
- Axios-based API service
- React Hot Toast
- Recharts

Backend:

- Node.js and Express
- MongoDB with Mongoose
- JWT auth middleware
- MongoDB-backed file storage (including GridFS for task attachments)

## Project Structure

```text
StepsProject/
   public/
   server/
      index.js
      api.js
      middleware/
      models/
      routes/
      utils/
   src/
      App.jsx
      main.jsx
      components/
         auth/
         common/
         modules/
      context/
      services/
      home/
      utils/
   package.json
   vite.config.js
   tailwind.config.js
   vercel.json
```

### Folder Structure Diagram

```text
                           ┌──────────────────────┐
                           │        Ping Project    │
                           └──────────┬───────────┘
                                      │
          ┌───────────────────────────┼────────────────────────────┐
          │                           │                            │
          ↓                           ↓                            ↓
 ┌──────────────────┐       ┌──────────────────┐        ┌──────────────────┐
 │    Frontend      │       │     Backend      │        │   Project Root   │
 │      src/        │       │     server/      │        │   config files   │
 └────────┬─────────┘       └────────┬─────────┘        └────────┬─────────┘
          │                           │                            │
   ┌──────┼────────────────┐   ┌──────┼────────────────┐    ┌──────┼──────────────┐
   │      │                │   │      │                │    │      │              │
   ↓      ↓                ↓   ↓      ↓                ↓    ↓      ↓              ↓
components/ context/    services/   routes/ models/  middleware/ package.json README.md vite.config.js
   │                    home/ utils/ utils/  index.js
   │
   ├─ auth/
   ├─ common/
   └─ modules/

Runtime flow:
  Browser (React/Vite)  ->  /api/* requests  ->  Express routes  ->  Mongoose models  ->  MongoDB
```

## Local Setup

Prerequisites:

- Node.js 20.19 or later within version 20, or Node.js 22.12 or later (required by the installed Vite version)
- npm
- MongoDB (local or Atlas)

1. Install dependencies in root and server:

```bash
npm install
cd server
npm install
cd ..
```

2. Create root .env:

```env
VITE_API_BASE_URL=http://localhost:4000
VITE_API_URL=http://localhost:4000
```

3. Create server/.env:

```env
MONGODB_URI=mongodb://localhost:27017/ping
JWT_SECRET=<unique-random-secret>
JWT_REFRESH_SECRET=<different-unique-random-secret>
PORT=4000
FRONTEND_URL=http://localhost:5173
EMAIL_HOST=<smtp-host>
EMAIL_PORT=587
EMAIL_USER=<smtp-username>
EMAIL_PASSWORD=<smtp-password>
EMAIL_FROM=<verified-sender-address>
INVENTORY_EXPIRY_ALERT_DAYS=30
```

Use a running local MongoDB instance or replace `MONGODB_URI` with your own connection string. Generate each JWT secret independently with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`. Supply real SMTP credentials for email features; do not use placeholder values. `INVENTORY_ALERT_EMAILS` is an optional comma-separated list of recipients. Frontend `VITE_` variables are exposed to the browser: never put credentials or JWT secrets in the root `.env`. Both `.env` files are ignored by Git.

4. Start backend:

```bash
cd server
npm run start
```

5. Start frontend in a second terminal:

```bash
npm run dev
```

Frontend URL: http://localhost:5173 (fixed port; Vite fails instead of picking another, and the backend CORS allows only this origin outside production plus `FRONTEND_URL`).

Backend startup requires `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL`, and non-empty `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD` in `server/.env`. If you see `Cannot find module`, run `npm install` inside `server`.

The sign-in screen reveals the password field once the email format is valid and the sign-in button once the entered password reaches the current password-policy minimum. Passwords created under an older, shorter policy may need to be reset before users can sign in. The policy minimum is not an exact password length; sign-in still checks the full password on the server.

On sign-in, the browser may ask permission to share device location for the audit log. Users can deny permission and continue signing in. The same location result is used for any subsequent MFA verification.

## Attendance and Connectivity

Connectivity handling (frontend):

- A non-blocking navy banner appears at the top of the app when the browser is offline or the API is unreachable. The app pings `/api/health`, recovers automatically, and offers "Retry now".
- Failed GET requests retry twice (0.8s, 2s) on network errors and 502/503/504, except attendance loading, which times out after 12 seconds and offers a manual retry. POST/PUT/DELETE are never retried automatically.
- When the connection returns, session verification, organization settings, Login, Signup, Attendance and visitor pass verification retry their requests.
- If the connection is available but Login or Signup cannot load required form data, the affected form offers a separate retry.

Attendance and old browser actions:

- New check-ins and check-outs require a connection and use server time. If a response is lost, refresh attendance to check whether the server recorded it.
- Employees can request work from home or a half day for a selected date in Approval. Half-day requests require a reason and description for the reviewer. Their current direct manager can approve or reject requests in Approval. Both need access to the Approval module and uniquely matched active user and employee accounts; the manager must be assigned in the employee profile. Existing work requests remain available.
- Both arrangements still require check-in and check-out. Approved work-from-home requests appear beside the normal attendance status. For an approved half day, the employee enters same-day working hours in the attendance timezone; before the start they are off duty, then the grace period captured at submission and absence rules apply from that start. Approval recalculates an existing check-in's lateness. The end time is informational and does not automatically check the employee out.
- One pending or approved request of each type is allowed per employee per day. Rejected requests may be resubmitted. MongoDB must create the work-request indexes to enforce this during concurrent submissions.
- Employees can request a correction with check-in, check-out, and a reason. Admins see pending requests and the current record, then approve or reject them. Approval creates or updates the record and records the before/after values and reason in the audit log. A changed record must be reviewed again. The employee's weekly view refreshes on focus and every 15 seconds while open.
- Admins can download the attendance module's current attendance day as a CSV using "Export attendance". The export contains recorded check-ins for employees visible to the admin, not inferred absences or leave without check-ins. Times in the CSV are recorded timestamps and may differ in display timezone from the module.
- Offline replay is removed, even if `ATTENDANCE_LEGACY_SYNC_UNTIL` is set. Old actions remain visible on the same browser and account for manual correction; "Mark handled" moves a copy into a browser-local archive after reconciliation. Do not clear browser storage before reconciliation. Previously recorded offline entries and their audit metadata remain available.
- Admins can configure a same-origin reverse-geocoder path in System Settings, such as `/geocoder/reverse`, and configure their web server to proxy it to an organization-controlled Nominatim-compatible reverse endpoint. It must accept `format=jsonv2`, `lat` and `lon`, and return `display_name`. No API key is stored or sent by the application. Admins can then explicitly look up an approximate address in an audit entry; coordinates are sent to the configured path only on request, and the original self-reported coordinates and accuracy remain unchanged. The address and device position cannot prove an exact location.

HR, accounts and payroll:

- HR updates to linked employee records synchronize shared account details. One-sided links are repaired, and unlinked accounts are matched only when the email match is unique. Conflicting links must be resolved by an administrator. Employee job roles and employment status do not change account security roles or account status.
- Changing an account email clears its verification; use the existing resend verification option to verify the new address. Profile and account displays refresh while the app is open.
- Payroll preparation uses current employee compensation, while existing payroll runs are snapshots. Attendance corrections do not automatically recalculate payroll. Employees can view their own paid payslips when their account is linked to their employee record.
- Payroll setup uses base salary and an overtime rate; the regular hourly rate is no longer entered in the form. Legacy hourly rates and paid snapshots are retained. The final PAYE deductions and net pay are calculated by the server on submission, rather than shown as a flat-rate estimate.
- Payroll preparation calculates suggested advance deductions from approved, non-retired requests, but the payroll form currently drops these suggestions before submission. Advance repayments also do not track remaining balances or completed installments; review deductions manually rather than relying on automatic repayment.
- Marking an approved run paid saves the payroll status and journal entry together. A downloadable PDF for each employee is generated from that paid snapshot in the employee profile's Documents section; the Activity Log also shows when it became available. The PDF includes the run's schedule, dates, earnings, deductions and net pay. This reflects the run marked paid, not independent confirmation from a bank.
- New payroll submissions snapshot the configured currency. An older unpaid run without a saved currency captures the current setting at its next approval/payment transition; if captured at payment, the PDF states that. Previously paid runs without a saved currency show it as not recorded rather than guessing. Profile activity shows linked employee audit events and paid payslips; archived or unrelated audit records are not included.
- Employee/account updates and attendance approvals use MongoDB transactions, requiring a replica set or sharded cluster.

## Scripts

Root:

- npm run dev
- npm run build
- npm run preview
- npm run lint

Server:

- npm run start
- node seed.js

Run the frontend and server test suites from the repository root:

```bash
node --test src/**/*.test.js src/components/auth/*.test.js
node --test server/tests/*.test.js
```

On shells that do not expand globs, run individual test files with `node --test <path-to-test-file>`.

## API Surface (Selected)

Authentication:

- POST /api/auth/signup
- POST /api/auth/login
- GET /api/auth/verify
- POST /api/auth/forgot-password
- POST /api/auth/reset-password

Approval Settings:

- Base path: /api/approval-settings
- Managed by approval rule routes

Material Requests:

- GET /api/material-requests
- POST /api/material-requests
- POST /api/material-requests/:id/approve
- POST /api/material-requests/:id/reject
- POST /api/material-requests/:id/comments
- List endpoint returns paginated payloads for better performance on larger datasets

Purchase Orders:

- GET /api/purchase-orders
- GET /api/purchase-orders/:id
- POST /api/purchase-orders
- POST /api/purchase-orders/:id/approve
- POST /api/purchase-orders/:id/lock
- PUT /api/purchase-orders/:id

Material Request Workflow (RFQ -> PO -> Payment -> Receiving):

- POST /api/workflow/material-requests/:id/generate-rfq
- GET /api/workflow/rfqs
- GET /api/workflow/rfqs/:id
- POST /api/workflow/rfqs/:id/add-quotation
- POST /api/workflow/rfqs/:id/generate-po
- POST /api/workflow/pos/:id/record-payment
- GET /api/workflow/pos/:id/payments
- POST /api/workflow/pos/:id/receive-items
- GET /api/workflow/receipts
- GET /api/workflow/material-requests/:id/progress

Finance / AP:

- GET /api/finance/accounts-payable
- POST /api/purchase-orders/:id/mark-paid

Inventory / Unit Setup:

- GET /api/inventory/units
- POST /api/inventory/units
- PUT /api/inventory/units/:id
- DELETE /api/inventory/units/:id
- Inventory item create/update validates unit value against active Unit Setup records

Users and Notifications:

- GET /api/users
- GET /api/notifications
- PATCH /api/notifications/:id/read
- POST /api/notifications/clear-all

## API Examples

Use these examples as reference payloads for local testing.

### 1) Login

Request:

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{
   "email": "admin@company.com",
   "password": "StrongPassword123!"
}
```

Response (success):

```json
{
   "success": true,
   "message": "Login successful",
   "data": {
      "user": {
         "_id": "65f0a1...",
         "fullName": "Admin User",
         "email": "admin@company.com",
         "role": "Admin",
         "status": "Active"
      },
      "token": "eyJhbGciOi..."
   }
}
```

### 2) Create Material Request

Request:

```http
POST /api/material-requests
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "requestType": "Purchase Request",
   "requestTitle": "Engineering Laptops",
   "requestedBy": "EMP00012",
   "department": "Engineering",
   "lineItems": [
      {
         "itemName": "Laptop",
         "quantity": 5,
         "quantityType": "pcs",
         "amount": 1250
      }
   ],
   "currency": "USD",
   "message": "Needed for onboarding Q2"
}
```

Response (success):

```json
{
   "message": "Request created and email sent",
   "data": {
      "_id": "65f0b2...",
      "requestId": "MR-03222026-001",
      "status": "pending",
      "approvalChain": [
         {
            "level": 1,
            "approverName": "Team Manager",
            "status": "pending"
         }
      ]
   }
}
```

### 3) Approve Material Request

Request:

```http
POST /api/material-requests/:id/approve
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "comment": "Approved for this sprint",
   "vendor": "Acme Supplies"
}
```

Response (example progression):

```json
{
   "success": true,
   "message": "Approval recorded and moved to next approver",
   "type": "approval_progress",
   "request": {
      "_id": "65f0b2...",
      "status": "pending",
      "currentApprovalLevel": 2
   }
}
```

Final-level approval can return a purchase order creation result depending on request type.

### 4) Create Purchase Order (Direct)

Request:

```http
POST /api/purchase-orders
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "requestTitle": "Office Internet Renewal",
   "vendor": "FiberNet Ltd",
   "expectedDelivery": "2026-04-10",
   "lineItems": [
      {
         "itemName": "Internet Subscription",
         "quantity": 1,
         "amount": 3500
      }
   ],
   "currency": "NGN",
   "notes": "Annual contract"
}
```

Response (success):

```json
{
   "_id": "65f0c3...",
   "poNumber": "PO-2026-042",
   "status": "draft",
   "vendor": "FiberNet Ltd",
   "totalAmount": 3500,
   "currency": "NGN"
}
```

### 5) Accounts Payable Query with Filters

Request:

```http
GET /api/finance/accounts-payable?vendor=FiberNet%20Ltd&status=payment_pending&dateRange=last30&minAmount=1000&page=1
Authorization: Bearer <token>
```

Response (success):

```json
{
   "success": true,
   "invoices": [
      {
         "_id": "65f0d4...",
         "poNumber": "PO-2026-042",
         "vendor": "FiberNet Ltd",
         "status": "payment_pending",
         "amount": 3500,
         "currency": "NGN"
      }
   ],
   "pagination": {
      "page": 1,
      "totalPages": 1,
      "total": 1
   }
}
```

## Architecture Diagrams

### A) Request Flow Across Modules

```mermaid
flowchart LR
   U[Requester] --> M[Source Module\nHR/Finance/Procurement]
   M --> R[Approval Rule Matching]
   R --> C[Approval Chain Built]
   C --> A[Approver Dashboard]
   A -->|Approve| N{More Levels?}
   A -->|Reject| X[Rejected + Notify Requester]
   N -->|Yes| A
   N -->|No| F[Final Approved]
   F --> P[Post-Approval Action\nPayment/PO/Leave Update]
```

### B) Module Interaction Overview

```mermaid
flowchart TB
   HR[HRM]
   FIN[Finance]
   PROC[Procurement]
   INV[Inventory]
   PAY[Payroll]
   APP[Approval]
   ADM[Admin Settings]
   NOTIF[Notifications]

   HR --> APP
   FIN --> APP
   PROC --> APP
   APP --> NOTIF
   APP --> PROC
   PROC --> INV
   FIN --> PAY
   ADM --> APP
   ADM --> HR
   ADM --> PROC
   ADM --> FIN
```

### C) Material Request to Purchase Order Lifecycle

```mermaid
sequenceDiagram
   participant Req as Requester
   participant MR as Material Requests
   participant AP as Approval Engine
   participant PO as Purchase Orders
   participant APV as Accounts Payable

   Req->>MR: Submit material request
   MR->>AP: Build approval chain
   AP-->>MR: pending level 1
   AP->>AP: approve/reject decisions
   AP-->>MR: final approved
   MR->>PO: Auto-create purchase order
   PO->>APV: payment_pending / partly_paid / paid
```

## Material Request Workflow (How To Use)

This is the current end-to-end procurement flow you can run in the app and by API.

1. Create and approve a Material Request.
2. Generate an RFQ from the approved request.
3. Add one or more vendor quotations.
4. Select a quotation and generate a PO.
5. Record payment (partial or full).
6. Receive items into inventory (allowed only after payment starts).
7. Track stage/progress from one endpoint.

### Stage Rules

- RFQ generation requires Material Request status = approved.
- PO generation requires at least one received quotation.
- Receiving requires PO status = partly_paid or paid.
- Receiving is blocked when PO status = payment_pending.

### Quick API Walkthrough

Use a valid token in all calls below.

1) Generate RFQ

```http
POST /api/workflow/material-requests/:materialRequestId/generate-rfq
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "vendorId": "<vendor-id>"
}
```

2) Add quotation

```http
POST /api/workflow/rfqs/:rfqId/add-quotation
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "quotedAmount": 350000,
   "quotedBy": "Acme Supplies",
   "notes": "Delivery in 5 days"
}
```

3) Generate PO from quotation

```http
POST /api/workflow/rfqs/:rfqId/generate-po
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "quotationIndex": 0
}
```

4) Record payment (partial or full)

```http
POST /api/workflow/pos/:poId/record-payment
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "amount": 150000,
   "paymentType": "partial",
   "paymentMethod": "bank_transfer"
}
```

5) Receive into inventory

```http
POST /api/workflow/pos/:poId/receive-items
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
   "receivedItems": [
      {
         "itemName": "Laptop",
         "quantityReceived": 5,
         "quantityType": "pcs",
         "condition": "excellent"
      }
   ],
   "storeLocation": {
      "locationName": "Main Warehouse"
   }
}
```

6) Check end-to-end progress

```http
GET /api/workflow/material-requests/:materialRequestId/progress
Authorization: Bearer <token>
```

### UI Entry Point

The workflow dashboard component is available in the frontend module:

- src/components/modules/MaterialRequestWorkflow.jsx

## Developer Quickstart

Common daily tasks for developers working on this repo.

### 1) Seed Data

```bash
cd server
node seed.js
```

Use this when bootstrapping a new local environment or restoring baseline module data.

### 2) Reset Local Database (MongoDB)

Option A: drop entire local database.

```bash
mongosh "mongodb://localhost:27017/ping" --eval "db.dropDatabase()"
```

Then reseed:

```bash
cd server
node seed.js
```

Option B: clear specific collections only (safer for partial resets).

```bash
mongosh "mongodb://localhost:27017/ping" --eval "db.materialrequests.deleteMany({}); db.purchaseorders.deleteMany({}); db.approvalrules.deleteMany({});"
```

### 3) Dev Run Checklist

```bash
# Terminal 1
cd server
npm run start

# Terminal 2
npm run dev
```

Verify:

- Backend health endpoint responds: GET /api/health
- Frontend loads at http://localhost:5173
- Login works and protected modules render

### 4) Manual Test Checklist (High Value)

- Auth:
   - Signup, login, token verification, logout
- Approval flow:
   - Submit request, approve level 1, approve final level, reject with reason
- Procurement:
   - Create material request, create direct PO, lock/unlock PO, PO approve/reject
- Finance/AP:
   - Filter AP list by status/date/amount, run partial payment then full payment
- Notifications:
   - Read single, clear all, verify badge updates
- Reporting:
   - Generate report and verify status transitions

### 5) Before Commit

- Run lint in root: npm run lint
- Smoke-test affected module pages
- Confirm no server startup errors in terminal logs

## Security Notes

- JWT-based authentication with protected routes
- Role-aware access controls for sensitive areas
- Password policy support and email verification flow
- Activity and audit logs for operational traceability

## Deployment

**Do not use a shared deployment for multiple companies yet.** The Tasks workspace
has organization scoping, but many legacy models and routes do not. Complete a
tenant-isolation migration and independent security review before using real
customer data. The intended architecture is one database and subdomain per
company, with existing legacy data retained by the default company. This
architecture and durable MongoDB-backed job coordination are not yet implemented.

For staging, run the API as a persistent Node.js web service (for example Render)
and host the Vite frontend as a static site. The Vercel serverless configuration
does not run the in-process scheduled jobs and is not a complete deployment.

1. Revoke and rotate the MongoDB credentials committed in `server/atlas-credentials.env`.
   Remove that file, uploaded objects under `server/storage`, and runtime logs
   `srv.err` and `srv.out` from Git tracking; review repository history and
   hosting access. `.gitignore` alone does not remove previously tracked files.
2. Create separate MongoDB Atlas databases and credentials for staging and
   production. Restrict network access and test database and file restores.
3. Configure a paid Render web service with root directory `server`, build
   command `npm ci`, start command `npm start`, and a pinned Node 24 version.
   Render supplies `PORT`. Set `NODE_ENV=production`, `MONGODB_URI`,
   `JWT_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL`, `EMAIL_HOST`, `EMAIL_PORT`,
   `EMAIL_USER`, `EMAIL_PASSWORD`, and `EMAIL_FROM` in the service's secret
   environment. `FRONTEND_URL` is the exact frontend origin.
4. New task uploads use MongoDB GridFS. Leave `STORAGE_PROVIDER` unset or set it
   to `gridfs`, and include the `uploadedFiles.files` and `uploadedFiles.chunks`
   collections in database backups and restore tests. Migrate existing uploads
   using the procedure below before removing legacy storage.
5. For Resend SMTP, verify a sender domain and set `EMAIL_HOST=smtp.resend.com`,
   `EMAIL_PORT=587`, `EMAIL_USER=resend`, `EMAIL_PASSWORD` to the Resend API key,
   and `EMAIL_FROM` to a verified sender address. Configure SPF and DKIM.
   For SMS, also configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and
   `TWILIO_PHONE_NUMBER`.
6. Configure a Render static site at the repository root with build command
   `npm ci && npm run build`, publish directory `dist`, and a rewrite from `/*`
   to `/index.html`. Set `VITE_API_BASE_URL` to the HTTPS API origin before
   building. Never put secrets in `VITE_` variables. Use related HTTPS subdomains
   and verify authentication cookies in supported browsers.
7. Start with one API instance. The in-process jobs are not coordinated across
   instances and can miss runs during downtime. Before scaling or relying on
   guaranteed delivery, move them to a durable, single-execution scheduler.
   Test login, email, uploads, downloads, realtime, scheduled jobs, and all
   business workflows in staging before production.

### Migrating existing task uploads to MongoDB

Back up MongoDB and the existing file storage first. Stop every API instance
and other processes that can change files for the duration of the migration.
Use the database and legacy storage for the environment being migrated; repeat
separately for each environment. For local files, retain `UPLOAD_STORAGE_DIR`
if used previously. For S3 files, retain the previous S3 endpoint, region and
credentials. Unset `STORAGE_PROVIDER` or set it to `gridfs` for the new API.

From `server`, run `npm run migrate:files` to check legacy files without
changing them. Resolve every reported failure, then run
`npm run migrate:files -- --apply`. The script verifies source size and checksum,
copies each file to GridFS, verifies the copy and only then updates its record.
It preserves the original files and can be rerun for remaining records.
Investigate any failures before restarting the API, and verify representative
downloads and database backups. Do not remove legacy files or their settings
until all records are migrated and restores have been tested. If an update
fails ambiguously, a verified but unreferenced GridFS copy may remain.

After migrating, deploy only the new API version: older versions cannot read
GridFS records. Migrating file records does not migrate unrelated files without
a database record, or complete the separate multi-company migration.

## Contributing

1. Create a branch from main.
2. Keep changes scoped to one feature/fix.
3. Run lint and smoke-test impacted modules.
4. Open a pull request with clear testing notes.

## License

MIT. See LICENSE.

## Maintainer

Emmanuel Clef (EmmaDeil)

---

# Frontend Reference

The sections below are the earlier frontend guide, kept for reference. Where it differs from the sections above, the sections above take precedence.

4. **Theme Toggle**
   - Click sun/moon icon in navbar
   - Preference saved automatically

5. **Notifications**
   - Bell icon shows unread count
   - Click to view notification center
   - Mark as read or clear all

### Keyboard Shortcuts

Coming soon! (Framework ready)

## 🏗️ Architecture

### Project Structure
```
Steps-CRM/
├── public/                 # Static assets
├── src/
│   ├── assets/            # Images, logos
│   ├── components/        # React components
│   │   ├── modules/      # Business modules
│   │   ├── auth/         # Authentication
│   │   ├── ErrorBoundary.jsx
│   │   ├── DashboardAnalytics.jsx
│   │   ├── NotificationCenter.jsx
│   │   ├── ThemeToggle.jsx
│   │   ├── Navbar.jsx
│   │   └── Module.jsx
│   ├── context/          # Global state
│   │   ├── AppContext.jsx
│   │   └── useAppContext.js
│   ├── services/         # API layer
│   │   └── api.js
│   ├── dashboard/        # Dashboard components
│   ├── App.jsx           # Root component
│   ├── main.jsx          # Entry point
│   ├── theme.css         # Theme variables
│   └── index.css         # Global styles
├── .env.example          # Environment template
├── package.json          # Dependencies
└── vite.config.js        # Vite configuration
```

### Component Hierarchy
```
App
├── ErrorBoundary
│   └── ClerkProvider
│       └── AppProvider
│           └── BrowserRouter
│               ├── Auth (/)
│               ├── Dashboard (/dashboard)
│               │   ├── Navbar
│               │   │   ├── ThemeToggle
│               │   │   ├── NotificationCenter
│               │   │   └── Search
│               │   ├── Module (List)
│               │   └── DashboardAnalytics
│               ├── Module (/modules)
│               └── Module (/modules/:id)
│                   └── [Dynamic Module Component]
```

## 🔌 API Integration

### API Service (`src/services/api.js`)

The centralized API service handles all HTTP requests:

```javascript
import { apiService } from './services/api';

// Example: Fetch attendance data
const response = await apiService.attendance.getAll();

// Example: Create transaction
await apiService.accounting.createTransaction({
  amount: 1000,
  type: 'income',
  description: 'Payment received'
});
```

### Available Endpoints

#### Attendance Module
- Authenticated employees check in with `POST /api/attendance` and check out with `POST /api/attendance/checkout`. `GET /api/attendance` returns their check-ins and the current Monday–Sunday week; Admin also sees today's team status. The week shows recorded duration and attendance alongside approved leave, work-from-home and half-day arrangements. Absence is inferred from the current schedule and employee profile, not stored historical schedules; unknown start dates or unverified leave are not treated as proven absence. Future and non-working days are not marked absent.
- The account email must match exactly one employee record. Only active employees can check in. One check-in per employee per attendance day is allowed; an open check-in must be closed before another, including overnight.
- Admin configures start time, IANA timezone, grace period, and working days in System Settings (defaults: 09:00 Africa/Lagos, 20 minutes, Monday-Friday). After the grace period, active employees without a check-in or verified approved leave are shown as absent; before it they are pending. Late employees count as present. Check-ins on non-working days are not marked late. This is a current-day calculation, not a historical absence record.
- Only leave requests submitted by an authenticated employee and approved by an Admin are treated as verified leave. Older approved requests and manually marked "On Leave" profiles are shown as unverified, not absent, until reviewed. Leave dates are inclusive calendar dates.
- Check-in and sign-in optionally request browser location; denial, opting out or unavailability does not block either. Audit entries record coordinates and reported accuracy or unavailability. Browser coordinates and user-agent strings are self-reported and do not prove physical presence. Only Admin can view location. Check-in audit entries remain active while the employee exists; employee deletion removes their check-in location from active and archived logs. User deletion removes their sign-in location and profile snapshots; deleting a linked employee also deletes that user. Externally downloaded backups must be managed separately.
- For directly connected deployments, new audit entries record the socket peer IP and ignore forwarded IP headers. A VPN or network gateway can still mask the device's real IP; a reverse proxy will appear as the peer and requires a separately designed trusted-proxy setup. Existing IPs, locations and actor identities cannot be reconstructed or verified retroactively. Failed login identities are account claims, not authenticated people; client-submitted events are labeled.
- New authenticated events snapshot account name, email, role, department, job title and supported uploaded profile pictures at event time. Photos are available only to authorized audit-log viewers via the protected photo endpoint, not embedded in log lists or exports. Old events and external image URLs cannot supply a historical photo. Images are stored per event and carried into archives, which can substantially increase database and backup size; plan retention and capacity accordingly.
- MongoDB must support transactions (replica set or sharded cluster) and index creation: check-in and audit logging, as well as user or employee deletion and sensitive-audit-data removal, must succeed together. User and employee deletion require an Admin. Attendance data from the old in-memory flow cannot be recovered; the legacy attendance collection and external service are not synchronized. External synchronization requires a documented API.
- New accounts remain pending until an Admin verifies the person's identity and activates them. Existing accounts must be reviewed before relying on email matching; activation alone does not verify email ownership.
- Attendance analytics show on-time and late check-ins for the last 28 days; they do not reconstruct historical absences or leave.
- Corrections use `GET/POST /api/attendance/regularizations` and Admin-only `POST /api/attendance/regularizations/:id/review`. Approved requests require the current record revision returned by the list endpoint. See [Attendance and Connectivity](#attendance-and-connectivity) for legacy migration.

#### Accounting Module
- `GET /api/accounting/transactions` - Get transactions
- `POST /api/accounting/transactions` - Create transaction
- `GET /api/accounting/stats` - Get financial stats

#### Inventory Module
- `GET /api/inventory` - Get inventory items
- `POST /api/inventory` - Create item
- `PUT /api/inventory/:id` - Update item
- `DELETE /api/inventory/:id` - Delete item

#### Analytics Module
- `GET /api/analytics/reports` - Get aggregated analytics reports and charts

#### HR Module
- `GET /api/hr/employees` - Get employees
- `POST /api/hr/employees` - Create employee
- `PUT /api/hr/employees/:id` - Update employee
- `GET /api/hr/stats` - Get HR stats

#### Facility Module
- `GET /api/facility/tickets` - Get maintenance tickets
- `POST /api/facility/tickets` - Create ticket
- `PUT /api/facility/tickets/:id` - Update ticket
- `GET /api/facility/stats` - Get facility stats

#### Finance Module
- `GET /api/finance/reports` - Get reports
- `POST /api/finance/reports/generate` - Generate report

#### Security Module
- `GET /api/security/logs` - Get security logs
- `GET /api/security/stats` - Get security stats

#### Admin Module
- `GET /api/admin/users` - Get all users
- `PUT /api/admin/users/:id` - Update user
- `GET /api/admin/system/stats` - System statistics

### Error Handling

All API calls automatically handle errors:
- 401: Session expired → Toast notification (no automatic logout)
- 403: Permission denied → Toast notification
- 404: Not found → Handled by component
- 500+: Server error → Toast notification
- No response (offline/server down): connectivity banner, automatic recovery, and GET retries

## Deployment reference

See the current [Deployment](#deployment) section above. A static frontend alone
does not provide the API, durable storage, or scheduled jobs.

## 📊 Performance

### Build Stats
- Main bundle: ~757 KB (227 KB gzipped)
- Code splitting: 8 lazy-loaded modules (1.7-4.8 KB each)
- CSS: ~237 KB (32 KB gzipped)
- Total initial load: ~260 KB gzipped

### Optimizations Implemented
- ✅ Lazy loading for modules
- ✅ Code splitting
- ✅ Tree shaking
- ✅ Minification
- ✅ Gzip compression
- ✅ React Suspense
- ✅ Memoization ready

## 🔒 Security

### Implemented Security Measures
- ✅ Environment variable protection
- ✅ JWT token auto-injection
- ✅ XSS protection (React built-in)
- ✅ CSRF protection via Clerk
- ✅ Secure authentication flow
- ✅ Role-based authorization
- ✅ Input validation ready
- ✅ HTTPS enforcement (production)

## 📝 Scripts

```bash
npm run dev      # Start development server
npm run build    # Build for production
npm run preview  # Preview production build
npm run lint     # Run ESLint
```

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit changes (`git commit -m 'Add AmazingFeature'`)
4. Push to branch (`git push origin feature/AmazingFeature`)
5. Open Pull Request

## 📄 License

MIT License - See LICENSE file for details

## 👥 Authors

- **Emmanuel Clef** - [EmmaDeil](https://github.com/EmmaDeil)

## 🙏 Acknowledgments

- Clerk for authentication
- Bootstrap for UI components
- Recharts for data visualization
- React team for the amazing framework

## 📞 Support

- **Issues:** https://github.com/EmmaDeil/Steps-CRM-tool/issues
- **Discussions:** https://github.com/EmmaDeil/Steps-CRM-tool/discussions

---

**Built with ❤️ using React 19 & Vite**

*Last Updated: November 5, 2025*

Last updated: September 16, 2026
