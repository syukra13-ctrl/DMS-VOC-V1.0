# Matriks Hak Akses per Peran (RBAC Matrix)

**Sistem Voice of Customer (VOC) — PT Duta Mitra Solusindo (DMS)**

Dokumen ini mendefinisikan **22 permission key** yang diimplementasikan pada [`src/utils/rbac.ts`](../src/utils/rbac.ts) dan ditegakkan di backend [`server.ts`](../server.ts) serta [`VocService.ts`](../src/server/services/VocService.ts).

---

## 1. Kelompok Peran Operasional

| Kelompok Peran | Daftar Role di Sistem | Cakupan Data Tiket |
| :--- | :--- | :--- |
| **Administrator** | `Administrator` | Global (seluruh cabang, area, master data, keamanan, backup/restore) |
| **Reviewer / Manajemen** | `Function Head`, `Head Of Business Operation`, `Operation Support`, `System Support`, `Driver Section Head`, `Koordinator Area` | Seluruh tiket operasional sesuai pengawasan (peninjauan, approval/return, laporan, feedback) |
| **Operation Lead** | `Operation Lead` | Terisolasi hanya pada tiket dengan `operation_lead` miliknya sendiri atau tiket yang belum ditugaskan (`""`) |
| **Role Kustom / Default Lainnya** | Peran lain tanpa konfigurasi khusus | Read-only terbatas (`view_dashboard`, `view_voc_registry`, `view_reports`, `export_reports`) |

---

## 2. Matriks Default 22 Permission Keys

Keterangan: ✅ = aktif secara default, ❌ = tidak aktif secara default (dapat dikonfigurasi oleh pemilik izin `manage_rbac`).

| Kategori | Permission Key | Label | Administrator | Kelompok Reviewer | Operation Lead |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **A. Visibilitas Menu** | `view_dashboard` | Lihat Dashboard | ✅ | ✅ | ✅ |
| | `view_voc_registry` | Lihat Registri VOC | ✅ | ✅ | ✅ *(Terisolasi)* |
| | `view_reports` | Lihat Laporan & Analisis | ✅ | ✅ | ✅ |
| | `view_master_data` | Lihat & Kelola Data Master | ✅ | ❌ | ❌ |
| | `view_system_security` | Akses Keamanan Sistem | ✅ | ❌ | ❌ |
| **B. Aksi Tiket VOC** | `create_voc` | Buat Tiket VOC Baru | ✅ | ❌ | ✅ |
| | `view_voc_wizard_demo` | Form VOC Wizard (Mode Demo) | ✅ | ❌ | ❌ |
| | `edit_step1` | Edit Step 1 (Registrasi) | ✅ | ✅ | ✅ *(Tiket Sendiri)* |
| | `edit_step2` | Edit Step 2 (Investigasi & Resolusi) | ✅ | ✅ | ✅ *(Tiket Sendiri)* |
| | `edit_step3` | Edit Step 3 (Penutupan & Bimbingan) | ✅ | ✅ | ✅ *(Tiket Sendiri)* |
| | `approve_reject_voc` | Persetujuan / Penolakan VOC | ✅ | ✅ | ❌ |
| | `delete_voc` | Hapus Tiket VOC | ✅ | ❌ | ❌ |
| **C. Master Data** | `manage_master_data` | Kelola & Edit Tabel Master Data | ✅ | ❌ | ❌ |
| **D. Administrasi Sistem** | `manage_operators` | Kelola Akun Operator Sistem | ✅ | ❌ | ❌ |
| | `manage_rbac` | Kelola Hak Akses / Matriks RBAC | ✅ | ❌ | ❌ |
| | `view_audit_log` | Lihat Audit Log Aktivitas Sistem | ✅ | ❌ | ❌ |
| | `view_login_history` | Lihat Riwayat Log Masuk | ✅ | ❌ | ❌ |
| | `restore_backup` | Backup & Restorasi Database | ✅ | ❌ | ❌ |
| **E. Data & Laporan** | `export_reports` | Ekspor Laporan Excel/PDF | ✅ | ✅ | ✅ |
| | `import_voc_bulk` | Impor Bulk Tiket VOC | ✅ | ❌ | ❌ |
| | `view_customer_feedback` | Lihat Ulasan Pelanggan | ✅ | ✅ | ❌ |
| **F. Kontrol Khusus** | `assign_ticket_to_ol` | Tugaskan Tiket ke Operation Lead | ✅ | ❌ | ❌ |

---

## 3. Aturan Penegakan Keamanan Server-Side

1. **Verifikasi Token & Status Aktif:** Setiap request terautentikasi memverifikasi tanda tangan JWT dan memastikan akun berstatus `ACTIVE` pada tabel `MasterUser`.
2. **Isolasi Cakupan Tiket (`assertTicketScope`):** Pengguna `Operation Lead` tidak dapat membaca detail (`/api/voc/:vocNumber`), mengedit wizard, mengunggah/menghapus lampiran, atau membuka berkas melalui `/api/attachments/proxy` untuk tiket milik Operation Lead lain.
3. **Anti-Eskalasi Hak Akses:**
   - Operator non-admin dengan izin `manage_operators` tidak dapat membuat, mengubah, mengimpor, atau menghapus akun ber-role `Administrator`.
   - Perubahan array `permissions` (baik saat tambah, ubah, maupun bulk import) mewajibkan izin eksplisit `manage_rbac`.
   - Operator tidak dapat mengubah role akunnya sendiri (*self-promotion protection*).
4. **Immutabilitas Log Audit:** Tabel `AUDIT_LOG`, `LOGIN_LOG`, dan `SYSTEM_LOG` tidak dapat diubah (`PUT`), dihapus (`DELETE`), maupun dipulihkan melalui endpoint raw CRUD `/api/sheets/*`.
5. **Penguncian Tiket Final:** Tiket berstatus `DONE` / `CLOSED` / `APPROVED` terkunci pada wizard, approval, maupun seluruh jalur unggah/ubah/hapus lampiran.
