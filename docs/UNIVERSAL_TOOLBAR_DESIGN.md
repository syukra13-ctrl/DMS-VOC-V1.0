# Standar Desain Universal Toolbar & Action Bar (DMS Care Portal)

Dokumen ini mendefinisikan standar arsitektur UI/UX universal untuk **Toolbar Operasional 2-Baris (Two-Tier Operational Toolbar)** pada aplikasi Care Portal PT Duta Mitra Solusindo. Standar ini diterapkan secara seragam pada seluruh modul utama: **VOC Registry**, **Master Data Center**, **Sistem Keamanan & Operator**, dan **Laporan Eksekutif**.

---

## 1. Filosofi & Tujuan Desain

1. **Memaksimalkan Ruang Vertikal (*Vertical Real Estate*):**
   - Mengeliminasi header judul halaman (H1/H2) berulang di area konten karena konteks halaman sudah selalu tampil di Topbar navigasi (`Care Portal / [NAMA MODUL]`).
   - Tabel data naik ~100px–130px sehingga pengguna laptop dapat melihat lebih banyak baris data tanpa *scrolling* berlebih.
2. **Prinsip 80/20 (Quick Filters vs. Advanced Filters):**
   - Tampilkan 2–3 filter utama di baris pertama; filter tambahan (Rentang Tanggal, Driver, Cabang, Pelanggan, Prioritas, SMART Value, PIC) ditempatkan di popover **`More Filters`** dengan indikator jumlah filter aktif.
3. **Konsistensi Hierarki Visual:**
   - **Baris 1 Kiri:** Seleksi & filter data (dropdown, tab, atau selector master).
   - **Baris 1 Kanan:** Tombol `Reset`, *Segmented Utility Buttons* (`Export | Import | Reload`), dan tombol primer hijau solid (`bg-emerald-600`).
   - **Baris 2:** Pencarian cepat (*Full-Width Instant Search*) dengan tombol `Clear`.

---

## 2. Wireframe Standar

```text
+--------------------------------------------------------------------------------------------------+
| [ KONTROL FILTER / TAB / SELEKTOR ]                [Reset]  [ Segmented Actions ]  [+ Primary]   |
+--------------------------------------------------------------------------------------------------+
| [ Cari berdasarkan kata kunci, ID, nama, nomor tiket, atau parameter...                [Clear] ] |
+--------------------------------------------------------------------------------------------------+
```

---

## 3. Penerapan per Modul

- **VOC Registry (`src/components/VOCRegistry.tsx`):**
  - Kiri: Dropdown Status, Jenis VOC, dan popover `More Filters`.
  - Kanan: `Reset`, Segmented `[Export | Import | Reload]`, dan `+ Register New VOC`.
  - Baris 2: Pencarian No. VOC, Driver, Customer, dan ringkasan masalah.
- **Master Data Center (`src/components/MasterDataCenter.tsx`):**
  - Kiri: Selector Master + badge jumlah data.
  - Kanan: Segmented `[Import | Export]` dan `+ Tambah Baru`.
  - Baris 2: Pencarian dinamis sesuai tabel master aktif.
- **Sistem Keamanan (`src/components/AdminPanel.tsx`):**
  - Kiri: Tab Switcher (`Operator System`, `Audit Log Sistem`, `Riwayat Log Masuk`, `Backup DB`).
  - Kanan (Tab Operator): Segmented `[Template | Import | Export]` dan `+ Tambah Operator`.
  - Baris 2: Pencarian operator atau catatan log.
- **Laporan Eksekutif (`src/components/Reporting.tsx`):**
  - Kiri: Tab laporan (`Rekap Bulanan`, `Kinerja Cabang`, `Pilar SMART`, `Audit SLA`, `Customer & CSAT`) + toggle sinkronisasi filter.
  - Kanan: Segmented `[Cetak / PDF | Ekspor Excel]`.

---

## 4. Token Styling Tailwind CSS

| Elemen | Kelas Standar |
| :--- | :--- |
| **Kontainer Luar** | `flex flex-col gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs font-sans text-xs` |
| **Input Search** | `w-full pl-9 pr-8 py-1.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20` |
| **Segmented Group** | `inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden divide-x divide-slate-200` |
| **Primary CTA** | `px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-all` |
| **Reset Button** | `px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-800 rounded-lg text-xs font-semibold border border-slate-200/60` |
