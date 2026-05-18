# CHAPTER 9: CHALLENGES & SOLUTIONS

Developing a bank-grade platform like TPBanking presents unique architectural and operational challenges. This chapter outlines the most significant roadblocks encountered during development and the engineering solutions applied to resolve them.

## 9.1 CHALLENGE 1: RACE CONDITIONS ON DERIVED BALANCES

**The Problem:** Because balances are not stored in a column, but derived from the ledger, simultaneous transactions for the same account could lead to "phantom funds" if two processes read the same state and both conclude that sufficient funds exist.

**The Solution:** 
1.  **Row-Level Locking:** Using Sequelize `transaction` with a `LOCK UPDATE` strategy on the account row before reading the ledger.
2.  **Sequential Write Serialization:** Enforcing a strict write-order in the database to ensure the second transaction reads the ledger state committed by the first.

---

## 9.2 CHALLENGE 2: DISTRIBUTED TRANSACTION MANAGEMENT

**The Problem:** Moving funds between the **Payment Gateway** (external) and the **Ledger** (internal) requires atomic consistency. If the payment link is marked 'PAID' but the ledger write fails, the system is out of sync.

**The Solution:**
1.  **Atomic Cross-Domain Transactions:** Leveraging the Modular Monolith's shared database to wrap both the `PaymentLink` update and the `LedgerEntry` creation in a single Sequelize transaction.
2.  **State Reversion logic:** If any part of the cross-domain operation fails, the entire block rolls back, ensuring the link remains 'ACTIVE'.

---

## 9.3 CHALLENGE 3: REST ENFORCEMENT & IDEMPOTENCY

**The Problem:** In unstable network environments (e.g., mobile banking), users may tap "Transfer" multiple times. Without protection, this could result in duplicate fund movements.

**The Solution:**
1.  **Transaction Reference Keys:** Requiring a unique `transactionRef` for every ledger posting.
2.  **Database Invariants:** The `ledger_entries` table has a `UNIQUE` constraint on the `transactionRef` column. The database itself rejects any attempt to post a duplicate ID, throwing a `UniqueConstraintError` which the API captures to return the original success message safely.

---

## 9.4 CHALLENGE 4: PERFORMANCE OPTIMIZATION (SCALING THE LEDGER)

**The Problem:** As the `ledger_entries` table grows into the millions, calculating a user's balance by summing all rows in real-time becomes computationally expensive and increases latency.

**The Solution:**
1.  **Snapshotting (Planned):** Implementing a "snapshot" table that stores a verified balance as of a specific ledger ID. The system then only needs to sum entries *since* the last snapshot.
2.  **Read-Only Replicas:** Routing balance inquiry queries to read-replicas in a production PostgreSQL environment to reduce the load on the primary write engine.

---

## 9.5 CHALLENGE 5: SYSTEM VISIBILITY & DEBUGGING

**The Problem:** Debugging a double-entry ledger requires tracing funds across multiple rows. Finding the "other side" of an entry in a massive table can be difficult.

**The Solution:**
1.  **Contra-Linkage:** Every ledger entry includes a `description` or `metadata` field that explicitly links the primary entry to its contra-entry ID.
2.  **Audit Dashboard:** An internal Admin tool that automatically groups related ledger rows into "Logical Transactions" for easy forensic analysis.
