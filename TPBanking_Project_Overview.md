# 🏦 TPBanking — Full-Stack Digital Banking Platform

> **Project Prototype Overview**
> Prepared for: GTU Internship Viva Examination (Course 3180701)
> Developer: Parv Talati | Date: 18 May 2026
> Live at: `http://localhost:8002`

---

## 1. Executive Summary

**TPBanking** is a production-grade, full-stack digital banking platform that simulates real-world core banking operations. It implements a **double-entry accounting ledger**, **KYC-gated onboarding**, **multi-role authentication**, and a **merchant payment ecosystem** — all within a single, cohesive TypeScript application.

The system is architected around **four independent portals** served from a unified backend, each targeting a distinct user persona:

| Portal | URL | Target User |
|--------|-----|-------------|
| 🏦 Banking Portal | `/` | End-user customers |
| 👤 User Portal | `/user-portal` | Registered account holders |
| 🏪 Merchant Portal | `/merchant` | Business/merchant accounts |
| 🛡️ Admin Panel | `/admin/` | System administrators |

---

## 2. Technology Stack

### Backend
| Technology | Version | Purpose |
|------------|---------|---------|
| **Node.js** | 20.x | Runtime environment |
| **TypeScript** | 5.2 | Type-safe backend logic |
| **Express.js** | 4.18 | HTTP server & REST API framework |
| **Sequelize** | 6.33 | ORM for database operations |
| **SQLite** | 3 | Embedded relational database |
| **JWT (jsonwebtoken)** | 9.0 | Stateless authentication tokens |
| **bcryptjs** | 2.4 | Password hashing (12 salt rounds) |
| **uuid** | 9.0 | UUID v4 primary keys |
| **dotenv** | 16.3 | Environment variable management |
| **CORS** | 2.8 | Cross-origin resource sharing |

### Frontend
| Technology | Purpose |
|------------|---------|
| **Vanilla HTML/CSS/JS** | All 4 portal SPAs — no framework dependency |
| **CSS Custom Properties** | Dark-themed design system with variables |
| **Fetch API** | REST client for all API communication |

### Development Tools
| Tool | Purpose |
|------|---------|
| **ts-node** | Direct TypeScript execution |
| **nodemon** | Hot-reload on file changes |
| **Jest + ts-jest** | Unit testing framework |

---

## 3. System Architecture

```mermaid
graph TB
    subgraph "Client Layer (Browser)"
        BP["🏦 Banking Portal<br/>index.html"]
        UP["👤 User Portal<br/>user-portal.html"]
        MP["🏪 Merchant Portal<br/>merchant.html"]
        PP["💳 Pay Page<br/>pay.html"]
        AP["🛡️ Admin Panel<br/>admin/index.html"]
    end

    subgraph "Express.js Server (Port 8002)"
        MW["Middleware Layer<br/>CORS · JSON Parser · Static Files"]
        
        subgraph "API Routes"
            AUTH["/api/auth<br/>Login · Register"]
            BANK["/api/banking<br/>Deposit · Withdraw · Transfer"]
            MERCH["/api/merchant<br/>Profile · Links · Stats"]
            PAY["/api/pay<br/>Payment Link Processing"]
            ADMIN["/admin-api/*<br/>KYC · Users · Ledger · Stats"]
        end
        
        subgraph "Auth Middleware"
            JWT_MW["JWT Verification<br/>requireAuth()"]
            ROLE_MW["Role Guard<br/>requireRole()"]
            ADMIN_MW["Admin Guard<br/>requireAdmin()"]
        end
        
        subgraph "Business Logic"
            LS["Ledger Service<br/>Double-Entry Engine"]
        end
    end

    subgraph "Data Layer"
        DB["SQLite Database<br/>banking.sqlite"]
    end

    BP & UP & MP & PP --> MW
    AP --> MW
    MW --> AUTH & BANK & MERCH & PAY & ADMIN
    AUTH & BANK & MERCH & PAY --> JWT_MW --> ROLE_MW
    ADMIN --> ADMIN_MW
    BANK & MERCH & PAY --> LS
    LS --> DB
    AUTH & ADMIN --> DB
```

### Architecture Decisions

1. **Monolithic Server**: All portals and APIs are served from a single Express instance — simplifies deployment, eliminates CORS issues, and shares the database connection pool.
2. **SPA Approach**: Each portal is a self-contained HTML file with embedded CSS & JS — zero build step, instant load, and easy to demonstrate.
3. **SQLite**: Chosen for portability (single file, no server process) — ideal for a demonstration prototype that can run on any machine without database setup.

---

## 4. Database Schema

### Entity-Relationship Diagram

```mermaid
erDiagram
    USERS {
        UUID id PK
        STRING full_name
        STRING email UK
        STRING phone
        STRING password_hash
        ENUM role "USER | MERCHANT | ADMIN"
        ENUM kyc_status "PENDING | APPROVED | REJECTED"
        TEXT kyc_notes
        DATE created_at
        DATE updated_at
    }
    
    ACCOUNTS {
        UUID id PK
        UUID user_id FK
        STRING account_number UK
        ENUM type "CHECKING | MERCHANT"
        ENUM status "ACTIVE | FROZEN | CLOSED"
        DATE created_at
        DATE updated_at
    }
    
    LEDGER_ENTRIES {
        UUID id PK
        STRING transaction_ref "Groups DEBIT+CREDIT pair"
        UUID account_id FK
        ENUM entry_type "DEBIT | CREDIT"
        INTEGER amount "Stored in cents"
        STRING description
        INTEGER balance_after "Running balance in cents"
        DATE created_at
    }
    
    MERCHANT_PROFILES {
        UUID id PK
        UUID user_id FK UK
        STRING business_name
        ENUM business_category
        STRING gst_number
        TEXT business_address
        STRING webhook_url
        STRING api_key UK
        ENUM status "ACTIVE | SUSPENDED"
        INTEGER total_volume_cents
        INTEGER settlement_delay "Hours"
    }
    
    PAYMENT_LINKS {
        UUID id PK
        UUID merchant_id FK
        STRING title
        TEXT description
        INTEGER amount_cents
        STRING currency "INR"
        ENUM status "ACTIVE | PAID | EXPIRED | CANCELLED"
        UUID paid_by_user_id FK
        DATE paid_at
        DATE expires_at
        STRING link_code UK
    }
    
    USERS ||--o{ ACCOUNTS : "has many"
    ACCOUNTS ||--o{ LEDGER_ENTRIES : "has many"
    USERS ||--o| MERCHANT_PROFILES : "has one"
    MERCHANT_PROFILES ||--o{ PAYMENT_LINKS : "creates"
    USERS ||--o{ PAYMENT_LINKS : "pays"
```

### Key Design Decisions

- **UUIDs as Primary Keys** — Prevents sequential ID guessing attacks; globally unique identifiers.
- **Amounts in Cents (Integer)** — Avoids floating-point precision errors. `₹1,234.56` is stored as `123456`.
- **Immutable Ledger** — `ledger_entries` has Sequelize hooks that **throw errors** on `UPDATE` or `DELETE` — enforcing true audit trail immutability.
- **No Stored Balance** — Account balance is **always computed** from the sum of ledger entries at query time. This guarantees consistency.

---

## 5. The Portals — Detailed Walkthrough

### 5.1 🏦 Banking Portal (`/`)

The landing page and primary customer-facing interface.

![Banking Portal Login Page](C:/Users/talat/.gemini/antigravity/brain/bcfcacf0-abd8-4fec-9103-f8f27aebec84/banking_login.png)

**Features:**
- Secure login with email & password
- New account registration (auto-enters KYC queue)
- Role selection: User or Merchant
- KYC status feedback (pending users see a waiting message)

**User Flow:**
1. New user clicks "Request Account"
2. Fills registration form → creates user with `kycStatus: PENDING`
3. Admin reviews and approves via Admin Panel
4. On approval, a bank account number is auto-generated (e.g., `TP-50188130`)
5. User can now log in and access the User Portal

---

### 5.2 👤 User Portal (`/user-portal`)

The authenticated customer banking dashboard.

![User Portal](C:/Users/talat/.gemini/antigravity/brain/bcfcacf0-abd8-4fec-9103-f8f27aebec84/user_portal.png)

**Features:**
| Feature | Description |
|---------|-------------|
| **Dashboard** | Account overview with real-time balance |
| **Deposit** | Add funds to account (CREDIT ledger entry) |
| **Withdrawal** | Withdraw funds with balance check (DEBIT ledger entry) |
| **Fund Transfer** | Transfer to any account number |
| **Transaction History** | Chronological list of all movements |
| **Profile** | View KYC status, account details |

**API Endpoints Used:**
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/banking/dashboard` | Account overview |
| GET | `/api/banking/transactions` | Transaction history |
| POST | `/api/banking/deposit` | Deposit funds |
| POST | `/api/banking/withdraw` | Withdraw funds |
| POST | `/api/banking/transfer` | Transfer to another account |
| GET | `/api/banking/profile` | User profile & KYC details |

---

### 5.3 🏪 Merchant Portal (`/merchant`)

A specialized portal for business accounts with payment link generation capabilities.

![Merchant Portal](C:/Users/talat/.gemini/antigravity/brain/bcfcacf0-abd8-4fec-9103-f8f27aebec84/merchant_portal.png)

**Features:**
| Feature | Description |
|---------|-------------|
| **Business Profile** | Business name, category (Retail/Food/Tech/etc.), GST number |
| **API Key Management** | Auto-generated key (`tpmp_...`), regeneration support |
| **Payment Links** | Create shareable payment URLs with fixed amounts |
| **Revenue Dashboard** | Total revenue, monthly revenue, paid link count |
| **Transaction Ledger** | Merchant-specific transaction history |
| **Payouts** | Transfer merchant funds to any bank account |
| **Webhook Config** | URL for payment notifications |

**Payment Link Flow:**
```mermaid
sequenceDiagram
    participant M as Merchant
    participant API as TPBanking API
    participant C as Customer
    participant L as Ledger
    
    M->>API: POST /api/merchant/payment-links
    API-->>M: { linkCode: "A1B2C3D4" }
    M->>C: Share link: /pay/A1B2C3D4
    C->>API: GET /api/pay/A1B2C3D4
    API-->>C: Show payment details
    C->>API: POST /api/pay/A1B2C3D4/pay (with JWT)
    API->>L: transfer(customer → merchant, amount)
    L->>L: 4 ledger rows (atomically)
    API-->>C: Payment successful ✅
    API->>API: Mark link as PAID
```

**Merchant API Endpoints:**
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/merchant/profile` | Business profile & balance |
| PATCH | `/api/merchant/profile` | Update business details |
| POST | `/api/merchant/regen-api-key` | Regenerate API key |
| GET | `/api/merchant/stats` | Revenue & link statistics |
| GET | `/api/merchant/transactions` | Transaction history |
| POST | `/api/merchant/payment-links` | Create payment link |
| GET | `/api/merchant/payment-links` | List all links |
| DELETE | `/api/merchant/payment-links/:id` | Cancel a link |
| POST | `/api/merchant/withdraw` | Payout to account |

---

### 5.4 🛡️ Admin Panel (`/admin/`)

The administrative control center for the entire banking platform.

#### Admin Login
![Admin Login](C:/Users/talat/.gemini/antigravity/brain/bcfcacf0-abd8-4fec-9103-f8f27aebec84/admin_login.png)

#### Admin Dashboard
![Admin Dashboard](C:/Users/talat/.gemini/antigravity/brain/bcfcacf0-abd8-4fec-9103-f8f27aebec84/admin_dashboard.png)

**Dashboard KPIs:**
- Total Registered Users
- Pending KYC Applications
- Total Bank Accounts
- Total Transactions
- Total Volume (₹)

#### KYC Management
- View all pending, approved, and rejected applications
- One-click **Approve** (auto-creates bank account) or **Reject** with notes
- Badge counter shows pending applications count

#### User Management
![All Users](C:/Users/talat/.gemini/antigravity/brain/bcfcacf0-abd8-4fec-9103-f8f27aebec84/admin_users.png)

- Complete user registry with search
- View each user's accounts and balances
- KYC status indicators with color coding
- Role badges (USER / MERCHANT / ADMIN)

#### Transaction Ledger (Audit Trail)
![Transaction Ledger](C:/Users/talat/.gemini/antigravity/brain/bcfcacf0-abd8-4fec-9103-f8f27aebec84/admin_ledger.png)

- **Read-only, immutable** audit trail
- Filters by entry type (DEBIT/CREDIT)
- Search by description or account
- Shows: Date, Ref, Account Number, Owner, Type, Amount, Description
- Color-coded: DEBIT in red, CREDIT in green

**Admin API Endpoints:**
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/admin-api/auth/login` | Admin login (separate JWT) |
| GET | `/admin-api/stats` | Dashboard statistics |
| GET | `/admin-api/kyc` | KYC application list |
| PATCH | `/admin-api/kyc/:id/approve` | Approve + auto-create account |
| PATCH | `/admin-api/kyc/:id/reject` | Reject with reason |
| GET | `/admin-api/users` | All users with accounts |
| GET | `/admin-api/ledger` | Immutable ledger view |

---

## 6. Core Engine: Double-Entry Ledger

The ledger service is the **heart of TPBanking** — every financial operation is recorded as a balanced pair of DEBIT and CREDIT entries.

### Principles

| Principle | Implementation |
|-----------|---------------|
| **Double-Entry** | Every event posts exactly 2 rows (DEBIT + CREDIT) |
| **Immutability** | Sequelize hooks throw on `UPDATE` / `DELETE` |
| **Computed Balances** | Balance = `SUM(CREDITS) - SUM(DEBITS)` — never stored |
| **Atomicity** | All operations wrapped in `sequelize.transaction()` |
| **Cents Storage** | Amounts stored as integers (cents) — no floating-point errors |
| **Transaction Ref** | UUID groups related entries for audit |

### Operations

```
┌─────────────────────────────────────────────────────────┐
│  DEPOSIT (₹1,000)                                       │
│  ┌─────────────┬────────┬──────────┬───────────────┐    │
│  │ Entry Type  │ Amount │ Account  │ Description   │    │
│  ├─────────────┼────────┼──────────┼───────────────┤    │
│  │ CREDIT      │ 100000 │ User A   │ Deposit       │    │
│  │ DEBIT       │ 100000 │ User A   │ [CONTRA]      │    │
│  └─────────────┴────────┴──────────┴───────────────┘    │
├─────────────────────────────────────────────────────────┤
│  TRANSFER (₹500 from A → B)                             │
│  ┌─────────────┬────────┬──────────┬───────────────┐    │
│  │ DEBIT       │ 50000  │ User A   │ Transfer out  │    │
│  │ CREDIT      │ 50000  │ User A   │ [CONTRA]      │    │
│  │ CREDIT      │ 50000  │ User B   │ Transfer in   │    │
│  │ DEBIT       │ 50000  │ User B   │ [CONTRA]      │    │
│  └─────────────┴────────┴──────────┴───────────────┘    │
└─────────────────────────────────────────────────────────┘
```

### Balance Computation (Code)
```typescript
export async function getBalance(accountId: string): Promise<number> {
  const entries = await LedgerEntry.findAll({ where: { accountId } });
  return entries.reduce((sum, e) => {
    if (e.description.startsWith('[CONTRA]')) return sum;
    return e.entryType === 'CREDIT' ? sum + e.amount : sum - e.amount;
  }, 0);
}
```

---

## 7. Authentication & Security

### Authentication Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    participant JWT as JWT Module
    participant DB as Database

    C->>S: POST /api/auth/login {email, password}
    S->>DB: Find user by email
    DB-->>S: User record
    S->>S: bcrypt.compare(password, hash)
    alt Valid credentials
        S->>S: Check KYC status
        alt KYC Approved (or Admin)
            S->>JWT: signToken({userId, email, role, accountId})
            JWT-->>S: Bearer token (8h expiry)
            S-->>C: 200 {token, user, accountId}
        else KYC Pending/Rejected
            S-->>C: 403 {error: "Pending KYC"}
        end
    else Invalid
        S-->>C: 401 {error: "Invalid credentials"}
    end
```

### Security Measures

| Layer | Measure | Details |
|-------|---------|---------|
| **Passwords** | bcrypt hashing | 12 salt rounds |
| **Auth Tokens** | JWT (HS256) | 8-hour expiry for users, 12-hour for admins |
| **Role Guards** | Middleware chain | `requireAuth → requireRole('USER')` |
| **Admin Isolation** | Separate auth middleware | `requireAdmin()` — checks `role === 'ADMIN'` |
| **KYC Gate** | Login-time enforcement | Non-approved, non-admin users cannot log in |
| **Input Validation** | Server-side | Amount validation, email format, required fields |
| **Ledger Integrity** | Hooks | `beforeUpdate` / `beforeDestroy` throw errors |
| **SQL Injection** | Sequelize ORM | Parameterized queries by default |
| **UUID Keys** | Random IDs | No sequential ID enumeration |

---

## 8. Project File Structure

```
TPBanking/
├── .env                          # Environment variables (JWT_SECRET, PORT)
├── package.json                  # Dependencies & scripts
├── tsconfig.json                 # TypeScript configuration
├── banking.sqlite                # SQLite database file
│
├── src/                          # Backend source code
│   ├── index.ts                  # Main Express server entry point
│   ├── database.ts               # Sequelize connection config
│   ├── seed.ts                   # Database seeder (creates admin user)
│   │
│   ├── middleware/
│   │   └── auth.ts               # JWT auth, signToken, requireAuth, requireRole
│   │
│   ├── modules/
│   │   ├── models.ts             # User, Account, LedgerEntry models
│   │   ├── ledger/
│   │   │   └── ledger.service.ts # Double-entry engine (deposit/withdraw/transfer)
│   │   └── merchant/
│   │       └── merchant.models.ts# MerchantProfile, PaymentLink models
│   │
│   ├── routes/
│   │   ├── auth.routes.ts        # Login & registration
│   │   ├── banking.routes.ts     # Deposit, withdraw, transfer, dashboard
│   │   ├── merchant.routes.ts    # Merchant profile, payment links, payouts
│   │   ├── pay.routes.ts         # Public payment link processing
│   │   └── admin.routes.ts       # Legacy admin KYC/user endpoints
│   │
│   └── admin/                    # Admin module
│       ├── admin.server.ts       # Standalone admin server (port 8001)
│       ├── middleware/
│       │   └── auth.ts           # Admin JWT auth & requireAdmin guard
│       └── routes/
│           ├── auth.routes.ts    # Admin login
│           ├── kyc.routes.ts     # KYC approve/reject
│           ├── users.routes.ts   # User management
│           ├── ledger.routes.ts  # Immutable ledger view
│           └── stats.routes.ts   # Dashboard KPIs
│
└── public/                       # Frontend static files
    ├── index.html                # Banking Portal SPA (32 KB)
    ├── user-portal.html          # User Portal SPA (32 KB)
    ├── merchant.html             # Merchant Portal SPA (49 KB)
    ├── pay.html                  # Payment Page SPA (12 KB)
    └── admin/
        └── index.html            # Admin Panel SPA (32 KB)
```

---

## 9. Docker Containerization Strategy

While the current prototype runs directly on Node.js, the architecture is designed for containerized deployment:

### Proposed Docker Composition

```yaml
# docker-compose.yml (proposed)
version: '3.8'
services:
  app:
    build: .
    ports:
      - "8002:8002"
    volumes:
      - ./banking.sqlite:/app/banking.sqlite
    environment:
      - JWT_SECRET=${JWT_SECRET}
      - PORT=8002
    restart: unless-stopped
```

### Why Each Container Would Be Needed (Production Scale)

| Container | Purpose | Why It's Needed |
|-----------|---------|-----------------|
| **app** (Node.js) | Express API server + static file serving | Core application logic, API handling, and serving all 4 portal SPAs |
| **nginx** (Reverse Proxy) | SSL termination, rate limiting, load balancing | Production HTTPS, request throttling, and serving static assets with caching |
| **postgres** (Database) | Production-grade relational DB (replacing SQLite) | SQLite is single-writer; PostgreSQL handles concurrent users, proper ACID transactions at scale |
| **redis** (Cache/Sessions) | JWT blacklisting, rate limiting store, session cache | Token revocation (logout), API rate limiting counters, caching computed balances |

### Current Deployment (Prototype)

For demonstration purposes, the entire stack runs as a **single process**:

```bash
npm run dev     # Starts nodemon → ts-node → Express on port 8002
npm run seed    # Resets DB and creates admin user
npm run build   # Compiles TypeScript to dist/ for production
npm start       # Runs compiled JS in production mode
```

**Why SQLite for the prototype:**
- Zero configuration — no database server to install
- Single file (`banking.sqlite`) — portable, easy to reset
- Full SQL support with Sequelize ORM
- Perfect for demonstrations and viva presentations

---

## 10. Complete API Reference

### Authentication (`/api/auth`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/login` | ❌ | Login (returns JWT + user + accountId) |
| POST | `/api/auth/request-account` | ❌ | Register new user (enters KYC queue) |

### Banking (`/api/banking`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/banking/dashboard` | 🔐 USER/MERCHANT | Account overview with balance |
| GET | `/api/banking/transactions` | 🔐 USER/MERCHANT | Transaction history |
| POST | `/api/banking/deposit` | 🔐 USER/MERCHANT | Deposit funds |
| POST | `/api/banking/withdraw` | 🔐 USER/MERCHANT | Withdraw funds |
| POST | `/api/banking/transfer` | 🔐 USER/MERCHANT | Transfer to account number |
| GET | `/api/banking/profile` | 🔐 USER/MERCHANT | Full profile with KYC details |

### Merchant (`/api/merchant`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/merchant/profile` | 🔐 MERCHANT | Business profile + balance |
| PATCH | `/api/merchant/profile` | 🔐 MERCHANT | Update business info |
| POST | `/api/merchant/regen-api-key` | 🔐 MERCHANT | New API key |
| GET | `/api/merchant/stats` | 🔐 MERCHANT | Revenue dashboard |
| GET | `/api/merchant/transactions` | 🔐 MERCHANT | Merchant ledger |
| POST | `/api/merchant/payment-links` | 🔐 MERCHANT | Create payment link |
| GET | `/api/merchant/payment-links` | 🔐 MERCHANT | List all links |
| DELETE | `/api/merchant/payment-links/:id` | 🔐 MERCHANT | Cancel link |
| POST | `/api/merchant/withdraw` | 🔐 MERCHANT | Payout |

### Payment (`/api/pay`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/pay/:code` | ❌ | Fetch payment link details |
| POST | `/api/pay/:code/pay` | 🔐 ANY | Pay a payment link |

### Admin (`/admin-api`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/admin-api/auth/login` | ❌ | Admin login |
| GET | `/admin-api/stats` | 🛡️ ADMIN | Dashboard KPIs |
| GET | `/admin-api/kyc` | 🛡️ ADMIN | KYC applications |
| PATCH | `/admin-api/kyc/:id/approve` | 🛡️ ADMIN | Approve + create account |
| PATCH | `/admin-api/kyc/:id/reject` | 🛡️ ADMIN | Reject with reason |
| GET | `/admin-api/users` | 🛡️ ADMIN | All users + accounts |
| GET | `/admin-api/ledger` | 🛡️ ADMIN | Full ledger audit trail |

---

## 11. Key Talking Points for Viva

### "Why Double-Entry Ledger?"
> In real banking, every transaction must be traceable and auditable. Single-entry bookkeeping (just storing a balance) is fragile — if the balance gets corrupted, there's no way to verify it. With double-entry, the balance is always **computable** from the ledger, and any inconsistency is immediately detectable.

### "Why TypeScript over JavaScript?"
> TypeScript catches type errors at compile time — critical for financial applications where a `string` accidentally treated as `number` could cause monetary discrepancies. The strict type system acts as an additional safety net.

### "Why SQLite for a banking app?"
> This is a prototype. SQLite gives us full relational database capabilities without requiring database server installation. For production, the Sequelize ORM allows switching to PostgreSQL by changing one config line — the code stays identical.

### "How is security handled?"
> Four layers: (1) bcrypt password hashing with 12 rounds, (2) JWT tokens with role-based claims, (3) middleware guard chains (`requireAuth → requireRole`), and (4) KYC-gated login preventing unapproved users from accessing the system.

### "What makes the ledger immutable?"
> Sequelize model hooks on `beforeUpdate` and `beforeDestroy` throw an `Error('LEDGER_IMMUTABLE')`. Even if someone calls `.update()` or `.destroy()` in code, the database operation is blocked at the ORM level. Additionally, the table has no `updatedAt` column.

### "How does the payment link system work?"
> A merchant creates a payment link with a fixed amount. This generates a unique code (e.g., `A1B2C3D4`). The customer visits `/pay/A1B2C3D4`, sees the amount and merchant name, and clicks "Pay". The system atomically transfers funds from the customer's account to the merchant's account via the ledger, then marks the link as PAID.

---

## 12. Demo Credentials

| Role | Email | Password | Portal |
|------|-------|----------|--------|
| Admin | `admin@tpbanking.com` | `admin123` | `/admin/` |

> **Note:** New User and Merchant accounts are created via the registration flow on the Banking Portal (`/`), then approved by the admin.

---

*TPBanking — Built with TypeScript, Express, Sequelize & SQLite. A complete digital banking ecosystem in a single repository.*
