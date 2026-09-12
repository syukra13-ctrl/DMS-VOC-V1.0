# Standar Desain Universal Toolbar & Action Bar (DMS Care Portal)

Dokumen ini mendefinisikan standar arsitektur UI/UX universal untuk **Toolbar Operasional 2-Baris (Two-Tier Operational Toolbar)** pada aplikasi Care Portal PT Duta Mitra Solusindo. Standar ini diterapkan secara seragam pada seluruh modul utama: **VOC Registry**, **Master Data Center**, dan **Sistem Keamanan & Operator**.

---

## 1. Filosofi & Tujuan Desain

1. **Memaksimalkan Ruang Vertikal (*Vertical Real Estate*):**
   * Mengeliminasi header judul halaman (H1/H2) yang berlebihan karena konteks halaman sudah selalu ada di Topbar navigasi (`Care Portal / [NAMA MODUL]`).
   * Menghilangkan breadcrumb duplikat dan teks deskripsi panjang.
   * Tabel data langsung naik **~100px – 130px ke atas**, memungkinkan pengguna laptop melihat 3–4 baris data tambahan tanpa perlu *scrolling*.

2. **Prinsip 80/20 (Quick Filters vs. Advanced Filters):**
   * Hanya tampilkan **2–3 filter yang paling sering digunakan** di baris utama.
   * Filter sekunder lainnya (Rentang Tanggal, Driver, Cabang, Pelanggan, SMART Value, PIC) dirapikan ke dalam popover **`More Filters`** yang dilengkapi indikator jumlah filter aktif (`badge counter`).

3. **Konsistensi Hierarki Visual (Kiri vs. Kanan):**
   * **Sisi Kiri:** Selalu didedikasikan untuk **Seleksi & Filter Data** (Dropdown status, tab menu, atau selektor master).
   * **Sisi Kanan:** Selalu didedikasikan untuk **Aksi & Utilitas** (Tombol *Reset*, *Segmented Utility Buttons* [Export/Import], dan tombol primer hijau solid).
   * **Baris Bawah:** Selalu didedikasikan untuk **Pencarian Cepat (*Full-Width Instant Search*)** yang lega.

---

## 2. Blueprint Anatomi & Tata Letak (Wireframe)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [ KONTROL FILTER / TAB / SELEKTOR ]                [↻ Reset]  [ Segmented Actions ]  [+ Primary] │ <- Baris 1: Seleksi Kiri sejajar Aksi Kanan
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [🔍 Cari berdasarkan kata kunci, ID, nama, nomor tiket, atau parameter...              [Clear] ] │ <- Baris 2: Search Bar Full-Width Lega
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Rincian Elemen Baris 1 (Header Kontrol & Aksi)
| Zona | Posisi | Komponen | Contoh Implementasi |
| :--- | :--- | :--- | :--- |
| **Filter / Selektor** | Kiri | Quick Select Dropdowns / Navigation Tabs | Dropdown Status & Jenis VOC, Selector Master, atau Tab Switcher |
| **Advanced Popover** | Kiri | Tombol *More Filters* + Popover Grid | Membuka modal popover filter tanggal, cabang, driver, dll. |
| **Reset** | Kanan | Secondary Outline Button | `[↻ Reset]` untuk mengembalikan filter ke default |
| **Utility Group** | Kanan | Segmented Button Group (Borders & Dividers) | `[ Export \| Import \| Reload ]` |
| **Primary CTA** | Kanan | Solid Button (Emerald-600) | `[+ Register New VOC]`, `[+ Tambah Baru]`, `[+ Tambah Operator]` |

### Rincian Elemen Baris 2 (Instant Search Bar)
* **Width:** `w-full` (100% lebar kontainer)
* **Icon:** Kaca pembesar (`Search`) di sisi kiri dengan warna netral (`text-slate-400`)
* **Clear Action:** Tombol teks `Clear` di sisi kanan yang otomatis muncul saat input memiliki teks.
* **Tinggi:** `py-1.5` dengan padding horizontal `pl-9 pr-8` (standar tinggi ~34px)

---

## 3. Penerapan Spesifik di Tiap Modul

### A. Modul VOC Registry (`VOCRegistry.tsx`)
* **Baris 1 Kiri:** `[Semua Status ▾]` + `[Semua Jenis ▾]` + `[🎛️ More Filters (n) ▾]`
* **Baris 1 Kanan:** `[↻ Reset]` + Segmented `[ Export | Import | Reload ]` + Primary `[+ Register New VOC]`
* **Baris 2:** Search input untuk No. VOC, Driver, Customer, dan Ringkasan Masalah.
* **Isi More Filters:** Cabang, Pelanggan, Prioritas, Driver, PIC, Nilai SMART, dan Rentang Tanggal.

### B. Modul Master Data Center (`MasterDataCenter.tsx`)
* **Baris 1 Kiri:** Label `Pilih Master:` + Dropdown Selector Master + Badge Pill `[12 Data]`
* **Baris 1 Kanan:** Segmented `[ Import | Export ]` + Primary `[+ Tambah Baru]`
* **Baris 2:** Search input dinamis: `Cari dalam [Nama Master]...`

### C. Modul Sistem Keamanan (`AdminPanel.tsx`)
* **Baris 1 Kiri:** Tab Switcher `[ Operator System (6) | Audit Log Sistem | Riwayat Log Masuk | Backup DB ]`
* **Baris 1 Kanan:** (Saat Tab Operator aktif): Segmented `[ Template | Import | Export ]` + Primary `[+ Tambah Operator]`
* **Baris 2:** Search input: `Cari berdasarkan nama, username, NIK, atau catatan log...` (otomatis disembunyikan jika membuka tab Database).

### D. Modul Laporan Eksekutif (`Reporting.tsx`)
* **Baris 1 Kiri:** Segmented Report Tab Pills `[ 📈 Rekap Bulanan | 🏢 Kinerja Cabang | ⭐ Pilar SMART | ⏱️ Audit SLA | 👥 Customer & CSAT ]` + Scope Filter Toggle Pill `[ 🎯 Filter: Sinkron Aktif / Semua Data ]`
* **Baris 1 Kanan:** Segmented Utility Buttons `[ 🖨️ Cetak / PDF | 📥 Ekspor Excel ]`
* **Struktur Kanvas Laporan (`#print-report`):**
  1. *Header Dokumen Resmi:* Badge Perusahaan `PT DUTA MITRA SOLUSINDO`, Kode Dokumen, Judul Laporan, dan Timestamp WIB.
  2. *Executive KPI Summary Strip:* 4 kartu ringkasan eksekutif dinamis (Total Kasus, % Tingkat Resolusi, Kasus Aktif, Pelanggaran SLA).
  3. *Tabel Data Terstruktur:* Dilengkapi baris *Total Akumulasi* di bagian bawah (`tfoot`).
  4. *Audit Approval Sign-Off:* Format 3 kolom tanda tangan resmi (Dibuat Oleh, Diverifikasi Oleh, Disetujui Oleh) untuk kebutuhan cetak audit/PDF.

---

## 4. Token Desain & Styling Tailwind CSS

| Elemen | Token Kelas Tailwind | Keterangan |
| :--- | :--- | :--- |
| **Kontainer Luar** | `flex flex-col gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs font-sans text-xs` | Kartu putih bersih dengan radius lengkung modern `rounded-xl` |
| **Row 1 Wrapper** | `flex flex-col sm:flex-row sm:items-center justify-between gap-2.5` | Responsif: kolom di mobile (<640px), baris rata kiri-kanan di desktop |
| **Input Search** | `w-full pl-9 pr-8 py-1.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-normal focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-all text-slate-800 placeholder:text-slate-400 shadow-2xs` | Efek hover halus dan fokus bernuansa hijau emerald |
| **Select Dropdown** | `px-2.5 py-1.5 bg-slate-50/60 hover:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer` | Dropdown ringkas dengan font medium |
| **Segmented Group** | `inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden divide-x divide-slate-200` | Standar button group ala perbankan / enterprise |
| **Segmented Item** | `px-2.5 py-1.5 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold` | Tombol item bersambung |
| **Primary CTA** | `px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs shadow-emerald-600/20 shrink-0` | Tombol primer korporat PT Duta Mitra Solusindo |
| **Reset Button** | `px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-800 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer border border-slate-200/60` | Tombol netral abu-abu slate |
| **Separasi Garis** | `h-4 w-[1px] bg-slate-200 hidden sm:block` | Garis pemisah tipis antara Reset dan Segmented Buttons |

---

## 5. Template Komponen Universal (Reusable Blueprint)

Gunakan struktur template di bawah ini saat menambahkan modul operasional baru ke dalam Care Portal:

```tsx
import React from 'react';
import { Search, RotateCcw } from 'lucide-react';

interface UniversalToolbarProps {
  leftControls: React.ReactNode;
  rightActions?: React.ReactNode;
  searchPlaceholder?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onReset?: () => void;
  showSearch?: boolean;
}

export const UniversalToolbar: React.FC<UniversalToolbarProps> = ({
  leftControls,
  rightActions,
  searchPlaceholder = 'Cari data...',
  searchValue,
  onSearchChange,
  onReset,
  showSearch = true
}) => {
  return (
    <div className="flex flex-col gap-2.5 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs font-sans text-xs">
      {/* Baris 1: Seleksi Kiri & Tombol Aksi Kanan */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {/* Sisi Kiri: Filter Dropdowns / Tab */}
        <div className="flex flex-wrap items-center gap-1.5">
          {leftControls}
        </div>

        {/* Sisi Kanan: Reset & Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-800 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer border border-slate-200/60"
              title="Reset filter"
            >
              <RotateCcw className="w-3 h-3 text-slate-500" />
              <span>Reset</span>
            </button>
          )}

          {rightActions && (
            <>
              {onReset && <div className="h-4 w-[1px] bg-slate-200 hidden sm:block" />}
              {rightActions}
            </>
          )}
        </div>
      </div>

      {/* Baris 2: Search Bar Full-Width */}
      {showSearch && (
        <div className="relative w-full">
          <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-3.5 h-3.5 text-slate-400/80" />
          </div>
          <input
            type="text"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={e => onSearchChange(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-normal focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-all text-slate-800 placeholder:text-slate-400 shadow-2xs"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute inset-y-0 right-2.5 flex items-center text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
};
```

---

## 6. Aturan dan Panduan Penggunaan (*Rules & Guidelines*)

1. **Dilarang Menambahkan H1/H2 Card Terpisah di Atas Toolbar:**
   Area judul di canvas body sudah dihapus secara konsisten. Seluruh indikator halaman berada di Topbar `App.tsx`.
2. **Warna Tombol Aksi Primer Harus Seragam:**
   Semua tombol penambahan data utama (`Register VOC`, `Tambah Baru`, `Tambah Operator`) wajib menggunakan kelas `bg-emerald-600 hover:bg-emerald-700 text-white`. Dilarang mencampur dengan warna biru (`bg-blue-600`) atau warna lain agar identitas portal seragam.
3. **Penyusunan Segmented Buttons:**
   Tombol-tombol utilitas yang berhubungan (Export, Import, Template, Reload) wajib dibungkus dalam kontainer berkelas `divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white`.
4. **Desain Popover Filter:**
   Popover *More Filters* harus memiliki z-index tinggi (`z-40`), border halus `border-slate-200/90`, efek bayangan `shadow-2xl`, serta tombol *Reset Filter Tambahan* dan *Terapkan & Tutup*.
