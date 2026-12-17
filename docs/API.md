# API Documentation — Licence Fee Collection Management System

All endpoints return JSON in the form:
- Success: `{ "success": true, "data": ..., "message": "..." }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... } }`

State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) enforce same-origin checks.

---

## 1. Developer Portal APIs (`/api/developer/*`)
Protected by `lf_dev_session` HTTP-only cookie (`DEV_JWT_SECRET`).

- `GET /api/developer/bootstrap` — Check whether a developer account exists and where the bootstrap token is configured.
- `POST /api/developer/bootstrap` — Create the initial developer account (disabled once any developer exists).
- `POST /api/developer/login` — Authenticate developer credentials (rate-limited).
- `POST /api/developer/logout` — Clear developer session cookie.
- `GET /api/developer/session` — Get current developer info, masked DB config (never returns password), and live MySQL connection status.
- `GET /api/developer/db-config` — Get masked DB configuration.
- `POST | PUT /api/developer/db-config` — Test, AES-256-GCM encrypt, and save/update MySQL configuration.
- `POST /api/developer/db-test` — Test MySQL connectivity with provided or stored credentials.
- `POST /api/developer/db-init` — Create database if missing, initialize all 15 tables, and seed roles/permissions/settings.
- `GET | POST /api/developer/bootstrap-admin` — Check or provision the initial `Super Admin` when `users` table is empty.
- `GET | PUT | DELETE /api/developer/gdrive/config` — Read masked Google Drive backup settings + backup logs, save/update encrypted Drive folder link, OAuth credentials, and daily schedule, or disconnect Drive OAuth.
- `GET /api/developer/gdrive/auth-url` — Generate CSRF-protected Google OAuth consent URL.
- `GET /api/developer/gdrive/callback` — Handle Google OAuth callback and store encrypted refresh token.
- `POST /api/developer/gdrive/test-folder` — Verify Drive folder access or create a new Drive backup folder.
- `POST /api/developer/gdrive/backup-now` — Generate compressed `.sql.gz` MySQL dump, upload to Google Drive, enforce retention, and log to `backup_logs`.

---

## 2. Authentication APIs (`/api/auth/*`)

- `POST /api/auth/login` — Authenticate user (`username`, `password`, `rememberMe`), validates `status === 'ACTIVE'`, logs to `login_history`, sets `lf_user_session`.
- `POST /api/auth/logout` — Records `logout_at` in `login_history` and clears session cookie.
- `GET /api/auth/me` — Returns current user, permissions, organization settings, and recent activity.
- `PATCH /api/auth/me` — Updates own profile or changes own password (requires `currentPassword`).
- `POST /api/auth/forgot-password` — Generates a 30-minute hashed reset token in `password_reset_tokens`.
- `POST /api/auth/reset-password` — Validates token and updates user password.

---

## 3. User & Role Management (`/api/users/*`, `/api/roles`)

- `GET /api/roles` — List all RBAC roles.
- `GET /api/users` (`users:view`) — Paginated user list with `search`, `status`, `roleId` filters.
- `POST /api/users` (`users:manage`) — Create a new user with hashed password.
- `GET /api/users/:id` (`users:view`) — Get user details, transaction stats, activity logs, and login history.
- `PUT /api/users/:id` (`users:manage`) — Update user profile, role, or status.
- `PATCH /api/users/:id/status` (`users:manage`) — Activate or deactivate user.
- `POST /api/users/:id/reset-password` (`users:manage`) — Direct password reset (`mode: "direct"`) or one-time reset link (`mode: "token"`).
- `DELETE /api/users/:id` (`users:manage`) — Soft-delete user (preserves financial records).

---

## 4. Licence Categories (`/api/categories/*`)

- `GET /api/categories` (`categories:view`) — List categories (`activeOnly=true`, `search`, `status`).
- `POST /api/categories` (`categories:manage`) — Create category with unique name and `DECIMAL(12,2)` fee.
- `PUT /api/categories/:id` (`categories:manage`) — Update category (existing transactions retain their snapshot fee).
- `PATCH /api/categories/:id/status` (`categories:manage`) — Activate/deactivate category.
- `DELETE /api/categories/:id` (`categories:manage`) — Soft-deletes if linked to transactions; hard-deletes if unused.

---

## 5. Fee Data Entry & Applicant Lookup

- `GET /api/applicants/lookup?cnic=...` — Normalize CNIC (`12345-1234567-1`) and return applicant + historical transactions.
- `POST /api/fee-entries` (`data_entry:create`) — Atomically saves applicant + N separate `fee_transactions` rows + `transaction_audit_logs` + `user_activity_logs` inside one MySQL transaction (`withTransaction`).

---

## 6. Transactions, Dashboard & Reports

- `GET /api/transactions` (`transactions:view`) — Filterable, sortable, paginated transaction register + summary totals.
- `GET /api/transactions/:id` (`transactions:view`) — Full transaction details, audit logs, and applicant history.
- `PUT /api/transactions/:id` (`transactions:edit`) — Edit transaction with mandatory audit reason.
- `POST /api/transactions/:id/void` (`transactions:void`) — Void transaction with mandatory reason (excluded from all collection totals).
- `GET /api/dashboard` (`dashboard:view`) — Real-time MySQL KPIs and 4 chart datasets (`today`, `yesterday`, `week`, `month`, `custom`).
- `GET /api/reports/daily?date=YYYY-MM-DD` (`reports:view`) — Category-grouped daily collection report.
- `GET /api/reports/date-range` (`reports:view`) — Multi-filter date-to-date collection report (supports `exportAll=true`).
- `GET /api/reports/user-performance` (`reports:view`) — User entry performance + activity summary + login sessions.
- `GET /api/reports/additional?type=...` (`reports:view` / `audit:view`) — All 12 additional reports (`category-wise`, `payment-method`, `user-wise`, `daily-summary`, `monthly-summary`, `yearly-summary`, `applicant-history`, `challan-search`, `date-wise`, `cancelled`, `category-count`, `audit-trail`).
- `GET | PUT /api/settings` — Read or update (`settings:manage`) organization report headers & currency prefix.
- `GET /api/health` — Database configuration and connectivity health check.
