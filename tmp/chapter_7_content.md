# CHAPTER 7: IMPLEMENTATION DETAILS

This chapter provides a technical deep-dive into the codebase, API architecture, and the operational logic used to maintain the TPBanking platform.

## 7.1 CODE STRUCTURE & ORGANIZATION

The platform follows a **Feature-Driven Modular Monolith** architecture. This ensures that bounded contexts (Accounts, Ledger, Merchant) are isolated while sharing the same runtime and database for simplicity.

### 7.1.1 Directory Layout
```text
src/
├── admin/          # Admin-only services and portals
├── middleware/     # Global security (JWT, RBAC)
├── modules/        # Bounded Contexts (Domains)
│   ├── ledger/     # The Source of Truth (Immutability logic)
│   ├── merchant/   # Merchant profiles, payment links, webhooks
│   └── models.ts   # Core Sequelize model definitions
└── routes/         # API Endpoint controllers (REST)
```

### 7.1.2 Domain Isolation
Each module in `src/modules/` is responsible for its own business logic. Inter-module communication is done through well-defined service functions (e.g., `ledger.service.ts`) rather than direct database manipulation across domains.

---

## 7.2 API CONTRACTS & SCHEMA

The platform utilizes a strictly typed RESTful API. Below is the primary contract for external fund movement.

### 7.2.1 Transaction Initiation (Example)
**`POST /api/banking/transfer`**
- **Auth:** Required (JWT)
- **Request Body:**
```json
{
  "toAccountNumber": "TP-8829-2231",
  "amount": "250.00",
  "description": "Invoice #492"
}
```
- **Response (200 OK):**
```json
{
  "message": "Transfer successful",
  "newBalance": "₹12,450.00"
}
```

---

## 7.3 WEBHOOK IMPLEMENTATION

Webhooks allow merchants to receive real-time notifications when a `payment_link` is successfully paid by a user.

### 7.3.1 Delivery Logic
1. **Event Trigger:** A transaction is committed in the Ledger.
2. **Outbox Pattern:** A webhook job is queued in the background.
3. **Payload Construction:**
```json
{
  "event": "payment.succeeded",
  "timestamp": "2024-04-15T12:00:00Z",
  "data": {
    "linkCode": "AE82F1",
    "amount": 50000,
    "currency": "INR",
    "status": "PAID"
  },
  "signature": "hmac_sha256_result"
}
```
4. **Retry Strategy:** Back-off retries are attempted if the merchant server returns anything other than `200 OK`.

---

## 7.4 SETTLEMENT BATCH PROCESSING

Settlement is the process of moving funds from the Merchant's temporary holding account to their bank-linked account.

### 7.4.1 End-of-Day (EOD) Reconciliation
The platform runs a batch process at `00:00 UTC` every day:
1. **Aggregation:** Sum all `PAID` payment links for a merchant.
2. **Fee Deduction:** Calculate platform fees and tax (GST).
3. **Ledger Posting:** 
   - Move amount from `SYSTEM_CONTROL` to `MERCHANT_FINAL`.
   - Record settlement ID in the ledger for 100% auditability.
4. **Finalization:** Mark all participating `ledger_entries` as settled.

---

## 7.5 DEPLOYMENT ARCHITECTURE

The platform is designed for containerized deployment to ensure consistency across environments.

### 7.5.1 Deployment Stack
- **Runtime:** Node.js (Express.js) + TypeScript.
- **Persistence:** SQLite (Development) / PostgreSQL (Production).
- **Orchestration:** Docker Compose or Kubernetes (K8s) for scaling.
- **Monitoring:** Integrated logging with Winston/Morgan for security and performance tracking.

[INSERT IMAGE: Deployment Architecture Diagram]
*Figure 7.1: Production topology showing App, Database, and Load Balancer*
