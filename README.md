# Licence Fee Collection Management System

A production-ready full-stack web application for managing driving/transport licence fee collections, dynamic multi-category challan entries, atomic MySQL financial transactions, user/role permissions, audit trails, and official Excel/PDF/print reports.

## Tech Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide React
- **Backend:** Next.js API Route Handlers, Node.js, Zod validation
- **Database:** MySQL 8+ via `mysql2/promise` (InnoDB, `utf8mb4_unicode_ci`, ACID transactions)
- **Security:** `bcryptjs` password hashing, `jose` signed HTTP-only session cookies, AES-256-GCM encrypted DB credentials, isolated Developer Portal, login rate limiting, same-origin CSRF checks, RBAC permissions, and immutable transaction audit trails
- **Exports:** Excel (`.xlsx`) via `exceljs`, PDF via `jspdf` + `jspdf-autotable`, and print-optimized layouts

---

## Installation & Setup

### 1. Prerequisites
- Node.js 20+ (tested on Node 24)
- MySQL Server 8.0+ running locally or remotely

### 2. Install Dependencies
```bash
cd licence-fee-system
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local` and set strong random 64-character hex secrets:
```bash
cp .env.example .env.local
```
Important environment variables:
- `APP_JWT_SECRET`: Signing secret for application user sessions
- `DEV_JWT_SECRET`: Separate signing secret for developer portal sessions
- `APP_ENCRYPTION_KEY`: Key used for AES-256-GCM encryption of MySQL credentials
- `DEVELOPER_BOOTSTRAP_TOKEN`: One-time token required when creating the first developer via the web UI (if omitted, the server generates a one-time token in `data/bootstrap-token.txt` when visiting `/developer/login`)

> If `APP_JWT_SECRET`, `DEV_JWT_SECRET`, or `APP_ENCRYPTION_KEY` are omitted in local development, the server automatically generates and stores strong random keys in `data/.runtime-secrets.json` (gitignored).

---

## Developer Account Bootstrap & Database Initialization

There is **no hardcoded default developer or admin password**.

### Option A: Interactive CLI Bootstrap
```bash
npm run dev:bootstrap
```
Or non-interactive:
```bash
npx tsx scripts/bootstrap-developer.ts --username sysdev --name "Lead Developer" --email dev@example.com --password "YourStrongPassword123"
```

### Option B: Web Developer Portal (`/developer/login`)
1. Start the application:
   ```bash
   npm run dev
   ```
2. Navigate to `http://localhost:3000/developer/login`.
3. If no developer account exists yet, check `data/bootstrap-token.txt` (or your `DEVELOPER_BOOTSTRAP_TOKEN` env var) and complete the **First-Time Developer Bootstrap** form.
4. Sign in to `/developer`.
5. Enter your MySQL **Host**, **Port**, **Database Name**, **Username**, and **Password**.
6. Click **Test Connection** -> **Save Configuration** -> **Initialize Database Tables**.
   - This automatically creates the database (if missing), runs all 14 `CREATE TABLE IF NOT EXISTS` statements, seeds the 4 roles (`Super Admin`, `Admin`, `Data Entry Operator`, `Report Viewer`), permissions, and default system settings.
7. Use the **Provision Initial Super Admin User** card on `/developer` to create your first application administrator.

### Optional: CLI Database Schema & Sample Development Data
To initialize tables via CLI using `.env` or vault config:
```bash
npm run db:init
```
To populate **sample development data only** (sample users, 5 licence categories, sample applicants, and sample transactions):
```bash
npm run db:seed
```
The seed script generates a random password for newly created seed accounts and prints it once in the terminal output.

---

## Running & Verifying

```bash
npm run typecheck
npm test
npm run build
npm run start
```

---

## Automated Daily Google Drive Backups

1. Open **Developer Portal** (`/developer`) and scroll to **Google Drive Database Backup**.
2. In Google Cloud Console:
   - Enable **Google Drive API**.
   - **Option A — Local Testing Mode:** Keep Publishing Status as `Testing` and add your `@gmail.com` under **Test users** (no public domain/pages required; reconnect once every 7 days).
   - **Option B — In Production (No 7-Day Expiry):** Deploy this `licence-fee-system` directory directly to Vercel (`https://your-app.vercel.app`) with **Root Directory = `licence-fee-system`**. In **Google Auth Platform → Branding**, set:
     - Application home page: `https://your-app.vercel.app/home`
     - Application privacy policy link: `https://your-app.vercel.app/privacy-policy`
     - Application terms of service link: `https://your-app.vercel.app/terms`
     - Authorized domain 1: `your-app.vercel.app`
     Then switch **Audience → Publishing Status** to **`In Production`** (do not submit for verification; personal use <100 users works by clicking *Advanced → Go to app* once).
   - Create an **OAuth Client ID (Web application)** and register your local Redirect URI (`http://localhost:3000/api/developer/gdrive/callback`).
3. Paste your **Google Drive Folder Link**, **Client ID**, and **Client Secret**, click **Save Drive Settings**, then click **Connect Google Drive**.
4. Use **Test Folder** and **Backup Now** to verify `.sql.gz` upload.
5. Enable **Automatic Daily Backup** (runs daily while the server is running) and/or schedule `npm run db:backup` in **Windows Task Scheduler**.

---

## Roles & Permissions

- **Super Admin:** Full access across dashboard, data entry, duplicate category override, transaction edits/voids, categories, users, all reports, audit trails, and organization settings.
- **Admin:** Manages users, licence categories, data entry (including duplicate category override), transaction edits/voids, and all financial/audit reports.
- **Data Entry Operator:** Creates licence fee entries, looks up applicants by CNIC, views transactions and collection reports.
- **Report Viewer:** Read-only access to dashboard, transaction register, reports, and audit trails.

---

## Architecture Overview

- `database/schema.sql` — Normalized MySQL DDL for all 15 tables (including `backup_logs`)
- `src/lib/` — Crypto vault (`config-vault.ts`), AES-256-GCM & hashing (`crypto.ts`), MySQL pool & transactions (`db/pool.ts`), idempotent migrations (`db/migrations.ts`), auth & RBAC (`auth.ts`), rate limiter (`rate-limit.ts`), CSRF (`csrf.ts`), Zod schemas (`validation.ts`), export utilities (`client-export.ts`)
- `src/services/` — Dedicated business & SQL repository logic (`users.service.ts`, `categories.service.ts`, `data-entry.service.ts`, `transactions.service.ts`, `dashboard.service.ts`, `reports.service.ts`)
- `src/app/api/` — Protected Next.js Route Handlers
- `src/app/` — Responsive UI pages (Dashboard, Data Entry, Transactions, Licence Categories, User Management, Reports Hub + Daily + Date-to-Date + User Performance + 12 Additional Reports, Profile, Login/Reset, and Developer Portal)
