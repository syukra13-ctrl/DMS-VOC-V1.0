# DMS Voice of Customer (VOC) Management Portal

Portal full-stack untuk pencatatan, investigasi, pemantauan SLA, persetujuan berjenjang, dan pelaporan **Voice of Customer (VOC)** pada **PT Duta Mitra Solusindo (DMS)**. Aplikasi dibangun dengan arsitektur single-port **React 19 + Express + Prisma ORM + PostgreSQL (Neon)** serta penyimpanan lampiran **Vercel Blob (Private Storage Proxy)**.

---

## Fitur Utama

- **Workflow VOC Multi-Tahap:** Registrasi keluhan/pujian/saran (Step 1), validasi & investigasi akar masalah berbasis pilar SMART (Step 2), tindakan korektif/preventif & penutupan operasional (Step 3), hingga peninjauan berjenjang (`Approve` / `Return` / `Reject`).
- **SLA & Health Score Engine:** Perhitungan otomatis batas respon & resolusi (`LOW`: 24j/24j, `HIGH`: 24j/48j), status peringatan (*On Track, Warning, Critical, Over SLA*), eskalasi terjadwal (`/api/sla/run-checks`), dan skor kesehatan tiket (`0–100%`).
- **RBAC Granular (22 Permission Keys):** Pembatasan akses menu, aksi wizard, isolasi cakupan data (*ticket scope*) untuk `Operation Lead`, serta proteksi anti-eskalasi peran.
- **Lampiran Aman & Kompresi Client-Side:** Kompresi gambar otomatis ke WebP/JPEG di browser sebelum unggah (`src/utils/imageCompressor.ts`), penyimpanan privat di Vercel Blob, dan penyajian terautentikasi melalui `/api/attachments/proxy`.
- **Portal Feedback Pelanggan Publik:** Tautan penilaian kepuasan pelanggan (CSAT 1–5 bintang) tanpa login yang hanya menampilkan ringkasan publik terbatas.
- **Pelaporan & Backup/Restore:** Ekspor laporan operasional (ExcelJS & jsPDF) serta backup/restore penuh basis data dalam format `.xlsx`.
- **Keamanan & Audit Trail:** Autentikasi JWT stateless (`HttpOnly` cookie / Bearer token), hashing password `bcryptjs`, penguncian akun otomatis (5x gagal login / 15 menit), rate limiting, security headers, serta pencatatan `AUDIT_LOG`, `LOGIN_LOG`, dan `SYSTEM_LOG`.

---

## Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, Lucide React, Recharts 3.9 |
| **Backend** | Node.js 22+, Express 4.21, TSX, esbuild |
| **Database & ORM** | PostgreSQL (Neon Serverless), Prisma ORM 5.22 (27 model entitas) |
| **File Storage** | Vercel Blob (`@vercel/blob`, private access) & Multer (fallback lokal) |
| **Auth & Security** | `jsonwebtoken` (JWT 8 jam), `bcryptjs`, Role & Permission RBAC, Rate Limiter |
| **Export & Backup** | ExcelJS 4.4, jsPDF 4.2, jspdf-autotable |

---

## Instalasi & Menjalankan Secara Lokal

### Prasyarat
- **Node.js 20+** (disarankan Node.js 22 LTS)
- **PostgreSQL** (lokal atau Neon Serverless PostgreSQL)

### 1. Instal Dependensi
```bash
npm install
```

### 2. Konfigurasi Environment Variables
Salin `.env.example` menjadi `.env` lalu isi nilainya:
```bash
cp .env.example .env
```

Variabel lingkungan yang digunakan:

| Variabel | Wajib | Keterangan |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL (mis. Neon pooled URL) |
| `JWT_SECRET` | Ya (Prod) | Secret signing JWT (minimal 32 karakter acak di production) |
| `BLOB_READ_WRITE_TOKEN` | Ya (Cloud) | Token Vercel Blob untuk unggah & proxy lampiran privat |
| `CRON_SECRET` | Opsional | Bearer token untuk endpoint cron `/api/sla/run-checks` |
| `PORT` | Opsional | Port server lokal (default: `3005`) |
| `NODE_ENV` | Opsional | `development` atau `production` |

### 3. Sinkronisasi Skema Database
```bash
npx prisma generate
npm run db:push
```

### 4. Jalankan Server Development
```bash
npm run dev
```
Aplikasi (frontend + API dalam satu port) akan berjalan di `http://localhost:3005`.

---

## Skrip `package.json`

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan Express + Vite HMR middleware pada port `3005` |
| `npm run lint` | Pengecekan tipe TypeScript (`tsc --noEmit`) |
| `npm run build` | Generate Prisma Client, build frontend Vite, dan bundle server (`dist/server.cjs`) |
| `npm run start` | Menjalankan server hasil build produksi (`node dist/server.cjs`) |
| `npm run db:push` | Mendorong skema `prisma/schema.prisma` ke database PostgreSQL |
| `npm run clean` | Menghapus direktori `dist/` dan file arsip sementara |

---

## Dokumentasi (`docs/`)

| Dokumen | Ringkasan Isi |
| :--- | :--- |
| [**ARCHITECTURE.md**](./docs/ARCHITECTURE.md) | Arsitektur sistem, struktur proyek, 27 model Prisma, penyimpanan lampiran, dan deployment |
| [**ALUR_DAN_STRUKTUR_TEKNIS_VOC.md**](./docs/ALUR_DAN_STRUKTUR_TEKNIS_VOC.md) | Diagram siklus hidup tiket VOC dan pemetaan kode end-to-end |
| [**API_DOCUMENTATION.md**](./docs/API_DOCUMENTATION.md) | Daftar lengkap endpoint REST API, autentikasi, payload, dan kode respons |
| [**MATRIKS_HAK_AKSES_PER_PERAN.md**](./docs/MATRIKS_HAK_AKSES_PER_PERAN.md) | Matriks RBAC 22 permission key, peran operasional, dan isolasi cakupan data |
| [**MATRIKS_HEALTH_SCORE.md**](./docs/MATRIKS_HEALTH_SCORE.md) | Formula perhitungan skor kesehatan tiket (0–100%) dan kategori warna |
| [**USER_GUIDE.md**](./docs/USER_GUIDE.md) | Panduan operasional harian pengguna lapangan & reviewer |
| [**ADMIN_GUIDE.md**](./docs/ADMIN_GUIDE.md) | Panduan administrasi operator, RBAC, SLA, audit log, dan backup/restore |
| [**CLIENT_SIDE_COMPRESSION_GUIDE.md**](./docs/CLIENT_SIDE_COMPRESSION_GUIDE.md) | Panduan kompresi media client-side sebelum unggah lampiran |
| [**UNIVERSAL_TOOLBAR_DESIGN.md**](./docs/UNIVERSAL_TOOLBAR_DESIGN.md) | Standar desain UI toolbar 2-baris pada modul utama |
| [**CHANGELOG.md**](./docs/CHANGELOG.md) | Riwayat versi dan pembaruan aplikasi |
