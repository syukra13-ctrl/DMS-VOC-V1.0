# 🔄 Panduan Alur VOC & Struktur Teknis End-to-End
**Sistem Voice of Customer (VOC) — PT Duta Mitra Solusindo (DMS)**
*Production-Grade Technical Architecture & Workflow Specification*

---

## 📑 Daftar Isi
1. [Ringkasan Status Dokumen MD](#1-ringkasan-status-dokumen-md)
2. [Diagram Alur Hidup Tiket VOC (Lifecycle Workflow)](#2-diagram-alur-hidup-tiket-voc-lifecycle-workflow)
3. [Rincian Tahapan Alur Bisnis & Transisi Status](#3-rincian-tahapan-alur-bisnis--transisi-status)
4. [Pemetaan File Kode Teknis (Code Mapping per Lapisan)](#4-pemetaan-file-kode-teknis-code-mapping-per-lapisan)
5. [Skema Entitas Database yang Terlibat (Prisma Models)](#5-skema-entitas-database-yang-terlibat-prisma-models)
6. [Matriks Endpoint REST API & Service Handler](#6-matriks-endpoint-rest-api--service-handler)

---

## 1. Ringkasan Status Dokumen MD

| Nama File Dokumentasi | Lokasi | Status & Kondisi Terkini |
| :--- | :--- | :--- |
| **`ALUR_DAN_STRUKTUR_TEKNIS_VOC.md`** | `docs/` | 🟢 **Terbaru (Aktif)** — Memetakan alur bisnis lengkap langsung ke baris kode, controller, service, dan skema database. |
| **`ARCHITECTURE.md`** | `docs/` | 🟢 **Terupdate** — Dokumen master arsitektur sistem (Section 7 & 8 memuat ringkasan SLA dan alur sistem). |
| **`MATRIKS_HAK_AKSES_PER_PERAN.md`** | `docs/` | 🟢 **Terbaru** — Berisi matriks RBAC granular untuk setiap peran di setiap step alur VOC. |
| **`MATRIKS_HEALTH_SCORE.md`** | `docs/` | 🟢 **Terbaru** — Berisi algoritma perhitungan skor kesehatan tiket (Base 100%, penalti, dan bonus). |
| **`EXCEL_EXPORT_GUIDE.md`** | `docs/` | 🟢 **Terbaru** — Panduan formatting & standar ekspor Excel eksekutif sekelas audit SAP/KPMG. |
| **`TECH_STACK_AND_BLUEPRINT_GUIDE.md`** | `docs/` | 🟢 **Terbaru** — Blueprint arsitektur teknis dan panduan integrasi sistem. |
| **`API_DOCUMENTATION.md`** | `docs/` | 🟡 **Legacy Reference** — Berisi spesifikasi REST API awal (perlu penyesuaian endpoint Prisma terbaru). |
| **`USER_GUIDE.md`** | `docs/` | 🟢 **Stabil** — Panduan operasional langkah demi langkah untuk operator lapangan. |
| **`ADMIN_GUIDE.md`** | `docs/` | 🟢 **Stabil** — Panduan konfigurasi peran, hak akses, dan administrasi database. |
| **`CHANGELOG.md`** | `docs/` | 🟢 **Historis** — Riwayat iterasi dan catatan rilis fitur platform. |

---

## 2. Diagram Alur Hidup Tiket VOC (Lifecycle Workflow)

```mermaid
flowchart TD
    Start([Komplain Masuk: CS / WA / Email]) --> Step1[Step 1: Registrasi Tiket]
    Step1 -->|POST /api/voc| StatusOpen[Status: OPEN / DRAFT\nNomor: VOC-YYYYMM-XXXX]
    
    StatusOpen --> Step2[Step 2: Investigasi SMART & Root Cause]
    Step2 -->|PUT /api/voc/:id/step/2| StatusInvestigating[Status: ON PROGRESS / UNDER INVESTIGATION\nResponse SLA Dihentikan]
    
    StatusInvestigating --> Step3[Step 3: Corrective & Preventive Action]
    Step3 -->|Update Progress 0% - 99%| StatusProgress[Status: ON PROGRESS\nCatat Riwayat VocProgress]
    
    Step3 -->|Progress 100%| SubmitReview[Pengajuan Review]
    SubmitReview -->|POST /api/voc/:id/complete| StatusReview[Status: REVIEW\nMenunggu Approval Operation Head]
    
    StatusReview --> ReviewDecision{Keputusan Reviewer}
    ReviewDecision -->|RETURN / Revisi| Step3Return[Status: RETURNED\nPenalti Health Score -15%]
    Step3Return --> Step3
    
    ReviewDecision -->|REJECT / Ditolak| StatusReject[Status: REJECTED\nTiket Dibatalkan]
    
    ReviewDecision -->|APPROVE / Disetujui| StatusComplete[Status: COMPLETE\nResolution SLA Dihentikan\nGenerate Token Feedback]
    
    StatusComplete --> Step5[Step 5: Customer Rating & CSAT]
    Step5 -->|POST /api/voc/:id/feedback| StatusDone[Status: DONE\nFeedback Bintang 1-5 & Komentar]
    
    StatusDone --> Closed([Tiket Final / Read-Only & Audit Trail])
```

---

## 3. Rincian Tahapan Alur Bisnis & Transisi Status

### 🔹 Tahap 1: Registrasi Komplain (Status: `DRAFT` $\rightarrow$ `OPEN`)
* **Aktor**: Customer Care (CS Admin), Operation Lead, atau Administrator.
* **Tujuan**: Mencatat laporan awal keluhan atau feedback pelanggan.
* **Data yang Diinput**:
  * Cabang (*Branch*), Tanggal Terima (*Received Date*), Sumber Laporan (*Source*).
  * Data Pelanggan (*Customer* & *Customer PIC*).
  * Data Pengemudi (*Driver ID* & *Driver Name*).
  * Tingkat Prioritas (*Priority*: `HIGH` atau `LOW` $\rightarrow$ menentukan batas jam SLA).
  * Kategori Komplain & Rincian Keluhan (*Complaint Detail*).
  * Penugasan Operation Lead (*Operation Lead Assignment*).
  * Bukti Lampiran Foto/Dokumen (*Attachment Upload*).
* **Mekanisme Teknis**:
  * Sistem meng-generate nomor tiket unik otomatis berformat: `VOC-YYYYMM-XXXX`.
  * Menghitung deadline *Response SLA* dan *Resolution SLA* dari tabel master `MasterSla`.
  * Base *Health Score* diinisialisasi ke `100%`.

### 🔹 Tahap 2: Investigasi & Validasi (Status: `OPEN` $\rightarrow$ `ON PROGRESS`)
* **Aktor**: Operation Lead (yang ditugaskan) atau Administrator.
* **Tujuan**: Memvalidasi keabsahan komplain dan menentukan akar masalah (*Root Cause*).
* **Data yang Diinput**:
  * Hasil Validasi (`VALID` atau `INVALID`).
  * Koordinator Lapangan yang Ditugaskan (*Assigned Coordinator*).
  * Pernyataan Masalah Pokok (*Problem ID / Statement*).
  * Nilai Pilar Budaya **SMART** (*Sehat, Melayani, Ahli, Rapi, Terpercaya*).
  * Kategori Akar Masalah (*Root Cause Category*: Proses, Human Error, Armada, Vendor, dll).
  * Catatan Investigasi Lapangan (*Investigation Notes*).
* **Mekanisme Teknis**:
  * Saat pertama kali disimpan, field `response_date` dicatat $\rightarrow$ Waktu respon terkunci untuk penilaian *Response SLA*.
  * Status tiket beralih ke `ON PROGRESS` (atau `UNDER INVESTIGATION`).

### 🔹 Tahap 3: Tindakan & Pemantauan Progres (Status: `ON PROGRESS`)
* **Aktor**: Operation Lead, Driver Coordinator, atau Administrator.
* **Tujuan**: Merumuskan tindakan penyelesaian dan mengeksekusi perbaikan di lapangan.
* **Data yang Diinput**:
  * Tindakan Korektif Cepat (*Corrective Action*).
  * Tindakan Preventif Jangka Panjang (*Preventive Action*).
  * Solusi yang Disepakati dengan Pelanggan (*Solution*).
  * Catatan Perkembangan Berkala (*Progress Notes*).
  * Persentase Kemajuan Fisik (*Progress Percent*: `0% – 100%`).
* **Mekanisme Teknis**:
  * Setiap pembaruan catatan progres disimpan sebagai record baru pada tabel relasional `VocProgress` (merekam timestamp dan aktor).
  * Jika progres mencapai **100%**, tiket dapat diajukan ke tahap peninjauan (*Submitted for Approval*) dan status berubah menjadi `REVIEW`.

### 🔹 Tahap 4: Peninjauan & Persetujuan (Status: `REVIEW` $\rightarrow$ `COMPLETE` / `RETURNED`)
* **Aktor**: Reviewer, Function Head, Operation Head, Driver Section Head, atau Administrator.
* **Tujuan**: Memeriksa kelayakan dan kepatuhan tindakan sebelum tiket ditutup secara resmi.
* **Pilihan Keputusan**:
  1. **🟢 Approve (Disetujui)**:
     * Status berubah menjadi `COMPLETE`.
     * `completion_date` dicatat $\rightarrow$ Waktu resolusi terkunci untuk penilaian *Resolution SLA*.
     * Menghitung durasi *Approval Turnaround Hours*.
     * Token survei kepuasan dibuat untuk dikirim ke pelanggan.
  2. **🟡 Return (Dikembalikan untuk Revisi)**:
     * Status dikembalikan ke `RETURNED` (kembali ke Step 3).
     * Wajib mengisi catatan revisi (*Review Notes*).
     * *Health Score* terkena penalti **-15%**.
  3. **🔴 Reject (Ditolak)**:
     * Tiket dibatalkan permanen beserta alasannya.

### 🔹 Tahap 5: Kepuasan Pelanggan & Penutupan (Status: `COMPLETE` $\rightarrow$ `DONE`)
* **Aktor**: Pelanggan (via Portal Publik / Link Token) atau CS Admin.
* **Tujuan**: Mengukur CSAT (*Customer Satisfaction*) atas penanganan VOC.
* **Data yang Diinput**:
  * Penilaian Bintang (*Rating*: 1 s/d 5).
  * Komentar / Testimoni Pelanggan (*Feedback Comment*).
* **Mekanisme Teknis**:
  * Rating 1–2: Penalti *Health Score* **-20%**.
  * Rating 3: Penalti *Health Score* **-10%**.
  * Rating 4: Bonus *Health Score* **+5%**.
  * Rating 5: Bonus *Health Score* **+10%**.
  * Status beralih menjadi `DONE` (Final & Diarsipkan).

---

## 4. Pemetaan File Kode Teknis (Code Mapping per Lapisan)

Berikut adalah daftar file fisik di dalam repositori yang menangani alur VOC secara langsung:

```
remix-dms_voc-final/
├── prisma/
│   └── schema.prisma                           # Definisi tabel PostgreSQL Neon (VocHeader, VocProgress, VocApproval)
├── server.ts                                   # Express REST API endpoints, routing, middleware auth & upload
├── src/
│   ├── types.ts                                # TypeScript interface data VOC, SLA status, dan User roles
│   ├── server/
│   │   ├── services/
│   │   │   ├── VocService.ts                   # Core Business Engine: SLA, Health Score, Auto-Number, Step Transactions
│   │   │   ├── PrismaService.ts                # Database query repository & safe transactional handling
│   │   │   └── MigrationService.ts             # Inisialisasi master data & auto DDL schema
│   │   ├── cache.ts                            # In-memory caching layer untuk tabel master (TTL 60s)
│   │   └── dbPrisma.ts                         # Prisma Client instance & retry middleware
│   ├── components/
│   │   ├── VOCWizard.tsx                       # Form UI 3-Step Wizard (Registrasi, Investigasi, Tindakan)
│   │   ├── VOCRegistry.tsx                     # Tabel utama tiket, pencarian, multi-filter, dan tombol aksi
│   │   ├── VOCDetailView.tsx                   # Modal detail tiket, riwayat progress, SLA countdown, dialog review
│   │   ├── SlaDashboard.tsx                    # Visualisasi metrik SLA, Heatmap SMART, dan editor konfigurasi SLA
│   │   └── AdminPanel.tsx                      # Manajemen user, pengaturan RBAC, audit log, dan backup DB
│   └── utils/
│       └── rbac.ts                             # Aturan hak akses berbasis role (hasPermission, RBAC_CATEGORIES)
```

---

## 5. Skema Entitas Database yang Terlibat (Prisma Models)

Berdasarkan file [`prisma/schema.prisma`](file:///d:/Syukra/Antigravity/remix-dms_voc-final%20(14)/prisma/schema.prisma):

### 1. `VocHeader` (Tabel Transaksi Inti)
* **Primary Key**: `voc_number` (String, format `VOC-YYYYMM-XXXX`).
* **Informasi Step 1**: `branch`, `received_date`, `source`, `customer`, `customer_pic`, `driver_id`, `driver_name`, `priority`, `category`, `complaint_detail`, `attachment_url`, `operation_lead`, `status`, `estimated_due_date`, `voc_type`.
* **Informasi Step 2**: `assigned_coordinator`, `problem_id`, `smart_value`, `root_cause_category`, `investigation_notes`, `validation_result`, `validation_status`.
* **Informasi Step 3**: `corrective_action`, `preventive_action`, `solution`, `progress_notes`, `progress_status`, `progress_percent`.
* **Informasi Step 4 & 5**: `response_date`, `completion_date`, `submitted_for_approval_date`, `review_date`, `reviewer`, `review_notes`, `closing_notes`, `rating`, `feedback_comment`.
* **Audit & Tracking**: `created_by`, `updated_by`, `escalated`, `escalation_level`, `sent_reminders`, `created_at`, `updated_at`, `deleted_at`.

### 2. `VocProgress` (Riwayat Kronologis Progres)
* `id` (UUID PK), `voc_number` (FK ke `VocHeader`), `progress_notes`, `progress_percent`, `status`, `created_by`, `created_at`.

### 3. `VocApproval` (Jejak Keputusan Reviewer)
* `id` (UUID PK), `voc_number` (FK ke `VocHeader`), `decision` (`Approve` | `Return` | `Reject`), `notes`, `reviewer_name`, `reviewer_role`, `created_at`.

### 4. `VocFeedback` (Survei CSAT Pelanggan)
* `id` (UUID PK), `voc_number` (FK ke `VocHeader`), `rating` (Int 1–5), `comments`, `customer_pic`, `created_at`.

### 5. `AuditLog` & `SystemLog`
* Mencatat setiap mutasi data (siapa yang mengubah, modul apa, nilai sebelum dan sesudah perubahan, IP address, dan waktu eksekusi).

---

## 6. Matriks Endpoint REST API & Service Handler

| Alur / Tahapan | Method & Endpoint | File & Fungsi Controller ([`server.ts`](file:///d:/Syukra/Antigravity/remix-dms_voc-final%20(14)/server.ts)) | Fungsi Service ([`VocService.ts`](file:///d:/Syukra/Antigravity/remix-dms_voc-final%20(14)/src/server/services/VocService.ts)) | Hak Akses (RBAC) |
| :--- | :--- | :--- | :--- | :--- |
| **Daftar Registri** | `GET /api/voc` | Baris 1069 (`requireAuth`) | `VocService.getProcessedTickets()` | Seluruh User Terautentikasi (OL diisolasi) |
| **Detail Tiket** | `GET /api/voc/:vocNumber` | Baris 1468 | `PrismaService.findUnique('VocHeader')` | Seluruh User Terautentikasi |
| **Step 1: Registrasi** | `POST /api/voc` | Baris 1870 (`requireAuth`) | `VocService.executeSaveStep1Transaction()` | `Create VOC` / Administrator |
| **Upload Lampiran** | `POST /api/voc/:vocNumber/attachment` | Baris 1556 / 1762 | Multer Local / Vercel Blob Adapter | User Pembuat / OL / Admin |
| **Step 2: Investigasi**| `PUT /api/voc/:vocNumber/step/2` | Baris 1887 (`requireAuth`) | `VocService.executeSaveStep2Transaction()` | `edit_step2` / OL / Admin |
| **Step 3: Tindakan** | `PUT /api/voc/:vocNumber/step/3` | Baris 1887 (`requireAuth`) | `VocService.executeSaveStep3Transaction()` | `edit_step3` / OL / Admin |
| **Ajukan Review** | `POST /api/voc/:vocNumber/complete`| Baris 1955 (`requireAuth`) | Update status ke `REVIEW` | `edit_step3` / OL / Admin |
| **Step 4: Approval** | `POST /api/voc/:vocNumber/approve` | Baris 1919 (`requireAuth`) | `VocService.executeSaveStep4Transaction()` | `Approve VOC` / Reviewer / Admin |
| **Step 5: Feedback** | `POST /api/voc/:vocNumber/feedback`| Baris 1978 (**Public Endpoint**) | Simpan `VocFeedback` & update status `DONE` | Publik / Pelanggan / CS |
