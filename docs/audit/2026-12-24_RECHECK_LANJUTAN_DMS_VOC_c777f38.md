# Cek ulang lanjutan DMS VOC Final — c777f38

Tanggal: 24 Desember 2026, WIB. Scope hanya proyek mandiri `05. DMS VOC Final`. Commit: `c777f380be910d976fffbd66d257f005ffece891`, dibandingkan `41dc3e1`.

## Putusan

**Perbaikan sebelumnya bekerja pada enam skenario yang diuji, tetapi klaim seluruh RC-01 sampai RC-09 selesai belum didukung.** Uji diperluas menemukan lima kelompok masalah konkret: tiga celah lama yang masih dapat dicapai melalui jalur berbeda, serta dua regresi kontrak frontend/data. Tidak ada bukti insiden atau perubahan produksi dari audit ini.

Type-check dan build frontend/backend PASS. **22 assertion terisolasi berhasil: 16 mengonfirmasi perilaku perbaikan dan 6 membuktikan perilaku bermasalah.** Dua reproduksi workflow dikelompokkan menjadi satu temuan. PASS pada fixture `bug:` atau `regression:` berarti masalah berhasil dibuktikan, bukan fitur aman.

## Lima masalah yang masih direproduksi

### C2-01 — P1: Bulk-import user masih dapat membuat Administrator

- **Bukti:** `server.ts:2843–2959`; guard memakai Manage Users yang menerima alias manage_operators (`:371`). Berbeda dari create/edit user baru, handler bulk-import tidak memeriksa caller admin atau melarang role Administrator.
- **Reproduksi:** fixture akun Operation Lead dengan permission manage_operators melewati middleware permission asli; callback bulk-import membuat akun sintetis ber-role Administrator dan mengembalikan HTTP 200. Hash password diganti placeholder dalam fixture; tidak membuat akun nyata.
- **Dampak:** larangan promosi langsung pada PUT belum menutup eskalasi lewat import Excel. Jalur delete user (`server.ts:3086–3107`) juga hanya melindungi username literal admin, belum seluruh target yang ber-role Administrator; ini tambahan bukti kode, bukan fixture delete.
- **Perbaikan:** satukan kebijakan caller-target-role-permission untuk create, edit, import, delete dan raw CRUD. Jangan hanya menambah guard pada endpoint yang terakhir dilaporkan.
- **Kriteria selesai:** operator manager ditolak membuat/mengubah/menghapus akun admin dari seluruh jalur, termasuk bulk-import; admin yang sah tetap dapat mengelola akun.

### C2-02 — P1: Investigasi draft masih dapat melewati tahapan wajib

- **Bukti:** `src/server/services/VocService.ts:1143–1156,1234–1241`; `src/server/services/PrismaService.ts:407–411`. Guard baru hanya menolak status OPEN/DRAFT/NEW, bukan mensyaratkan investigasi lengkap atau status REVIEW saat approval.
- **Reproduksi A:** Komplain OPEN → simpan step 2 dengan is_draft:true tanpa isi investigasi → ON PROGRESS → simpan step 3 is_complete:true dengan closing_notes → REVIEW.
- **Reproduksi B:** Komplain OPEN → draft step 2 kosong → reviewer menyetujui ON PROGRESS → Done. Kedua perilaku terbukti pada service asli dengan database memori.
- **Dampak:** problem/root cause/corrective/preventive action/solution tetap dapat dilewati. Jalur OPEN langsung memang sudah ditolak; celah bergeser melalui draft yang sah.
- **Perbaikan:** matriks transisi dengan allowlist status sumber, validasi prasyarat bisnis dari data tersimpan, serta pengecekan status/versi dalam transaksi. Approval normal harus berasal dari status review yang disepakati.
- **Kriteria selesai:** draft yang belum memenuhi investigasi tidak dapat masuk review atau Done; alur normal step 2 lengkap → step 3 → reviewer tetap lolos.

### C2-03 — P1: Lampiran tiket final masih dapat diganti

- **Bukti:** `server.ts:2191–2224` (simpan URL); `:1907–1970` (direct-upload); `:2254–2290` (delete). Guard final ditambahkan pada upload-url (`:2136`), tetapi tidak pada tiga handler tersebut.
- **Reproduksi:** tiket DONE milik OL, permission edit sesuai role; POST attachment dengan URL sintetis mengembalikan 200 dan mengubah attachment_url. Tidak ada akses file atau Blob nyata.
- **Dampak:** bukti tiket final masih dapat dimodifikasi lewat endpoint alternatif meskipun wizard/service sudah mengunci Done.
- **Perbaikan:** gunakan guard lampiran bersama yang memeriksa izin, scope, keberadaan dan finalitas tiket sebelum upload, penggantian URL maupun delete.
- **Kriteria selesai:** seluruh jalur mutasi lampiran menolak DONE/CLOSED/APPROVED; perbaikan bukti final hanya melalui prosedur khusus yang terotorisasi dan tercatat.

### C2-04 — P2: Pengelola operator gagal menyimpan edit profil biasa

- **Bukti:** `server.ts:3048–3051` menolak setiap payload yang memiliki permissions jika caller tidak punya manage_rbac. `src/components/AdminPanel.tsx:148–154` mengirim seluruh userFormData; permissions ikut dimuat pada form edit (`:835` pada checkout).
- **Reproduksi:** caller memiliki manage_operators saja, mengubah full_name akun non-admin sambil mengirim permissions yang identik dengan data lama. Handler mengembalikan 403 FORBIDDEN_RBAC.
- **Dampak:** edit nama/cabang/status biasa lewat form dapat gagal padahal pengguna berhak mengelola operator. Ini regresi kontrak frontend-backend akibat guard baru.
- **Perbaikan:** frontend hanya mengirim field yang diubah dan diizinkan. Server membedakan perubahan permission sebenarnya dengan field unchanged, atau gunakan endpoint profil terpisah; perubahan RBAC nyata tetap harus ditolak tanpa hak.
- **Kriteria selesai:** edit nama tanpa hak RBAC sukses; perubahan permissions/role terlarang ditolak. Uji melalui form nyata selain callback fixture.

### C2-05 — P2: Feedback pertama tiket impor dapat dianggap duplikat

- **Bukti:** `src/server/services/PrismaService.ts:575–590` memakai claim rating:null. Bulk-import dapat mengisi rating header (`server.ts:1664`), sementara ringkasan publik mencari tabel feedback tersendiri dan UI mengunci form hanya jika data.feedback ada (`src/components/CustomerFeedback.tsx:32–37`).
- **Reproduksi:** tiket DONE dengan rating=4 hasil impor/legacy, tanpa satu pun VocFeedback. submitFeedback pertama ditolak dengan pesan sudah pernah dikirim. Kontrol positif: rating=null dan tanpa feedback berhasil.
- **Dampak:** UI dapat menawarkan form yang server selalu tolak; data historis header dan tabel feedback tidak direkonsiliasi. Jika rating impor memang harus dianggap feedback final, UI dan migrasi data harus menyatakan hal itu secara konsisten.
- **Perbaikan:** jangan memakai kolom skor sebagai satu-satunya indikator klaim. Tentukan state feedback eksplisit/unique record/idempotency dan migrasikan data lama; selaraskan respons feedback-info serta UI.
- **Kriteria selesai:** tiket normal, tiket impor dengan rating, dan tiket yang sudah punya feedback memberikan perilaku serta pesan konsisten; dua submit bersamaan tidak membuat hasil ganda.

## Status RC-01 sampai RC-09

| Temuan | Hasil cek ulang |
| --- | --- |
| RC-01 restore blank string | **Fixture lama berhasil diperbaiki.** Round-trip XLSX nyata menjaga license_no kosong; restore stub sukses. JSON parsing kini hanya untuk array. Belum full restore PostgreSQL. |
| RC-02 pemicu SLA | **Kode/config membaik:** cron tiap jam dan CRON_SECRET tersedia; job menelusuri batch 500. Aktivasi deployment, secret, paket hosting, stabilitas pagination dan idempotency belum diverifikasi. |
| RC-03 manajemen akun | **Belum tutup:** promosi langsung ditolak, bulk-import masih membuat admin (C2-01). |
| RC-04 transisi | **Belum tutup:** OPEN langsung ditolak, draft ON PROGRESS masih melewati investigasi (C2-02). |
| RC-05 lampiran | **Sebagian:** Reader tidak mendapat token; upload token punya maximumSizeInBytes, private upload dan scope file lokal membaik. Finalitas direct/save/delete belum seragam (C2-03). Store private produksi dan file lama belum diverifikasi. |
| RC-06 alarm REVIEW | **Fixture berhasil diperbaiki:** REVIEW dengan SLA MET tidak menghasilkan notifikasi breach. |
| RC-07 data terpotong | **Belum diperbaiki:** getDashboardStats tetap findAll() default 100; App/SLA dashboard tetap satu halaman 1.000; source consumer tidak berubah pada commit ini. |
| RC-08 feedback | **Sebagian:** claim bersyarat rating:null memperbaiki pola konkurensi, tetapi integration test dua koneksi belum ada; token undangan tetap belum ada; data impor terkena C2-05. |
| RC-09 backup besar | **Batas aplikasi dinaikkan:** restore middleware khusus 50 MB + error 413. Ini belum membuktikan hosting menerima 50 MB; lihat batas Vercel di bawah. |

Bukti RC-07: `src/server/services/VocService.ts:612–615`, `src/server/repositories/PrismaRepository.ts:221–229`, `src/App.tsx:301–319`; kode tidak berubah dari commit sebelumnya. Gateway publik `server.ts:1776–1812` dan submit feedback masih tidak mensyaratkan token undangan. Konflik kebijakan SLA, CSRF/Origin, revokasi sesi, dan penanda SPH dari audit awal tetap tidak dinyatakan selesai.

## Risiko deploy yang perlu diperiksa sebelum menyatakan produksi oke

1. **Cron per jam bersyarat paket hosting.** `vercel.json` sekarang memakai `0 * * * *`. Dokumentasi resmi menyatakan interval ini memerlukan Pro/Enterprise; Hobby maksimal sekali sehari. Bila proyek berada pada Hobby, perubahan cron dapat menggagalkan deploy. Paket proyek tidak diakses dalam audit ini. [Dokumentasi resmi Vercel](https://vercel.com/changelog/cron-jobs-now-support-100-per-project-on-every-plan).
2. **CRON_SECRET harus dikonfigurasi pada environment deployment.** Handler `server.ts:2516–2527` menolak pemanggilan tanpa secret yang cocok atau sesi admin. Keberadaan kode cron tidak membuktikan invocation sudah sukses. Periksa log invocation dan checkedCount, tanpa menguji job tulis pada produksi dari audit ini.
3. **50 MB Multer tidak mengubah batas ingress hosting.** Dokumentasi Vercel menyebut default request body 4,5 MB dan opsi 20 MiB untuk konfigurasi tertentu Pro/Enterprise. Karena restore masih mengirim multipart ke Function, batas 50 MB di aplikasi belum menjamin upload sebesar itu sampai ke handler. Gunakan jalur unggah langsung ke private Blob + restore terotorisasi, atau dokumentasikan batas runtime sebenarnya. [Batas payload resmi](https://vercel.com/docs/errors/function_payload_too_large).
4. **Private Blob memerlukan kecocokan store dan URL lama.** Kode kini meminta access private. Verifikasi store yang dipakai benar-benar sesuai dan lampiran lama tetap dapat dibuka; tidak ada upload atau inspeksi berkas pelanggan dalam audit ini.

Poin hosting adalah risiko bersyarat, bukan klaim bahwa deploy produksi saat ini gagal. Sumber resmi ditinjau pada 24 Desember 2026.

## Bukti pengujian

- `tsc --noEmit`: PASS, exit 0.
- Vite frontend build ke TEMP: PASS, exit 0, 2.531 modules, 12,57 detik. Warning bundle >500 kB tetap ada; chunk utama sekitar 2.523 kB (gzip 711 kB).
- Esbuild backend ke TEMP: PASS, exit 0, 259,6 kB. Bundle tidak dijalankan.
- [Fixture commit terbaru](recheck-c777f38.cjs): jalankan `node docs/audit/recheck-c777f38.cjs`. [Hasil JSON](2026-12-24_RECHECK_c777f38_RESULTS.json): 22 assertion sesuai ekspektasi pemeriksaan.
- Fixture sebelumnya sengaja dijalankan lebih dulu tanpa mengubah ekspektasi: enam assertion pembuktian bug lama tidak lagi terpenuhi. Itu perubahan yang diharapkan setelah perbaikan, bukan enam bug baru. Fixture baru mengganti ekspektasi menjadi penolakan/sukses yang benar dan memperluas jalur uji.
- Source asli ditranspile untuk service dan callback route terpilih. Repository/Prisma/SDK memakai stub memori; workbook menggunakan ExcelJS asli, schema validator memakai DMMF lokal. Tidak memulai server, mengakses .env, menghubungkan DB/Blob atau menyentuh produksi.
- Tes stub mendukung kesimpulan logika/kontrol/kontrak; tidak menggantikan HTTP end-to-end, browser, rollback PostgreSQL, konkurensi dua koneksi atau verifikasi deployment. Tidak ada klaim semua fitur telah diuji.

## Jejak perubahan audit

Tracked source aplikasi bersih saat audit dimulai dan tidak diubah oleh auditor. AGENTS.md serta sejumlah artefak audit sebelumnya sudah untracked. Artefak baru: laporan ini, recheck-c777f38.cjs, dan hasil JSON. Laporan utama diberi rujukan ke hasil terbaru; riwayat sebelumnya dipertahankan. Tidak ada commit, push atau deploy oleh auditor.

Prioritas berikutnya: satukan guard seluruh endpoint user dan lampiran; benahi matriks transisi; sinkronkan payload AdminPanel dan state feedback legacy; lanjutkan pagination/agregasi. Sesudah itu lakukan uji staging yang terisolasi dan cocokkan commit dengan deploy aktif.
