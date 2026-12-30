# Architecture Documentation — DMS Voice of Customer (VOC) Portal

**PT Duta Mitra Solusindo (DMS)**  
*Versi Dokumen: 1.5.0*

---

## 1. Ringkasan Sistem

Portal **DMS Voice of Customer (VOC)** adalah aplikasi web full-stack berbasis **Single-Port Architecture** untuk mencatat, memvalidasi, menginvestigasi, memantau SLA, dan melaporkan keluhan maupun masukan pelanggan secara terpusat lintas cabang dan area operasional.

### Tujuan Arsitektur
- **Single Source of Truth (SSOT):** Seluruh data master, transaksi VOC, notifikasi, dan log audit tersimpan terpusat di PostgreSQL melalui Prisma ORM.
- **Transaksi Atomik:** Perubahan status tiket, catatan progres (`VocProgress`), keputusan persetujuan (`VocApproval`), dan feedback pelanggan (`VocFeedback`) dijalankan dalam transaksi Prisma (`$transaction`).
- **Keamanan Berlapis:** Verifikasi JWT stateless, otorisasi granular berbasis 22 permission key, isolasi tiket per `Operation Lead`, rate limiting, dan penyimpanan lampiran privat melalui proxy terautentikasi.

---

## 2. Arsitektur Tingkat Tinggi

```text
+-----------------------------------------------------------------------------------+
|                              CLIENT TIER (Browser)                                |
|  React 19 SPA  |  Tailwind CSS 4  |  Recharts 3.9  |  Client Image Compressor     |
+-----------------------------------------+-----------------------------------------+
                                          | HTTPS REST API (JSON / HttpOnly Cookie / Bearer)
+-----------------------------------------v-----------------------------------------+
|                       APPLICATION TIER (Node.js / Express)                        |
|  Security Headers • Rate Limiter • Request Logger • JWT Auth • RBAC Guards        |
|                                                                                   |
|  Services & Modules:                                                              |
|  • VocService         : Validasi Step 1-3, Transaksi VOC, SLA & Health Score      |
|  • PrismaService      : Generate No. VOC, Approval Flow, Feedback, Audit Log      |
|  • PrismaRepository   : CRUD generik, field allowlist, soft-delete & restore      |
|  • MigrationService   : Seed opsional (non-prod) & read-only RBAC summary         |
|  • Backup Engine      : Export & Restore multi-sheet workbook via ExcelJS         |
|  • MasterMemoryCache  : Cache memori TTL untuk tabel master                       |
+-----------------------------------------+-----------------------------------------+
                                          | Prisma Client 5.22
+-----------------------------------------v-----------------------------------------+
|                         PERSISTENCE & STORAGE TIER                                |
|  PostgreSQL (Neon Serverless)           |  Vercel Blob (Private) / Local Uploads  |
|  27 Model Entitas + Indeks Query        |  Proxy Terautentikasi (/api/attachments)|
+-----------------------------------------------------------------------------------+
```

---

## 3. Struktur Direktori Proyek

```text
├── api/
│   └── index.ts                       # Serverless entry point (Vercel) -> export app
├── docs/                              # Dokumentasi arsitektur, API, RBAC, dan panduan
├── prisma/
│   └── schema.prisma                  # 27 model database PostgreSQL & indeks
├── public/
│   ├── logo.jpg / logo.png            # Aset logo statis
│   └── uploads/.gitkeep               # Direktori fallback unggah lokal (dev)
├── src/
│   ├── main.tsx                       # Entry point React
│   ├── App.tsx                        # Layout utama, navigasi, sesi & state global
│   ├── types.ts                       # Definisi TypeScript global
│   ├── index.css                      # Konfigurasi Tailwind CSS 4 & print styles
│   ├── assets/images/                 # Aset gambar yang dibundel Vite (logo perusahaan)
│   ├── locales/id.ts                  # Format tanggal/waktu & lokalisasi Indonesia
│   ├── utils/
│   │   ├── imageCompressor.ts         # Kompresi foto client-side (Canvas WebP/JPEG)
│   │   ├── rbac.ts                    # Definisi 22 permission key & helper otorisasi
│   │   └── textFormat.ts              # Helper pemformatan teks
│   ├── components/
│   │   ├── Dashboard.tsx              # Ringkasan KPI & visualisasi analitik
│   │   ├── SlaDashboard.tsx           # Pemantauan SLA live, eskalasi & health score
│   │   ├── VOCRegistry.tsx            # Daftar tiket VOC, filter, ekspor & impor bulk
│   │   ├── VOCWizard.tsx              # Formulir multi-tahap (Step 1, 2, 3) & upload
│   │   ├── VOCDetailView.tsx          # Rincian tiket, timeline, lampiran & review
│   │   ├── GlobalFilterBar.tsx        # Filter terpadu lintas modul
│   │   ├── Reporting.tsx              # Laporan eksekutif (Excel & PDF/Cetak)
│   │   ├── MasterDataCenter.tsx       # Manajemen tabel data master
│   │   ├── AdminPanel.tsx             # Manajemen operator, RBAC, log & backup DB
│   │   ├── DatabaseManagement.tsx     # Status database & utilitas administrasi DB
│   │   ├── CustomerFeedback.tsx       # Portal publik penilaian kepuasan pelanggan
│   │   ├── NotificationCenter.tsx     # Pusat notifikasi berbasis peran/user
│   │   └── SkeletonLoader.tsx         # Komponen loading skeleton
│   └── server/
│       ├── db.ts                      # Hashing bcryptjs, UUID, dan struktur seed awal
│       ├── dbPrisma.ts                # Singleton Prisma Client & query counter context
│       ├── backup.ts                  # Serializer/Deserializer backup ExcelJS
│       ├── cache.ts                   # In-memory cache untuk data master
│       ├── logger.ts                  # Structured logger dengan redaksi field sensitif
│       ├── repositories/
│       │   └── PrismaRepository.ts    # Abstraksi repository, allowlist kolom & soft delete
│       └── services/
│           ├── PrismaService.ts       # Logika approval, feedback, audit & penomoran VOC
│           ├── VocService.ts          # Transaksi wizard, kalkulasi SLA, Health Score & KPI
│           └── MigrationService.ts    # Seed migrasi awal & read-only RBAC summary
├── server.ts                          # Express server, middleware keamanan & seluruh route API
├── vercel.json                        # Routing serverless & cron SLA harian
├── vite.config.ts                     # Konfigurasi Vite + React + Tailwind
├── tsconfig.json                      # Konfigurasi TypeScript
├── package.json                       # Dependensi & skrip build/dev
└── .env.example                       # Template variabel lingkungan
```

---

## 4. Skema Basis Data (27 Model Prisma)

Seluruh skema didefinisikan pada [`prisma/schema.prisma`](../prisma/schema.prisma) dan mendukung **soft delete** (`deleted_at`) pada entitas operasional dan master:

| Kelompok | Daftar Model (Tabel) |
| :--- | :--- |
| **Master Data (18)** | `MasterUser`, `MasterBranch`, `MasterArea`, `MasterDepartment`, `MasterCustomer`, `MasterCustomerPic`, `MasterDriver`, `MasterCoordinator`, `MasterCategory`, `MasterSmart`, `MasterStatus`, `MasterSla`, `MasterRole`, `MasterPermission`, `MasterVendor`, `MasterVocSource`, `MasterRootCause`, `MasterSolution` |
| **Transaksi VOC (4)** | `VocHeader` (10 indeks query), `VocProgress`, `VocApproval`, `VocFeedback` |
| **Operasional & Audit (5)** | `Notification`, `Settings`, `LoginLog`, `SystemLog`, `AuditLog` |

---

## 5. Autentikasi, Otorisasi & Keamanan

1. **Stateless JWT Session:**
   - Login (`POST /api/auth/login`) memverifikasi password via `bcryptjs` (dengan fallback verifikasi hash SHA-256 lama bila ada).
   - Token JWT berlaku **8 jam**, dikirim melalui cookie `HttpOnly` (`session_token`) maupun header `Authorization: Bearer <token>`.
   - Setiap request terproteksi memverifikasi status akun `ACTIVE` langsung ke tabel `MasterUser`.
2. **Account Lockout & Rate Limiting:**
   - 5 kali gagal login berturut-turut mengunci akun selama **15 menit** (`failed_attempts`, `locked_until`) dengan respons HTTP `423`.
   - Rate limiter in-memory aktif pada endpoint login (`/api/auth/login`) serta endpoint feedback publik.
3. **RBAC & Isolasi Data:**
   - 22 permission key granular terbagi dalam 6 kategori (lihat [`MATRIKS_HAK_AKSES_PER_PERAN.md`](./MATRIKS_HAK_AKSES_PER_PERAN.md)).
   - Pengguna dengan peran `Operation Lead` hanya dapat mengakses, mengubah, dan melihat lampiran tiket miliknya sendiri (`operation_lead` cocok dengan `full_name`/`username` atau belum ditugaskan).
   - Non-administrator dicegah menaikkan role ke `Administrator` maupun mengubah `permissions` tanpa izin `manage_rbac`.
4. **Security Headers & Input Validation:**
   - `X-Powered-By` dinonaktifkan; header `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, dan `HSTS` (production) diterapkan secara global.
   - `PrismaRepository` menerapkan *field allowlist* per tabel dan pembaruan/penghapusan raw table hanya diizinkan memakai primary key resmi.
   - URL lampiran divalidasi ketat agar hanya menerima `/uploads/<safe-file>` atau domain `https://*.blob.vercel-storage.com`.

---

## 6. Manajemen Lampiran & Penyimpanan

- **Pre-Upload Compression:** Foto yang diunggah melalui `VOCWizard.tsx` dikompresi di browser menggunakan [`src/utils/imageCompressor.ts`](../src/utils/imageCompressor.ts) sebelum dikirim ke server.
- **Tipe & Batas Ukuran:** Hanya menerima `PDF`, `JPG`, `JPEG`, `PNG`, dan `WEBP` dengan batas maksimal **5 MB** per berkas (khusus unggah restore backup `.xlsx` dibatasi hingga **50 MB**).
- **Private Storage Proxy:** Jika `BLOB_READ_WRITE_TOKEN` dikonfigurasi, berkas disimpan sebagai **private blob** di Vercel Blob. Akses tampilan/unduhan melewati `GET /api/attachments/proxy?url=...` yang mewajibkan login dan memeriksa cakupan tiket.
- **Kunci Status Final:** Tiket berstatus `DONE` / `CLOSED` / `APPROVED` dikunci sehingga lampiran tidak dapat ditambah, diganti, atau dihapus.

---

## 7. SLA Engine & Penjadwalan (Cron)

- Pembacaan tiket (`GET /api/voc`) bersifat **pure read** dan tidak menulis efek samping ke database.
- Pemeriksaan pengingat & eskalasi SLA dijalankan secara eksplisit melalui endpoint `GET` / `POST /api/sla/run-checks` (membutuhkan header `Authorization: Bearer <CRON_SECRET>` atau sesi `Administrator`).
- Jadwal default di `vercel.json` menjalankan `/api/sla/run-checks` setiap hari pada `01:00 UTC` (`0 1 * * *`) dan dapat disesuaikan dengan kebutuhan infrastruktur hosting.

---

## 8. Build & Deployment

- **Development (`npm run dev`):** Express menjalankan Vite dalam `middlewareMode: true` pada satu port (`3005`).
- **Node.js Standalone (`npm run build` + `npm run start`):** Frontend dibundel ke `dist/` dan backend Express dibundel menjadi CommonJS di `dist/server.cjs` via `esbuild`.
- **Serverless (Vercel):** `vercel.json` mengarahkan `/api/*` dan `/uploads/*` ke `api/index.ts`, sementara rute frontend dilayani dari hasil build Vite.
