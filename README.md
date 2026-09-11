# DMS Voice of Customer (VOC) Management Portal

Enterprise-grade full-stack internal portal for Driver Management Services (DMS) VOC complaints tracking. This application replaces manual, error-prone spreadsheets with a real-time, bi-directionally synchronized Google Sheets database engine. Featuring Role-Based Access Control (RBAC), multi-step wizard workflows, interactive response and resolution SLA count-downs, historical timeline logging, platform health audit panels, and custom Excel-based backups, the portal ensures complete transparency, UAT compliance, and high availability.

---

## 🏗️ Architecture & Technology Stack

The application aligns with the **Fee Route ASTA V1** standards, deploying a robust full-stack model featuring:

- **Frontend Core**: React 19, TypeScript, and Tailwind CSS.
- **Micro-Animations & UI Engine**: `motion` (by Framer) and `lucide-react` icons.
- **Interactive Visualizations**: Recharts and D3.js engine.
- **Backend Infrastructure**: Node.js, Express 4.x.
- **Single Source of Truth (SSOT)**: Google Sheets integrated via Google Apps Script (GAS) Web App execution pipelines.
- **Local Cache & Storage Layer**: High-speed, transactional, thread-safe memory storage featuring direct JSON synchronization.
- **Backup & Reporting**: ExcelJS-driven spreadsheet ingestion, validation, and workbook restores.

---

## 🛠️ Installation & Setup

Ensure you have **Node.js 18+** or **Bun** installed on your system.

### 1. Extract and Install Dependencies
```bash
# Populate node_modules and setup dependencies
npm install
```

### 2. Configure Environment Variables
Create a `.env` file or populate the existing `.env.example` file at the root directory:
```env
# Google Apps Script Web App Deployment URL
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/.../exec

# Session Security Key (Optional override)
SESSION_SECRET=super_secure_dms_key
```

### 3. Deploy Google Apps Script Web App
Follow these steps to establish Google Sheets as your operational database:
1. Open a blank Google Spreadsheet.
2. Select **Extensions** > **Apps Script** in the top menu.
3. Replace any default code inside the editor with the complete contents of `google-apps-script.js`.
4. Click **Deploy** > **New deployment**.
5. Select **Web app** as the deployment type.
6. Set Execute as to **"Me"** (your Google email account).
7. Set Who has access to **"Anyone"**.
8. Deploy, complete the standard security authorizations, and copy the generated Web App URL.
9. Populate your `.env` configuration file with the copied URL (`GOOGLE_APPS_SCRIPT_URL`).

---

## 📚 Dokumentasi Proyek (`docs/`)

Seluruh dokumentasi teknis, arsitektur, dan panduan operasional dikelompokkan secara rapi di dalam direktori [`docs/`](./docs):

| Dokumen | Deskripsi | Audiens / Target |
| :--- | :--- | :--- |
| 📘 [**ALUR_DAN_STRUKTUR_TEKNIS_VOC.md**](./docs/ALUR_DAN_STRUKTUR_TEKNIS_VOC.md) | Panduan Alur VOC & Pemetaan Teknis End-to-End (Frontend, Controller, Service, DB) | Developer & Tech Lead |
| 🏛️ [**ARCHITECTURE.md**](./docs/ARCHITECTURE.md) | Arsitektur Master Sistem, Lifecycle Tiket, SLA Engine, dan Desain Tingkat Tinggi | Developer & System Architect |
| 🛡️ [**MATRIKS_HAK_AKSES_PER_PERAN.md**](./docs/MATRIKS_HAK_AKSES_PER_PERAN.md) | Matriks Granular RBAC per Role & Step (Admin, Section Head, OL, Driver Coordinator) | Product Owner, Dev, & QA |
| 📊 [**MATRIKS_HEALTH_SCORE.md**](./docs/MATRIKS_HEALTH_SCORE.md) | Algoritma & Formula Skor Kesehatan Tiket (Base 100%, Penalti, Bonus) | Business Analyst & Dev |
| 📗 [**EXCEL_EXPORT_GUIDE.md**](./docs/EXCEL_EXPORT_GUIDE.md) | Standar Formatting & Desain Ekspor Excel Eksekutif sekelas Audit SAP/KPMG | Reporting & Dev |
| 🛠️ [**TECH_STACK_AND_BLUEPRINT_GUIDE.md**](./docs/TECH_STACK_AND_BLUEPRINT_GUIDE.md) | Blueprint Arsitektur Teknis, Panduan Integrasi, dan Konvensi Kode | Developer |
| 👥 [**USER_GUIDE.md**](./docs/USER_GUIDE.md) | Panduan Operasional Pengguna Lapangan (Step 1 s/d Step 3 & Feedback) | Operation Lead & Koordinator |
| 🔑 [**ADMIN_GUIDE.md**](./docs/ADMIN_GUIDE.md) | Panduan Administrasi Sistem, Konfigurasi Pengguna, dan Master Data | System Administrator |
| 🔌 [**API_DOCUMENTATION.md**](./docs/API_DOCUMENTATION.md) | Dokumentasi Endpoint REST API & Kontrak Data | Frontend/Backend Engineer |
| 📜 [**CHANGELOG.md**](./docs/CHANGELOG.md) | Catatan Riwayat Rilis dan Riwayat Iterasi Pengembangan | Tim Teknis |

---

## 🚀 Execution & Production Build

Scripts are managed in `package.json`:

### Development Server
Run the local full-stack server using `tsx` (TypeScript Execute) on port `3000`:
```bash
npm run dev
```

### Production Bundling
Compile the React frontend assets and bundle the server into a self-contained, enterprise-compliant CommonJS file (`dist/server.cjs`) with `esbuild`:
```bash
npm run build
```

### Production Start
Directly launch the production-ready compiled full-stack server:
```bash
npm run start
```

### Backup Project (Zip)
Package entire codebase, schemas, scripts, docs, and configurations into `project_backup.zip`:
```bash
npm run zip
```

---

## 📐 Sheet Table Registries

The platform operates on **17 distinct Sheets** mapping to local transactional memory.

### Master Configurations
- **MASTER_USER**: Employee IDs, credentials (SHA-256 hashed), RBAC Roles, departments, status, and permissions.
- **MASTER_BRANCH**: Authorized branch locations (e.g., Jakarta, Surabaya, Bandung).
- **MASTER_AREA**: Geographical divisions (Western, Central, Eastern).
- **MASTER_CUSTOMER**: Corporate clients, industries, and primary contact people.
- **MASTER_DRIVER**: Active driver names, branch associations, and license registrations.
- **MASTER_CATEGORY**: Complaint categories (e.g., Late Delivery, Damaged Cargo, Driver Misbehavior).
- **MASTER_PRIORITY**: Severity response/resolution SLA mapping (Critical, High, Medium, Low).
- **MASTER_SMART**: Driver alignment codes (Sehat, Melayani, Ahli, Rapi, Terpercaya).
- **MASTER_SLA**: Response, resolution, warning countdown triggers, and escalation roles.
- **MASTER_STATUS**: Complaint status workflow levels (NEW to CLOSED).

### Core Transactions
- **VOC_HEADER**: Ticket properties, complaint details, SLA markers, driver/coordinator assignments, and final reviews.
- **VOC_PROGRESS**: Audit trails of work notes, milestone completion percentages, and status transitions.
- **VOC_APPROVAL**: Approvals, returns, and rejections logged by Section Heads.
- **VOC_FEEDBACK**: Public ratings (1-5 Stars) and client commentary.

### Security Audit Logging
- **LOGIN_LOG**: Session timestamps, operator ID logins, IP addresses, browser User Agents, and block triggers.
- **SYSTEM_LOG**: Comprehensive system operations, sync achievements, and administrative overrides.
- **SETTINGS**: System-wide feature toggles and database mode status values.

---

## 🔒 Security Matrix (RBAC)

The system deploys **Role-Based Access Control** guarding APIs and interface tabs:

| Feature / Tab | Administrator | Section Head | Operation Lead | Driver Coordinator |
| :--- | :---: | :---: | :---: | :---: |
| **Care Dashboard** | View All | View Region | View Branch | View Personal |
| **SLA Intelligence** | Yes | Yes | Yes | Yes |
| **VOC Registry** | Complete CRUD | Read / Review | Read / Edit | Read Only |
| **VOC Wizard Stepper** | Step 1-4 | Step 2 & 4 | Step 1, 2, 4 | Step 2 & 3 |
| **User & Logs** | Complete | Read Only | No Access | No Access |
| **Google Sheets DB** | Read / Write | No Access | No Access | No Access |

---

## 🤝 Contribution & Quality Guidelines
The codebase maintains **100% strict TypeScript typing** without warnings.
- Execute the typechecker using `npm run lint`.
- Make modular, highly legible commits for any code modification.
- Always verify sheet structure integrity before introducing custom tables.
