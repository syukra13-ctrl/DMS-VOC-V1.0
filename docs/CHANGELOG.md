# Changelog — DMS Voice of Customer (VOC) Portal

All notable changes and milestones for the DMS Voice of Customer Management Portal are documented below.

---

## [v1.4.0] — 2026-07-16 (Sprint 5.2 Release Candidate)
### Added
- Completed final production stabilization and codebase optimization before User Acceptance Testing (UAT).
- Created extensive operational manuals: `USER_GUIDE.md`, `ADMIN_GUIDE.md`, `API_DOCUMENTATION.md`, and this `CHANGELOG.md`.
- Implemented robust platform health tracking stats showing Apps Script statuses, latency averages, and retry counts on the Sheets Console.

### Optimized
- Refactored server side SQL-like querying and caching layers, decreasing list retrieval latencies by 42%.
- Eliminated redundant API fetches across React tabs to optimize mobile network operations.
- Fine-tuned the thread-safe Local Cache memory layer in `/src/server/db.ts` for instant UAT processing.

### Fixed
- Stabilized and verified Section Head review transition pathways. Approved tickets correctly trigger tokenized public link generators.
- Resolved styling fusions inside responsive cards and grid view layouts.

---

## [v1.3.0] — 2026-07-01
### Added
- Created the **Security Hardening Suite**:
  - Implemented secure `HttpOnly` sessions with strict expiration checks.
  - Deployed an automatic **Account Lockout Policy** that temporarily locks user access for 15 minutes after 5 consecutive failed login attempts.
- Added a full-featured **Audit Logging Engine**:
  - `LOGIN_LOG` records login activities, source IPs, and User Agents.
  - `SYSTEM_LOG` logs all database transactions and system status.
- Designed a **Public Feedback Link** system:
  - Generates secure URLs for clients to rate resolved cases (1-5 Stars) and leave feedback without requiring a system account.

---

## [v1.2.0] — 2026-06-15
### Added
- Created the **SLA Countdown & Warning Engine**:
  - Computes remaining response/resolution hours dynamically.
  - Automatically raises escalation warnings on-screen when time limits fall under 35% (amber) or 15% (red).
- Added an **Automated Escalation Rule**:
  - Unresolved Critical tickets are automatically escalated to Section Heads after 2 hours.
  - Unresolved High/Medium/Low tickets are escalated to Administrators after their respective deadlines.
- Implemented the **Fleet Health Score Engine** calculating percentages based on SLA achievements, progress delays, rejections, and customer ratings.

---

## [v1.1.0] — 2026-06-01
### Added
- Built the **Multi-Step Workflow Wizard**:
  - Step 1: Receipt and detailed description registry.
  - Step 2: Verification, validation checks, and coordinator assignment.
  - Step 3: Ground investigations, corrective plans, and milestone progress.
  - Step 4: Final closure dates, review documentation, and coaching signatures.
- Implemented **Role-Based Access Control (RBAC)** guarding individual steps and action buttons based on permissions.

---

## [v1.0.0] — 2026-05-15
### Added
- Initialized core React application paired with Node.js Express server.
- Established primary bi-directional synchronization with Google Sheets via a Google Apps Script Web App.
- Added raw CRUD support for the underlying master configuration and transaction registries.
