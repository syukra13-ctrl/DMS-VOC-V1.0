# 🏛️ Architecture Documentation: Voice of Customer (VOC) System
**PT Duta Mitra Solusindo (DMS)**
*Document Version: 1.0.0 | Production-Ready Enterprise Specification*

---

## 📑 Daftar Isi (Table of Contents)
1. [Ringkasan Eksekutif & Tujuan Sistem](#1-ringkasan-eksekutif--tujuan-sistem)
2. [Arsitektur Sistem Tingkat Tinggi (High-Level Architecture)](#2-arsitektur-sistem-tingkat-tinggi-high-level-architecture)
3. [Tech Stack & Infrastruktur](#3-tech-stack--infrastruktur)
4. [Struktur Proyek & Komponen Utama](#4-struktur-proyek--komponen-utama)
5. [Skema Basis Data & Model Relasional (PostgreSQL Neon via Prisma)](#5-skema-basis-data--model-relasional-postgresql-neon-via-prisma)
6. [Autentikasi, Sesi & Kontrol Akses Berbasis Peran (RBAC)](#6-autentikasi-sesi--kontrol-akses-berbasis-peran-rbac)
7. [Alur Kerja Bisnis & Siklus Hidup Tiket VOC (Lifecycle Flow)](#7-alur-kerja-bisnis--siklus-hidup-tiket-voc-lifecycle-flow)
8. [Service Level Agreement (SLA) & Intelligence Engine](#8-service-level-agreement-sla--intelligence-engine)
9. [Perilaku Sinkronisasi, Cache, & State Management](#9-perilaku-sinkronisasi-cache--state-management)
10. [Sistem Notifikasi & Push Event Engine](#10-sistem-notifikasi--push-event-engine)
11. [Manajemen File & Multi-Storage Adapter (Vercel Blob / Local Storage)](#11-manajemen-file--multi-storage-adapter-vercel-blob--local-storage)
12. [Audit Trail, Logging, & Keamanan Sistem](#12-audit-trail-logging--keamanan-sistem)
13. [Backup, Restore, & Portabilitas Data (ExcelJS Engine)](#13-backup-restore--portabilitas-data-exceljs-engine)
14. [Proses Build, Deployment, & Environment Variables](#14-proses-build-deployment--environment-variables)

---

## 1. Ringkasan Eksekutif & Tujuan Sistem

Aplikasi **Voice of Customer (VOC) DMS** adalah sistem *enterprise-grade* yang dirancang untuk mengelola, melacak, menginvestigasi, dan menyelesaikan komplain, saran, serta feedback pelanggan dari PT Duta Mitra Solusindo secara terpusat, transparan, dan terukur.

### Sasaran Utama:
* **Sentralisasi Data VOC**: Mengeliminasi pencatatan manual/silo lintas cabang (*branch*) dan area operasional.
* **Kepatuhan SLA Ketat**: Memantau waktu respon (*response time*) dan waktu penyelesaian (*resolution time*) dengan penghitungan otomatis berbasis parameter master SLA.
* **Standarisasi Alur Investigasi**: Menerapkan validasi berjenjang (Registrasi $\rightarrow$ Validasi/SMART/Root Cause $\rightarrow$ Corrective Action $\rightarrow$ Progress Updates $\rightarrow$ Approval/Review $\rightarrow$ Customer Rating).
* **Auditability & Compliance**: Menyimpan jejak audit (*Audit Log* & *System Log*) untuk setiap mutasi data, mutasi status, dan histori eksekusi sistem.

---

## 2. Arsitektur Sistem Tingkat Tinggi (High-Level Architecture)

Aplikasi dibangun menggunakan pola **Single Page Application (SPA) Full-Stack terpadu** dengan pemisahan lapisan (layered architecture) yang jelas:

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT TIER (Browser)                             |
|  +---------------------+  +----------------------+  +--------------------------+  |
|  | React 19 SPA        |  | Tailwind CSS 4       |  | Web Notification API     |  |
|  | Lucide Icons        |  | Recharts Visualizer  |  | LocalStorage Caching     |  |
|  +---------------------+  +----------------------+  +--------------------------+  |
+------------------------------------------+----------------------------------------+
                                           | HTTP/HTTPS REST API (JSON / Cookies)
+------------------------------------------v----------------------------------------+
|                            APPLICATION TIER (Node.js / Express)                   |
|  +-----------------------------------------------------------------------------+  |
|  | Middlewares: Cookie Auth (JWT), Rate Limiter, Logger, Query Counter Context |  |
|  +-----------------------------------------------------------------------------+  |
|  | Services & Controllers:                                                     |  |
|  |  • VocService (Lifecycle, SLA Calc, Multi-table Transactions)               |  |
|  |  • PrismaService (Generic CRUD Repositories)                                |  |
|  |  • MigrationService (Auto DDL & Data Seeding)                               |  |
|  |  • BackupService (Full Excel Workbook Serializer & Deserializer)            |  |
|  |  • MasterMemoryCache (TTL 60s in-memory caching for master tables)          |  |
|  +-----------------------------------------------------------------------------+  |
+------------------------------------------+----------------------------------------+
                                           | Prisma ORM (Connection Pool / Retries)
+------------------------------------------v----------------------------------------+
|                          PERSISTENCE & STORAGE TIER                               |
|  +-------------------------------------+  +------------------------------------+  |
|  | Neon Serverless PostgreSQL Database |  | Vercel Blob Storage / Local Disk   |  |
|  | (19 Relational Entities + Indexes)  |  | (Attachments & Customer Evidences) |  |
|  +-------------------------------------+  +------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 3. Tech Stack & Infrastruktur

| Lapisan / Komponen | Teknologi yang Digunakan | Fungsi & Catatan Khusus |
| :--- | :--- | :--- |
| **Frontend Framework** | **React 19** + **Vite 6** + **TypeScript 5.8** | Komponen UI reaktif, lazy evaluation, rendering cepat |
| **Styling & UI** | **Tailwind CSS 4**, **Lucide React** | Utility-first styling modern, desain responsif, ikon SVG terintegrasi |
| **Data Visualization** | **Recharts 3.9** | Diagram analytics, pareto root cause, trend SLA, dan distribusi komplain |
| **Backend Runtime** | **Node.js 22** + **Express 4.21** + **TSX** | REST API server, middleware pipeline, session verification |
| **Database ORM** | **Prisma Client 5.22** | Type-safe query engine, middleware timeout (8s), auto-retry (3x) |
| **Database Engine** | **PostgreSQL (Neon Serverless)** | Relational ACID database, pooled connections, cloud-hosted |
| **File Storage** | **@vercel/blob** & **Multer (Local Disk)** | Hybrid adapter: Vercel Blob di serverless/production, disk di dev lokal |
| **Keamanan & Kriptografi**| **bcryptjs**, **jsonwebtoken (JWT)** | Hash password (10 salt rounds), stateless HTTP-only signed tokens |
| **Reporting & Export** | **ExcelJS 4.4**, **jsPDF 4.2**, **AutoTable** | Export multi-sheet database backup, rekap laporan, export PDF |

---

## 4. Struktur Proyek & Komponen Utama

```
├── package.json               # Konfigurasi dependensi & build scripts
├── tsconfig.json              # Aturan kompilasi TypeScript
├── server.ts                  # Server Express utama (API Endpoints, Auth, Backup, Uploads)
├── prisma/
│   └── schema.prisma          # Skema 19 Model Entitas Database & Indeks
├── public/                    # Aset statis publik (Logo, Favicon, Fallback Uploads)
├── src/
│   ├── main.tsx               # Client entry point
│   ├── App.tsx                # Root Component: Routing, Global Auth State, Polling Sync
│   ├── types.ts               # Global TypeScript Interfaces (User, VOCTicket, SLA, Master)
│   ├── vite-env.d.ts          # Deklarasi tipe aset Vite (jpg, png, svg)
│   ├── locales/
│   │   └── id.js              # Kamus lokalisasi & format tanggal/waktu (WIB)
│   ├── utils/
│   │   ├── rbac.ts            # RBAC Matrix & permission validation helper
│   │   └── textFormat.ts      # Formatting & sanitasi teks
│   ├── components/            # Modul Antarmuka Pengguna (UI Views)
│   │   ├── Dashboard.tsx          # Executive Analytics Dashboard & KPI Cards
│   │   ├── VOCRegistry.tsx        # Tabel Utama Pencatatan VOC, Filter Cepat & Search
│   │   ├── VOCWizard.tsx          # Multi-step Form Wizard (Create, Investigate, Resolve)
│   │   ├── VOCDetailView.tsx      # Tampilan Lengkap Tiket, Timeline, Bukti, & Histori
│   │   ├── GlobalFilterBar.tsx    # Filter Global Terpadu (Date range, Branch, Priority)
│   │   ├── SlaDashboard.tsx       # SLA Live Countdown, Health Matrix, Heatmaps
│   │   ├── Reporting.tsx          # Laporan Operasional & Analisis Kepatuhan
│   │   ├── MasterDataCenter.tsx   # Pengelolaan 13 Tabel Master & Sinkronisasi
│   │   ├── AdminPanel.tsx         # Manajemen Pengguna, Hak Akses & Audit Log
│   │   ├── CustomerFeedback.tsx   # Portal Publik Penilaian Kepuasan Pelanggan (Rating)
│   │   ├── DatabaseManagement.tsx # Export/Import Excel Backup & Restore Database
│   │   ├── NotificationCenter.tsx # Pusat Notifikasi In-App & Pemicu Browser Push
│   │   └── SkeletonLoader.tsx     # Loading placeholders
│   └── server/                # Backend Modules & Service Layer
│       ├── dbPrisma.ts            # Prisma Client Singleton, Query Timeout & Retry Middleware
│       ├── cache.ts               # In-Memory TTL Cache (60 detik) untuk Master Data
│       ├── logger.ts              # Structured Console & File Logger
│       ├── backup.ts              # Logika Serialization Excel Backup/Restore (19 Sheets)
│       └── services/
│           ├── PrismaService.ts       # Generic Repository CRUD & Transaction Handlers
│           ├── VocService.ts          # Domain Service VOC (Nomor Otomatis, SLA, Audit)
│           └── MigrationService.ts    # Seed data & inisialisasi schema
```

---

## 5. Skema Basis Data & Model Relasional (PostgreSQL Neon via Prisma)

Sistem mengelola **19 model entitas** yang saling terintegrasi:

```
                                    +--------------------+
                                    |     MasterUser     |
                                    +---------+----------+
                                              | (Created / Assigned)
                                              v
+------------------+                +--------------------+                +-------------------+
|  MasterCustomer  |<---------------+     VocHeader      +--------------->|   MasterBranch    |
|  (PIC, Industry) | (Customer Ref) |  (Core VOC Ticket) | (Branch Ref)   |   (Area, Code)    |
+------------------+                +----+---+---+---+---+                +-------------------+
                                         |   |   |   |
            +----------------------------+   |   |   +----------------------------+
            |                                |   |                                |
            v                                v   v                                v
+-----------------------+   +--------------------+   +-------------------+   +--------------------+
|      VocProgress      |   |    VocApproval     |   |    VocFeedback    |   |     MasterSla      |
| (Histori Pelaksanaan) |   | (Keputusan Review) |   | (Rating Pelanggan)|   | (Limit Waktu &     |
+-----------------------+   +--------------------+   +-------------------+   |  Eskalasi Peran)   |
                                                                             +--------------------+
```

### Rincian Tabel Database:

1. **`VocHeader` (Core Transaction Model)**:
   * Menyimpan atribut utama: `voc_number` (PK), `branch`, `received_date`, `source`, `customer`, `customer_pic`, `driver_id`, `driver_name`, `priority`, `category`, `complaint_detail`, `attachment_url`, `operation_lead`, `status`, `estimated_due_date`, `smart_value`, `root_cause_category`, `investigation_notes`, `corrective_action`, `preventive_action`, `solution`, `progress_percent`, `response_date`, `completion_date`, `review_date`, `rating`, `feedback_comment`, `escalated`, `voc_type`.
   * Dilengkapi indeks performa pada: `voc_number`, `branch`, `driver_name`, `customer_pic`, `status`, `received_date`, `completion_date`, `review_date`, `category`, `smart_value`.
2. **`VocProgress`**: Catatan aktivitas, persentase kemajuan, dan komentar penanganan teknis.
3. **`VocApproval`**: Catatan persetujuan, penolakan, atau revisi (*return*) oleh Operation Head/Reviewer.
4. **`VocFeedback`**: Data survey kepuasan pelanggan (Bintang 1–5, komentar, timestamp).
5. **`MasterUser`**: Data kredensial pengguna, password hash, role, cabang, departemen, dan granular permissions.
6. **Master Tables (13 Referensi Terkelola)**:
   * `MasterBranch`, `MasterArea`, `MasterDepartment`, `MasterCustomer`, `MasterCustomerPic`, `MasterDriver`, `MasterCoordinator`, `MasterCategory`, `MasterSmart`, `MasterStatus`, `MasterSla`, `MasterRootCause`, `MasterSolution`, `MasterVendor`, `MasterVocSource`, `MasterRole`, `MasterPermission`.
7. **Audit & Log Models**:
   * `AuditLog`: Log mutasi data (User, Modul, Old Value, New Value, IP Address, Timestamp).
   * `SystemLog`: Log eksekusi sistem, status keberhasilan, waktu eksekusi (ms), dan penyebab error.
   * `LoginLog`: Riwayat autentikasi pengguna (sukses/gagal, IP, User Agent).
   * `Notification`: Notifikasi in-app untuk role dan pengguna spesifik.
   * `Settings`: Konfigurasi global sistem (key-value).

---

## 6. Autentikasi, Sesi & Kontrol Akses Berbasis Peran (RBAC)

### 6.1. Mekanisme Autentikasi
* **Password Hashing**: Menggunakan `bcryptjs` dengan *10 salt rounds*.
* **Stateless JWT Session**: Menggunakan `jsonwebtoken` yang disimpan dalam cookie HTTP (`dms_voc_token` / `session_token`).
* **Brute-force Protection**: Menghitung `failed_attempts` pada model `MasterUser`. Akun terkunci otomatis (`locked_until`) setelah percobaan gagal berulang.

### 6.2. Role-Based Access Control (RBAC) Matrix

| Peran (Role) | Ruang Lingkup Hak Akses & Tanggung Jawab |
| :--- | :--- |
| **Super Admin / Administrator** | Akses penuh (*full control*) ke seluruh menu, konfigurasi sistem, database management, audit log, dan mutasi master data. |
| **Operation Head / Manager** | Monitoring seluruh cabang, review investigasi, approval tiket complete, revisi (*return*), evaluasi SLA. |
| **Operation Lead / Coordinator**| Menerima penugasan VOC, investigasi akar masalah, input tindakan korektif/preventif, update progress harian. |
| **Customer Care / CS Admin** | Registrasi tiket VOC baru, follow-up PIC pelanggan, monitoring SLA harian, pengiriman link feedback survey. |
| **Viewer / Auditor** | Hak akses baca (*read-only*) untuk audit kepatuhan, laporan analitik, dan status rekapitulasi. |

---

## 7. Alur Kerja Bisnis & Siklus Hidup Tiket VOC (Lifecycle Flow)

### 7.1. Definisi Status Resmi Sistem:
`'DRAFT' | 'OPEN' | 'ON PROGRESS' | 'REVIEW' | 'COMPLETE' | 'DONE'`

```
 [Pelanggan / CS]
         |
         v
+------------------+      +--------------------+      +--------------------+
| 1. DRAFT / OPEN  |----->| 2. ON PROGRESS     |----->| 3. REVIEW          |
| Registrasi Tiket |      | Investigasi SMART, |      | Investigasi Selesai|
| Input Sumber &   |      | Root Cause, Solusi |      | Menunggu Approval  |
| Kategori         |      | & Progress Updates |      | Operation Head     |
+------------------+      +--------------------+      +---------+----------+
                                                                |
                                             +------------------+------------------+
                                             |                                     |
                                  (Revisi / Return)                     (Disetujui / Approve)
                                             |                                     |
                                             v                                     v
                                  +--------------------+                +--------------------+
                                  | 2. ON PROGRESS     |                | 4. COMPLETE        |
                                  | Perbaikan Catatan  |                | Penyelesaian Sah   |
                                  | Tindakan Korektif  |                | Kirim Link Survey  |
                                  +--------------------+                +---------+----------+
                                                                                  |
                                                                                  v
                                                                        +--------------------+
                                                                        | 5. DONE            |
                                                                        | Customer Feedback  |
                                                                        | Rating Disubmit    |
                                                                        +--------------------+
```

### Langkah demi Langkah:
1. **Registrasi (Status: `DRAFT` / `OPEN`)**: CS/User membuat tiket. Sistem meng-generate nomor tiket otomatis berformat `VOC-YYYYMM-XXXX`. Tanggal respon dicatat saat tiket pertama kali ditangani.
2. **Investigasi & Analisis (Status: `ON PROGRESS`)**: Lead/Koordinator menganalisis masalah, menetapkan nilai **SMART** (*Specific, Measurable, Achievable, Relevant, Time-bound*), memilih kategori **Root Cause**, dan merumuskan **Corrective & Preventive Action**.
3. **Penyelesaian & Pengajuan Review (Status: `REVIEW`)**: Tim operasional mengunggah bukti penyelesaian dan menaikkan progres ke 100% untuk ditinjau.
4. **Approval & Validasi (Status: `COMPLETE`)**: Operation Head meninjau hasil. Jika memenuhi standar, tiket disetujui (`COMPLETE`). Jika belum, tiket di-*return* kembali ke status `ON PROGRESS` dengan catatan revisi.
5. **Penilaian Kepuasan Pelanggan (Status: `DONE`)**: Pelanggan memberikan rating (Bintang 1–5) dan feedback komentar melalui portal `/feedback?token=...`. Tiket ditandai final (`DONE`).

> [!TIP]
> Rincian teknis mendalam mengenai mapping controller, Prisma service, dan tabel terkait tersedia di:
> * [**ALUR_DAN_STRUKTUR_TEKNIS_VOC.md**](./ALUR_DAN_STRUKTUR_TEKNIS_VOC.md) — Panduan Alur VOC & Struktur Teknis End-to-End
> * [**MATRIKS_HAK_AKSES_PER_PERAN.md**](./MATRIKS_HAK_AKSES_PER_PERAN.md) — Matriks Perbandingan Hak Akses per Peran (RBAC)
> * [**MATRIKS_HEALTH_SCORE.md**](./MATRIKS_HEALTH_SCORE.md) — Algoritma & Matriks Skor Kesehatan Tiket
> * [**EXCEL_EXPORT_GUIDE.md**](./EXCEL_EXPORT_GUIDE.md) — Panduan Standard Ekspor Excel Eksekutif
> * [**TECH_STACK_AND_BLUEPRINT_GUIDE.md**](./TECH_STACK_AND_BLUEPRINT_GUIDE.md) — Blueprint & Konvensi Arsitektur Teknis

---

## 8. Service Level Agreement (SLA) & Intelligence Engine

Sistem mengimplementasikan mesin kalkulasi SLA secara *real-time* yang terkonfigurasi dinamis pada tabel `MasterSla`:

### Parameter Standar Master SLA:
* **Priority HIGH**: Response Time: $\le 2$ Jam | Resolution Time: $\le 24$ Jam | Eskalasi: Operation Head
* **Priority LOW**: Response Time: $\le 8$ Jam | Resolution Time: $\le 72$ Jam | Eskalasi: Coordinator

### Mekanisme Kalkulasi:
1. **Response SLA**: Waktu antara `received_date` hingga `response_date`.
2. **Resolution SLA**: Waktu antara `received_date` hingga `completion_date` (atau waktu sekarang `currentTime` jika tiket masih aktif).
3. **Status SLA**:
   * `MET` / `Under SLA`: Diselesaikan dalam batas waktu toleransi.
   * `NEAR_SLA` ($\le 20\%$ sisa waktu): Peringatan dini pada dashboard dan SLA countdown.
   * `OVER_SLA` / `Over SLA`: Melebihi batas waktu maksimal; memicu flag eskalasi otomatis (`escalated: true`).

---

## 9. Perilaku Sinkronisasi, Cache, & State Management

```
+-----------------------------------------------------------------------------------+
|                                  STATE & SYNC ENGINE                              |
|                                                                                   |
|  [ Client Side: React State ]                                                     |
|    • tickets (Global state in App.tsx)                                            |
|    • Optimistic Local Updates on Edit / Create                                    |
|    • Window Focus Auto-Refetch (Throttled: 30 detik)                              |
|    • Periodic Polling Sync                                                        |
|                                                                                   |
|  [ Backend Cache Layer: MemoryCache ]                                             |
|    • Cache In-Memory untuk 13 Tabel Master (TTL = 60 detik)                       |
|    • Instant Cache Invalidation saat ada Mutasi Master Data (POST / PUT / DELETE) |
|                                                                                   |
|  [ Database Resilience: Prisma Middleware ]                                       |
|    • Query Timeout: 8.000 ms (Mencegah blocking serverless cold-start)            |
|    • Auto Retry Connection: 3x attempts (Menangani connection reset Neon DB)      |
+-----------------------------------------------------------------------------------+
```

### Rincian Perilaku Sinkronisasi:
1. **Optimistic UI Updates**: Saat pengguna menyimpan tiket di `VOCWizard`, tiket pada state lokal React langsung diperbarui seketika agar antarmuka tidak mengalami *freeze* atau *loading delay*.
2. **Window Focus Auto-Sync**: Saat tab browser kembali difokuskan oleh pengguna, aplikasi secara otomatis memeriksa apakah telah melewati *throttle* 30 detik. Jika ya, data terbaru diambil ulang dari backend (`/api/voc`).
3. **In-Memory Master Cache**: Master data seperti cabang, pelanggan, kategori, dan driver dicache selama **15 detik** (diturunkan dari 60s sebagai mitigasi arsitektur multi-instance Vercel Serverless). Setiap operasi penambahan/pengeditan master data di `MasterDataCenter` memanggil `masterCache.invalidate(table)` dengan pencatatan `INSTANCE_ID` unik di level INFO untuk audit observabilitas.
4. **Resiliensi Database (Prisma Middleware)**:
   * Mengatur timeout maksimal **8 detik** per query untuk mencegah *hanging* request saat database dalam kondisi *sleep/cold start*.
   * Mengimplementasikan auto-retry otomatis hingga **3 kali** pada error koneksi jaringan (`P1001`, `P1002`, `ECONNRESET`, `ECONNREFUSED`).

---

## 10. Sistem Notifikasi & Push Event Engine

Sistem menggabungkan **In-App Notification Center** dengan **Web Notification API (Desktop Push)** browser:

### 5 Aturan Pemicu Notifikasi (Notification Diffing Engine):
1. **Tiket Baru Ditugaskan**: Terpicu saat tiket baru dibuat dan kolom `operation_lead` cocok dengan username pengguna yang sedang login.
2. **Tiket Selesai (Complete - Menunggu Review)**: Terpicu bagi pengguna dengan role *Approver* (Operation Head/Manager) saat tiket berpindah ke status `Complete`.
3. **Tiket Dikembalikan (Return/Revisi)**: Terpicu bagi Operation Lead saat status tiket diubah kembali ke `On Progress` dengan catatan revisi dari reviewer.
4. **Tiket Prioritas HIGH Baru**: Notifikasi darurat langsung kepada jajaran manajerial saat ada komplain berkategori `HIGH` masuk ke sistem.
5. **Peringatan SLA ($\le 20\%$ & Over SLA)**: Peringatan otomatis ketika tiket komplain mendekati atau telah melampaui batas waktu penyelesaian SLA.

*Anti-Spam Filter: Setiap notifikasi yang telah dibangkitkan disimpan ID hash-nya di `localStorage ('voc_notified_event_keys')` untuk mencegah duplikasi notifikasi berulang saat refresh.*

---

## 11. Manajemen File & Multi-Storage Adapter

Sistem memiliki adapter penyimpanan file cerdas (*Hybrid File Storage Engine*):

```
                                [ Upload File Request ]
                                           |
                   +-----------------------+-----------------------+
                   | (Production / Vercel)                         | (Local Development)
                   v                                               v
     +---------------------------+                   +---------------------------+
     |     @vercel/blob SDK      |                   |    Multer Disk Storage    |
     | URL CDN: https://...      |                   | Folder: /public/uploads   |
     | blob.vercel-storage.com   |                   | URL: /uploads/...         |
     +---------------------------+                   +---------------------------+
```

* **Validasi Tipe File**: Mendukung gambar (JPG, PNG, WebP) dan dokumen PDF/Excel bukti fisik komplain.
* **Ukuran Maksimal**: Dibatasi hingga 10MB per unggahan.

---

## 12. Audit Trail, Logging, & Keamanan Sistem

1. **Jejak Audit Otomatis (`AuditLog`)**:
   * Setiap mutasi data penting (Perubahan data VOC, Modifikasi Master Data, Perubahan User) mencatat `old_value`, `new_value`, `record_id`, `module`, `user_id`, `ip_address`, dan `user_agent`.
2. **Pencatatan Eksekusi Sistem (`SystemLog`)**:
   * Mengukur durasi eksekusi request dalam milidetik (`execution_time_ms`) serta merekam alasan kegagalan (`failure_reason`) secara terstruktur.
3. **Sanitasi Data & Perlindungan XSS**:
   * Seluruh input teks disanitasi sebelum disimpan ke basis data.
   * Respon HTTP menyertakan header keamanan dan pembatasan CORS.

---

## 13. Backup, Restore, & Portabilitas Data (ExcelJS Engine)

Sistem menyediakan fitur pencadangan data tingkat lanjut melalui `DatabaseManagement`:

* **Export Full Backup (19 Sheets)**: Menghasilkan berkas Excel `.xlsx` komprehensif yang memuat seluruh tabel (`VocHeader`, `MasterUser`, `AuditLog`, serta 13 tabel master) secara presisi dengan styling header korporat.
* **Restore & Bulk Import**:
   * Melakukan parsing workbook Excel yang diunggah.
   * Menjalankan validasi kolom dan integritas relasional.
   * Memasukkan data ke dalam PostgreSQL dalam transaksi Prisma terisolasi.

---

## 14. Proses Build, Deployment, & Environment Variables

### 14.1. Environment Variables (`.env.example` / Vercel Environment)
Terdapat 3 environment variable inti yang digunakan untuk deployment sistem:

```env
# 1. Koneksi Database PostgreSQL (Neon Serverless)
DATABASE_URL="postgresql://user:password@ep-sample.us-east-1.aws.neon.tech/neondb?sslmode=require"

# 2. Kunci Keamanan Token JWT Stateless
JWT_SECRET="enterprise-secure-jwt-secret-key-min-32-chars"

# 3. Vercel Blob Storage Token (Upload & Evidences)
BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..."
```

### 14.2. Siklus Kompilasi & Build (`npm run build`)
```bash
# 1. Regenerasi Prisma Client TypeScript Definitions
prisma generate

# 2. Sinkronisasi Skema ke PostgreSQL Database
prisma db push --accept-data-loss

# 3. Kompilasi Frontend React SPA via Vite (Output: dist/)
vite build

# 4. Bundling Server Backend Node.js via esbuild (Output: dist/server.cjs)
esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs
```

### 14.3. Startup Production (`npm start`)
```bash
# Menjalankan Server CJS yang telah dibundel
node dist/server.cjs
```

---
*Dokumen ini dibuat dan diverifikasi untuk arsitektur resmi Voice of Customer (VOC) System - PT Duta Mitra Solusindo.*
