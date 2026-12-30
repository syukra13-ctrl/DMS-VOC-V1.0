# Rencana perbaikan DMS VOC Final

Tanggal: 24 Desember 2026, WIB. **Dokumen rencana; belum diimplementasikan.**
Dasar: [laporan audit](2026-12-24_AUDIT_KEAMANAN_DAN_FITUR_DMS_VOC.md) dan [bukti verifikasi](2026-12-24_BUKTI_VERIFIKASI_DMS_VOC.md).

## Urutan kerja

| Urutan | Temuan | Pekerjaan | Kriteria selesai |
| --- | --- | --- | --- |
| 1 — segera | VOC-01, 02, 03, 04, 06 | Batasi tabel generik, backup, detail internal, review/draft dan lampiran dengan permission serta scope tiket di server. Pisahkan gateway publik feedback. | Anonim dan role yang tidak berhak mendapat 401/403 di seluruh jalur; password_hash tidak keluar di API; OL lintas tiket ditolak. |
| 2 — sebelum menjalankan ulang/deploy | VOC-05, 10 | Hapus migrasi/seed otomatis dari build, startup dan login. Tetapkan kebijakan SLA mandiri ini sebelum migrasi data. | Build/start tidak menulis DB; restart tidak mengubah konfigurasi SLA/role. |
| 3 — pemulihan data | VOC-17, 06, 14 | Selaraskan MASTER_PRIORITY dan seluruh model, ekspor penuh, manifest backup, validasi/staging restore. | Backup semua tabel berhasil; 101/1.001 baris utuh; round-trip restore DB disposable cocok; input rusak tidak meninggalkan perubahan parsial. |
| 4 — integritas workflow | VOC-07, 08, 09, 15 | Nomor atomik, transaksi header/timeline/approval, idempotency, matriks transisi status, kebijakan reopen dan retry mutasi. | Dua submit bersamaan unik; injeksi kegagalan tidak menyisakan write parsial; tiket selesai terkunci; retry tidak menggandakan operasi. |
| 5 — SLA dan feedback | VOC-10, 11, 12 | Kalkulasi SLA murni, job notifikasi terpisah/idempotent, filter nonkomplain, reminder Set, token undangan dan validasi feedback. | GET tidak menulis; nonkomplain tidak mendapat alarm; hari kerja sesuai kebijakan; replay feedback tidak mengubah hasil tanpa izin. |
| 6 — data dan operasional | VOC-13, 16 | Pagination/pencarian, agregasi server, CSRF/session policy, health minimal dan observabilitas aktual. | KPI cocok dataset penuh; perubahan Origin ditolak sesuai kebijakan; health mencerminkan kegagalan DB tanpa detail sensitif. |
| 7 — verifikasi rilis | Semua | Tes role, alur tiket, backup, lampiran dan UI pada staging terisolasi; periksa advisory dependency resmi sesuai versi. | Semua P0/P1 tertutup dengan bukti; pemilik menerima sisa risiko yang eksplisit. |

## Keputusan bisnis yang diperlukan saat remediasi

- SLA: pertahankan empat tingkat dari AGENTS (termasuk hari kerja dan kritis 4 jam), atau sahkan dua tingkat yang kini ada di kode. Jangan memakai aturan dari proyek DMP lain.
- Scope tiket: definisikan siapa melihat/mengubah tiket unassigned, lintas cabang, dan lintas OL; identitas pemilik sebaiknya ID stabil, bukan nama tampilan.
- Reopen/Return: tentukan apakah clock SLA berlanjut, direset, atau memakai fase baru; simpan riwayatnya.
- Feedback: satu pengiriman final atau revisi yang diautentikasi; data yang boleh ditampilkan publik harus minimal.
- SPH: konfirmasi apakah penanda dikenakan_sph masih kebutuhan aplikasi mandiri ini. Saat ini field/alur tidak ditemukan; jangan menjanjikan integrasi otomatis.

Keputusan ini tidak menghalangi penutupan akses yang jelas terlalu luas. Pelaksana teknis menangani kontrol server dan tes; pemilik proses menyetujui aturan SLA, scope tiket dan reopening.

## Matriks penerimaan minimum

| Skenario | Harus dibuktikan |
| --- | --- |
| Anonim | Detail internal, master, backup, private attachment dan mutasi ditolak; hanya gateway feedback bertoken yang dapat dipakai. |
| Baca-saja | Semua mutasi ditolak, termasuk draft, review shortcut, raw CRUD dan delete lampiran. |
| Operation Lead | Hanya tiket dalam scope; tidak dapat menyetujui sendiri melalui endpoint alternatif. |
| Reviewer | Hanya transisi dan scope yang sah; tidak dapat memutus tiket OPEN tanpa langkah wajib. |
| Administrator | Operasi admin sah, audit tercatat tanpa password/hash/token; backup/restore memakai izin terpisah. |
| Tiket final | Variasi status legacy dinormalisasi; edit/reopen tidak terjadi diam-diam. |
| Data besar | Semua master dapat dicari, KPI sesuai total, backup utuh, nomor tidak tergantung halaman pertama. |
| Gangguan DB/storage | Tidak ada sukses palsu, file lama tidak hilang sebelum commit, retry tidak menggandakan, restore tidak parsial. |
| Mobile/desktop | Login, buat tiket, unggah bukti, investigasi, ajukan review, Return, Done dan feedback dapat diselesaikan dengan pesan error yang jelas. |

## Batas rilis

Jangan memakai kelulusan lint/build sebagai persetujuan rilis keamanan. Sebelum menyatakan aplikasi kembali oke, buktikan penutupan P0/P1, cocokkan checkout dengan deploy aktif, dan lakukan uji pemulihan backup. Audit ini tidak mengubah aplikasi atau mengotorisasi mutasi produksi.
