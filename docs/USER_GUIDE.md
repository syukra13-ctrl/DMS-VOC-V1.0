# Panduan Pengguna (User Guide) — DMS VOC Portal

Panduan operasional untuk menggunakan Portal **Voice of Customer (VOC) PT Duta Mitra Solusindo** mulai dari login, pendaftaran keluhan, investigasi lapangan, persetujuan, hingga pemantauan laporan.

---

## 1. Masuk ke Aplikasi (Login)

1. Buka alamat URL portal pada browser.
2. Masukkan **Username** dan **Password** akun operator Anda, lalu klik tombol masuk.
3. Sesi login berlaku selama **8 jam** secara otomatis.
4. **Proteksi Akun:** Jika salah memasukkan password **5 kali berturut-turut**, akun akan terkunci otomatis selama **15 menit** untuk mencegah percobaan akses tidak sah. Hubungi Administrator bila perlu membuka kunci lebih cepat.

---

## 2. Dashboard & SLA Intelligence

- **Dashboard Utama:** Menampilkan ringkasan KPI (Total Tiket, Tiket Aktif, Menunggu Review, Selesai, Over SLA, dan rata-rata CSAT). Kartu KPI dapat diklik untuk langsung menyaring daftar tiket terkait.
- **Global Filter Bar:** Menyaring data secara seragam berdasarkan status, jenis VOC (`Komplain`, `Pujian`, `Kritik`, `Saran`), cabang, pelanggan, prioritas (`LOW`/`HIGH`), pengemudi, pilar SMART, dan rentang tanggal.
- **SLA Intelligence:** Memantau sisa waktu respon dan resolusi tiket aktif, status peringatan (*On Track, Warning, Critical, Over SLA*), daftar tiket tereskalasi, dan skor kesehatan tiket.

---

## 3. Registrasi Tiket Baru (Wizard Step 1)

*Memerlukan izin `create_voc` (`Operation Lead` atau `Administrator`).*

1. Buka menu **VOC Registry**, lalu klik **+ Register New VOC**.
2. Lengkapi data pada **Step 1 (Registrasi)**:
   - Jenis VOC (`Komplain` / `Pujian` / `Kritik` / `Saran`)
   - Cabang, Tanggal Diterima, Sumber Laporan (`WhatsApp`, `Email`, `Phone`, `Direct`, `Solcen`, `Visit Customer`)
   - Nama Pelanggan & PIC Pelanggan
   - Pengemudi (*Driver*) yang terlibat
   - Prioritas (`LOW`: SLA 24j/24j, `HIGH`: SLA 24j/48j)
   - Kategori keluhan & rincian masalah
   - Penugasan `Operation Lead` (otomatis terisi untuk akun Operation Lead)
   - Lampiran bukti keluhan (JPG, PNG, WEBP, atau PDF maks. 5 MB; gambar otomatis dikompresi sebelum diunggah).
3. Pilih **Simpan Draft** bila data belum lengkap, atau **Simpan & Lanjutkan** untuk menerbitkan nomor tiket (`VOC-YYYY-NNNNNN`) berstatus `OPEN`.

---

## 4. Investigasi & Resolusi (Wizard Step 2)

*Memerlukan izin `edit_step2`.*

1. Buka tiket dari **VOC Registry**, lalu masuk ke **Step 2 (Investigasi & Resolusi)**.
2. Tentukan hasil validasi:
   - **`VALID`:** Wajib melengkapi 6 komponen utama: Pernyataan Masalah (*Problem ID*), Nilai Pilar **SMART** (*Sehat, Melayani, Ahli, Rapi, Terpercaya*), Kategori Akar Masalah (*Root Cause*), Tindakan Korektif (*Corrective Action*), Tindakan Preventif (*Preventive Action*), Solusi Pelanggan (*Solution*), serta Catatan Progres.
   - **`INVALID`:** Kasus dapat ditutup langsung sebagai tidak valid beserta keterangan pendukung.
3. Menyimpan Step 2 secara otomatis mencatat `response_date` (mengunci Response SLA) dan memperbarui status tiket ke `ON PROGRESS`.

---

## 5. Penutupan & Pengajuan Review (Wizard Step 3)

*Memerlukan izin `edit_step3`.*

1. Setelah tindakan perbaikan selesai dilakukan, masuk ke **Step 3 (Penutupan & Bimbingan)**.
2. Isi **Catatan Penutupan (`closing_notes`)**, tanggal kesepakatan/eksekusi bimbingan pengemudi, serta unggah dokumen pendukung (Absen & Notulensi) jika diperlukan.
3. Klik ajukan review agar status tiket berpindah ke `REVIEW` dan mencatat `completion_date`.

---

## 6. Peninjauan & Persetujuan (Approval Workflow)

*Memerlukan izin `approve_reject_voc` (`Function Head`, `Koordinator Area`, `Driver Section Head`, `Head Of Business Operation`, `Operation Support`, `System Support`, atau `Administrator`).*

1. Buka tiket berstatus `REVIEW` melalui **VOC Registry** -> **Detail Tiket**.
2. Periksa hasil investigasi, tindakan perbaikan, timeline progres, dan lampiran bukti.
3. Pilih keputusan:
   - **Approve:** Menyetujui penanganan dan mengubah status tiket menjadi `DONE` (tiket dan lampiran otomatis terkunci). Opsional: berikan penilaian internal reviewer (1–5).
   - **Return / Reject:** Mengembalikan tiket ke status `ON PROGRESS` beserta catatan revisi untuk diperbaiki kembali oleh `Operation Lead`.

---

## 7. Portal Feedback Pelanggan (CSAT)

1. Setelah tiket berstatus `DONE`, salin tautan feedback publik dari halaman **Detail Tiket**.
2. Kirimkan tautan tersebut kepada PIC Pelanggan.
3. Pelanggan dapat membuka tautan **tanpa login**, melihat ringkasan penyelesaian kasus, lalu mengisi Nama PIC, Rating (1–5 Bintang), dan komentar.
4. Feedback hanya dapat dikirim **satu kali** per tiket dan langsung masuk ke laporan CSAT.

---

## 8. Laporan & Ekspor

Menu **Laporan & Analisis (`Reporting`)** menyediakan 5 tab rekap: *Rekap Bulanan*, *Kinerja Cabang*, *Pilar SMART*, *Audit SLA*, dan *Customer & CSAT*. Seluruh laporan dapat dicetak/disimpan sebagai **PDF** maupun diekspor ke **Excel (`.xlsx`)**.
