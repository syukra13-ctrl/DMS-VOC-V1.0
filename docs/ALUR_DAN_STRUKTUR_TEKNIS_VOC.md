# Alur VOC & Struktur Teknis End-to-End

**Sistem Voice of Customer (VOC) — PT Duta Mitra Solusindo (DMS)**

Dokumen ini memetakan siklus hidup tiket VOC dari penerimaan keluhan hingga penutupan dan penilaian pelanggan, beserta lokasi file dan fungsi yang menangani setiap tahap.

---

## 1. Diagram Siklus Hidup Tiket VOC

```mermaid
flowchart TD
    Start([Laporan Masuk: WA / Email / Phone / Solcen / Visit]) --> Step1[Step 1: Registrasi Tiket]
    Step1 -->|Simpan Draft| Draft[Status: DRAFT]
    Draft --> Step1
    Step1 -->|Submit Step 1 - POST /api/voc| Open[Status: OPEN\nNomor: VOC-YYYY-NNNNNN]

    Open -->|Mulai Investigasi / Simpan Step 2| OnProgress[Status: ON PROGRESS\nresponse_date tercatat]
    OnProgress -->|Validasi INVALID di Step 2| DoneInvalid[Status: DONE\nKasus Ditutup - Invalid]

    OnProgress -->|Step 2 Investigasi Lengkap + Step 3 Penutupan| Review[Status: REVIEW / COMPLETE\nMenunggu Keputusan Reviewer]

    Review -->|POST /api/voc/:id/approve atau /review| Decision{Keputusan Reviewer}
    Decision -->|Return / Reject| OnProgress
    Decision -->|Approve / Mark as Done| Done[Status: DONE\nreview_date & completion_date final\nTiket & Lampiran Terkunci]

    Done -->|Link Publik Pelanggan| Feedback[Portal Customer Feedback\nPOST /api/voc/:id/feedback]
    Feedback --> Archived([Rating 1-5 & Komentar Tercatat\nRead-Only & Audit Trail])
```

> **Catatan Tiket Non-Komplain (`Pujian` / `Kritik` / `Saran`):**  
> Tiket non-komplain ditandai `Non-SLA` pada kalkulasi SLA dan dapat langsung diselesaikan tanpa kewajiban mengisi 6 kolom investigasi teknis Step 2.

---

## 2. Rincian Tahapan Bisnis & Transisi Status

### Tahap 1 — Registrasi VOC (`DRAFT` / `OPEN`)
- **Aktor:** `Operation Lead`, `Administrator`, atau pengguna dengan izin `create_voc` / `edit_step1`.
- **Isian Wajib (non-draft):** Cabang (`branch`), tanggal terima (`received_date`), sumber (`source`), pelanggan (`customer`), pengemudi (`driver_id`), prioritas (`LOW` / `HIGH`), kategori (wajib untuk `Komplain`), uraian keluhan (`complaint_detail`), dan `operation_lead`.
- **Proses Server (`VocService.executeSaveStep1Transaction`):**
  - Membentuk nomor tiket berurutan tahunan `VOC-YYYY-NNNNNN` melalui `PrismaService.generateVocNumber()` (mengecek seluruh baris termasuk soft-deleted).
  - Menghitung `estimated_due_date` berdasarkan `MasterSla.resolution_hours` (`LOW` = 24 jam, `HIGH` = 48 jam).
  - Mencatat entri awal pada `VocProgress` dan `SystemLog` dalam transaksi Prisma.

### Tahap 2 — Investigasi, Validasi & Resolusi (`OPEN` -> `ON PROGRESS`)
- **Aktor:** `Operation Lead` (sesuai cakupan tiket), Reviewer, atau `Administrator` dengan izin `edit_step2`.
- **Isian Wajib (untuk `Komplain` berstatus validasi `VALID`):**
  1. `problem_id` (Pernyataan masalah utama)
  2. `smart_value` (`Sehat`, `Melayani`, `Ahli`, `Rapi`, atau `Terpercaya`)
  3. `root_cause_category` (Kategori akar masalah)
  4. `corrective_action` (Tindakan korektif)
  5. `preventive_action` (Tindakan preventif)
  6. `solution` (Solusi yang diberikan ke pelanggan)
  7. `progress_notes` (Catatan progres)
- **Proses Server (`VocService.executeSaveStep2Transaction`):**
  - Mengisi `response_date` saat pertama kali diinvestigasi untuk mengunci perhitungan Response SLA.
  - Jika `validation_result === 'INVALID'`, tiket dapat langsung ditutup ke status `Done`.

### Tahap 3 — Penutupan & Pengajuan Review (`ON PROGRESS` -> `REVIEW`)
- **Aktor:** Pengguna dengan izin `edit_step3` dalam cakupan tiket.
- **Isian:** `closing_notes` (wajib saat submit non-draft), tanggal kesepakatan/eksekusi bimbingan (`agreement_date`, `execution_date`), serta unggahan dokumen absensi (`attendance_doc_url`) dan notulensi (`minutes_doc_url`) bila diperlukan.
- **Proses Server (`VocService.executeSaveStep3Transaction`):**
  - Memverifikasi kelengkapan 6 kolom investigasi Step 2 untuk tiket komplain valid sebelum status naik ke `Review`.
  - Mencatat `completion_date` dan `submitted_for_approval_date` untuk menghentikan penghitung waktu Resolution SLA.

### Tahap 4 — Peninjauan & Persetujuan (`REVIEW` -> `DONE` atau kembali ke `ON PROGRESS`)
- **Aktor:** Reviewer (`Function Head`, `Head Of Business Operation`, `Operation Support`, `System Support`, `Driver Section Head`, `Koordinator Area`, atau `Administrator`) dengan izin `approve_reject_voc`.
- **Proses Server (`PrismaService.processApproval`):**
  - **Approve:** Mewajibkan tiket komplain berada pada status `REVIEW` dan 6 kolom investigasi lengkap. Mengubah status menjadi `Done`, mencatat `review_date`, `reviewer`, `review_notes`, opsional `reviewer_rating` (1–5), dan entri `VocApproval`.
  - **Return / Reject:** Mengembalikan status ke `On Progress` dan mengosongkan `completion_date` agar perhitungan Resolution SLA berjalan kembali hingga revisi selesai.
  - Seluruh penulisan header, approval, timeline, dan system log dieksekusi dalam `prisma.$transaction`.

### Tahap 5 — Penilaian Pelanggan Publik (`DONE`)
- **Aktor:** Pelanggan melalui tautan `/feedback/:vocNumber` (tanpa login).
- **Proses Server (`GET /api/public/voc/:vocNumber/feedback-info` & `POST /api/voc/:vocNumber/feedback`):**
  - Ringkasan publik hanya mengirim data aman (nomor tiket, status, pelanggan, kategori, solusi, dan status rating) tanpa catatan internal, timeline, atau URL lampiran.
  - Rating dibatasi bilangan bulat `1–5`, wajib menyertakan `customer_pic`, hanya dapat dikirim saat tiket sudah `DONE`, dan mencegah pengiriman ganda secara atomik (`rating: null` guard dalam transaksi).

---

## 3. Pemetaan File Kode Teknis

| Lapisan | File | Tanggung Jawab Utama |
| :--- | :--- | :--- |
| **Schema DB** | [`prisma/schema.prisma`](../prisma/schema.prisma) | Definisi 27 model PostgreSQL dan indeks `VocHeader` |
| **API Server** | [`server.ts`](../server.ts) | Routing Express, JWT auth, RBAC guard, rate limiter, upload/proxy lampiran, backup/restore |
| **Service VOC** | [`src/server/services/VocService.ts`](../src/server/services/VocService.ts) | Validasi step, transaksi wizard Step 1–3, `assertTicketScope`, kalkulasi SLA, Health Score, & statistik dashboard |
| **Service Inti** | [`src/server/services/PrismaService.ts`](../src/server/services/PrismaService.ts) | Inisialisasi 27 repository, generator nomor VOC, `processApproval`, `submitFeedback`, `logAudit`, `logEvent` |
| **Repository** | [`src/server/repositories/PrismaRepository.ts`](../src/server/repositories/PrismaRepository.ts) | Abstraksi Prisma, allowlist kolom per tabel, koersi tipe, soft-delete, restore, & hard-delete |
| **Backup Engine** | [`src/server/backup.ts`](../src/server/backup.ts) | Ekspor & impor workbook ExcelJS multi-sheet |
| **UI Wizard** | [`src/components/VOCWizard.tsx`](../src/components/VOCWizard.tsx) | Form input Step 1–3, validasi UI, kompresi foto sebelum upload |
| **UI Detail & Review** | [`src/components/VOCDetailView.tsx`](../src/components/VOCDetailView.tsx) | Detail tiket, timeline progres, pratinjau lampiran via proxy, form approval |
| **UI Registry** | [`src/components/VOCRegistry.tsx`](../src/components/VOCRegistry.tsx) | Tabel daftar tiket, filter global, bulk import Excel, ekspor |
| **UI Feedback Publik** | [`src/components/CustomerFeedback.tsx`](../src/components/CustomerFeedback.tsx) | Halaman publik penilaian kepuasan pelanggan |
| **Helper RBAC** | [`src/utils/rbac.ts`](../src/utils/rbac.ts) | Daftar 22 permission key, default role permissions, helper `hasPermission` |
