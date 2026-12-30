# Bukti penggunaan operasional DMS VOC

Tanggal pemeriksaan: 24 Desember 2026. Sumber: database yang ditunjuk DATABASE_URL pada .env proyek **05. DMS VOC Final**. Koneksi berhasil; identitas database terhadap konfigurasi deployment internet belum dicocokkan secara independen. Tidak mengakses proyek 04.

## Kesimpulan

**Ada bukti kuat penggunaan alur kerja operasional, bukan sekadar login. Penggunaan belum merata, dan efektivitas penanganan keluhan di lapangan belum dapat ditentukan dari log saja.**

Pada periode 1 November?23 Desember, tercatat 228 tindakan terpilih dari 12 akun: 9 Operation Lead, 2 Koordinator Area, dan 1 Function Head. Tindakan mencakup investigasi, pengajuan review, upload dokumen, persetujuan dan pengembalian untuk perbaikan. Tidak ada akun Administrator dalam kelompok tindakan tersebut berdasarkan role akun saat pemeriksaan.

Aktivitas 24 Desember sengaja dikeluarkan dari analisis tindakan utama agar pekerjaan hari audit/perbaikan tidak memperbesar kesimpulan. Notifikasi dan eskalasi otomatis tidak dihitung. Riwayat dicocokkan ke tiket yang masih ada.

## Ringkasan bulanan

| Periode | Akun dengan tindakan kerja terpilih | Jumlah tindakan | Hari dengan tindakan (UTC) | Tiket berbeda yang disentuh |
| --- | ---: | ---: | ---: | ---: |
| 2026-10 | 12 | 232 | 15 | 24 |
| 2026-11 | 9 | 117 | 9 | 17 |
| 2026-12 (sampai 23 Des) | 9 | 111 | 9 | 16 |

Jumlah akun/tiket antarbulan tidak boleh dijumlahkan sebagai jumlah unik keseluruhan. Tindakan berulang pada tiket yang sama dihitung sebagai beberapa tindakan, bukan beberapa kasus. Periode Desember belum sebulan penuh; penurunan dari Oktober bukan bukti penurunan kepatuhan tanpa mengetahui jumlah keluhan sebenarnya.

## Sebaran penggunaan 1 November?23 Desember

| Peran sekarang | Akun melakukan tindakan | Tindakan tercatat |
| --- | ---: | ---: |
| Operation Lead | 9 | 195 |
| Koordinator Area | 2 | 17 |
| Function Head | 1 | 16 |

Ada 15 akun Operation Lead berstatus ACTIVE saat snapshot; 9 memiliki tindakan terpilih pada periode tersebut (60%). Enam lainnya tidak memiliki jejak tindakan tersebut, **bukan otomatis tidak bekerja**: mungkin belum mendapat kasus, hanya memantau, atau aktivitasnya tidak termasuk daftar tindakan yang dihitung. Kedua akun Koordinator Area dan satu Function Head aktif memiliki jejak tindakan. Administrator dan jabatan pemantau tidak seharusnya dituntut menginput tiket setiap hari.

Role dicocokkan berdasarkan username ke MasterUser saat ini; bukan rekonstruksi jabatan historis. Akun berbeda tidak menjamin orang berbeda jika akun dipakai bersama.

## Bukti pendukung dan bagian yang lemah

- Snapshot berisi 48 tiket, semuanya mempunyai riwayat; 46 memiliki catatan approval. Saat diperiksa, 45 berstatus Done, dua REVIEW, satu ON PROGRESS. Status Done adalah status sistem, bukan bukti penyelesaian nyata di lapangan.
- Tiket yang masih tersimpan menurut bulan created_at: September 14, Oktober 15, November 10, Desember 9. Ini bukan jumlah semua kejadian CREATE_VOC sepanjang sejarah: data yang dihapus/diimpor dapat membuat angka berbeda.
- November memiliki 45 login sukses dari 16 akun; Desember sampai snapshot 41 login sukses dari 13 akun. Login adalah bukti masuk aplikasi, bukan ukuran pekerjaan; angka Desember ini termasuk 24 Desember, berbeda dengan analisis tindakan utama.
- Riwayat November mencakup 8 Approved & Done dan 7 Returned to On Progress; Desember termasuk hari pemeriksaan mencakup 15 dan 4. Pengembalian untuk perbaikan mendukung adanya proses review, tetapi belum membuktikan mutu review.
- Tidak ada VocFeedback baru dengan submitted_at November atau Desember. Enam catatan terakhir bulanan berada pada Oktober. Fitur feedback pelanggan belum menunjukkan penggunaan baru dalam dua bulan ini; tidak bisa langsung diartikan pelanggan tidak puas. Rating impor pada header berbeda dari pengiriman melalui tabel feedback.
- Dalam kelompok tindakan utama sebelum hari ini, aktivitas terakhir tercatat 15 Desember pukul 15:10 UTC (22:10 WIB). Tidak ada tindakan terpilih 16?23 Desember pada tiket yang masih ada. Ini periode sepi yang layak ditanyakan, bukan bukti aplikasi tidak dipakai sama sekali; login/pemantauan mungkin tetap berlangsung.
- Ada 33 baris riwayat progress dan 4 approval yang tidak mempunyai pasangan tiket saat ini. Penyebab belum ditelusuri (misalnya penghapusan/reset lama); karena itu analisis utama memakai riwayat yang cocok dengan tiket yang masih ada.
- Tidak ditemukan event BULK_IMPORT_VOC pada agregat SystemLog Oktober?Desember yang tersimpan. Ini mendukung bahwa aktivitas terbaru bukan hanya impor massal, tetapi bukan jaminan log historis lengkap.

## Apa yang belum dapat disimpulkan

1. Apakah semua keluhan yang terjadi sudah masuk aplikasi: perlu pembanding register keluhan, WhatsApp, email atau laporan cabang.
2. Apakah isi investigasi substantif atau sekadar formalitas: audit ini tidak membaca isi keluhan, dokumen, nama pelanggan/pengemudi atau menilai mutu jawaban.
3. Apakah petugas asli yang menggunakan akun: log mengidentifikasi akun, bukan membuktikan orang yang berada di depan perangkat.
4. Apakah database ini sama persis dengan deployment yang dipakai pengguna: sumber koneksi berasal dari konfigurasi lokal proyek dan belum dicocokkan dengan environment deployment.
5. Tidak ada page-view/session analytics untuk menilai pengguna yang hanya membaca dashboard. Tidak melakukan tindakan tulis bukan berarti tidak membuka aplikasi.

## Tindak lanjut operasional yang disarankan

- Cocokkan jumlah keluhan masuk per cabang dengan tiket aplikasi; ini mengukur kelengkapan pemakaian, bukan sekadar jumlah login.
- Tanyakan enam Operation Lead tanpa tindakan apakah belum menerima kasus atau masih memakai jalur lain. Hindari penilaian individu tanpa pembanding beban kerja.
- Periksa sampel kasus selesai bersama pemilik proses untuk memastikan bukti, tindak lanjut, dan hasil sesuai kondisi nyata.
- Tinjau mengapa feedback pelanggan tidak bertambah sejak Oktober dan siapa yang bertanggung jawab mengirim tautan penilaian.

## Metode dan bukti

- [Agregat database](2026-12-24_USAGE_AGGREGATES.json), snapshot 2026-12-24T12:08:23.728Z.
- [Skrip pemeriksaan](check-usage-readonly.cjs): memuat hanya DATABASE_URL dari .env proyek tanpa mencetak nilainya; membuat PrismaClient langsung tanpa mengimpor server, seed atau service aplikasi.
- Semua query dijalankan dalam transaksi PostgreSQL `SET TRANSACTION READ ONLY`, dengan statement timeout; hanya SELECT agregat dan pengaturan transaksi lokal. Tidak mengubah data bisnis, tidak menjalankan job SLA atau login endpoint.
- File hasil hanya menyimpan agregat; tidak berisi username, nama individu, alamat IP, password, URL koneksi atau isi keluhan/lampiran.
- Hari dan bulan dikelompokkan dari timestamp UTC tersimpan. Batas tindakan utama adalah `< 2026-12-24` UTC; bukan perhitungan hari kerja atau SLA.
- Gangguan awal koneksi sandbox/alias SQL diperbaiki. Query akhir dan penulisan JSON berhasil; error serialisasi BigInt pada pencetakan ringkasan setelah penulisan file diperbaiki lokal, tanpa perlu mengulang query database. JSON diverifikasi dapat dibaca.
