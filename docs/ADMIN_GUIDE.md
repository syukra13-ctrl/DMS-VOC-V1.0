# Panduan Administrator (Admin Guide) — DMS VOC Portal

Panduan untuk Administrator sistem dalam mengelola akun operator, matriks RBAC, data master, konfigurasi SLA, log audit, serta pencadangan dan pemulihan basis data PostgreSQL.

---

## 1. Manajemen Operator & RBAC

Akses melalui menu **Sistem Keamanan (`AdminPanel`)**:

- **Tambah / Ubah Operator:** Kelola `employee_id`, `username`, `full_name`, `role`, `branch`, `area`, `department`, `status` (`ACTIVE`/`INACTIVE`), dan reset password (disimpan dalam hash `bcryptjs`).
- **Impor Massal Operator:** Unduh template Excel pada tab Operator, lengkapi data (password minimal 8 karakter), lalu unggah melalui tombol **Import** (`POST /api/admin/users/bulk-import`).
- **Matriks RBAC (22 Permission Keys):** Atur izin granular per operator pada 6 kategori (Visibilitas Menu, Aksi Tiket VOC, Master Data, Administrasi Sistem, Data & Laporan, dan Kontrol Khusus). Hanya pengguna dengan izin `manage_rbac` atau `Administrator` yang dapat mengubah array permissions.
- **Membuka Akun Terkunci:** Akun yang gagal login 5 kali terkunci otomatis 15 menit (`locked_until`). Administrator dapat mereset status akun atau mengganti password operator kapan saja.

---

## 2. Pengelolaan Master Data

Akses melalui menu **Master Data Center (`MasterDataCenter`)** dengan izin `manage_master_data`:
- Mendukung manajemen tabel master seperti `MASTER_BRANCH`, `MASTER_AREA`, `MASTER_DEPARTMENT`, `MASTER_CUSTOMER`, `MASTER_CUSTOMER_PIC`, `MASTER_DRIVER`, `MASTER_COORDINATOR`, `MASTER_CATEGORY`, `MASTER_SMART`, `MASTER_VOC_SOURCE`, `MASTER_ROOT_CAUSE`, `MASTER_SOLUTION`, dan `MASTER_VENDOR`.
- Setiap perubahan (tambah, ubah, hapus, pulihkan) otomatis menginvalidasi `masterCache` dan tercatat dalam `AUDIT_LOG`.
- Penghapusan standar bersifat **soft delete** (`deleted_at`) sehingga data historis tetap aman dan dapat dipulihkan.

---

## 3. Konfigurasi SLA & Jadwal Pengecekan Otomatis

- **Konfigurasi SLA (`GET / PUT /api/admin/sla/:priority`):**
  - Default sistem menggunakan 2 tingkat prioritas:
    - `LOW`: Response 24 jam, Resolution 24 jam, Reminder `12,4,1`, Eskalasi 24 jam (`Administrator`).
    - `HIGH`: Response 24 jam, Resolution 48 jam, Reminder `24,12,4,1`, Eskalasi 48 jam (`Function Head`).
- **Penjadwalan Cron SLA (`/api/sla/run-checks`):**
  - Dijalankan otomatis oleh scheduler (`vercel.json` -> `0 1 * * *`) menggunakan header `Authorization: Bearer <CRON_SECRET>`, atau dapat dipicu manual oleh `Administrator`.
  - Pastikan variabel `CRON_SECRET` terisi di environment server produksi.

---

## 4. Backup & Restore Basis Data (ExcelJS)

*Memerlukan izin `restore_backup` (`Administrator`).*

- **Unduh Backup (`GET /api/reports/excel`):** Mengekspor seluruh tabel aktif ke satu file `.xlsx` multi-sheet berformat `DMS_VOC_Database_Backup_YYYY-MM-DD.xlsx`.
- **Restorasi Backup (`POST /api/reports/restore`):**
  - Menerima unggahan berkas `.xlsx` maksimal **50 MB**.
  - Memvalidasi struktur sheet dan kolom sebelum menulis ulang ke PostgreSQL serta mencatat log aktivitas di `SYSTEM_LOG`.
  - Lakukan backup terlebih dahulu sebelum menjalankan restorasi.

---

## 5. Audit Trail & Monitoring Kesehatan Sistem

- **Jejak Audit (`GET /api/admin/logs` & `AUDIT_LOG`):**
  - `LOGIN_LOG`: Mencatat seluruh percobaan login (`SUCCESS`, `FAILED`, `LOCKED`), IP address, dan User-Agent.
  - `SYSTEM_LOG`: Mencatat seluruh kejadian aplikasi, workflow VOC, impor bulk, dan eksekusi SLA engine.
  - `AUDIT_LOG`: Mencatat perubahan data master (`old_value` & `new_value`) dengan redaksi otomatis field sensitif (`password_hash`, `password`, `token`, `jwt`).
- **Health Check Endpoints:**
  - `GET /api/health`: Mengembalikan status aplikasi, uptime, penggunaan memori, status Prisma, dan latensi query PostgreSQL.
  - `GET /api/platform/health`: Pemeriksaan cepat status Express & konektivitas database.

---

## 6. Variabel Lingkungan & Pengamanan Produksi

Pastikan checklist berikut terpenuhi pada environment produksi:
1. `NODE_ENV=production` aktif agar pesan error internal tidak bocor ke klien dan header `Strict-Transport-Security` aktif.
2. `JWT_SECRET` menggunakan string acak kuat (minimal 32 karakter). Server akan menolak start di production jika `JWT_SECRET` kosong.
3. `DATABASE_URL` mengarah ke instance PostgreSQL produksi dengan SSL aktif.
4. `BLOB_READ_WRITE_TOKEN` dikonfigurasi untuk penyimpanan lampiran private Vercel Blob.
5. `CRON_SECRET` diset untuk mengamankan eksekusi terjadwal `/api/sla/run-checks`.
6. Endpoint `POST /api/database/migrate` otomatis dinonaktifkan di lingkungan produksi.
