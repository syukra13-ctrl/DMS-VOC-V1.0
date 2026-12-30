# Cek ulang perbaikan dan regresi DMS VOC Final

Tanggal: 24 Desember 2026, WIB. Commit diperiksa: **41dc3e1**, dibandingkan dengan **55f1975**. Scope hanya proyek mandiri `05. DMS VOC Final`.

## Putusan

**Perbaikan nyata sudah ada, tetapi belum semua temuan layak ditutup. Masih ada fungsi yang bermasalah dan kontrol keamanan yang terlewat.** Type-check serta kompilasi frontend/backend berhasil. Alur normal Komplain langkah 2 → langkah 3 juga berhasil pada fixture, namun skenario negatif menemukan bug yang tidak terjangkau tes happy-path.

Ringkasan: **9 kelompok temuan tersisa (6 P1, 3 P2)**, terdiri atas sisa bug lama, celah yang baru diuji, dan regresi integrasi setelah perbaikan. Sebanyak **15 pemeriksaan terisolasi** selesai: 9 mengonfirmasi perilaku perbaikan, 6 mereproduksi perilaku bermasalah. Label PASS pada fixture bernama `bug:` berarti bug berhasil dibuktikan, bukan fitur aman.

Klaim “Ditutup & Terverifikasi” di bagian pembaruan laporan sebelumnya terlalu luas. Misalnya, pembatasan limit tidak menyelesaikan kelengkapan dashboard; transaksi restore tidak menjamin file backup dapat dibaca kembali; memisahkan job SLA dari GET belum cukup bila pemicunya belum terpasang.

## Temuan paling penting

| ID | Prioritas | Temuan | Klasifikasi/bukti |
| --- | --- | --- | --- |
| RC-01 | P1 | Export berhasil tetapi restore file sendiri gagal pada string kosong | Sisa masalah round-trip; direproduksi dengan ExcelJS nyata + validator schema sintetis |
| RC-02 | P1 | Job SLA baru tidak memiliki pemicu otomatis dalam repo | Regresi integrasi dari pemisahan side effect GET; bukti kode/config |
| RC-03 | P1 | Permission manage_operators masih dapat menaikkan akun menjadi Administrator | Sisa celah melalui endpoint alternatif; callback + permission asli diuji |
| RC-04 | P1 | Investigasi dapat dilewati dan tiket OPEN dapat langsung disetujui | Sisa bug transisi status; dua fixture service |
| RC-05 | P1 | Izin token upload, privasi storage dan penguncian lampiran belum konsisten | Satu fixture callback dan inspeksi kode |
| RC-06 | P2 | Tiket REVIEW yang selesai tepat waktu mendapat SLA Breached | Bug kalkulasi-versus-job; direproduksi |
| RC-07 | P2 | KPI/daftar masih terpotong; cap API bukan pagination lengkap | Sisa bug data; bukti consumer dan repository |
| RC-08 | P1 | Feedback publik masih tanpa bukti hak akses; anti-duplikat belum aman terhadap konkurensi | Sisa batas akses dan risiko konkurensi; bukti kode/schema |
| RC-09 | P2 | Restore dibatasi 5 MB sementara export tidak memiliki batas yang sama | Regresi kontrak upload; kondisi saat ukuran backup melampaui batas |

### RC-01 — Restore tidak mempertahankan string kosong

- **Bukti:** `src/server/backup.ts:227–266`, `:340–365`, `:383–412`; `prisma/schema.prisma` model MasterDriver memiliki license_no/phone_number sebagai String non-null.
- **Reproduksi:** buat master pengemudi sintetis dengan license_no dan phone_number kosong (nilai sah untuk schema); jalankan generateExcelBackup, tulis buffer XLSX, baca kembali memakai ExcelJS, lalu restore ke stub yang memvalidasi nullability menggunakan metadata schema Prisma terpasang.
- **Aktual:** kolom kosong diteruskan sebagai null. Restore mengembalikan kegagalan `masterDriver.license_no is required; received null`. Transaksi memang rollback; yang belum benar ialah konversi datanya.
- **Dampak:** backup yang baru diekspor belum dapat diandalkan untuk pemulihan. Kolom teks wajib lainnya seperti attachment_url dan catatan VOC yang normalnya kosong berpotensi terkena masalah serupa.
- **Batas bukti:** ini round-trip XLSX nyata dengan stub validasi dari DMMF, bukan restore ke PostgreSQL. Nilai null yang terbentuk dan ketidakcocokan schema dibuktikan tanpa koneksi DB.
- **Perbaikan:** konversi per tipe dan nullability model; pertahankan empty string pada String wajib, jangan mengubah teks yang kebetulan dimulai `[` atau `{` menjadi objek kecuali field memang bertipe array/JSON. Validasi workbook terhadap schema sebelum transaksi.
- **Syarat tutup:** backup/restore DB disposable untuk master dan VOC dengan teks kosong, nullable dates, array permissions, soft-delete, dan log harus mempertahankan nilai dan jumlah baris.

### RC-02 — Pemicu notifikasi/eskalasi SLA belum tersambung

- **Bukti:** `src/server/services/VocService.ts:162–165,329`; `server.ts:2467–2483`; `vercel.json`. Pencarian pada src, scripts, server.ts dan konfigurasi menemukan satu pemanggilan dengan side effect true, yaitu endpoint admin POST /api/sla/run-checks.
- **Perubahan:** sebelumnya pembacaan tiket memicu side effect; sekarang GET sudah murni, tetapi tidak ditemukan scheduler/cron atau pemanggil UI untuk endpoint penggantinya.
- **Dampak:** tanpa scheduler eksternal, notifikasi tersimpan dan eskalasi server tidak bertambah otomatis. Browser App masih punya logika pemberitahuan sendiri; tidak berarti seluruh notifikasi visual mati. Mekanisme server tidak boleh diasumsikan aktif hanya karena dashboard berubah warna.
- **Cakupan:** keberadaan scheduler eksternal di hosting belum diverifikasi. Endpoint ini juga hanya membaca 1.000 tiket pertama dan tidak memproses halaman berikutnya.
- **Perbaikan:** tambahkan job terjadwal yang terautentikasi, pagination stabil, idempotency per tiket/fase/ambang, serta monitoring last-success. Hindari bergantung pada sesi cookie admin yang kedaluwarsa.
- **Syarat tutup:** saat tidak ada browser terbuka, tiket lewat ambang menghasilkan tepat satu eskalasi/notifikasi dan seluruh halaman diproses.

### RC-03 — Guard role berbeda antara raw CRUD dan endpoint user

- **Bukti:** `server.ts:1055–1061` melarang non-admin mengubah role ke Administrator melalui raw CRUD, tetapi `:2884–2916` dan `:2930–2957` menerima role/permissions/password melalui guard Manage Users. Mapping `:319–338` menerima manage_operators sebagai alias Manage Users.
- **Reproduksi:** fixture akun Operation Lead yang secara eksplisit memiliki manage_operators melewati middleware permission asli, lalu callback PUT /api/admin/users/:username mengubah role dirinya ke Administrator, respons 200. Seluruh repository hanya memori.
- **Dampak:** pembatasan anti-eskalasi pada satu route tidak berlaku di route yang benar-benar digunakan AdminPanel (`src/components/AdminPanel.tsx:148–154`). Pengelola operator juga dapat mengubah role/permissions/password target tanpa batas hierarki pada handler ini.
- **Perbaikan:** bedakan manage_operators dari manage_rbac dan pengelolaan Administrator. Periksa caller, target dan field yang boleh diubah pada create, edit, bulk-import serta raw CRUD dengan kebijakan yang sama.
- **Syarat tutup:** operator manager tidak dapat mempromosikan diri, membuat admin, mengubah admin atau memberi permission yang tidak boleh ia delegasikan, melalui seluruh endpoint.

### RC-04 — Guard tiket final belum menjadi matriks transisi

- **Bukti:** `src/server/services/VocService.ts:1223–1247` hanya menolak tiket final dan memeriksa closing_notes; `src/server/services/PrismaService.ts:401–438` tidak mensyaratkan status REVIEW sebelum approval. Route shortcut complete di `server.ts:2404–2415` masih dapat berpindah dari status non-final tanpa validasi investigasi.
- **Reproduksi 1:** Komplain OPEN dengan investigasi belum diisi dapat langsung executeSaveStep3Transaction(is_complete:true, closing_notes terisi) → REVIEW.
- **Reproduksi 2:** reviewer Function Head memanggil processApproval pada Komplain OPEN → Done.
- **Dampak:** tahapan wajib, corrective/preventive action dan solusi dapat dilewati. Ini berbeda dari bug Done → Draft yang sudah diperbaiki.
- **Perbaikan:** tetapkan transisi sah berdasarkan status tersimpan dan jenis VOC; validasi prasyarat bisnis di server pada semua jalur. Baca/cek status di transaksi dan gunakan kondisi versi/status pada update untuk menghindari race dengan reviewer lain.
- **Syarat tutup:** OPEN tidak dapat menuju REVIEW/Done tanpa prasyarat; jalur normal tetap berhasil; editor bersamaan tidak bisa menimpa tiket yang baru selesai.

### RC-05 — Lampiran belum bisa dinyatakan tertutup

- **Bukti token:** `server.ts:2095–2139` hanya requireAuth; callback tidak mengecek izin edit, existence/scope tiket atau status final. Fixture pengguna Reader dan nomor tiket tidak ada tetap mendapat konfigurasi token upload. SDK handleUpload diganti stub; tidak menerbitkan token Blob nyata.
- **Bukti privasi:** direct-upload masih mencoba access public lebih dahulu (`server.ts:1940–1948`). Proteksi /uploads/:filename (`:116–135`) hanya login, belum memastikan file terkait tiket dalam scope caller. Proxy private mengecek scope khusus OL, tidak menerapkan kebijakan baca terpusat untuk seluruh role.
- **Bukti finalitas:** save/delete/direct-upload memeriksa permission dan sebagian scope, tetapi tidak mengunci status Done. Jadi guard final pada wizard belum mencakup semua mutasi bukti.
- **Dampak:** biaya/upload tidak sah, dokumen tetap publik bila store public, dan bukti tiket final berpotensi diubah melalui endpoint lampiran.
- **Perbaikan:** guard bersama untuk seluruh jalur lampiran, storage private sesuai keputusan akses dokumen, pemeriksaan relasi file ke tiket untuk pembacaan lokal, status final, serta batas ukuran dari server pada token upload.
- **Syarat tutup:** Reader ditolak sebelum SDK dipanggil; nomor tidak ada ditolak; OL lintas tiket tidak boleh membaca atau mengganti lampiran; tiket final tidak dapat diubah lewat jalur alternatif.

### RC-06 — Alarm breach palsu pada tiket yang menunggu review

- **Bukti:** `src/server/services/VocService.ts:196–209` menetapkan remainingResolutionMs=0 bila completion_date ada; `:329,383–435` menganggap waktu tersisa nol sebagai breach selama status belum Done.
- **Reproduksi:** Komplain REVIEW, response_date dan completion_date tepat waktu. getProcessedTickets({},true) menghasilkan resolutionSLAStatus MET sekaligus notifikasi SLA Breached.
- **Dampak:** alarm dan eskalasi tidak konsisten dengan KPI, menimbulkan tugas tindak lanjut palsu. Bug muncul jika job baru dipanggil atau kelak dijadwalkan.
- **Perbaikan:** gunakan status SLA aktual dan fase yang masih aktif; jangan menafsirkan nol akibat fase selesai sebagai terlambat. Pisahkan reminder response dan resolution agar token fase awal tidak menahan reminder fase berikutnya.
- **Syarat tutup:** REVIEW yang MET tidak mendapat breach resolusi; tiket yang benar-benar terlambat tetap mendapat alarm sesuai kebijakan review.

### RC-07 — Kelengkapan data belum diperbaiki oleh limit cap

- **Bukti:** `src/server/services/VocService.ts:612–615` masih findAll() tanpa pagination; `src/server/repositories/PrismaRepository.ts:221–229` tetap default 100. `src/App.tsx:301–319` dan `src/components/SlaDashboard.tsx:57–58` mengambil sekali limit=1000. Relasi timeline/approval/feedback hanya dibaca global hingga 5.000 (`VocService.ts:508–510`).
- **Aktual:** API kini membatasi maksimum 1.000 (`server.ts:1332–1336`), tetapi consumer tidak menelusuri seluruh halaman. Backend dashboard tidak otomatis mewakili semua tiket.
- **Dampak:** jumlah KPI, hasil filter/laporan atau riwayat tiket dapat kurang dari data sebenarnya setelah ambang tersebut. Jumlah data produksi belum dibaca.
- **Perbaikan:** agregasi di database dengan scope user; pagination/search server-side, order stabil dan fetch relasi berdasarkan nomor tiket yang diminta.
- **Syarat tutup:** fixture 101/1.001 tiket dan >5.000 riwayat cocok total dan filter sebenarnya. Cap ukuran permintaan boleh tetap ada.

### RC-08 — Feedback masih tanpa undangan; transaksi tidak menjamin anti-duplikat

- **Bukti:** `server.ts:1739–1773,2486–2508` dan `src/server/services/PrismaService.ts:527–610`; schema VocFeedback tidak memiliki unique constraint voc_number.
- **Yang membaik:** rating integer 1–5, ringkasan terpisah dari detail internal dan pengecekan feedback lama telah ditambahkan.
- **Yang tersisa:** nomor VOC berurutan masih menjadi satu-satunya akses; ringkasan publik mengirim identitas customer/PIC, tindakan dan komentar. Orang yang mengetahui nomor dapat mengirim feedback pertama dan menghalangi pelanggan sah. Tidak adanya token adalah batas keamanan yang tetap terbuka, walaupun keputusan produknya belum disepakati.
- **Konkurensi:** pengecekan findFirst lalu create di transaksi default tanpa unique constraint/locking masih memungkinkan dua transaksi sama-sama tidak melihat baris. Ini risiko kode; belum diuji dua koneksi PostgreSQL.
- **Perbaikan:** undangan terbatas tiket, expiry, kebijakan data publik, unique constraint/idempotency untuk satu feedback final, dan pesan yang jelas bila undangan sudah digunakan.
- **Syarat tutup:** pemilik nomor saja tidak cukup mengakses/kirim; dua submit bersamaan menyimpan satu hasil bisnis.

### RC-09 — Backup berukuran besar tidak dapat diunggah ulang

- **Bukti:** `server.ts:87–103` memakai satu Multer dengan fileSize 5 MB untuk lampiran maupun /api/reports/restore; export baru mengeluarkan seluruh tabel/baris (`src/server/backup.ts:38–57,129–135`).
- **Pemicu:** file XLSX hasil export melebihi 5 MB. Ini kondisi batas yang terverifikasi dari konfigurasi, bukan klaim ukuran backup produksi saat ini.
- **Dampak:** backup sah ditolak sebelum restore berjalan, padahal tidak ada batas sepadan pada export. Error Multer juga jatuh ke global error handler umum sehingga pesan produksi kurang membantu.
- **Perbaikan:** middleware terpisah untuk restore dengan batas operasional yang terukur, kuota/memory guard dan pesan 413 yang jelas. Tetap batasi ukuran; jangan membuka upload tanpa batas.
- **Syarat tutup:** file ekspor pada ukuran operasional maksimum dapat dipulihkan melalui jalur yang didokumentasikan; file di atas batas ditolak dengan pesan jelas.

## Rekonsiliasi 17 temuan audit awal

| Temuan awal | Status hasil cek ulang | Dasar |
| --- | --- | --- |
| VOC-01 | Sebagian diperbaiki | Akun biasa tidak lagi bebas raw CRUD; guard admin antar-endpoint belum konsisten (RC-03). |
| VOC-02 | Detail internal diperbaiki; akses publik parsial | requireAuth sudah ada; feedback publik tetap memerlukan batas akses (RC-08). |
| VOC-03 | Sebagian diperbaiki | Draft Reader ditolak; review punya permission. Endpoint lampiran/delete dan transisi perlu kebijakan terpusat. |
| VOC-04 | Sebagian diperbaiki | Limit intake dan DB-before-delete membaik; public storage/token/scope/finality masih terbuka (RC-05). |
| VOC-05 | Diperbaiki pada jalur build/startup/login yang diperiksa | Tidak ada db push/seed otomatis pada jalur tersebut. Endpoint migrasi eksplisit kini admin-only. |
| VOC-06 | Export jauh membaik | Guard backup, pagination dan soft-delete tersedia; 501 baris lolos. Restore, snapshot konsisten dan file besar belum selesai (RC-01/09). |
| VOC-07 | Perbaikan kode tersedia; stress DB belum diuji | Query nomor terurut menyertakan soft-delete, retry conflict dalam create; belum sequence/idempotency, tetap ada batas retry. |
| VOC-08 | Transaksi wizard terbukti pada fixture; belum semua jalur | Rollback timeline gagal bekerja. Shortcut complete/start-investigation dan cleanup file masih terpisah. |
| VOC-09 | Sebagian diperbaiki | Done terkunci dan Return menghapus completion_date, tetapi matriks transisi belum lengkap (RC-04). |
| VOC-10 | Terbuka: keputusan bisnis | Tidak lagi ditimpa saat startup; empat tingkat/hari kerja belum diimplementasikan. |
| VOC-11 | Sebagian diperbaiki dengan regresi integrasi | GET murni, nonkomplain tidak memicu side effect dan Set token persis; pemicu job dan alarm REVIEW belum benar (RC-02/06). |
| VOC-12 | Sebagian diperbaiki | Batas rating benar; undangan dan konkurensi tetap terbuka (RC-08). |
| VOC-13 | Belum tertutup | Batas maksimum request ditambahkan, tetapi data lengkap belum dijamin (RC-07). |
| VOC-14 | Transaksi/mapping membaik; belum tertutup | Round-trip XLSX gagal pada string kosong (RC-01). Manifest belum divalidasi terhadap isi saat restore; restore tetap upsert/merge, bukan pengembalian snapshot persis. |
| VOC-15 | Retry mutasi otomatis sudah dihapus | Read-only retry tersedia; timeout tetap tidak membatalkan query, sehingga hasil commit tidak pasti masih perlu penanganan. |
| VOC-16 | Sebagian diperbaiki | Health query dan redaksi URL membaik; CSRF/Origin dan revokasi sesi belum ada pada jalur yang diperiksa. |
| VOC-17 | Diperbaiki pada mapping aktif | MASTER_PRIORITY hilang dari repo/UI; semua delegate aktif cocok schema terpasang pada fixture. |

## Pengujian dan batas bukti

- `node node_modules/typescript/bin/tsc --noEmit`: PASS, exit 0.
- Vite build ke folder temporer: PASS, 2.531 modules, 15,20 detik; percobaan awal mengalami spawn EPERM sandbox dan berhasil setelah eksekusi dengan izin sesuai. Bundle utama sekitar 2.523 kB / gzip 711 kB; warning chunk besar masih ada.
- Esbuild bundle backend ke folder temporer: PASS, exit 0, 253,8 kB. Bundle tidak dijalankan.
- [Fixture yang dapat diulang](recheck-41dc3e1.cjs): `node docs/audit/recheck-41dc3e1.cjs`. [Hasil JSON](2026-12-24_RECHECK_41dc3e1_RESULTS.json): 15/15 assertion sesuai ekspektasi pemeriksaan, termasuk 6 reproduksi bug.
- Service dan callback route berasal dari source aktual yang ditranspile. Database, transaksi dan SDK upload diganti stub memori. XLSX benar-benar diserialisasi/deserialisasi dengan ExcelJS. Schema validator fixture memakai DMMF Prisma lokal; ini bukan bukti integration test PostgreSQL.
- Tidak menjalankan server, mengimpor .env, mengakses database/Blob nyata, mengirim feedback, mengunggah file atau melakukan migrasi produksi. Folder proyek lain tidak disentuh.
- Belum ada uji browser klik end-to-end, database disposable nyata, konkurensi dua koneksi, deploy aktif, scheduler hosting, advisory dependency terkini atau beban. Tidak menyatakan fitur produksi semuanya lolos.
- Git tracked files bersih pada awal cek ulang; AGENTS.md dan docs/audit sudah untracked. Perubahan audit ini hanya artefak di docs/audit dan catatan rujukan pada laporan awal, bukan source aplikasi.

## Urutan perbaikan berikutnya

1. Tutup RC-03 dan seluruh jalur lampiran RC-05; satukan kebijakan caller/target/permission/status.
2. Perbaiki RC-01 dan kontrak ukuran RC-09, lalu buktikan restore pada DB disposable.
3. Pasang job SLA terautentikasi dengan pagination/idempotency (RC-02) sekaligus benahi alarm REVIEW (RC-06).
4. Terapkan matriks transisi dan uji race editor/reviewer (RC-04).
5. Lengkapi pagination/agregasi (RC-07), undangan feedback serta unique constraint (RC-08).

Jangan mengubah status keseluruhan menjadi aman hanya karena build dan fixture guard lolos. Tutup temuan per skenario dan cocokkan dengan deployment sebelum menyatakan operasional sehat.
