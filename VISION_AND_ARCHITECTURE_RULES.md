# VISION_AND_ARCHITECTURE_RULES.md

## Long-Term Vision
TPBanking is a bank-grade, production-optimized financial platform designed to provide a secure, auditable, and universal foundation for all monetary operations within and beyond the TP-Ecosystem. Its purpose is to act as a high-integrity financial engine that provides real-world banking services (Ledger, Accounts, Transfers, Settlement) and a universal payment gateway. 

Unlike simple digital wallets or demo systems, TPBanking is built on strict regulatory-compliant architectural principles, ensuring every cent is accounted for, every transaction is immutable, and every movement of money is backed by an auditable ledger entry.

## Ecosystem Role
TPBanking serves as the central financial pillar of a multi-platform ecosystem. 
- It operates as an independent, platform-first partner to other services like TPCart and TPLogistics.
- It provides no "internal-only" shortcuts or special access to domestic ecosystem products.
- It treats all integrating entities, whether internal (e.g., TPCart) or external third-party merchants, as equal partners who must interact via public, signed, and contracted APIs.

## Non-Negotiable Architectural Rules

### 1. Ledger-First Accounting
The Ledger is the absolute and only source of truth. No financial event occurs without a corresponding ledger entry. The system does not "know" about money unless it is written in the Ledger.

### 2. Derived Balances
Account balances are never persisted as mutable fields. A balance is always a derived value calculated by aggregating the immutable entries in the Ledger. This ensures that the balance can always be reconstructed and verified from the audit trail.

### 3. Immutable Financial Records
Once a transaction is POSTED or SETTLED, it cannot be modified or deleted. Any corrections or reversals must be handled through new, counter-balancing ledger entries to maintain a perfect audit history.

### 4. Strict Domain Isolation
Each domain (Ledger, Accounts, Banking Core, Gateway) is a sovereign boundary. A domain manages its own state and logic. Domains communicate only through well-defined APIs.

### 5. No Cross-Domain Database Access
Directly querying or joining tables from another domain's database is strictly forbidden. All data sharing must occur via API calls or asynchronous events. This prevents tight coupling and ensures independent scalability.

### 6. Universal Idempotency
Every operation involving the movement of money or the creation of records must be idempotent. This guarantees that duplicate requests (due to network retries or system failures) result in the exact same outcome without duplicating financial effects.

### 7. Explicit Transaction State Machines
Money movement follows a strict, transition-validated state machine (e.g., INITIATED -> POSTED -> SETTLED). Transitions are atomic and irreversible once they reach a terminal state.

### 8. Public vs. Internal API Separation
The Platform Gateway manages external traffic, rate limiting, and authentication. Internal services are shielded from the public internet and interact with each other via internal APIs that follow the same contract-first rigor as public ones.

### 9. Gateway/Bank Separation
The Payment Gateway is a cryptographic mediator and witness. It authorizes intent and verifies signatures, but it never "owns" or mutates money. Only the Banking Core and Ledger domains have the authority to move value.

### 10. Security Before Convenience
Architectural decisions will always prioritize security, auditability, and integrity over development speed or user convenience. If a feature compromises a banking invariant, it will not be implemented.

## Domain Ownership & Integration Principles
- **Ledger Domain:** Owns the double-entry records and transaction atomicity.
- **Accounts Domain:** Owns identity, account lifecycle, and KYC levels; it does not move money.
- **Banking Core:** Orchestrates the validation of transfers, limit checks, and ledger coordination.
- **Compliance Domain:** Responsible for velocity checks, audit trails, and anti-fraud observation without blocking core logic.
- **Gateway Domain:** Handles merchant authentication, payment intents, and cryptographic proof.

## Anti-Patterns (Forbidden)
- **Shared Databases:** Multiple domains sharing a single schema or database instance.
- **Direct Balance Mutation:** Using `UPDATE accounts SET balance = balance + X`.
- **Gateway-Managed Balances:** Allowing the Gateway to track how much money a merchant has.
- **Skipping Ledger Entries:** Performing "logical transfers" without writing to the ledger first.
- **Implicit Trust:** Assuming a request from TPCart is valid just because it is an "internal" product.
- **Hidden APIs:** Creating "backdoor" APIs for preferred partners that skip standard validation or auditing.
- **Hard-Coded Integration:** Coupling TPBanking logic directly to TPCart's product structures.

## Enforcement Protocol
This document serves as the single source of truth for all design and implementation decisions. Every request will be validated against these rules:
- **Alignment:** Proceed with implementation.
- **Partial Violation:** Clearly explain the conflict and require explicit confirmation.
- **Direct Violation:** Refuse implementation if it breaks core banking invariants.
