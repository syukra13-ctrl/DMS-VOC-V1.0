# Changelog — DMS Voice of Customer (VOC) Portal

Seluruh perubahan utama dan rilis versi pada DMS Voice of Customer Management Portal dicatat pada dokumen ini.

---

## [v1.5.0] — 2026-12-29
### Security & Hardening
- Mengunci endpoint `GET /api/admin/rbac-summary` khusus untuk `Administrator` / izin `manage_rbac` dan mengubahnya menjadi **pure read-only** (tidak lagi menimpa data pengguna di database).
- Menambahkan proteksi status final (`DONE`/`CLOSED`/`APPROVED`) pada `POST /api/voc/:vocNumber/attachment/direct-upload` agar seragam dengan seluruh endpoint lampiran lainnya.
- Menambahkan validasi whitelist URL lampiran pada `POST /api/voc/:vocNumber/attachment`.
- Menambahkan security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` di production) serta menonaktifkan header `X-Powered-By`.
- Menambahkan rate limiter in-memory pada endpoint login (`/api/auth/login`) dan endpoint feedback publik.
- Menghapus kode legacy tidak terpakai (`$executeRawUnsafe`, import `child_process`, dan hardcoded seed password plaintext); memblokir `POST /api/database/migrate` pada environment production.
- Memperbarui seluruh dokumentasi teknis (`README.md` & `docs/*.md`) dan `.env.example` agar selaras dengan arsitektur PostgreSQL + Prisma terbaru.

---

## [v1.4.0] — 2026-12-24
### Security & Workflow Fixes
- Menyelaraskan filter drill-down KPI Dashboard (`OVER_SLA` dan pengelompokan status).
- Menegakkan kontrol akses baca/tulis tabel `/api/sheets/*`, redaksi `password_hash` & field sensitif pada respons dan `AUDIT_LOG`, serta proteksi anti-eskalasi peran/izin pada create, update, dan bulk import operator.
- Mengamankan detail tiket internal (`GET /api/voc/:vocNumber` wajib login + cek cakupan `Operation Lead`) dan menyediakan endpoint ringkasan publik terpisah (`GET /api/public/voc/:vocNumber/feedback-info`).
- Menerapkan transaksi Prisma (`$transaction`) pada alur Step 1–3, persetujuan (`processApproval`), dan feedback pelanggan (`submitFeedback`) dengan proteksi duplikasi atomik.
- Memisahkan eksekusi pengingat & eskalasi SLA dari request `GET /api/voc` ke endpoint terjadwal `/api/sla/run-checks` (Vercel Cron + `CRON_SECRET`).
- Menerapkan penyimpanan lampiran **private Vercel Blob** dengan proxy terautentikasi (`GET /api/attachments/proxy`).

---

## [v1.3.0] — 2026-12-20
### Added & Improved
- Mengintegrasikan kompresi gambar *client-side* (`src/utils/imageCompressor.ts`) sebelum unggah lampiran bukti, absensi, dan notulensi pada `VOCWizard`.
- Menyeragamkan toolbar 2-baris (*Two-Tier Operational Toolbar*) pada `VOCRegistry`, `MasterDataCenter`, `AdminPanel`, dan `Reporting`.
- Mendesain ulang modul `Reporting` dengan tata letak eksekutif, ekspor ExcelJS, dan dukungan cetak/PDF.

---

## [v1.2.0] — 2026-11-15
### Added
- Migrasi penuh basis data ke **PostgreSQL (Neon Serverless)** menggunakan **Prisma ORM** (27 model entitas) sebagai Single Source of Truth.
- Menerapkan autentikasi **JWT stateless** (`HttpOnly` cookie / Bearer token), hashing `bcryptjs`, dan account lockout 15 menit setelah 5 kali gagal login.
- Menerapkan matriks RBAC granular berbasis 22 permission key serta fitur backup & restore workbook `.xlsx` menggunakan ExcelJS.

---

## [v1.1.0] — 2026-09-01
### Added
- Membangun formulir multi-tahap (VOC Wizard), SLA Intelligence Engine (`LOW`/`HIGH`), Health Score Engine, dan Portal Feedback Pelanggan publik.
