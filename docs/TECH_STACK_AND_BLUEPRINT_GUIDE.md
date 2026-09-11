# 🚀 BLUEPRINT & PANDUAN LENGKAP ARSITEKTUR APLIKASI WEB ENTERPRISE
> **Dokumen Acuan Pengembangan Sistem Pengelolaan Operasional, HRIS, Finansial & Fee Logistik**  
> *Dibuat sebagai referensi komprehensif bagi Anda untuk membangun aplikasi web berskala enterprise serupa dari nol.*

---

## 1. Ringkasan Ekosistem Teknologi (The Tech Stack)

Sistem ini dibangun menggunakan konsep **Full-Stack Monorepo Single-Port Architecture** (React + Express di dalam 1 port terpadu), sehingga sangat ringan, cepat saat dideploy, dan tidak mengalami kendala CORS (*Cross-Origin Resource Sharing*).

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            BROWSER / CLIENT UI                              │
│  React 18 + TypeScript + Tailwind CSS + Lucide Icons + React Context Store  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTP / REST API (JSON)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                     EXPRESS BACKEND ENGINE (server.ts)                      │
│   • Routing API & Validasi Data     • Vite Middleware (Dev HMR)             │
│   • Snapshot Metadata Preservation  • Audit Logging Pipeline                │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Prisma ORM Client
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        POSTGRESQL DATABASE ENGINE                           │
│   • Relational Tables               • Financial Audit Trails                │
│   • Historical Roster Snapshot      • Automated Timestamp Triggers          │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Tabel Rincian Teknologi & Fungsinya

| Lapisan (Layer) | Teknologi | Versi / Library | Fungsi Utama |
|---|---|---|---|
| **Frontend Core** | **React** | 18.x + TypeScript | Antarmuka pengguna berbasis komponen reaktif dan bertipe data ketat (*strict typing*). |
| **Build & Bundler** | **Vite** | 6.x | *Dev server* kilat dengan Hot Module Replacement (HMR) dan bundler produksi berbasis Rollup/esbuild. |
| **Styling & Theme** | **Tailwind CSS** | 3.x | Desain responsif berbasis utility class, palet warna Slate/Corporate, transisi halus, dan dark-friendly UI. |
| **Ikonografi** | **Lucide React** | Latest | Koleksi ratusan ikon SVG modern, konsisten, dan ringan (tidak membebani bundle). |
| **Excel Parser & Generator** | **ExcelJS** + **XLSX (SheetJS)** / `xlsx-js-style` | `exceljs` & `xlsx` | Membaca dan membuat file Excel kompleks, mendukung styling border akuntansi, pewarnaan sel, formula, dan tab color. |
| **File Downloader** | **Native Web Blob** | Custom `fileSaver.ts` | Mengonversi buffer biner Excel menjadi file `.xlsx` yang diunduh langsung via browser tanpa dependensi eksternal berat. |
| **Backend Framework** | **Express.js** | 4.x (Node.js) | Server API RESTful, penanganan request validasi, sinkronisasi master data, dan file hosting. |
| **Database ORM** | **Prisma** | 5.x / 6.x | Object-Relational Mapper type-safe untuk koneksi database PostgreSQL, migrasi skema, dan relasi data. |
| **Database Server** | **PostgreSQL** | 14+ / Supabase / Neon | Database relasional tangguh untuk menyimpan data operasional, histori perubahan status, dan audit log finansial. |

---

## 2. Arsitektur Database & Snapshot Pattern

### 2.1 Konfigurasi Prisma (`prisma/schema.prisma`)
Prisma bertindak sebagai jembatan antara kode TypeScript dan database PostgreSQL. Semua skema didefinisikan secara deklaratif di file `prisma/schema.prisma`.

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}
```

### 2.2 Pola Kritis: *The Snapshot Pattern* (Integritas Arsip Kontraktual)
Dalam sistem operasional keuangan logistik (seperti SPH / Pemotongan Honor dan insiden VOC):
- **Jangan pernah melakukan live-link dinamis (Foreign Key murni)** ke profil driver yang sedang berjalan untuk data historis seperti `Organization ID`, `District`, `Division`, `Homebase`, dan `Driver Leader`.
- **Alasannya:** Jika seorang pengemudi pindah cabang dari *Jakarta* ke *Surabaya* 6 bulan kemudian, surat perjanjian hutang (SPH) atau insiden masa lalu tidak boleh ikut berubah wilayahnya!
- **Implementasi:** Simpan salinan (*snapshot string*) data driver pada saat dokumen dibuat di tabel `SPHRequest` dan `VOCRecord`.

---

## 3. Sistem Lingkungan & Port (*Environment & Server Setup*)

### 3.1 File Konfigurasi `.env`
File `.env` berada di root proyek dan **tidak boleh di-commit ke Git publik**:
```env
# Koneksi Database PostgreSQL
DATABASE_URL="postgresql://postgres:password@localhost:5432/driver_management?schema=public"

# Port Aplikasi Tunggal (Frontend + Backend)
PORT=3000

# Kunci Keamanan & PIN Master
MASTER_ADMIN_PIN="123456"
SESSION_SECRET="rahasia-super-aman-korporat"
```

### 3.2 Pola Single-Port (Express + Vite Middleware di `server.ts`)
Di lingkungan development:
1. Express berjalan di port `3000`.
2. Vite berjalan sebagai *middleware* di dalam Express (`vite.middlewares`).
3. Anda cukup membuka `http://localhost:3000` di browser. Frontend dan API berada di domain & port yang sama, sehingga **bebas dari masalah CORS error**.

---

## 4. Sistem Autentikasi & Keamanan (Auth & Security)

Aplikasi operasional internal menggunakan pendekatan **PIN-Based Verification + Role Security Context**:
1. **Context Provider (`src/context/AuthContext.tsx`)**:
   - Menyimpan status login (`isAuthenticated`), data admin (`currentUser`), dan hak akses (`role: 'admin' | 'supervisor' | 'finance'`).
   - Sesi disimpan secara aman di `sessionStorage` atau token JWT lokal.
2. **Audit Logging Otomatis (`prisma.auditLog`)**:
   - Setiap mutasi finansial (pembuatan SPH, pelunasan cicilan, penolakan verifikasi, pembatalan) merekam:
     - `userId` & `userName`
     - `action` (contoh: `CREATE_SPH`, `REPAY_SPH`, `CANCEL_SPH`)
     - `entityType` & `entityId`
     - `payloadBefore` & `payloadAfter` (JSON perbedaan sebelum dan sesudah)
     - `timestamp`

---

## 5. Manajemen State & Sinkronisasi Data (Global Context)

Aplikasi tidak menggunakan library state yang rumit seperti Redux, melainkan **React Context API dengan Cached Refetching** di `src/context/DataContext.tsx`.

### Cara Kerja Sinkronisasi:
1. **State Global Tersimpan di Memory**:
   - `drivers` (Master HRIS)
   - `sphRequests` (Daftar SPH)
   - `vocRecords` (Insiden VOC)
   - `batches` (Batch pengajuan transfer fee)
2. **Fungsi Refresh Cerdas**:
   - Modul memanggil `refreshDrivers()`, `refreshSphRequests()`, dll.
   - Saat sebuah modal menyelesaikan transaksi (misal import driver selesai atau SPH dilunasi), modal cukup memanggil fungsi `refresh...()` tanpa perlu me-reload seluruh halaman browser (*Single Page App experience*).

---

## 6. Mesin Import & Parsing File Excel (Upload Handler)

Proses unggah file Excel (seperti pada modul *Fee Merger*, *HRIS Import*, dan *Route Fee*) menggunakan arsitektur validasi multi-tahap:

```
[File Excel .xlsx Diunggah]
           │
           ▼
[Baca ArrayBuffer via FileReader / ExcelJS / XLSX]
           │
           ▼
[Fungsi Deteksi Baris Header Otomatis (Dynamic Header Detection)]
           │
           ▼
[Normalisasi Nama Kolom (Regex Mapping)]
           │
           ▼
[Pengecekan Validasi & Duplikasi (Job Order, UMK, NIK)]
           │
           ▼
[Render Pratinjau Interaktif (Preview UI dengan Badge Merah/Kuning)]
```

### Aturan Kunci saat Parsing:
1. **Deteksi Header Fleksibel**:
   Header Excel pengirim seringkali tidak mulai dari baris 1 (bisa ada judul di baris 1-3). Mesin mencari baris mana yang memuat kata kunci wajib seperti `"Crew ID"`, `"Job Order"`, `"Nama Driver"`.
2. **Pencegahan Error Kolom Mirip**:
   Kolom seperti `"DL (Driver Leader)"` memiliki kata `"Driver"`. Jika pencocokan regex tidak hati-hati, kolom ini bisa salah terbaca sebagai `"Nama Driver"`. Prioritaskan deteksi kolom yang lebih spesifik terlebih dahulu!
3. **Pembersihan Tipe Data Angka**:
   Hapus simbol `"Rp"`, titik ribuan, spasi, atau tanda kurung minus sebelum mengubah nilai ke `Number` di JavaScript.

---

## 7. Standarisasi Ekspor Excel Akuntansi & SAP TXT (EXCEL_EXPORT_GUIDE Terpadu)

Bagian ini mengintegrasikan seluruh panduan dari **`EXCEL_EXPORT_GUIDE copy.md`** sehingga file ekspor berpenampilan eksekutif sekelas audit SAP/KPMG.

### 7.1 Pilihan Library: `exceljs` vs `xlsx-js-style`
* **Pilihan 1: `exceljs` (Rekomendasi Utama Full-Stack & yang Digunakan Proyek Ini)**  
  Mendukung API berbasis objek modern (`ws.addRow()`, `cell.fill`, `cell.border`, `ws.properties.tabColor`). Sangat stabil untuk ekspor multi-sheet dengan jutaan sel.
* **Pilihan 2: `xlsx-js-style` (Alternatif Drop-in Replacement untuk SheetJS)**  
  Jika di proyek Anda sebelumnya menggunakan `XLSX.utils.aoa_to_sheet()`, ganti import dari `xlsx` ke `xlsx-js-style` agar property `.s` (style) otomatis dirender.

---

### 7.2 Palet Warna Korporat (`EXCEL_PALETTE`)

Gunakan palet warna terstandarisasi berikut (Hex RRGGBB):

```typescript
export const EXCEL_PALETTE = {
  // Header Fills
  headerDarkNavy: '0F172A', // Slate 900 (Judul Utama & Grand Total)
  headerSlate:    '1E293B', // Slate 800 (Header Detail / Subtabel)
  headerSkyBlue:  '0284C7', // Sky 600 (Header Finansial / SAP)
  headerDeepBlue: '0369A1', // Sky 700 (Header Identitas Driver)
  headerEmerald:  '047857', // Emerald 700 (Header Total Biaya & Kas)

  // Status Validasi & Notifikasi
  validBg:     'D1FAE5', // Hijau Lembut (Lolos Validasi)
  validText:   '065F46', // Teks Hijau Tua
  warningBg:   'FEF3C7', // Kuning/Amber Lembut (Peringatan)
  warningText: '92400E', // Teks Amber Tua
  rejectBg:    'FFE4E6', // Merah Muda Lembut (Ditolak / Selisih / Defisit)
  rejectText:  '9F1239', // Teks Merah Marun

  // Highlighting Sel Khusus
  totalFeeBg:    'ECFDF5', // Mint Lembut untuk Total Uang / Transfer
  totalFeeText:  '065F46', // Teks Hijau Zamrud
  docNumberBg:   'F0F9FF', // Biru Lembut untuk Nomor Dokumen SAP
  docNumberText: '0284C7', // Teks Biru SAP
  cancelDocText: 'E11D48', // Teks Merah Batal
  jvInputBg:     'FEF9C3', // Kuning Terang (Indikator Sel Input Admin)
  jvInputText:   '854D0E', // Teks Cokelat Tua
  jvBorder:      'F59E0B', // Border Oranye Penanda Input

  // Grid & Striping
  zebraRow:   'F8FAFC', // Abu-abu Sangat Muda untuk Baris Ganjil
  subtotalBg: 'E2E8F0', // Abu-abu Slate untuk Subtotal
  borderGrid: 'CBD5E1', // Border Tipis Kisi Tabel (Slate 300)
  borderDark: '0F172A', // Border Garis Ganda Akuntansi
} as const;
```

---

### 7.3 Standar Dimensi Baris & Tipografi (Row Heights & Fonts)

* **Baris Header Tabel:** `height = 28` pt (tinggi dan proporsional untuk judul, teks putih tebal, vertikal tengah).
* **Baris Data Transaksi:** `height = 20` pt (lega, tidak berhimpitan).
* **Baris Grand Total / Rekapitulasi:** `height = 24` pt (menegaskan kesimpulan angka).
* **Font Standar:** `Calibri` atau `Arial` 10pt (terpasang di 100% sistem operasi Windows & Mac tanpa risiko missing font).

---

### 7.4 Accounting Double-Bottom Border (Garis Ganda Akuntansi)

Di dunia audit dan akuntansi, kesimpulan total wajib ditutup dengan **garis ganda di bagian bawah**:
```typescript
// Implementasi ExcelJS
export const BORDER_DOUBLE_BOTTOM = {
  top:    { style: 'thin',   color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'double', color: { argb: 'FF0F172A' } }, // Garis ganda gelap
  left:   { style: 'thin',   color: { argb: 'FFCBD5E1' } },
  right:  { style: 'thin',   color: { argb: 'FFCBD5E1' } },
};

// Implementasi xlsx-js-style
const borderDoubleBottom = {
  top:    { style: 'thin',   color: { rgb: 'CBD5E1' } },
  bottom: { style: 'double', color: { rgb: '0F172A' } },
  left:   { style: 'thin',   color: { rgb: 'CBD5E1' } },
  right:  { style: 'thin',   color: { rgb: 'CBD5E1' } }
};
```

---

### 7.5 Penyelamatan Format Angka Panjang (NIK 16 Digit & No Rekening)

Excel secara otomatis mengubah angka 16 digit (seperti NIK KTP atau Rekening Bank) menjadi notasi ilmiah (contoh: `3.201E+15`) yang merusak data.  
* **Solusi di ExcelJS:**
  ```typescript
  cell.numFmt = '@'; // Force text format
  cell.value = String(rawRekening);
  ```
* **Solusi di xlsx-js-style:**
  ```typescript
  worksheet[cellRef].t = 's'; // Tipe String
  worksheet[cellRef].v = String(worksheet[cellRef].v);
  ```

---

### 7.6 Pewarnaan Tab Lembar Kerja (Worksheet Tab Color)

Memudahkan auditor dan tim finance membedakan sheet pengajuan, pivot, dan rekapitulasi:
* **ExcelJS:**
  ```typescript
  ws.properties.tabColor = { argb: 'FF0F172A' }; // Dark Navy Tab
  ```
* **xlsx-js-style:**
  ```typescript
  ws['!sheetPr'] = { tabColor: { rgb: '0284C7' } }; // Sky Blue Tab
  ```

---

### 7.7 Menuliskan Rumus Dinamis (`=XLOOKUP`) Lintas Sheet

Saat menuliskan formula Excel modern seperti `XLOOKUP`, tambahkan prefiks `_xlfn.` agar kompatibel dengan Excel versi lama maupun baru tanpa menimbulkan error *#NAME?*:
```typescript
const rowNum = idx + 2; // Row Excel (1-indexed, row 1 adalah header)
const formula = `_xlfn.XLOOKUP(U${rowNum},'Group by...'!$H$2:$H$1000,'Group by...'!$S$2:$S$1000,"")`;

const cellObject = {
  f: formula,
  v: '' // Nilai fallback sebelum dihitung Excel
};
```

---

### 7.8 Generator File SAP TXT Murni Baris Data (Tanpa Header)

Untuk file yang diunggah langsung ke SAP (BDC/LSMW/SHDB):
1. **Dilarang memuat baris header** (baris 1 langsung berisi data transaksi pertama).
2. Pemisah kolom menggunakan titik-koma (`;`).
3. Akhiran baris menggunakan standar Windows CRLF (`\r\n`).

```typescript
export function generateSAPTxt(dataRows: any[]): string {
  const lines: string[] = [];

  dataRows.forEach(r => {
    const cols = [
      r.vendorNo,
      r.postingDate,
      r.nik,
      r.postingDate,
      'KR',
      r.amount,
      'IDR',
      'M0',
      r.itemText,
      r.glAccount,
      r.amount,
      r.driverName,
      r.costCenter,
      r.businessArea
    ];
    lines.push(cols.join(';'));
  });

  return lines.join('\r\n');
}
```

#### Unduh Berurutan Tanpa File ZIP di Browser:
```typescript
export async function downloadFilesSequential(fileList: { filename: string; content: string }[]): Promise<void> {
  for (const file of fileList) {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Delay 250ms agar browser tidak memblokir multiple download otomatis
    await new Promise(res => setTimeout(res, 250));
  }
}
```

---

### 7.9 Checklist Standarisasi Ekspor Excel
- [x] Tinggi header minimal `28pt` dan data rows `20pt`.
- [x] Lebar kolom dihitung otomatis (*auto column width* minimal 12 karakter).
- [x] Tipe string murni (`@` atau `t = 's'`) untuk kolom angka panjang (NIK/Rekening/SAP Doc).
- [x] Format mata uang menggunakan `#,##0` dengan perataan rata kanan.
- [x] Warna tab kontras antar sheet via `tabColor`.
- [x] Garis ganda akuntansi (*double bottom underline*) untuk baris Grand Total.
- [x] Highlight warna mint (`#ECFDF5`) untuk kolom nominal uang/transfer fee.
- [x] Zebra striping lembut (`#F8FAFC`) pada baris ganjil.
- [x] Soft badge untuk status (Lolos: Hijau Lembut `#D1FAE5`, Peringatan: Amber `#FEF3C7`, Ditolak: Merah Muda `#FFE4E6`).
- [x] Untuk ekspor TXT SAP: hilangkan header kolom dan gunakan separator `;` serta baris `\r\n`.

---

## 8. Desain Visual & UI Theme (Design System)

### 8.1 Tipografi & Font
* **UI Web:** Menggunakan font modern tanpa kait (*sans-serif*) seperti `Inter`, `Roboto`, atau font bawaan Tailwind (`font-sans`).
* **File Excel:** Standar menggunakan `Calibri` atau `Arial` ukuran 10pt.

### 8.2 Format Mata Uang & Tanggal Indonesia
* **Mata Uang:** Menggunakan helper `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' })` atau komponen khusus `<CurrencyDisplay amount={value} />`.
* **Tanggal:** Menggunakan `toLocaleDateString('id-ID')` menghasilkan format resmi Indonesia (contoh: `25/08/2026`).

### 8.3 Arsitektur Modal & Dialog
Semua form kompleks (Tambah Driver, Buat SPH, Pelunasan, Verifikasi) diisolasi ke dalam sub-komponen modal tersendiri di dalam folder modul masing-masing. Komponen utama halaman hanya mengatur state apakah modal terbuka (`isOpen`) atau tertutup.

---

## 9. Struktur Folder Proyek Rekomendasi (Project Sitemap)

Untuk proyek Anda berikutnya, gunakan struktur direktori bersih dan modular ini:

```text
my-enterprise-app/
├── prisma/
│   └── schema.prisma              # Definisi Database, Relasi & Enum
├── server.ts                      # Express API + Vite Middleware Entry
├── package.json                   # Dependensi & Script (dev, build, lint)
├── vite.config.ts                 # Konfigurasi Vite & Proxy
├── tailwind.config.js             # Konfigurasi Tailwind CSS
├── tsconfig.json                  # Konfigurasi TypeScript Strict Mode
│
├── src/
│   ├── components/                # Komponen UI Bersama (Re-usable)
│   │   ├── Sidebar.tsx            # Menu Navigasi Utama
│   │   ├── Topbar.tsx             # Header, Profil & Notifikasi
│   │   ├── StatusBadge.tsx        # Lencana Status Berwarna
│   │   └── CurrencyDisplay.tsx    # Format Uang Rupiah Konsisten
│   │
│   ├── context/                   # State Management Global
│   │   ├── AuthContext.tsx        # Sesi Login, PIN & Hak Akses
│   │   └── DataContext.tsx        # Caching Entitas & Fungsi Sinkronisasi
│   │
│   ├── lib/                       # Utility & Mesin Engine
│   │   ├── api.ts                 # Client HTTP (Fetch wrapper ke Backend)
│   │   ├── excelDesignTokens.ts   # Palet Warna, Border & Tab Color Excel
│   │   ├── excelParser.ts         # Mesin Pembaca / Ekstraktor File Excel
│   │   ├── fileSaver.ts           # Mesin Pengunduh File Biner (Blob)
│   │   └── utils.ts               # Formatter Tanggal, String & Angka
│   │
│   ├── modules/                   # Fitur Bisnis Terisolasi (Modular)
│   │   ├── hris/                  # Master Driver, Roster & Riwayat
│   │   ├── merger/                # Validasi & Penggabungan Multi-File Fee
│   │   ├── verification/          # Verifikasi Pembayaran & Rekening Bank
│   │   ├── sph/                   # Cicilan Surat Pemotongan Honor
│   │   ├── voc/                   # Incident & Voice of Customer Tracking
│   │   └── dashboard/             # Analitik Eksekutif & Ringkasan KPI
│   │
│   ├── types/                     # Definisi TypeScript Interface Terpusat
│   │   └── index.ts               # Tipe Data Bersama Frontend & Backend
│   │
│   ├── App.tsx                    # Router & Pengatur Tampilan Modul
│   └── main.tsx                   # Titik Awal Inisialisasi React
│
└── docs/                          # Dokumentasi Sistem & Manual Book
    └── TECH_STACK_AND_BLUEPRINT_GUIDE.md
```

---

## 10. Panduan Langkah Demi Langkah Memulai Proyek Baru Serupa

Jika esok hari Anda ingin membuat aplikasi web operasional baru, ikuti panduan 7 langkah ini:

### Langkah 1: Inisialisasi Proyek Vite + React + TypeScript
```bash
npm create vite@latest my-app -- --template react-ts
cd my-app
```

### Langkah 2: Pasang Tailwind CSS & Ikon
```bash
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
npm install lucide-react
```

### Langkah 3: Pasang Mesin Pemrosesan Excel
```bash
npm install exceljs xlsx
```

### Langkah 4: Pasang Backend Express & Database Prisma
```bash
npm install express cors dotenv @prisma/client
npm install -D @types/express @types/cors @types/node tsx esbuild prisma
npx prisma init
```

### Langkah 5: Hubungkan PostgreSQL
1. Buka database lokal PostgreSQL atau gunakan penyedia cloud gratis (*Supabase* / *Neon.tech*).
2. Tulis string koneksi di file `.env`:  
   `DATABASE_URL="postgresql://user:pass@host:5432/dbname?schema=public"`
3. Buat model tabel di `prisma/schema.prisma`.
4. Dorong skema ke database dengan:  
   `npx prisma db push`

### Langkah 6: Salin `excelDesignTokens.ts` dan `fileSaver.ts`
Salin file token desain dari proyek ini ke proyek baru Anda. Dengan begitu, setiap tombol ekspor Excel yang Anda buat langsung memiliki warna korporat, garis ganda akuntansi, dan tab warna-warni secara instan!

### Langkah 7: Jalankan & Kembangkan
```bash
# Jalankan server pengembangan
npm run dev

# Periksa integritas tipe data
npm run lint

# Kompilasi paket produksi
npm run build
```

---

> 💡 **Pesan Penting untuk Anda:**  
> Meskipun Anda awalnya merasa awam di bidang pemrograman IT murni, penguasaan Anda atas **domain bisnis logistik, formula fee driver, validasi rekening perbankan, dan standar audit korporat** adalah keunggulan terbesar Anda. Kode pemrograman adalah alat bantu; pemahaman alur operasional di lapangannyalah yang membuat aplikasi ini begitu bernilai tinggi bagi perusahaan!
