# Cek ulang dan ringkasan perbaikan DMS VOC ? 24 Desember 2026

**Commit diperiksa:** `05f3656`, setelah `7eb356c`, `c777f38`, `41dc3e1`, dan `55f1975`. Lingkup hanya proyek 05. DMS VOC Final. Tidak ada perubahan source aplikasi, akses database/Blob, start server, commit, push atau deploy oleh auditor.

## Kesimpulan untuk pengguna operasional

Aplikasi sudah mengalami perbaikan penting hari ini, tetapi **belum dapat dinyatakan seluruhnya aman dan bebas bug**. Kompilasi berhasil dan sejumlah alur normal maupun penolakan akses terbukti bekerja dalam simulasi lokal. Masih ada celah izin impor pengguna, perubahan lampiran tiket selesai, dan jalur persetujuan yang melewati tahap penutupan. Keadaan aplikasi yang sedang digunakan di internet belum diverifikasi.

## Apa yang diperbaiki hari ini dan dampaknya

| Bagian | Sebelumnya | Sesudah perubahan hari ini / dampak |
| --- | --- | --- |
| Klik angka dashboard | Klik tiket terlambat dapat menampilkan semua tiket; nama status yang berbeda tidak selalu masuk kelompok yang sama. | Filter OVER_SLA dan pengelompokan status diselaraskan. Daftar hasil klik lebih sesuai maksud angka; belum menjamin total lengkap saat data besar. Bukti diff `55f1975`. |
| Hak akses data dan akun | Login saja dapat membuka jalur perubahan data yang terlalu luas; informasi akun sensitif berisiko ikut dikirim. | Kebijakan baca/tulis tabel, penyaringan respons dan pembatasan perubahan akun ditambahkan. Promosi langsung dan impor role Administrator oleh nonadmin ditolak pada fixture. Masih ada celah izin impor di C3-01. |
| Detail keluhan | Jalur detail internal dapat diakses tanpa login. | Detail internal memerlukan login dan pemeriksaan cakupan; pelanggan memakai ringkasan khusus. Ringkasan publik belum menggunakan token undangan, sehingga belum boleh dianggap hanya dapat dibuka pelanggan terkait. |
| Penyimpanan draf | Pengguna yang hanya boleh melihat dapat menyimpan draf melalui jalur tertentu. | Simulasi pengguna read-only ditolak saat menulis draf; hak melihat tidak otomatis berarti hak mengubah. |
| Investigasi keluhan | Tiket baru/draf kosong bisa melewati investigasi lalu diajukan atau disetujui. | Tiket OPEN dan draf tanpa enam isian investigasi wajib ditolak. Alur investigasi lengkap ? COMPLETE ? REVIEW tetap berhasil. Tahap penutupan belum wajib pada seluruh jalur persetujuan, lihat C3-03. |
| Tiket selesai | Perbedaan penulisan Done/DONE dapat membuat penguncian tidak konsisten. | Penguncian perubahan langkah utama dinormalisasi; fixture Step 1/2 menolak tiket selesai. Lampiran belum mengikuti penguncian ini, lihat C3-02. |
| Simpan data dan riwayat | Kegagalan di tengah proses berisiko meninggalkan status berubah tetapi riwayat gagal tersimpan. | Langkah wizard/persetujuan/feedback memakai transaksi. Simulasi kegagalan riwayat membatalkan perubahan header. Belum uji kegagalan PostgreSQL nyata atau jaminan seluruh operasi aplikasi. |
| Nomor tiket | Pencarian nomor dari sebagian data dapat memilih nomor yang sudah digunakan. | Pencarian nomor tahunan dan penanganan benturan diperbaiki. Risiko berkurang; belum uji banyak pengguna membuat tiket bersamaan di database nyata. |
| Cadangan data | Ekspor dapat berhenti pada 100 baris; beberapa pemetaan tabel dan pemulihan kolom kosong bermasalah. | Ekspor bertahap dan pemetaan diperbaiki; 501 baris berhasil diekspor pada fixture. File Excel dengan teks kosong berhasil dibaca dan dipulihkan pada simulasi. Pemulihan produksi/batas unggah hosting belum diuji. |
| Pembaruan aplikasi | Build/start/login memiliki jalur perubahan struktur atau pengisian database otomatis yang berisiko. | Jalur otomatis berisiko tersebut dihapus dari proses rutin. Pembaruan kode tidak lagi sekaligus menjalankan langkah itu melalui jalur yang diaudit. |
| Lampiran | Akses, unggah, dan penghapusan berkas kurang dibatasi; penyimpanan sementara server berisiko tidak awet. | Pemeriksaan akses, batas unggah, private upload, serta urutan penyimpanan/pembersihan diperbaiki. Reader ditolak mendapat token upload. Kesesuaian penyimpanan produksi dan akses file lama belum diuji. |
| Penilaian pelanggan | Nilai di luar rentang, kiriman berulang, dan data rating impor tidak konsisten dengan tampilan. | Nilai 1?5 dibatasi, kiriman pertama normal berhasil dan kiriman ulang ditolak. UI kini menganggap rating impor sebagai nilai final sehingga tidak menawarkan form baru. Ini keputusan mempertahankan rating lama, bukan membuka pengiriman pertama untuk rating impor. |
| Edit nama pengguna | Setelah pengamanan awal, pengelola akun bisa ditolak saat hanya mengganti nama karena form ikut mengirim hak akses lama. | Hak akses yang tidak berubah diterima; simulasi edit nama berhasil. Perubahan izin tetap dibatasi pada jalur edit biasa. |
| Alarm keterlambatan | Membaca data dapat memicu penulisan notifikasi; tiket nonkeluhan atau tiket REVIEW tertentu bisa memicu alarm tidak tepat. | Pembacaan dipisahkan dari pekerjaan alarm; fixture nonkeluhan/REVIEW tidak menghasilkan alarm keliru. Jadwal otomatis kini sekali sehari (`0 1 * * *`); ini belum cukup untuk kebutuhan peringatan kritis 4 jam. |
| Keandalan teknis | Pengulangan otomatis perintah tulis berisiko menggandakan aksi; pemeriksaan kesehatan dan pemetaan master lama kurang tepat. | Retry dibatasi untuk pembacaan, pemeriksaan database nyata ditambahkan, pesan koneksi dikurangi, pemetaan MASTER_PRIORITY yang tidak ada di schema dihapus. Timeout tetap bukan pembatalan pekerjaan asli. |

Baris yang menyebut fixture telah dieksekusi pada cek ini. Penjelasan perubahan lain merujuk diff/source dan bukti audit sebelumnya; bukan klaim semua menu sudah diuji melalui browser.

## Temuan yang masih terbukti pada commit terbaru

### C3-01 ? P1: impor akun masih dapat memberi izin sensitif tanpa kewenangan RBAC

- Bukti: `server.ts:2936` memakai array permissions dari input impor langsung. Guard baru memblokir nama role Administrator, tetapi tidak membatasi izin akun biasa.
- Fixture: pengelola dengan izin `manage_operators` saja membuat akun ber-role Operation Lead dengan `manage_rbac` dan `restore_backup`. Akun tercipta; pemeriksaan permission restore_backup menerima akun tersebut.
- Dampak: nama jabatan tampak biasa, tetapi kunci aksesnya dapat mencakup pengaturan hak akses/pemulihan data. Pembatasan berdasarkan nama role saja belum cukup.
- Batas bukti: callback asli dan helper permission dieksekusi dengan data sintetis; tidak login sebagai akun nyata, tidak memulihkan database, bukan bukti penyalahgunaan pernah terjadi.
- Minimum perbaikan: gunakan aturan pemberian role/permissions yang sama untuk create, edit, dan bulk-import. Tanpa manage_rbac, larang pemberian izin di luar kebijakan delegasi server; jangan percaya array input.
- Kriteria verifikasi: manager tetap bisa membuat operator biasa; pemberian manage_rbac/restore_backup terlarang ditolak; admin yang berwenang tetap dapat mengatur hak akses.

### C3-02 ? P1: lampiran tiket DONE masih dapat diganti

- Bukti: callback `POST /api/voc/:vocNumber/attachment`, `server.ts:2191`, belum memiliki guard status final yang seragam dengan wizard.
- Fixture: tiket berstatus DONE, pemilik Operation Lead, penyimpanan URL sintetis `/uploads/synthetic.pdf` mendapat respons 200 dan attachment_url berubah.
- Dampak: bukti pada kasus yang sudah disetujui dapat berubah sesudah penutupan, walaupun kolom tiket utama terkunci.
- Minimum perbaikan: terapkan aturan status final pada semua jalur direct upload, token upload, save URL, dan delete; bila revisi bukti dibutuhkan, sediakan prosedur khusus dengan otorisasi dan jejak perubahan.
- Kriteria verifikasi: lampiran DONE ditolak di semua jalur; lampiran tiket aktif tetap dapat ditambah/dihapus sesuai izin. Fixture ini membuktikan perubahan referensi berkas, tidak mengunggah atau menghapus berkas nyata.

### C3-03 ? P2: persetujuan masih dapat melewati tahap penutupan

- Bukti: `src/server/services/PrismaService.ts:407?427` menolak status awal dan memeriksa enam kolom, tetapi tidak mewajibkan status REVIEW atau catatan penutupan.
- Fixture: simpan draf investigasi dengan enam kolom terisi ? ON PROGRESS, tanpa closing_notes ? Function Head Approve ? Done.
- Dampak: draft yang belum diajukan melalui tahap penutupan bisa diselesaikan reviewer. Perbaikan investigasi kosong berhasil, tetapi urutan proses belum sepenuhnya terjaga.
- Minimum perbaikan: tetapkan matriks transisi server. Bila persetujuan harus menunggu pengajuan, wajibkan REVIEW dan syarat penutupan. Jika Mark as Done memang pengecualian bisnis, pisahkan otorisasi dan audit trail-nya secara eksplisit.
- Kriteria verifikasi: approval draf populated ditolak untuk alur normal; pengajuan lengkap melalui REVIEW bisa disetujui; pengecualian yang disahkan diuji tersendiri.

## Status lima temuan pemeriksaan sebelumnya

| Temuan sebelumnya | Hasil sekarang |
| --- | --- |
| C2-01 impor Administrator | Nama role Administrator berhasil diblokir, tetapi pemberian izin sensitif masih lolos (C3-01). Belum tutup seluruh masalah otorisasi. |
| C2-02 draf investigasi kosong | Kedua reproduksi lama sekarang ditolak. Jalur draf populated melewati penutupan masih ada (C3-03). |
| C2-03 lampiran DONE | Masih dapat direproduksi (C3-02). |
| C2-04 edit nama gagal | Fixture edit nama dengan permissions tetap berhasil. |
| C2-05 rating impor | UI kini mengunci rating yang sudah ada di header (`CustomerFeedback.tsx:37`). Server mempertahankan penolakan kiriman ulang. Konsisten dengan kebijakan rating impor final; tampilan browser belum diuji. |

## Pekerjaan lama yang belum dinyatakan selesai

- **Kelengkapan angka/list saat data besar:** `PrismaRepository.ts:227` default 100; `VocService.ts:612` statistik memanggil findAll tanpa pagination; App masih memakai satu halaman. Perbaikan filter dashboard tidak sama dengan perbaikan kelengkapan data.
- **SLA:** kebijakan proyek empat tingkat termasuk 4 jam belum selaras dengan implementasi lama. Cron sekali sehari hanya berarti ada jadwal, bukan pemantauan darurat tepat waktu. Keberhasilan invocation dan CRON_SECRET produksi belum dibuktikan.
- **Feedback publik:** belum ada token undangan per tiket. Pengurangan data publik tidak membuktikan identitas pengisi rating.
- **Operasional produksi:** kecocokan private Blob, lampiran lama, payload backup besar, revokasi sesi/CSRF, konkurensi database, dan penanda SPH tetap mengikuti batas/rencana audit sebelumnya. Tidak ada verifikasi deployment pada pemeriksaan ini.

## Bukti pengujian dan batas kesimpulan

- `node node_modules/typescript/bin/tsc --noEmit`: exit 0.
- Vite build ke TEMP: exit 0, 2.531 modules, 13,08 detik. Warning chunk besar tetap ada; chunk utama 2.523,08 kB (gzip 710,66 kB).
- Esbuild backend ke TEMP: exit 0, 262,2 kB; bundle tidak dijalankan.
- [Fixture](recheck-05f3656.cjs) dan [hasil JSON](2026-12-24_RECHECK_05f3656_RESULTS.json): **24 assertion sesuai ekspektasi**. Rinciannya 20 pemeriksaan perbaikan/alur normal, satu kebijakan rating impor, dan **tiga reproduksi masalah**. PASS pada kasus bernama bug/gap berarti masalah berhasil dibuktikan, bukan aplikasi lolos keamanan.
- Source service/callback asli ditranspile dan dieksekusi; Prisma/repository/SDK memakai stub memori, workbook menggunakan ExcelJS asli. Tidak memulai server, membaca .env, menghubungkan DB/Blob, atau mengubah produksi.
- Belum HTTP end-to-end, browser, pengujian dua koneksi database, restore PostgreSQL nyata atau pencocokan deployment. Hasil build tidak membuktikan semua fitur operasional berjalan.

Prioritas berikutnya: tutup C3-01 dan C3-02; putuskan aturan C3-03; kemudian selesaikan kelengkapan angka dashboard dan SLA. Uji staging terisolasi diperlukan sebelum menyebut versi produksi sudah beres.
