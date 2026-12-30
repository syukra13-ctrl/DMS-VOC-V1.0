# Bukti verifikasi audit DMS VOC Final

Tanggal: 24 Desember 2026, WIB. Scope hanya folder 05. DMS VOC Final.
Laporan induk: [audit keamanan dan fitur](2026-12-24_AUDIT_KEAMANAN_DAN_FITUR_DMS_VOC.md).

## Hasil pemeriksaan

| Pemeriksaan | Hasil | Batas makna |
| --- | --- | --- |
| TypeScript: node node_modules/typescript/bin/tsc --noEmit | PASS, TSC_EXIT=0 | Memeriksa tipe, bukan otorisasi atau transaksi |
| Backend: esbuild server.ts --bundle --platform=node --format=cjs --packages=external --outfile=<TEMP>/dms-voc-audit-20261224/server.cjs | PASS, exit 0, 221,7 kB | Bundle tidak dijalankan |
| Frontend: vite build --outDir <TEMP>/dms-voc-audit-20261224/frontend | PASS, exit 0, 2.531 modules, 20,90 detik pada run berhasil | Tidak menjalankan prisma generate/db push atau server |
| Frontend percobaan sandbox | spawn EPERM saat esbuild | Kendala lingkungan, bukan bug aplikasi; pengulangan dengan akses eksekusi yang sesuai berhasil |
| git ls-files .env project_backup.zip dist | Tidak ada output | Tidak membuktikan seluruh riwayat Git bebas secret; tidak melakukan full history secret scan |
| Pembacaan .env | Hanya nama DATABASE_URL, JWT_SECRET, BLOB_READ_WRITE_TOKEN, PORT ditampilkan | Nilai tidak dicetak atau dikirim ke layanan eksternal |
| Pemeriksaan schema priority | MasterPriority tidak ada pada schema proyek dan schema client terpasang | Schema produksi tidak dibaca |
| Pemeriksaan source sesudah HEAD berubah | Berkas utama yang telah dibaca tetap identik | Perubahan HEAD oleh proses lain dicatat di laporan |

## Reproduksi terisolasi

Metode: source TypeScript asli ditranspile ke CommonJS dengan TypeScript lokal dan dievaluasi dalam node:vm. Import database, repository, logger dan service pendukung diganti stub memori. Tidak mengimpor server.ts, dotenv, client database nyata atau handler startup. Data seluruhnya sintetis. Fixture ini membuktikan perilaku service, bukan menggantikan pengujian HTTP/database/browser.

| ID fixture | Persiapan dan pemanggilan | Hasil aktual | Hasil yang seharusnya | Temuan |
| --- | --- | --- | --- | --- |
| F-01 | user role ReadOnly, permission view_dashboard; tiket DONE; executeSaveStep2Transaction dengan is_draft:true | Berhasil menulis status ON PROGRESS | Tolak izin dan pertahankan DONE | VOC-03, VOC-09 |
| F-02 | user Operation Lead; tiket berstatus Done; executeSaveStep1Transaction dengan is_draft:true | Status menjadi DRAFT | Tolak edit tiket selesai | VOC-09 |
| F-03 | tiket OPEN; save draft step 2; addTimelineRecord sengaja melempar error setelah update header | Method gagal, tetapi header tetap ON PROGRESS | Seluruh perubahan bisnis dibatalkan | VOC-08 |
| F-04 | Pujian OPEN, received_date saat fixture dijalankan; getProcessedTickets dengan repo stub | slaStatus Non-SLA dan satu notifikasi bertipe over_sla | Tidak ada alarm SLA bagi nonkomplain | VOC-11 |
| F-05 | PrismaRepository MASTER_PRIORITY dengan client stub tanpa delegate masterPriority, sesuai schema | Database read error on MASTER_PRIORITY: Cannot read properties of undefined (reading findMany) | Setiap repository aktif memiliki delegate valid | VOC-17 |

### Cara mengulang tanpa menyentuh produksi

1. Ambil source VocService.ts dan PrismaRepository.ts dari checkout audit. Gunakan transpileModule; jangan import server.ts atau menjalankan npm dev/start/build.
2. Untuk VocService, ganti import PrismaService.js dengan repos memori dan helper addTimelineRecord/logEvent/generateVocNumber; ganti db.js dengan generator ID sintetis.
3. Stub VOC_HEADER.findOne mengembalikan salinan ticket fixture; update menggabungkan data ke objek memori. Stub MASTER_DRIVER/MASTER_SLA.findOne mengembalikan null; create menyimpan ke array memori.
4. Jalankan skenario F-01 hingga F-04 secara terpisah, reset seluruh objek antar-skenario. F-03 harus menginjeksi error timeline; F-04 harus menangkap array NOTIFICATION.create.
5. Untuk F-05, stub getPrismaClient menjadi objek tanpa masterPriority dan isPrismaActive menjadi true; gunakan process.env sintetis hanya di context VM. Jangan menyalin kredensial asli.
6. Setelah perbaikan, ubah ekspektasi fixture menjadi hasil yang seharusnya dan tambahkan integration test pada DB disposable serta test route/permission.

## Inspeksi statis yang menentukan

- server.ts: semua registrasi route, helper sesi, permission, API CRUD generik, detail/feedback, lampiran, workflow, backup, startup.
- VocService.ts: validasi, SLA/notifikasi, transaksi langkah 1–4 dan agregasi dashboard.
- PrismaService.ts: daftar repo, penomoran, approval, feedback, pencatatan audit.
- PrismaRepository.ts: model mapping, field allowlist, limit default, soft/hard delete dan updateMany.
- backup.ts: cakupan export, pemetaan restore, konversi header, urutan write.
- MigrationService.ts: startup update SLA/prioritas dan role; tidak dieksekusi.
- Frontend: App, CustomerFeedback, RBAC, consumer Registry/SLA/master, serta konfigurasi build dan deployment. Inspeksi ini bukan uji klik seluruh layar.

## Pemeriksaan yang sengaja tidak dijalankan

- npm run build: berisi db push --accept-data-loss. Kompilasi dilakukan langsung per tool tanpa tahap tersebut.
- npm dev/start dan import server: startup memicu migrasi/seed/update.
- GET /api/voc dan GET detail pada produksi: service memiliki efek samping tulis.
- POST login/migrate/restore/upload/feedback, perubahan akun, dan delete: bukan cakupan audit read-only.
- npm audit/advisory online: belum dilakukan; tidak ada klaim dependency aman atau terbaru.
- Penetration test live, pemindaian endpoint luas, atau akses file pelanggan: tidak dilakukan.

## Jejak artefak

Tiga Markdown ditulis di docs/audit. Output build berada di folder temporer dms-voc-audit-20261224; dist proyek tidak dipakai sebagai tujuan build audit. Tidak ada source aplikasi yang diubah oleh auditor.
