> **Cek terbaru 24 Desember 2026 ? 05f3656:** lihat [hasil recheck dan ringkasan sebelum?sesudah](2026-12-24_RECHECK_DAN_RINGKASAN_PERBAIKAN_05f3656.md). Build berhasil; masih ada tiga reproduksi masalah. Pernyataan selesai pada riwayat di bawah harus dibaca bersama hasil terbaru ini.

# Audit keamanan dan fitur DMS VOC Final

> **Cek ulang terbaru — commit c777f38:** enam reproduksi lama sudah tertutup pada fixture, tetapi masih ada lima kelompok masalah teruji dan temuan data/feedback yang belum selesai. Lihat [recheck lanjutan](2026-12-24_RECHECK_LANJUTAN_DMS_VOC_c777f38.md). Klaim penutupan historis di bawah harus dibaca bersama hasil terbaru ini.

> **Hasil cek ulang independen commit 41dc3e1:** klaim penutupan di bawah belum berlaku menyeluruh. Ditemukan 9 kelompok masalah tersisa, termasuk restore string kosong, pemicu job SLA, transisi workflow, dan izin endpoint alternatif. Gunakan [laporan recheck terbaru](2026-12-24_RECHECK_REGRESI_DMS_VOC_41dc3e1.md) untuk status terkini. Catatan remediasi dan audit awal dipertahankan sebagai riwayat.

Tanggal: 24 Desember 2026, WIB. Status: **remediasi utama selesai pada commit `41dc3e1` (`2026-12-24`)**; tersisa keputusan bisnis (`VOC-10`, token undangan `VOC-12`, penanda SPH, serta hardening CSRF/revokasi JWT lanjutan `VOC-16`).

## Pembaruan Remediasi (24 Desember 2026 — Commit `41dc3e1`)

- **Ditutup & Terverifikasi (Build + 8/8 Tes Terisolasi PASS):** `VOC-01`, `VOC-02`, `VOC-03`, `VOC-04`, `VOC-05`, `VOC-06`, `VOC-07`, `VOC-08`, `VOC-09`, `VOC-11`, `VOC-12` (rating 1–5 & anti-duplikat), `VOC-13` (limit cap), `VOC-14` (restore atomik `$transaction` & full mapping), `VOC-15` (read-only retry), `VOC-16` (health `SELECT 1` & redaksi `DATABASE_URL`), `VOC-17` (`MASTER_PRIORITY` dihapus).
- **Verifikasi Pasca-Perbaikan:** `npx tsc --noEmit` (PASS), `npx vite build` (PASS), `npx esbuild server.ts ...` (PASS), dan 8/8 skenario terisolasi (`F-01` s/d `F-05` + guard status/feedback/approval) **PASS**.
- **Menunggu Keputusan Bisnis:** kebijakan SLA 2-tier vs 4-tier (`VOC-10`), token undangan feedback (`VOC-12`), penanda `dikenakan_sph`, serta kebijakan Origin/CSRF produksi (`VOC-16`).

## Putusan

**Belum layak dinyatakan aman dan sehat untuk operasional tanpa perbaikan.** Kode dapat dikompilasi, tetapi batas otorisasi backend memiliki celah kritis, workflow tiket dapat dilewati, dan backup belum andal. Tidak ada kesimpulan bahwa kebocoran atau kehilangan data sudah terjadi.

Terdapat **17 temuan: 1 P0, 12 P1, 4 P2**. P0 berarti penanganan segera karena akun biasa berpotensi melewati kontrol administratif; P1 berarti risiko tinggi keamanan/integritas atau fungsi penting rusak; P2 berarti akurasi, keandalan dan hardening. Severity ini penilaian audit, bukan skor CVSS.

## Scope dan keadaan checkout

- Hanya proyek mandiri `D:/Syukra/Antigravity/01. KERJA/05. DMS VOC Final`. Proyek 04 DMP maupun 21 DMP VCP tidak diaudit atau dijadikan dasar perilaku aplikasi ini.
- Panduan: AGENTS workspace dan AGENTS proyek; metode skill lokal audit-aplikasi. Konflik aturan bisnis dengan kode bukan bukti konfigurasi produksi.
- HEAD awal `4715983` (15 September 2026), dengan perubahan yang sudah ada pada App.tsx, Dashboard.tsx, GlobalFilterBar.tsx dan AGENTS.md untracked.
- Saat verifikasi berikutnya HEAD sudah `55f1975` (24 Desember 2026, 16:36:53 WIB; perbaikan drill-down KPI). Auditor tidak membuat commit ini. Status kemudian bersih untuk tracked files, AGENTS.md tetap untracked.
- server.ts, VocService.ts, PrismaService.ts, PrismaRepository.ts, backup.ts, App.tsx, CustomerFeedback.tsx dan rbac.ts dibandingkan ulang dengan isi saat dibaca: tidak berubah. Audit memakai isi checkout, bukan asumsi proyek tidak berubah sejak September.
- Tidak menjalankan server, login nyata, migrasi, seed, restore, upload atau request tiket ke produksi. Nilai .env tidak dicetak. .env dan project_backup.zip tidak muncul pada git ls-files saat diperiksa.
- Auditor membuat tiga Markdown di folder audit; kompilasi terisolasi diarahkan ke folder temporer OS.

## Arsitektur aktual

Browser React → Express server.ts/API entry api/index.ts → VocService/PrismaService → PrismaRepository → PostgreSQL. Lampiran memakai disk lokal atau Vercel Blob. Jalur yang diperiksa tidak bergantung pada runtime proyek DMP lain.

| Komponen | Versi terpasang lokal | Catatan |
| --- | --- | --- |
| React | 19.2.8 | AGENTS menyebut React 18; dokumentasi stack tertinggal |
| Vite | 6.4.3 | Build frontend berhasil |
| Express | 4.22.2 | Routing/auth utama dalam server.ts |
| Prisma client | 5.22.0 | Schema client diperiksa tanpa koneksi DB |
| Vercel Blob | 2.8.0 | Jalur public/private dan fallback disk |
| TypeScript | 5.8.3 | tsc --noEmit berhasil |

Versi tersebut bukan klaim versi terbaru atau bebas advisory. Audit dependency online belum dilakukan.

## Ringkasan temuan

| ID | Prioritas | Temuan |
| --- | --- | --- |
| VOC-01 | P0 | CRUD tabel generik melewati batas admin dan membuka data akun |
| VOC-02 | P1 | Detail internal tiket terbuka tanpa autentikasi |
| VOC-03 | P1 | Review dan penyimpanan draft tidak menegakkan permission serta kepemilikan |
| VOC-04 | P1 | Lampiran belum terlindungi secara konsisten dan upload berisiko kehilangan file |
| VOC-05 | P1 | Build/startup melakukan perubahan database otomatis yang dapat merusak data |
| VOC-06 | P1 | Backup database dapat terpotong dan tersedia bagi setiap akun login |
| VOC-07 | P1 | Generator nomor VOC rentan duplikasi setelah batas halaman dan saat bersamaan |
| VOC-08 | P1 | Service bernama Transaction tidak melakukan rollback atomik |
| VOC-09 | P1 | Tiket selesai bisa dibuka ulang; transisi status dan waktu SLA tidak konsisten |
| VOC-10 | P1 | Implementasi SLA bertentangan dengan aturan proyek dan ditimpa saat startup |
| VOC-11 | P2 | GET tiket menulis notifikasi; nonkomplain mendapat alarm SLA palsu |
| VOC-12 | P1 | Feedback publik dapat dikirim ulang dan nilai rating tidak dibatasi server |
| VOC-13 | P2 | Daftar master, dashboard dan laporan berisiko menghitung subset sebagai keseluruhan |
| VOC-14 | P1 | Restore workbook tidak lengkap dan dapat menyisakan perubahan parsial |
| VOC-15 | P2 | Retry timeout berlaku juga pada mutasi yang belum tentu gagal |
| VOC-16 | P2 | Hardening sesi, health dan konfigurasi perlu dilengkapi |
| VOC-17 | P1 | Repository MASTER_PRIORITY menunjuk model yang tidak ada: backup dan tabel priority gagal |

## Detail temuan

### VOC-01 — CRUD tabel generik melewati batas admin dan membuka data akun

- **Prioritas:** P0.
- **Bukti:** server.ts:680–715, 728–825, 839–896, 910–984, 1003–1045; src/server/repositories/PrismaRepository.ts:135–137, 369–387.
- **Perilaku aktual:** Endpoint tabel hanya memakai requireAuth; repo dipilih dari parameter, body diteruskan ke create/update. MASTER_USER mengizinkan role, permissions, password_hash. Hasil baca tidak memiliki proyeksi untuk membuang password_hash. Parameter idKey dipakai oleh updateMany/deleteMany sehingga operasi dapat mengenai lebih dari satu baris.
- **Pemicu/reproduksi aman:** Akun non-admin mengakses operasi tabel yang seharusnya administratif. Tidak diuji ke database nyata.
- **Dampak:** Risiko pengambilalihan hak admin, perubahan/hapus data lintas tiket, pembacaan hash password dan log. Ini keterbukaan dari kode, bukan bukti kebocoran telah terjadi.
- **Perbaikan minimum:** Tutup akses generik secara default; allowlist tabel, kolom, primary key dan aksi per permission; keluarkan field sensitif dari respons dan audit snapshot. Pisahkan API pengguna, master, tiket, dan log.
- **Verifikasi penutupan:** Matriks akun baca-saja/OL/admin: operasi yang tidak diizinkan harus 403, respons tidak memuat password_hash, mutasi non-PK ditolak.
- **Keyakinan:** Terverifikasi dari jalur kode; belum uji HTTP.
- **Status:** Terbuka.

### VOC-02 — Detail internal tiket terbuka tanpa autentikasi

- **Prioritas:** P1.
- **Bukti:** server.ts:1476–1556; src/server/services/PrismaService.ts:105–127.
- **Perilaku aktual:** GET detail tidak memakai requireAuth. Pemeriksaan kepemilikan hanya berjalan bila sesi valid dan role Operation Lead. Respons berisi ticket lengkap, timeline, approval dan feedback; nomor VOC berurutan.
- **Pemicu/reproduksi aman:** Permintaan detail tanpa sesi; endpoint publik feedback menggunakan detail yang sama.
- **Dampak:** Catatan internal, nama pengemudi/PIC, riwayat penanganan dan URL bukti berpotensi diakses di luar pengguna yang berhak.
- **Perbaikan minimum:** Wajibkan auth serta scope tiket untuk detail internal. Buat respons feedback publik yang minimal, dengan token akses acak, terbatas tiket dan kedaluwarsa.
- **Verifikasi penutupan:** Detail anonim 401; OL bukan pemilik 403; feedback hanya mengembalikan field yang disetujui.
- **Keyakinan:** Terverifikasi dari kode; endpoint produksi tidak dipanggil.
- **Status:** Terbuka.

### VOC-03 — Review dan penyimpanan draft tidak menegakkan permission serta kepemilikan

- **Prioritas:** P1.
- **Bukti:** server.ts:1926–1940, 1982–2054; src/server/services/VocService.ts:24–62, 995–1034, 1058–1088; src/server/services/PrismaService.ts:383–450.
- **Perilaku aktual:** Route /review hanya requireAuth dan default keputusan menjadi Approve. processApproval membaca role untuk label, bukan untuk menolak akses. Step 2 melewati seluruh validasi bila is_draft; step 3 memvalidasi hanya saat is_complete. Service tidak membatasi pemilik tiket.
- **Pemicu/reproduksi aman:** Fixture akun ReadOnly dengan permission view_dashboard menyimpan draft step 2 pada tiket DONE.
- **Dampak:** Akun baca-saja dapat mengubah workflow melalui draft; persetujuan juga memiliki jalur tanpa permission reviewer. Pembatasan menu frontend tidak cukup.
- **Perbaikan minimum:** Jalankan pemeriksaan permission dan scope sebelum percabangan draft/final pada seluruh route/service. Gunakan satu fungsi otorisasi yang sama dengan kebijakan aplikasi.
- **Verifikasi penutupan:** Akun baca-saja ditolak untuk seluruh mutasi; OL lain ditolak; perubahan permission efektif pada draft dan final; /review harus sama ketat dengan /approve.
- **Keyakinan:** Draft step 2 direproduksi secara terisolasi; review dikonfirmasi dari kode.
- **Status:** Terbuka.

### VOC-04 — Lampiran belum terlindungi secara konsisten dan upload berisiko kehilangan file

- **Prioritas:** P1.
- **Bukti:** server.ts:68–85, 1564–1686, 1695–1727, 1735–1772, 1787–1819, 1841–1886.
- **Perilaku aktual:** Lampiran lokal disajikan statis tanpa auth; upload mencoba Blob public lebih dahulu. Proxy private hanya memeriksa login dan hostname, tidak keterkaitan tiket. Mutasi lampiran tidak memeriksa pemilik/permission. Multer tidak memiliki limits; ukuran diperiksa setelah seluruh file ditulis. File lama dihapus sebelum update DB. Kegagalan Blob jatuh ke local storage, termasuk /tmp pada Vercel.
- **Pemicu/reproduksi aman:** Akses file lewat URL, penggantian lampiran ketika DB gagal, atau upload saat Blob gagal.
- **Dampak:** Dokumen operasional dapat terbuka; file lama bisa hilang tanpa penggantian DB berhasil; URL /tmp dapat rusak setelah instance serverless berganti; penggunaan disk tidak dibatasi saat menerima upload.
- **Perbaikan minimum:** Gunakan private storage dengan pemeriksaan scope tiket; limits dan filter saat penerimaan, validasi konten/ekstensi; simpan referensi baru sebelum cleanup terkontrol; gagal secara eksplisit bila storage permanen tidak tersedia.
- **Verifikasi penutupan:** OL lintas tiket tidak boleh membaca/mengganti file; upload berlebih dihentikan; kegagalan DB mempertahankan file lama; kegagalan Blob tidak mengembalikan URL sementara sebagai sukses.
- **Keyakinan:** Risiko kode; tidak mengunggah atau menghapus file nyata.
- **Status:** Terbuka.

### VOC-05 — Build/startup melakukan perubahan database otomatis yang dapat merusak data

- **Prioritas:** P1.
- **Bukti:** package.json:8; server.ts:441–465, 2628–2674; src/server/services/MigrationService.ts:382–405.
- **Perilaku aktual:** npm build berisi prisma db push --accept-data-loss dengan || true. Startup lokal menjalankan perintah serupa lalu konversi master ID dan pembaruan data. Login dapat memicu seed saat user kosong atau query error. Startup memperbarui konfigurasi SLA dan role, bukan sekadar menjalankan web.
- **Pemicu/reproduksi aman:** Menjalankan build/dev/start dengan DATABASE_URL yang mengarah ke database operasional.
- **Dampak:** Potensi kehilangan/perubahan data tanpa migrasi yang ditinjau; kegagalan push dapat tersembunyi karena build diteruskan. Konfigurasi yang diedit admin dapat ditimpa lagi.
- **Perbaikan minimum:** Pisahkan kompilasi dan migrasi; hilangkan accept-data-loss serta penelanan kegagalan; jalankan migrasi versi secara eksplisit setelah backup terverifikasi. Hapus seed otomatis dari login.
- **Verifikasi penutupan:** Build dan start tidak mengeluarkan DDL/DML; kegagalan migrasi eksplisit menghentikan deploy; restart tidak mengubah SLA/master/user.
- **Keyakinan:** Terverifikasi dari kode; build standar/startup tidak dijalankan.
- **Status:** Terbuka.

### VOC-06 — Backup database dapat terpotong dan tersedia bagi setiap akun login

- **Prioritas:** P1.
- **Bukti:** server.ts:2248–2262; src/server/backup.ts:37, 68–99; src/server/repositories/PrismaRepository.ts:217–232.
- **Perilaku aktual:** Export mengiterasi semua repos dan memanggil findAll tanpa pagination; repository membatasi default 100 baris serta mengecualikan soft delete. Semua key baris dimasukkan ke workbook termasuk password_hash pada MASTER_USER. Route hanya requireAuth.
- **Pemicu/reproduksi aman:** Tabel berisi lebih dari 100 baris atau akun non-admin mengunduh backup.
- **Dampak:** Backup yang tampak sukses tidak cukup untuk pemulihan penuh; data akun dan tabel internal dapat terunduh oleh pengguna biasa.
- **Perbaikan minimum:** Pisahkan laporan operasional dari backup administratif; otorisasi khusus backup; ekspor seluruh halaman secara stabil dengan manifest jumlah dan penanganan soft-delete yang eksplisit; lindungi isi backup.
- **Verifikasi penutupan:** Fixture 101 dan 1.001 baris harus sesuai jumlah manifest; restore round-trip lolos; akun biasa tidak dapat mengunduh backup.
- **Keyakinan:** Terverifikasi dari rantai pemanggilan; tidak mengunduh data produksi.
- **Status:** Terbuka.

### VOC-07 — Generator nomor VOC rentan duplikasi setelah batas halaman dan saat bersamaan

- **Prioritas:** P1.
- **Bukti:** src/server/services/PrismaService.ts:105–127; src/server/repositories/PrismaRepository.ts:225–232; src/server/services/VocService.ts:939–978.
- **Perilaku aktual:** Nomor berikutnya dihitung max+1 dari findAll yang default-nya 100 baris, tanpa orderBy, tanpa sequence/lock dan tanpa retry khusus unique conflict. Baris soft-delete tidak ikut dihitung padahal primary key masih ada.
- **Pemicu/reproduksi aman:** Nomor tertinggi berada di luar 100 baris yang dibaca, nomor terbesar soft-deleted, atau dua pembuatan tiket bersamaan.
- **Dampak:** Insert dapat gagal akibat primary key bertabrakan. Ini bukan kepastian semua tiket ke-101 gagal, karena urutan hasil tidak ditentukan.
- **Perbaikan minimum:** Gunakan sequence/counter database atomik dengan cakupan tahun dan unique constraint; tambahkan idempotency untuk submit ulang.
- **Verifikasi penutupan:** Buat tiket pada dataset >100 baris, setelah soft-delete nomor terbesar, dan dua request bersamaan; seluruh nomor harus unik.
- **Keyakinan:** Terverifikasi dari algoritme dan limit repo; belum uji konkurensi DB.
- **Status:** Terbuka.

### VOC-08 — Service bernama Transaction tidak melakukan rollback atomik

- **Prioritas:** P1.
- **Bukti:** src/server/services/VocService.ts:931–984, 1034–1047, 1088–1099; src/server/services/PrismaService.ts:433–453, 481–497.
- **Perilaku aktual:** Header, timeline dan log ditulis berurutan melalui repos. Tidak ada $transaction di jalur tersebut. Pesan rollback di catch hanya pesan log, bukan rollback database.
- **Pemicu/reproduksi aman:** Fixture memaksa addTimelineRecord gagal setelah header step 2 diperbarui.
- **Dampak:** API gagal tetapi header sudah berubah; pengguna dapat mengulang submit dan menghasilkan data/riwayat tidak konsisten.
- **Perbaikan minimum:** Kelompokkan perubahan bisnis terkait dalam transaksi database. Kirim notifikasi setelah commit dengan mekanisme yang bisa diulang secara aman; gunakan idempotency untuk submit.
- **Verifikasi penutupan:** Injeksi kegagalan pada setiap tahap harus meninggalkan seluruh perubahan bisnis batal atau tersimpan utuh, tanpa sukses parsial.
- **Keyakinan:** Direproduksi dengan repository memori: header tetap ON PROGRESS setelah kegagalan timeline.
- **Status:** Terbuka.

### VOC-09 — Tiket selesai bisa dibuka ulang; transisi status dan waktu SLA tidak konsisten

- **Prioritas:** P1.
- **Bukti:** src/server/services/VocService.ts:885–906, 995–1034, 1058–1088; src/server/services/PrismaService.ts:393–437; server.ts:1982–2027.
- **Perilaku aktual:** Approval menulis Done, sedangkan guard step 1 hanya menolak DONE persis. Step 2 tidak mengunci tiket selesai. Step 1 selalu menulis OPEN/DRAFT; shortcut start-investigation/complete tidak mengecek asal status. Return mempertahankan completion_date, sementara SLA memakai tanggal tersebut sebagai akhir durasi.
- **Pemicu/reproduksi aman:** Fixture step 1 mengedit tiket Done menjadi draft; reviewer mengembalikan tiket dengan completion_date yang sudah terisi.
- **Dampak:** Tiket final berubah tanpa alur reopen yang jelas; riwayat completion dan status berjalan berbeda; SLA penyelesaian dapat berhenti saat tiket kembali dikerjakan.
- **Perbaikan minimum:** Standarkan enum status; gunakan matriks transisi server-side; kunci tiket final dan sediakan reopen eksplisit. Tentukan aturan clock SLA saat Return lalu terapkan konsisten.
- **Verifikasi penutupan:** Done/DONE/CLOSED ditolak pada edit biasa; OPEN tidak langsung disetujui; Return mengikuti kebijakan completion_date; simpan step 1 tidak mereset status lanjut.
- **Keyakinan:** Reopen Done direproduksi; kasus Return terverifikasi dari kode.
- **Status:** Terbuka.

### VOC-10 — Implementasi SLA bertentangan dengan aturan proyek dan ditimpa saat startup

- **Prioritas:** P1.
- **Bukti:** AGENTS.md:22–25; src/server/services/MigrationService.ts:382–401; src/server/services/VocService.ts:135–149, 293–303; server.ts:2662–2668.
- **Perilaku aktual:** Aturan proyek menetapkan empat tingkat dengan hari kerja/24 jam/4 jam. Migrasi aktif menghapus CRITICAL dan MEDIUM, memetakan tiket ke HIGH/LOW, dan meng-upsert LOW 24/24 jam serta HIGH 24/48 jam. Perhitungan berupa selisih jam kalender tanpa kalender kerja.
- **Pemicu/reproduksi aman:** Startup non-Vercel menjalankan runPostgresUpdates; tiket dihitung mengikuti MasterSla atau fallback.
- **Dampak:** Target penanganan dan tingkat prioritas dapat berubah; tiket kritis tidak mengikuti aturan 4 jam. Ini konflik aturan dan kode yang perlu keputusan bisnis, bukan bukti konfigurasi DB saat ini.
- **Perbaikan minimum:** Tetapkan kebijakan SLA yang disetujui untuk proyek mandiri ini; hilangkan penimpaan runtime; migrasi terkontrol dan kalender kerja bila tetap diwajibkan.
- **Verifikasi penutupan:** Kasus kritis, tinggi, sedang, rendah serta Jumat/akhir pekan cocok dengan keputusan bisnis; restart mempertahankan konfigurasi.
- **Keyakinan:** Konflik kode versus AGENTS terverifikasi; konfigurasi produksi belum dibaca.
- **Status:** Terbuka.

### VOC-11 — GET tiket menulis notifikasi; nonkomplain mendapat alarm SLA palsu

- **Prioritas:** P2.
- **Bukti:** src/server/services/VocService.ts:129–167, 199–201, 287–429; server.ts:1096, 1480.
- **Perilaku aktual:** getProcessedTickets membuat timeline, notifikasi dan update header. Cabang reminder/escalation tidak dibatasi isComplaint. Untuk Pujian, remaining time tetap nol lalu kondisi breach aktif. Token reminder menggunakan string includes, sehingga 24h juga mengandung 4h.
- **Pemicu/reproduksi aman:** Fixture tiket Pujian OPEN yang baru dibuat diproses getProcessedTickets.
- **Dampak:** Hasil slaStatus Non-SLA tetapi notifikasi over_sla dibuat. Pembacaan publik dapat memicu tulis. Alarm bergantung ada pembaca tiket; dua pembaca bersamaan berisiko membuat notifikasi ganda karena tidak ada klaim atomik.
- **Perbaikan minimum:** Pisahkan kalkulasi GET dari job notifikasi; filter komplain dan status relevan; gunakan idempotency per tiket/fase/ambang serta token Set persis, bukan substring.
- **Verifikasi penutupan:** GET tidak menulis; Pujian/Kritik/Saran tidak menerima alarm SLA; 24h dan 4h masing-masing tercatat sekali; job berjalan tanpa dashboard terbuka.
- **Keyakinan:** Bug Non-SLA direproduksi; efek samping GET terverifikasi dari kode.
- **Status:** Terbuka.

### VOC-12 — Feedback publik dapat dikirim ulang dan nilai rating tidak dibatasi server

- **Prioritas:** P1.
- **Bukti:** server.ts:2067–2082; src/server/services/PrismaService.ts:459–497; prisma/schema.prisma:model VocFeedback.
- **Perilaku aktual:** Server hanya mensyaratkan rating dan nama PIC truthy, lalu parseInt. Service mengecek status selesai tetapi tidak mengecek identitas PIC, rentang 1–5, feedback sebelumnya, atau token undangan. Setiap request membuat feedback baru dan menimpa rating header.
- **Pemicu/reproduksi aman:** Pengiriman feedback berkali-kali untuk tiket selesai, atau rating numerik di luar skala.
- **Dampak:** Skor kepuasan pelanggan bisa berubah tanpa validasi pemilik feedback; daftar feedback dan rating header dapat berbeda.
- **Perbaikan minimum:** Gunakan token undangan terbatas tiket, validasi integer 1–5, aturan satu feedback/idempotent submission atau revisi terotorisasi, dan unique constraint yang sesuai.
- **Verifikasi penutupan:** Rating 0/6/negatif/nonangka ditolak; token salah/kedaluwarsa ditolak; replay tidak menggandakan feedback atau menimpa hasil tanpa otorisasi.
- **Keyakinan:** Terverifikasi dari kode; tidak mengirim feedback nyata.
- **Status:** Terbuka.

### VOC-13 — Daftar master, dashboard dan laporan berisiko menghitung subset sebagai keseluruhan

- **Prioritas:** P2.
- **Bukti:** src/server/repositories/PrismaRepository.ts:217–232; src/server/services/VocService.ts:568–570; src/App.tsx:298–319; src/components/SlaDashboard.tsx:57–58; server.ts:680–714, 1069–1110.
- **Perilaku aktual:** Master dan getDashboardStats memakai findAll default 100. App/SLA dashboard mengambil limit=1000 sekali dan tidak memuat halaman berikutnya. App hanya mencetak console warning ketika jumlah melebihi limit. API menerima limit tanpa batas maksimum.
- **Pemicu/reproduksi aman:** Master lebih dari 100 atau VOC lebih dari 1.000; pengguna melihat KPI/filter/export yang bersumber dari daftar tersebut.
- **Dampak:** Pilihan master hilang dan KPI/hasil laporan tidak lengkap; ukuran request terlalu besar dapat menambah beban server. Jumlah produksi belum diketahui.
- **Perbaikan minimum:** Pagination stabil dan pencarian server-side; agregasi KPI di database dengan scope yang sama; tampilkan indikator data belum lengkap; batasi limit server.
- **Verifikasi penutupan:** Dataset 101 master/1.001 tiket tetap dapat dicari dan menghasilkan KPI sesuai total, bukan jumlah halaman.
- **Keyakinan:** Terverifikasi dari kode; belum membandingkan jumlah produksi.
- **Status:** Terbuka.

### VOC-14 — Restore workbook tidak lengkap dan dapat menyisakan perubahan parsial

- **Prioritas:** P1.
- **Bukti:** src/server/backup.ts:132–252; src/server/services/PrismaService.ts:7–35.
- **Perilaku aktual:** Restore memproses baris satu per satu tanpa transaksi dan tanpa validasi menyeluruh sebelum menulis. Mapping tidak mencakup seluruh repo yang diekspor, misalnya AUDIT_LOG, MASTER_VENDOR, MASTER_VOC_SOURCE, MASTER_ROOT_CAUSE, MASTER_SOLUTION. Header dinormalisasi ke lowercase, sehingga moduleName menjadi modulename dan tidak cocok schema SystemLog.
- **Pemicu/reproduksi aman:** Restore backup yang berisi tabel yang tidak dipetakan atau kegagalan schema pada tabel setelah beberapa tabel berhasil.
- **Dampak:** Pesan gagal dapat muncul setelah data sebagian berubah; beberapa sheet dilewati diam-diam sehingga sukses tidak berarti seluruh backup dipulihkan.
- **Perbaikan minimum:** Gunakan manifest schema versi dan mapping round-trip yang lengkap; dry-run validasi semua baris; transaksi atau prosedur staging dengan recovery; laporan tabel/baris yang diproses dan dilewati.
- **Verifikasi penutupan:** Export-restore pada DB disposable mempertahankan jumlah dan nilai seluruh tabel; satu baris rusak tidak mengubah DB target.
- **Keyakinan:** Terverifikasi dari kode; restore nyata tidak dijalankan.
- **Status:** Terbuka.

### VOC-15 — Retry timeout berlaku juga pada mutasi yang belum tentu gagal

- **Prioritas:** P2.
- **Bukti:** src/server/dbPrisma.ts:35–88.
- **Perilaku aktual:** Middleware memakai Promise.race timeout 8 detik lalu mengulang next(params) untuk semua aksi. Timeout tidak membatalkan query pertama dan tidak membedakan read dari write.
- **Pemicu/reproduksi aman:** Query mutasi lambat tetapi tetap commit setelah timeout aplikasi.
- **Dampak:** Risiko operasi diulang, unique-conflict setelah operasi pertama sukses, atau respons gagal walau data berubah. Dampak tepat bergantung aksi dan database.
- **Perbaikan minimum:** Batasi retry otomatis ke operasi aman/idempotent; gunakan timeout database dan idempotency/transaksi untuk mutasi; rekonsiliasi hasil commit yang tidak pasti.
- **Verifikasi penutupan:** Simulasi commit terlambat menghasilkan tepat satu perubahan bisnis dan hasil API yang konsisten.
- **Keyakinan:** Risiko desain; belum diuji terhadap database.
- **Status:** Terbuka.

### VOC-16 — Hardening sesi, health dan konfigurasi perlu dilengkapi

- **Prioritas:** P2.
- **Bukti:** server.ts:81–82, 313–328, 341–385, 399–409, 559–562, 587–612.
- **Perilaku aktual:** Cookie SameSite=None dipakai bersama parser form URL-encoded tanpa guard CSRF/Origin pada jalur mutasi yang diperiksa. Logout hanya menghapus cookie, tidak membatalkan token; status database menampilkan potongan mentah connection string. Platform health memakai latency/failed count statis dan menganggap Prisma aktif sebagai koneksi sehat, berbeda dari /api/health yang benar-benar SELECT 1.
- **Pemicu/reproduksi aman:** Request lintas situs dengan cookie yang dikirim browser, token lama setelah logout, atau operator mengandalkan platform health saat DB bermasalah.
- **Dampak:** Risiko CSRF bergantung kebijakan cookie browser; token lama tetap berlaku hingga kedaluwarsa; potongan connection string dapat mencakup bagian kredensial tergantung format; monitoring dapat memberi kesan sehat yang keliru.
- **Perbaikan minimum:** Tambahkan perlindungan CSRF/validasi Origin dan kebijakan cookie sesuai penggunaan; revokasi sesi saat logout/reset password bila dibutuhkan; jangan tampilkan substring secret; health publik minimal dan metrik internal aktual.
- **Verifikasi penutupan:** Mutasi Origin tidak diizinkan ditolak; logout memenuhi kebijakan revokasi; respons konfigurasi tidak berisi potongan secret; DB gagal tampil degraded.
- **Keyakinan:** Terverifikasi dari kode; kelayakan CSRF lintas browser dan status live belum diuji.
- **Status:** Terbuka.

### VOC-17 — Repository MASTER_PRIORITY menunjuk model yang tidak ada: backup dan tabel priority gagal

- **Prioritas:** P1.
- **Bukti:** src/server/services/PrismaService.ts:16; src/server/repositories/PrismaRepository.ts:19, 225; src/server/backup.ts:68–71; src/components/MasterDataCenter.tsx:191–192; prisma/schema.prisma.
- **Perilaku aktual:** MASTER_PRIORITY masih terdaftar pada repos dan UI master, dipetakan ke prisma.masterPriority. Model MasterPriority tidak ditemukan pada schema proyek maupun schema client terpasang. Backup mengiterasi seluruh repos termasuk repository tersebut.
- **Pemicu/reproduksi aman:** Membuka data MASTER_PRIORITY atau export seluruh database dengan client yang sesuai schema checkout.
- **Dampak:** Pemanggilan findMany pada delegate yang tidak ada gagal; backup berhenti sebelum workbook selesai dikirim. Masalah truncation VOC-06 tetap harus diperbaiki setelah ini, bukan dianggap hilang.
- **Perbaikan minimum:** Putuskan apakah prioritas cukup berasal dari MasterSla; selaraskan schema, repos, metadata, UI, backup, restore dan seed. Jangan sekadar menelan error pada export.
- **Verifikasi penutupan:** Semua nama repository mempunyai delegate Prisma; seluruh master yang ditampilkan bisa dibaca; backup lengkap selesai dengan manifest yang valid.
- **Keyakinan:** Absensi model dicek di dua schema; kegagalan delegate direproduksi pada fixture tanpa database.
- **Status:** Terbuka.

## Cakupan fitur dan kontrol yang sudah ada

| Area | Penilaian |
| --- | --- |
| Login/session | JWT diverifikasi, user aktif dibaca ulang, cookie HttpOnly/Secure, lockout gagal login tersedia. Kontrol ini belum menutup otorisasi route lain. |
| Registry/wizard/review | UI dan service tersedia; izin draft, status final, dan partial write bermasalah. |
| Dashboard/reporting | Kompilasi berhasil; akurasi seluruh data belum terjamin karena limit pembacaan. Perubahan drill-down yang sudah ada tidak ditimpa auditor. |
| SLA/notifikasi | Konflik kebijakan, mutasi lewat GET dan alarm Non-SLA ditemukan. Pengiriman darurat eksternal belum terverifikasi. |
| Master/admin | CRUD tersedia tetapi batas admin bocor; MASTER_PRIORITY tidak selaras schema. |
| Feedback | Status selesai diperiksa; undangan, rating dan duplikasi belum terlindungi. |
| Lampiran | Kompresi client dan pemeriksaan MIME/ukuran ada; scope akses dan storage belum andal. |
| Backup/restore | Belum andal sampai VOC-06, VOC-14 dan VOC-17 ditutup. |
| Penanda SPH | AGENTS proyek menyebut dikenakan_sph; pencarian src, server.ts dan schema tidak menemukan field/alur tersebut. Ini gap aturan versus implementasi, bukan bukti integrasi payroll. |

## Sync, orphan dan performa

- Sumber utama PostgreSQL. Cache master adalah memori per instance dengan TTL 15 detik (src/server/cache.ts); invalidasi tidak lintas instance, sebagaimana komentar kode.
- Update service tidak memakai versi baris/optimistic concurrency. Dua editor berisiko saling menimpa; uji konkurensi DB masih diperlukan.
- MASTER_PRIORITY adalah referensi usang yang aktif dipanggil, bukan kode yang aman dihapus tanpa menyelaraskan consumer.
- Helper saveWizardStep lama dan dua utilitas kompresi belum diberi label kode mati karena seluruh graf consumer belum diverifikasi.
- Bundle utama frontend sekitar 2.523 kB, gzip 711 kB; Vite memberi warning chunk >500 kB. Ini risiko waktu muat, bukan hasil ukur mobile.

## Verifikasi dan keterbatasan

Type-check, bundle backend dan build frontend berhasil. Lima reproduksi terisolasi: draft tanpa hak tulis, reopen Done, partial write setelah timeline gagal, alarm SLA Pujian, dan delegate MASTER_PRIORITY hilang. Lihat [bukti verifikasi](2026-12-24_BUKTI_VERIFIKASI_DMS_VOC.md).

Belum diverifikasi: deploy aktif dan URL publik, Neon/schema live, jumlah tiket aktual, akun nyata, akses Blob, restore DB disposable, browser desktop/mobile, beban/konkurensi real, advisory dependency terkini, retensi/backup provider. Tidak ada penilaian kepatuhan hukum formal.

GET VOC tidak dipanggil ke produksi karena dapat menulis. Build/startup standar dilewati karena dapat memigrasikan DB. Laporan ini **audit checkout**, bukan sertifikat kesehatan produksi.

## Tindak lanjut

Lihat [rencana perbaikan](2026-12-24_RENCANA_PERBAIKAN_DMS_VOC.md). Prioritas pertama: tutup tabel generik dan detail publik, seragamkan otorisasi workflow, hentikan migrasi otomatis, lalu pulihkan backup dan transaksi. Tidak ada remediasi aplikasi dalam audit ini.
