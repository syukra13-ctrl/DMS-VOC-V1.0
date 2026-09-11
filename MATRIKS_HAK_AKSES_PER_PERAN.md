# 4. Matriks Perbandingan Hak Akses per Peran (RBAC Matrix)
**Sistem Voice of Customer (VOC) — PT Duta Mitra Solusindo (DMS)**

Dokumen ini memuat matriks perbandingan komprehensif seluruh hak akses (permissions), cakupan data (data scope), batasan form, dan alur kerja approval berdasarkan peran (*role*) yang aktif di dalam sistem.

---

## 📊 1. Matriks Utama Hak Akses & Permission Granular

Keterangan simbol:
* ✅ = **Diizinkan penuh secara default**
* 🔶 = **Terkondisi / Terisolasi** (dibatasi oleh kepemilikan data atau assignment)
* ❌ = **Tidak diizinkan**
* ⚙️ = **Opsional / Konfigurabel** (dapat diaktifkan secara individual via Admin Panel)

| Kategori | Modul / Fitur / Permission Key | Administrator / Super Admin | Reviewer / Section Head / Function Head | Operation Lead (OL) | Customer Care / CS Admin | Auditor / Viewer |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **A. Visibilitas Menu** | **Lihat Dashboard** (`view_dashboard`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| | **Lihat Registri VOC** (`view_voc_registry`) | ✅ *(Semua)* | ✅ *(Semua/Area)* | 🔶 *(Khusus Tiket Sendiri)* | ✅ *(Semua/Cabang)* | ✅ *(Read-Only)* |
| | **Lihat Laporan & Analisis** (`view_reports`) | ✅ | ✅ | ✅ | ✅ | ✅ *(Read-Only)* |
| | **Lihat & Kelola Data Master** (`view_master_data`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| | **Akses Keamanan Sistem** (`view_system_security`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| **B. Aksi Tiket VOC** | **Buat Tiket Baru** (`create_voc`) | ✅ | ⚙️ | ✅ *(Step 1)* | ✅ *(Step 1)* | ❌ |
| | **Mode Demo Wizard** (`view_voc_wizard_demo`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| | **Edit Step 1: Registrasi** (`edit_step1`) | ✅ | ✅ | ✅ *(Tiket Sendiri)* | ✅ *(Tiket Terkait)* | ❌ |
| | **Edit Step 2: Investigasi & SMART** (`edit_step2`) | ✅ | ✅ | ✅ *(Investigasi Lapangan)* | ❌ | ❌ |
| | **Edit Step 3: Tindakan & Solusi** (`edit_step3`) | ✅ | ✅ | ✅ *(Input Progress)* | ❌ | ❌ |
| | **Persetujuan / Penolakan** (`approve_reject_voc`) | ✅ | ✅ *(Approve / Return / Reject)* | ❌ *(Self-approval dilarang)* | ❌ | ❌ |
| | **Hapus Tiket VOC** (`delete_voc`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| **C. Master Data** | **Kelola & Edit Master Data** (`manage_master_data`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| **D. Administrasi Sistem** | **Kelola Akun Operator** (`manage_operators`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| | **Kelola Matriks RBAC** (`manage_rbac`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| | **Lihat Audit Log Aktivitas** (`view_audit_log`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| | **Lihat Riwayat Log Masuk** (`view_login_history`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| | **Restorasi Database Backup** (`restore_backup`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| **E. Data & Laporan** | **Ekspor Laporan Excel/PDF** (`export_reports`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| | **Impor Bulk Tiket VOC** (`import_voc_bulk`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| | **Lihat Ulasan Pelanggan** (`view_customer_feedback`) | ✅ | ✅ | ❌ | ✅ | ✅ |
| **F. Kontrol Khusus** | **Tugaskan Tiket ke OL** (`assign_ticket_to_ol`) | ✅ | ⚙️ | ❌ *(Otomatis ter-assign ke diri sendiri)* | ⚙️ | ❌ |

---

## 🧭 2. Cakupan Data & Batasan Operasional (Data Scope & Behavioral Rules)

| Peran (Role) | Ruang Lingkup Data (*Data Boundary*) | Prilaku Khusus pada Form Registrasi / Wizard | Aturan Approval & Eskalasi |
| :--- | :--- | :--- | :--- |
| **Administrator** | **Global (Seluruh Cabang & Seluruh Area)**.<br>Tidak ada batasan filter data. | * Cabang bebas dipilih.<br>* Dapat mendelegasikan penugasan ke Operation Lead manapun.<br>* Dapat mengedit data di seluruh tahapan (Step 1–4). | * Dapat melakukan override approval langsung.<br>* Memiliki akses audit log forensik & reset password akun terkunci. |
| **Reviewer / Section Head** | **Multi-Cabang / Area Regional**.<br>Melihat seluruh tiket di wilayah operasional yang dinaunginya. | * Default tidak membuat tiket baru, fokus pada validasi hasil investigasi.<br>* Akses peninjauan menyeluruh terhadap problem statement & corrective action. | * Pemegang otoritas **Approve** (tiket selesai), **Return** (dikembalikan ke OL untuk revisi tindakan), atau **Reject** (tiket dibatalkan). |
| **Operation Lead (OL)** | **Terisolasi: Khusus Tiket Sendiri**.<br>Hanya melihat tiket dengan `operation_lead` = nama akun login atau tiket tanpa penugasan (`""`). | * Field **Cabang** otomatis terkunci (*disabled*) sesuai cabang akun OL.<br>* Field **Operation Lead** otomatis terisi nama OL dan terkunci.<br>* Fokus mengisi Step 2 (Investigasi SMART) & Step 3 (Tindakan, Solusi, Persentase Progres). | * **DILARANG melakukan self-approval** terhadap tiket yang ditanganinya.<br>* Begitu progres mencapai 100%, tiket otomatis beralih status ke `REVIEW` untuk dievaluasi oleh Reviewer. |
| **Customer Care / CS Admin** | **Cabang Terdaftar / Sentral**.<br>Melihat data tiket untuk kebutuhan monitoring respon awal dan CSAT. | * Dapat mendaftarkan komplain awal dari pelanggan (Step 1).<br>* Mengisi data driver, PIC pelanggan, dan kategori komplain.<br>* Memantau survei kepuasan pelanggan bintang 1–5. | * Bertanggung jawab terhadap kepatuhan Response SLA awal (maks. 24–48 jam).<br>* Tidak terlibat dalam investigasi teknis lapangan. |
| **Auditor / Viewer** | **Global / Read-Only**.<br>Dapat melihat seluruh cabang dan metrik kepatuhan SLA tanpa izin mutasi data. | * Tombol simpan, edit, dan hapus dinonaktifkan.<br>* Tampilan wizard bersifat *view-only* / demo mode. | * Tidak memiliki hak intervensi status tiket. |

---

## 🔄 3. Matriks Alur Hidup Tiket VOC (Lifecycle Transition Matrix)

| Status Tiket | Penanggung Jawab (*Actor*) | Aksi yang Diperbolehkan | Syarat Transisi ke Status Berikutnya |
| :--- | :--- | :--- | :--- |
| **DRAFT / OPEN** | Customer Care / OL / Admin | Registrasi detail komplain, lampiran, driver, dan penugasan OL. | Validasi form Step 1 lengkap $\rightarrow$ Tiket berstatus `ON PROGRESS`. |
| **ON PROGRESS** | Operation Lead (OL) | Investigasi SMART, input akar masalah (*root cause*), tindakan korektif, preventif, solusi pelanggan, dan update log progres. | Progres pekerjaan fisik diset ke **100%** $\rightarrow$ Tiket otomatis berstatus `REVIEW`. |
| **REVIEW** | Reviewer / Section Head / Admin | Evaluasi mutu investigasi dan efektivitas tindakan perbaikan. | Memilih salah satu keputusan:<br>1. **Approve** $\rightarrow$ Status berubah menjadi `COMPLETE`<br>2. **Return** $\rightarrow$ Status kembali ke `ON PROGRESS` (revisi)<br>3. **Reject** $\rightarrow$ Tiket ditolak permanen |
| **COMPLETE** | Customer Care / Pelanggan | Pengiriman link evaluasi & pengisian survei kepuasan pelanggan (*Rating* 1–5 & Feedback). | Survey terisi atau konfirmasi closing tercatat $\rightarrow$ Tiket berstatus `DONE`. |
| **DONE** | Sistem / Administrator | Diarsipkan untuk analisis historis, audit trail, dan perhitungan SLA final. | Tiket ditutup permanen (Read-Only). |

---

## 🔒 4. Kebijakan Keamanan & Autentikasi (Security Policies)

1. **Stateless JWT Session**:
   * Token disimpan dalam *HTTP-only cookie* (`dms_voc_token` / `session_token`).
   * Sesi diverifikasi di setiap panggilan API backend melalui `authMiddleware`.
2. **Brute-Force & Account Lockout**:
   * Sistem mencatat `failed_attempts` pada model `MasterUser`.
   * Jika terjadi **5 kali kegagalan login berturut-turut**, akun akan otomatis terkunci (`locked_until`) selama **15 menit**.
   * Hanya **Administrator** yang berwenang membuka kunci akun secara instan melalui menu *Security & Operator Management*.
3. **Pemisahan Otoritas (Segregation of Duties - SoD)**:
   * Operator yang bertindak sebagai investigator (Operation Lead) tidak dapat menyetujui pekerjaannya sendiri (*four-eyes principle*).
   * Hak akses modifikasi master data dan pemulihan backup database diisolasi ketat pada peran Administrator.
