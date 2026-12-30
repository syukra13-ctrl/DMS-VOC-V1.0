# Kajian penyederhanaan tampilan dan alur DMS VOC

Tanggal: 24 Desember 2026. Snapshot source: `c311834`. Lingkup: hanya 05. DMS VOC Final. Kajian source frontend, kontrak status backend, serta agregat penggunaan yang telah dibaca pada sesi sebelumnya. Tidak mengubah aplikasi/database. Bukan recheck keamanan commit terbaru dan bukan pengujian visual browser/perangkat nyata.

## Kesimpulan untuk Uda

Penyederhanaan yang paling bernilai adalah membuat pengguna langsung tahu **tiket mana yang harus dikerjakan, apa yang kurang, dan tombol apa yang harus ditekan berikutnya**. Mengurangi grafik atau mengganti warna saja tidak menyelesaikan masalah ini.

Dasar aplikasi sudah baik: form tiga tahap, langkah awal berdasarkan status, pencarian customer/pengemudi, filter lanjutan dalam popover, pembatasan menu berdasarkan hak akses, preview dokumen saat review, serta timeline yang dapat dilipat. Pertahankan dasar ini; perbaiki bertahap tanpa membangun ulang seluruh aplikasi.

Agregat sebelumnya menunjukkan 9 Operation Lead, 2 Koordinator Area, dan 1 Function Head melakukan tindakan November?23 Desember. Ini mendukung prioritas tiga peran tersebut, bukan membuktikan pengguna bingung. Tidak ada wawancara/usability test atau pengukuran waktu pengerjaan pada kajian ini.

## Usulan berurutan

### 1. Halaman awal mengikuti tugas pengguna ? prioritas tinggi

**Bukti:** `src/App.tsx:697` menyediakan navigasi dashboard/registry/reports/master-data/admin; `Dashboard.tsx:645` berjudul Executive Dashboard dan memuat sejumlah grafik. Wizard sudah bisa memilih langkah awal sesuai status (`VOCWizard.tsx:230`), sehingga tidak perlu membuat mekanisme baru dari nol.

**Usulan:** OL masuk ke ?Tugas Saya?, reviewer ke ?Perlu Persetujuan?, pimpinan tetap ke ringkasan. Ini dapat menjadi mode dari halaman yang ada; jangan menambah menu yang berulang. Dashboard analitis tetap tersedia.

Urutan daftar: perlu revisi, terlambat, mendekati tenggat, lalu pekerjaan lain. Pisahkan jenis urgensi dengan teks; jangan hanya warna. Tampilkan satu tombol kontekstual: ?Lengkapi draf?, ?Lanjutkan investigasi?, ?Ajukan pemeriksaan?, atau ?Periksa pengajuan?. Gunakan aturan status dan izin server yang sama, bukan tebakan frontend.

**Manfaat:** pengguna tidak harus menerjemahkan angka dashboard menjadi daftar kerja sendiri. **Uji penerimaan:** OL dapat membuka tiket tugasnya dalam satu klik dari halaman awal; reviewer hanya melihat aksi sesuai kewenangan; tugas tidak hilang akibat filter tanggal laporan yang diwariskan.

### 2. Satu bahasa operasional dan satu arti status ? prioritas tinggi

**Bukti:** `src/locales/id.ts` masih berisi VOC Registry, Reports, System Security, Save, Submit; `VOCWizard.tsx:720` memakai Manage Ticket/Create New VOC Ticket; tombol Save Draft/Submit VOC/Cancel & Go Back bercampur bahasa. COMPLETE, REVIEW, DONE muncul sebagai tahapan berbeda di kode.

| Saat ini | Usulan tampilan |
| --- | --- |
| VOC Registry | Daftar VOC |
| Register New VOC / Submit VOC | Catat VOC / Simpan & mulai penanganan |
| Save Draft | Simpan draf |
| COMPLETE | Penanganan selesai ? belum diajukan |
| REVIEW | Menunggu persetujuan |
| DONE | Selesai disetujui |
| Return / Reject bila perilakunya sama | Kembalikan untuk perbaikan |
| Corrective Action (CAP) | Tindakan untuk mengatasi masalah |
| Preventive Action (PAP) | Pencegahan agar tidak terulang |
| Solution | Hasil tindakan yang sudah dilakukan |
| More Filters | Filter lainnya |

Label baru tidak otomatis mengganti enum database. Tinjau makna Solution dengan pemilik proses sebelum mengganti label; jangan mengubah arti data historis. SMART dipertahankan jika memang kategori perusahaan, dengan penjelasan singkat/contoh yang disetujui, bukan asumsi arti SMART.

**Uji penerimaan:** pengguna dapat menjelaskan perbedaan selesai investigasi, menunggu persetujuan, dan selesai final tanpa dibantu.

### 3. Pastikan alasan revisi langsung terlihat ? prioritas tinggi, ada ketidaksesuaian kode

**Bukti:** `VOCWizard.tsx:746` menampilkan banner hanya bila status === RETURNED. `PrismaService.ts:472` menyimpan Return/Reject sebagai On Progress; alasan juga ditaruh pada closing_notes (`:501`). Akibatnya jalur tersebut tidak memenuhi kondisi banner RETURNED. Ini bukti kontrak kode, belum reproduksi browser.

**Usulan:** tampilkan blok ?Perlu diperbaiki? berdasarkan keputusan reviewer terakhir yang masih berlaku. Isi: alasan, siapa yang mengembalikan, kapan, dan tautan ke bagian terkait. Pisahkan komentar reviewer dari catatan penutupan pengguna agar tidak saling menimpa. Jangan menganggap semua On Progress sebagai revisi dan jangan menampilkan return lama sesudah pengajuan ulang/approval baru.

**Uji penerimaan:** kembalikan tiket ? OL melihat alasan segera saat membuka tiket ? revisi dan ajukan ulang ? status/banner mengikuti keputusan terbaru.

### 4. Kesalahan formulir harus menunjuk kolom yang perlu diperbaiki ? prioritas tinggi

**Bukti:** `VOCWizard.tsx:363?386` menyusun daftar kolom kosong, tetapi Step 1 hanya menampilkan toast umum ?Semua field bertanda * wajib diisi?. Step 2 sudah lebih baik karena menyebut nama kolom.

**Usulan:** pesan tepat di bawah kolom + ringkasan ?3 bagian belum lengkap? di dekat tombol. Fokus/scroll ke kolom pertama yang salah. Pertahankan input ketika server gagal dan bedakan data belum lengkap dari gangguan koneksi. Wajib/opsional harus konsisten antara tanda bintang, validator frontend, dan server.

**Uji penerimaan:** kosongkan pelanggan dan PIC; pengguna melihat dua kesalahan spesifik tanpa mencari seluruh form. Pembaca layar dapat menghubungkan pesan dengan input.

### 5. Form lebih pendek dengan isian bertahap ? prioritas menengah

**Bukti:** Step 1 memiliki cabang, tanggal, sumber, OL, customer/PIC customer, driver, jenis, prioritas, jabatan PIC, PIC, kategori, uraian, dan lampiran (`VOCWizard.tsx:834?1276`). Step 2 mempunyai banyak isian yang maknanya berdekatan (`:1716?1854`). Form nonkeluhan sudah dibedakan (`:1354`), jangan menghilangkan perbedaan itu.

**Usulan:** pertama pilih jenis VOC; tampilkan kelompok ?Kejadian?, ?Penanggung jawab?, dan ?Bukti?. Tanggal/cabang/PIC dapat diisi awal dari konteks yang sah dan tetap mudah dikoreksi. Pencarian pengemudi/pelanggan yang sudah ada dipertahankan. Jangan otomatis menebak pelanggan dari driver tanpa relasi yang valid.

Untuk investigasi, pertahankan pemisahan: apa penyebabnya, apa tindakan koreksinya, bagaimana mencegah ulang, apa hasilnya. Bantu dengan contoh satu kalimat. Ringkasan masalah awal tampil read-only agar tidak perlu diketik ulang. Jangan menghapus CAP/PAP atau membuat auto-copy jawaban yang memberi kesan lengkap palsu.

Pencatatan cepat boleh memakai draf yang sudah tersedia. Pengurangan syarat submit harus disepakati pemilik proses dan diterapkan juga pada server; bukan hanya menyembunyikan kolom wajib.

### 6. Ganti Health Score dengan informasi yang dapat ditindaklanjuti ? prioritas tinggi

**Bukti:** `VOCWizard.tsx:680?690` menghitung skor mulai 100 lalu mengurangi karena prioritas/returned/delayed dan menambah/mengurangi berdasarkan rating. Skor tidak mengukur kelengkapan kolom atau waktu tersisa. Panel :2312 memberi label EXCELLENT HEALTH/MODERATE ALERT/CRITICAL ACTIONS NEEDED.

**Usulan:** panel ?Langkah berikutnya?: status saat ini, penanggung jawab, tenggat resmi, persyaratan yang kurang, dan aksi berikutnya. Misalnya ?Belum bisa diajukan: hasil tindakan belum diisi?. Jangan mengganti skor dengan persentase kelengkapan yang juga tidak jelas.

SLA panel saat ini hard-coded (`:674?678`); ambil aturan resmi yang sama dengan server. Jangan menjanjikan countdown akurat sebelum kebijakan SLA dan kalender kerjanya selaras.

**Manfaat:** pengguna tahu tindakan yang perlu dilakukan; skor tinggi tidak lagi memberi rasa aman yang tidak berhubungan dengan kesiapan tiket.

### 7. Ringkas daftar tiket, terutama pada HP ? prioritas menengah

**Bukti:** `VOCRegistry.tsx:1607?1630` memiliki 11 kolom dengan lebar minimum dan horizontal scrolling. Aksi berupa beberapa ikon (`:1788?1826`); banyak teks 10?12 px. Ini menunjukkan kepadatan berdasarkan kode, bukan hasil inspeksi visual perangkat.

**Usulan desktop:** tiket + ringkasan, pelanggan/pengemudi, status/langkah berikutnya, tenggat, PIC, aksi. Cabang/jenis/prioritas dapat ditata sebagai informasi sekunder dan kolom opsional. Nomor tetap dapat dicari/disalin.

**Usulan HP:** satu kartu per tiket, dua baris ringkasan, status, tenggat, satu tombol teks ?Lanjutkan?. Aksi jarang (ekspor/cetak/hapus) masuk menu lainnya; tindakan destruktif tetap jelas dan terkonfirmasi. Target ukuran sentuh sekitar 44 px, isi utama 14?16 px sebagai rancangan awal yang perlu diuji, bukan klaim kepatuhan aksesibilitas.

### 8. Tombol simpan tetap mudah ditemukan dan draf tidak mudah hilang ? prioritas tinggi

**Bukti:** tombol disebar di akhir tiap bagian (`VOCWizard.tsx:1335`, `:1778`, `:2113`, `:2289`); tombol kembali :738 langsung menavigasi. Tidak ditemukan beforeunload/dirty guard/autosave dalam komponen wizard yang diperiksa; ini belum pengujian refresh browser.

**Usulan awal:** action bar di bawah viewport: ?Simpan draf? sekunder dan satu aksi utama sesuai tahap; tampilkan ?Tersimpan pukul ?? hanya setelah server sukses. Peringatkan saat keluar dengan perubahan belum tersimpan. Jangan menjadikan autosave syarat tahap pertama karena menambah penanganan konflik.

Bila autosave ditambahkan kemudian: hanya draf, debounced, tidak mengubah status bisnis, menangani konflik versi dan gagal koneksi. Jangan menyimpan isi keluhan sensitif secara otomatis ke localStorage perangkat bersama.

### 9. Satu pengalaman review yang konsisten ? prioritas menengah

**Bukti:** modal verifikasi dengan tab bukti/absen/notulensi ada di `VOCRegistry.tsx:1929` dan `VOCDetailView.tsx:1554`. Preview dokumen yang ada merupakan hal baik.

**Usulan:** gunakan komponen review bersama dari kedua pintu masuk. Susunan: ringkasan keluhan ? penyebab/tindakan/hasil ? bukti ? keputusan. Tombol ?Setujui penyelesaian? dan ?Kembalikan untuk perbaikan?, alasan wajib untuk pengembalian. Penilaian reviewer diberi label berbeda dari kepuasan pelanggan. Di HP hindari beberapa area scroll bersarang.

Checklist dokumen harus mengikuti kebutuhan jenis kasus, bukan menjadikan semua kasus wajib coaching. Jangan memberi bulk approve sebagai jalan pintas utama karena memudahkan bukti tidak dibaca.

### 10. Filter, notifikasi dan feedback harus membawa pengguna ke tindakan ? prioritas menengah

**Filter:** popover tambahan sudah ada (`GlobalFilterBar.tsx:125?200`); pertahankan. Tambahkan chip filter aktif yang dapat dihapus dan preset ?Tugas saya / Perlu revisi / Menunggu persetujuan?. Pisahkan filter tugas dari filter laporan. Kondisi kosong registry saat ini menyarankan membuat tiket (`VOCRegistry.tsx:1640`); jika kosong akibat filter, utamakan ?Hapus filter?, jika tugas habis tampilkan ?Tidak ada tugas tertunda?.

**Notifikasi:** `NotificationCenter.tsx:46` mengambil data saat mount. Usulan refresh saat panel dibuka, pengelompokan per tiket, dan tombol menuju tindakan; tampilkan waktu pembaruan. Label ?dibaca? bukan ?masalah sudah selesai?. Hindari tambahan notifikasi yang hanya mengulang alarm tanpa tindakan jelas.

**Feedback:** detail sudah menyediakan ?Salin? tautan (`VOCDetailView.tsx:1471?1484`). Tidak ada feedback baru November?Desember pada agregat sebelumnya, tetapi belum diketahui sebabnya. Buat status ?Belum ada penilaian? dan penanggung jawab tindak lanjut. Tombol ?Salin pesan permintaan penilaian? dapat mengurangi langkah. Salin bukan bukti terkirim; jangan tandai terkirim tanpa bukti/tindakan eksplisit. Akses tautan harus diamankan terlebih dahulu; tidak ada pengiriman pesan otomatis dalam kajian ini.

## Sketsa arah halaman OL (usulan, bukan tampilan saat ini)

```text
Tugas Saya                                      [+ Catat VOC]
[Perlu revisi] [Terlambat] [Dalam proses] [Semua]
Cari nomor / pelanggan / pengemudi ?

VOC contoh ? Pelanggan contoh
Ringkasan keluhan ?
Perlu revisi ? Reviewer meminta penjelasan hasil tindakan
Tenggat: tanggal dan jam sesuai aturan resmi
[Lengkapi revisi]                                 [Lihat detail]
```

Untuk reviewer, ganti antrean dengan ?Menunggu persetujuan? dan aksi ?Periksa pengajuan?. Untuk pimpinan, pertahankan grafik dan laporan. Jangan memaksa semua peran memakai halaman yang sama.

## Paket implementasi yang realistis

| Paket | Isi | Risiko/dependensi |
| --- | --- | --- |
| A ? Kejelasan | Bahasa, arti status, pesan kolom salah, banner revisi, aksi teks, empty state | Banner revisi perlu data keputusan terbaru; tidak cukup mengganti warna |
| B ? Kecepatan | Tugas Saya, preset per peran, tombol utama tetap terlihat, kembali dengan posisi/filter daftar terjaga, kartu HP | Guard izin dan pagination/agregasi harus benar agar tugas tidak hilang |
| C ? Kedalaman | Pengelompokan form, review bersama, panel langkah berikutnya, proses feedback | Makna kolom dan SLA disepakati; tautan pelanggan diamankan |

Saya menyarankan mulai Paket A dan prototipe Tugas Saya. Tidak menyarankan rewrite, penambahan chatbot, gamifikasi, atau lebih banyak grafik untuk menyelesaikan kebutuhan ini. Tidak ada estimasi penghematan waktu yang dapat dibuktikan sebelum uji pengguna.

## Cara membuktikan pengguna lebih cepat dan tidak bingung

Gunakan staging dengan data sintetis dan peserta OL, reviewer, serta pimpinan. Rekam metrik agregat saja; jangan merekam isi keluhan/PII atau menilai kinerja individu dari kecepatan tes.

1. Cari kasus yang perlu revisi, jelaskan alasannya, dan lanjutkan pengerjaan.
2. Catat keluhan baru, simpan draf, keluar, lalu lanjutkan tanpa kehilangan isi.
3. Lengkapi investigasi, tangani kolom kosong dan gagal jaringan, lalu ajukan review.
4. Reviewer baca bukti, kembalikan dengan alasan, kemudian setujui pengajuan yang diperbaiki.
5. Jalankan alur utama di HP tanpa harus mencari tombol melalui geser horizontal.

Bandingkan waktu median penyelesaian, keberhasilan tanpa bantuan, salah klik/bolak-balik, dan kehilangan input sebelum?sesudah. Sasaran awal: pengguna selalu bisa menyebut langkah berikutnya, kesalahan mengarah ke kolom spesifik, dan tidak ada data hilang. Tetapkan target pengurangan waktu setelah baseline diukur.

## Batas pemeriksaan

Tidak membuka sesi produksi, tidak menguji browser/keyboard/screen reader/ukuran layar nyata, tidak membaca isi keluhan atau lampiran pelanggan, dan tidak menguji ulang perbaikan keamanan c311834. Temuan source adalah fakta struktur/kontrak; dampak kebingungan dan manfaat desain adalah hipotesis yang perlu diuji pengguna. Angka penggunaan berasal dari [pemeriksaan sebelumnya](2026-12-24_BUKTI_PENGGUNAAN_DMS_VOC.md), dengan batas identitas deployment yang sama.
