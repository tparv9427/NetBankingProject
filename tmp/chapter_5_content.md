# CHAPTER 5: CORE BANKING MODULES

This chapter details the implementation of the core banking modules within the TPBanking platform. These modules form the backbone of the platform's financial integrity, leveraging the ledger-first architecture to ensure every transaction is immutable, auditable, and contextually rich.

## 5.1 TRANSACTION PROCESSING MODULE

The Transaction Processing module is the engine of the platform. Unlike traditional systems that update a mutable 'balance' column, TPBanking records every financial event as a set of ledger entries.

### 5.1.1 Ledger-First Principles
The module adheres to the following strict invariants:
1. **Double-Entry Integrity:** Every transaction generates at least two balanced entries (Debit and Credit).
2. **Immutability:** Once a ledger entry is written, it can never be modified or deleted. Correction is performed only through counter-entries.
3. **Atomic Operations:** All ledger writes are wrapped in database transactions to prevent partial state updates.

### 5.1.2 Implementation Logic
The core logic resides in `src/modules/ledger/ledger.service.ts`. Below is the consolidated logic for internal fund movement:

[INSERT IMAGE: Transaction Processing Flow Diagram]
*Figure 5.1: High-level flow of transaction initiation to ledger finalization*

```typescript
// Example: Core Transaction Logic (Simplified)
export async function deposit(accountId: string, amount: number) {
  return await sequelize.transaction(async (t) => {
    // 1. Validate Account Status
    // 2. Calculate New Derived Balance
    // 3. Post CREDIT to User Account
    // 4. Post DEBIT to Internal Contra Account (Double-Entry)
  });
}
```

---

## 5.2 ACCOUNT MANAGEMENT MODULE

The Account Management module manages the lifecycle of users and their financial containers (accounts).

### 5.2.1 Data Architecture
The system separates the **User Identity** (Authentication/KYC) from the **Account Instrument** (Ledger Container).

[INSERT IMAGE: Account Management Module Architecture]
*Figure 5.2: Relationship between Users, KYC status, and multiple Account instruments*

### 5.2.2 Balance Derivation
A critical architectural decision is the total elimination of a "balance" field. Balances are calculated in real-time or through optimized sum-queries:

```typescript
export async function getBalance(accountId: string): Promise<number> {
  const entries = await LedgerEntry.findAll({ where: { accountId } });
  return entries.reduce((sum, e) => {
    return e.entryType === 'CREDIT' ? sum + e.amount : sum - e.amount;
  }, 0);
}
```
This ensures that the balance is always a direct reflection of the physical audit trail.

---

## 5.3 TRANSFER ORCHESTRATION

Transfer Orchestration handles the movement of funds between two different accounts within the platform.

### 5.3.1 The 4-Row Atomic Transfer
To maintain full auditability for both regional parties in a transfer, the system generates **four** ledger entries in a single atomic block:
1. **DEBIT Sender:** Reduces sender balance.
2. **CREDIT Sender-Contra:** Balances the sender's debit.
3. **CREDIT Receiver:** Increases receiver balance.
4. **DEBIT Receiver-Contra:** Balances the receiver's credit.

[INSERT IMAGE: Fund Transfer Sequence Diagram]
*Figure 5.3: Sequence of events for a P2P transfer between two accounts*

### 5.3.2 Implementation Example
```typescript
/** Transfer between two accounts — atomically posts 4 ledger rows */
export async function transfer(fromAcc, toAcc, amount, description) {
  return await sequelize.transaction(async (t) => {
    // Check sufficient funds on source (Derived)
    // Create DEBIT row for Sender
    // Create CREDIT row for Sender Contra
    // Create CREDIT row for Receiver
    // Create DEBIT row for Receiver Contra
  });
}
```

---

## 5.4 FUND MOVEMENT & SETTLEMENT

Fund movement extends beyond simple transfers to include Merchant Payouts and Payment Gateway settlements.

1. **Merchant Settlement:** Transactions are initially recorded as 'POSTED' and are finalized during the EOD (End of Day) settlement run.
2. **Idempotency Keys:** Every movement requires a unique `transactionRef` to prevent duplicate processing in case of network retries.
3. **Auditability:** Every fund movement is linked to the initiating session and user identity, providing a 360-degree view of money flow.
