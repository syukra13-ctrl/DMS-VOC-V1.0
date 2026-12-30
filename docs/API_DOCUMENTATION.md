# REST API Documentation — DMS VOC Portal

Seluruh endpoint API berada di bawah prefiks `/api` pada Express server (`server.ts`, port default `3005`).

## Konvensi Umum

- **Format Payload:** `application/json` (kecuali endpoint upload berkas menggunakan `multipart/form-data`).
- **Autentikasi:** Cookie `HttpOnly` bernama `session_token` **atau** header `Authorization: Bearer <jwt_token>`.
- **Format Respons Standar:**
  ```json
  {
    "success": true,
    "message": "Deskripsi hasil operasi.",
    "data": {}
  }
  ```
- **Kode Error Umum:** `400` (validasi gagal), `401` (belum login / sesi kedaluwarsa), `403` (tidak memiliki izin / di luar cakupan tiket), `404` (data tidak ditemukan), `423` (akun terkunci 15 menit), `429` (melebihi batas rate limit), `500` / `503` (kesalahan server / database).

---

## 1. Health & Database Status

| Method | Endpoint | Auth / Izin | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Publik | Status kesehatan server, memori, uptime, dan latensi query PostgreSQL (`SELECT 1`) |
| `GET` | `/api/platform/health` | Publik | Status ringkas konektivitas Express & PostgreSQL |
| `GET` | `/api/database/status` | Auth (`Administrator` / `view_system_security`) | Status koneksi Prisma ORM dan hostname database |
| `POST` | `/api/database/migrate` | Auth (`Administrator`, non-production) | Seed awal tabel master & contoh data (diblokir di production kecuali `ALLOW_SEED_MIGRATION=true`) |

---

## 2. Autentikasi

| Method | Endpoint | Rate Limit | Keterangan |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/login` | 25 req / 15 mnt / IP | Login dengan `{ username, password }`. Mengembalikan token JWT (8 jam), profil user, dan set cookie `session_token`. Gagal 5x mengunci akun 15 menit (`423`). |
| `POST` | `/api/auth/logout` | - | Menghapus cookie `session_token` dan mencatat log logout. |
| `GET` | `/api/auth/me` | Auth | Memverifikasi sesi aktif dan mengembalikan profil + `permissions` terbaru dari database. |

---

## 3. Siklus Hidup Tiket VOC

| Method | Endpoint | Auth / Izin | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/voc` | Auth | Daftar tiket VOC lengkap dengan metrik SLA, Health Score, timeline, approval, dan feedback. Mendukung `?page=1&limit=100` (maks 1000). `Operation Lead` otomatis difilter sesuai kepemilikan tiket. |
| `GET` | `/api/voc/:vocNumber` | Auth + Scope | Rincian 1 tiket VOC beserta `timeline`, `approvals`, `feedback`, dan `slaConfig`. |
| `POST` | `/api/voc` | Auth + `create_voc` | Membuat tiket VOC baru (Step 1) secara transaksional. |
| `PUT` | `/api/voc/:vocNumber/step/:stepNum` | Auth + Step Perm + Scope | Menyimpan perubahan Wizard `stepNum` (`1`, `2`, atau `3`) dalam transaksi Prisma. |
| `POST` | `/api/voc/:vocNumber/start-investigation` | Auth + `edit_step2` + Scope | Mengubah status tiket ke `ON PROGRESS` untuk memulai investigasi. |
| `POST` | `/api/voc/:vocNumber/complete` | Auth + `edit_step2` + Scope | Menandai penyelesaian tiket (`COMPLETE`) dan mencatat `completion_date`. |
| `POST` | `/api/voc/:vocNumber/approve` | Auth + `approve_reject_voc` | Memproses keputusan `{ decision, comment, rating? }` (`Approve`, `Return`, `Reject`, `Mark as Done`). |
| `POST` | `/api/voc/:vocNumber/review` | Auth + `approve_reject_voc` | Endpoint peninjauan dengan validasi izin & transisi yang sama dengan `/approve`. |
| `POST` | `/api/voc/bulk-import` | Auth (`Administrator`) | Impor massal tiket VOC dari array `{ rows: [...] }` dengan auto-provision master data yang belum terdaftar. |

---

## 4. Lampiran & Proxy Storage

Semua mutasi lampiran ditolak (`400`) apabila tiket sudah berstatus final (`DONE` / `CLOSED` / `APPROVED`).

| Method | Endpoint | Auth / Izin | Keterangan |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/voc/:vocNumber/attachment/direct-upload` | Auth + `edit_step1/2/3` + Scope | Unggah langsung `multipart/form-data` (`file`, maks 5 MB, PDF/JPG/PNG/WEBP). Query/body `type`: `complaint` \| `attendance` \| `minutes`. Mengunggah ke Vercel Blob (private) jika token tersedia. |
| `POST` | `/api/voc/:vocNumber/attachment/upload-url` | Auth + `edit_step1/2/3` + Scope | Menghasilkan client upload token Vercel Blob dengan validasi MIME dan ukuran maks 5 MB. |
| `POST` | `/api/voc/:vocNumber/attachment` | Auth + `edit_step1/2/3` + Scope | Menyimpan `attachment_url` yang valid (`/uploads/...` atau `https://*.blob.vercel-storage.com/...`) ke database dan membersihkan berkas sebelumnya. |
| `DELETE` | `/api/voc/:vocNumber/attachment` | Auth + `edit_step1/2/3` + Scope | Menghapus referensi lampiran (`type`: `complaint` \| `attendance` \| `minutes`) dari database dan menghapus berkas dari storage. |
| `GET` | `/api/attachments/proxy?url=...` | Auth + Scope | Proxy server-side untuk menyajikan berkas private Vercel Blob secara aman ke browser. |
| `GET` | `/uploads/:filename` | Auth + Scope | Penyajian berkas unggahan lokal (development) dengan proteksi anti-path-traversal. |

---

## 5. Portal Feedback Pelanggan (Publik)

| Method | Endpoint | Rate Limit | Keterangan |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/public/voc/:vocNumber/feedback-info` | 60 req / 15 mnt / IP | Mengembalikan ringkasan publik terbatas tiket (tanpa catatan internal, timeline, approval, data driver, atau URL lampiran). |
| `POST` | `/api/voc/:vocNumber/feedback` | 20 req / 15 mnt / IP | Mengirim rating pelanggan `{ customer_pic, rating (1-5), comment }`. Hanya diizinkan satu kali setelah tiket berstatus `DONE`. |

---

## 6. SLA, Dashboard & Notifikasi

| Method | Endpoint | Auth / Izin | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/api/sla/run-checks` | `Bearer <CRON_SECRET>` atau `Administrator` | Menjalankan pengecekan pengingat & eskalasi SLA secara bertahap (paginated) pada seluruh tiket aktif komplain. |
| `GET` | `/api/admin/sla` | Auth | Mengambil seluruh konfigurasi SLA (`LOW`, `HIGH`). |
| `PUT` | `/api/admin/sla/:priority` | Auth + `manage_operators` / `Manage Users` | Memperbarui ambang batas `response_hours`, `resolution_hours`, `reminder_triggers`, `escalation_hours`, dan `escalation_role`. |
| `GET` | `/api/dashboard/stats` | Auth | Mengambil agregasi KPI dashboard, tren 7 hari, distribusi cabang/kategori/SMART, dan aktivitas terbaru. |
| `GET` | `/api/notifications` | Auth | Daftar notifikasi yang ditujukan untuk peran atau username pengguna aktif. |
| `POST` | `/api/notifications/:id/read` | Auth | Menandai satu notifikasi sebagai sudah dibaca. |
| `POST` | `/api/notifications/read-all` | Auth | Menandai seluruh notifikasi relevan sebagai sudah dibaca. |

---

## 7. Master Data & Tabel Terkelola (`/api/sheets/*`)

Endpoint ini menyediakan operasi CRUD terstandar pada tabel master dengan validasi hak baca/tulis (`canReadTable` / `canWriteTable`), allowlist kolom, invalidasi `masterCache`, dan pencatatan `AUDIT_LOG`. Tabel transaksi VOC tidak diizinkan diakses langsung oleh non-admin melalui jalur ini.

| Method | Endpoint | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/api/sheets/metadata` | Daftar tabel, jumlah baris, dan kolom (`Administrator`, `view_system_security`, atau `manage_master_data`). |
| `GET` | `/api/sheets/:tableName` | Mengambil baris tabel (maks 1000). Kolom `password_hash` selalu disaring dari `MASTER_USER`. |
| `POST` | `/api/sheets/:tableName` | Menambah baris master baru (validasi format & duplikasi ID). |
| `PUT` | `/api/sheets/:tableName/:idKey/:idValue` | Memperbarui baris (wajib menggunakan primary key resmi tabel). |
| `DELETE` | `/api/sheets/:tableName/:idKey/:idValue` | Soft-delete baris (query `?permanent=true` khusus `Administrator`). |
| `POST` | `/api/sheets/:tableName/:idKey/:idValue/restore` | Memulihkan baris yang di-soft-delete. |

---

## 8. Administrasi Pengguna, RBAC, Log & Backup

| Method | Endpoint | Auth / Izin | Keterangan |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/users` | Auth + `manage_operators` | Membuat operator baru. Non-admin dilarang membuat `Administrator` atau mengisi custom `permissions` tanpa `manage_rbac`. |
| `POST` | `/api/admin/users/bulk-import` | Auth + `manage_operators` | Impor massal operator (minimal password 8 karakter, proteksi anti-eskalasi peran/izin). |
| `PUT` | `/api/admin/users/:username` | Auth + `manage_operators` | Memperbarui profil, status, password, atau permissions operator (proteksi target Admin & self-promotion). |
| `DELETE` | `/api/admin/users/:username` | Auth + `manage_operators` | Soft-delete operator (akun `admin` dilindungi; non-admin tidak dapat menghapus `Administrator`). |
| `GET` | `/api/admin/rbac-summary` | Auth (`Administrator` / `manage_rbac`) | Laporan **read-only** matriks 22 permission untuk seluruh pengguna di database. |
| `GET` | `/api/admin/logs` | Auth + `view_audit_log` / `View Logs` | Mengambil `systemLogs` dan `loginLogs`. |
| `GET` | `/api/reports/excel` | Auth + `restore_backup` | Mengunduh workbook `.xlsx` backup lengkap seluruh tabel database (ExcelJS). |
| `POST` | `/api/reports/restore` | Auth + `restore_backup` | Memulihkan database dari unggahan workbook backup `.xlsx` (maks 50 MB). |
