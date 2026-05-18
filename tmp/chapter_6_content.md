# CHAPTER 6: SECURITY ARCHITECTURE

Security is integrated into every layer of the TPBanking platform. This chapter outlines the multi-layered defense strategy used to protect financial data, prevent unauthorized access, and ensure the integrity of external merchant integrations.

## 6.1 AUTHENTICATION & IDENTITY

The platform utilizes a dual-authentication strategy tailored to different access patterns:

1. **User/Admin (JWT-based):** For portal-based access, the system uses JSON Web Tokens (JWT) with restricted scopes. Tokens are short-lived, requiring periodic refresh.
2. **Merchant/S2S (API Key-based):** For Server-to-Server (S2S) communication, merchants use a secure API Key (`tpmp_...`) generated via a cryptographically secure random number generator.

### 6.1.1 API Key Management
API keys are never shared and can be rotated instantly by the merchant via the Merchant Portal.
- **Storage:** Keys are hashed in transit and stored at rest with high-entropy unique identifiers.
- **Scope:** Keys are tied to dynamic roles that restrict access to specific merchant-id resources only.

---

## 6.2 MERCHANT GATEWAY SECURITY

External API requests to the TPBanking Gateway require more than just an API Key to ensure proof-of-possession and prevent tampering.

### 6.2.1 HMAC Request Signing
Each state-changing request (e.g., creating a refund) must be signed using an **HMAC-SHA256 signature**.
- **Process:** The client constructs a canonical string from the request body, timestamp, and nonce, then signs it using their secret API Key.
- **Verification:** The TPBanking gateway re-calculates the signature. If they do not match, the request is rejected with a `401 Unauthorized` status.

### 6.2.2 Timestamp Validation & Nonces
To prevent **Replay Attacks**, the gateway enforces strict request freshness:
1. **Timestamp Check:** Requests with a `X-TP-Timestamp` differing by more than 5 minutes from the server time are rejected.
2. **Nonce Verification:** Every request must include a unique `X-TP-Nonce`. The gateway caches used nonces for the duration of the timestamp window (5 minutes). Duplicate nonces result in a `429 Too Many Requests` or `409 Conflict`.

---

## 6.3 LEDGER AUDIT LOGGING

The core of the system's "Auditability First" principle is the **Ledger Domain**.

[INSERT IMAGE: Security Layers Diagram]
*Figure 6.1: Multi-layer security stack from Gateway to Ledger*

### 6.3.1 Immutable Audit Trail
Every financial transaction is logged in the `ledger_entries` table. This serves as the ultimate source of truth for security audits:
- **Linked Context:** Every entry carries a `transactionRef` and `accountId`.
- **System Constraints:** Database-level triggers and Sequelize hooks are in place to prevent any `UPDATE` or `DELETE` operations on the ledger, making it a forensic-grade audit log.

### 6.3.2 Sensitive Data Sanitization
The platform strictly follows PCI-DSS and local compliance guidelines:
- **No PII in Logs:** Logs exclude sensitive data like `passwordHash` or full PII.
- **Censored Fields:** Only relevant metadata for debugging and reconciliation is persisted in clear text.

---

## 6.4 SYSTEM-LEVEL SECURITY

1. **Database Encryption:** SQLite databases (and production RDS/Postgres equivalents) use AES-256 encryption at rest.
2. **CORS & Rate Limiting:** All API endpoints are protected by tight Cross-Origin Resource Sharing (CORS) policies and IP-based rate limiting to mitigate DDoS attempts.
3. **Role-Based Access Control (RBAC):** Every route is protected by a `requireRole` middleware, ensuring that Merchants cannot access Admin resources and vice versa.
