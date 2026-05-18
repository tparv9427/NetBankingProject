# TECH_STACK_AND_DEPENDENCY_RULES.md

## Approved Technology Stack (LOCKED)
This stack is frozen and must be strictly followed to ensure consistency, security, and long-term maintainability across the TPBanking platform.

### Backend
- **Language:** TypeScript
- **Runtime:** Node.js (LTS only)
- **Framework:** NestJS
- **API Style:** REST (primary) with JSON payloads
- **Communication:** Webhooks for asynchronous notifications

### Databases
- **Engine:** PostgreSQL
- **Schema Policy:** One database per domain. No shared schemas or direct cross-domain table access.

### Authentication & Security
- **Identity:** JWT (Access + Refresh tokens)
- **Partners:** API Keys for merchants and ecosystem partners.
- **Integrity:** HMAC signatures for all gateway-mediated requests.
- **Transport:** TLS-enforced for all communications.

### Infrastructure
- **Containerization:** Docker (mandatory for all services).
- **Orchestration (Local):** Docker Compose.
- **Reverse Proxy/Routing:** Nginx for API gateway and domain routing.
- **Configuration:** Environment-based (Twelve-Factor App principles).

### Frontend (Optional/Required)
- **Library:** React.
- **Policy:** Client-side rendering only. No backend templating engines (e.g., EJS, Handlebars).

## Dependency Usage Rules
1. **Prefer Defaults:** Use standard libraries and framework-provided (NestJS) modules before looking for external packages.
2. **No Experimental Tools:** Forbidden use of "beta," "experimental," or obscure/undocumented libraries.
3. **Internal Management:** Each domain (Ledger, Accounts, etc.) manages its own dependencies to maintain isolation.
4. **Security Sensitivity:** Core financial logic must minimize third-party library surface area.
5. **Stability Over Novelty:** Stability and consistency of the stack take precedence over newer or "hype" technologies.

## Forbidden Technologies (EXPLICIT)
- **Kubernetes:** Forbidden until explicitly approved for production deployment phases.
- **Serverless-Only:** Logic must be hosted on standard runtimes (Node.js/Docker).
- **NoSQL:** Forbidden for any core banking, ledger, or account data.
- **ORM Magic:** Forbidden to use ORMs that bypass explicit transaction control or hide financial logic.
- **Multiple Languages:** All backend services must remain in the approved TypeScript/Node.js stack.

## Change & Upgrade Policy
- The technology stack is considered **frozen**.
- Any introduction of a new library, tool, or framework requires explicit approval.
- Framework or Runtime version upgrades must be planned and documented with rationale.
- Deviations from this document will be treated as architectural violations.

## Enforcement Protocol
Before suggesting, generating, or modifying any code, the proposal must be validated against this document:
1. **Approved Stack:** If the proposal uses only approved technologies, proceed.
2. **New Dependencies:** If a new tool/library is required, implementation must stop. I will explain the need and ask for explicit approval.
3. **Violation:** If the proposal violates the locked stack (e.g., suggesting MongoDB), I will refuse to implement and explain the risk.
