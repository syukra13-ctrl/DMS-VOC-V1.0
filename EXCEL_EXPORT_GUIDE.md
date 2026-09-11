# Blueprint & Panduan Implementasi Ekspor Excel Akuntansi & SAP TXT

Dokumen ini adalah panduan teknis dan cetak biru (*boilerplate blueprint*) untuk membangun sistem ekspor laporan Excel (`.xlsx`) berstandar akuntansi profesional dan generator SAP TXT murni baris data berbasis *client-side* (browser) tanpa ketergantungan *backend*.

---

## 1. Dependensi Utama

Untuk menghasilkan file Excel dengan pewarnaan, font, border, dan formula di browser:

```bash
npm install xlsx-js-style
```

> **Mengapa `xlsx-js-style`?**  
> SheetJS (`xlsx`) versi gratis komunitas tidak mendukung penulisan *style* (warna latar, border, font). `xlsx-js-style` adalah drop-in replacement yang mempertahankan seluruh API SheetJS sekaligus menghasilkan tabel style XML resmi yang terbaca sempurna di Microsoft Excel, WPS Office, LibreOffice, maupun Google Sheets.

---

## 2. Design Tokens & Palet Warna Akuntansi

Simpan palet warna korporat dalam konstanta agar mudah dikelola dan konsisten di seluruh sheet:

```javascript
export const EXCEL_PALETTE = {
  // Header Fills (Format Hex RRGGBB tanpa tanda #)
  headerDarkNavy: '0F172A', // Slate 900 (Judul Utama & Grand Total)
  headerSlate:    '1E293B', // Slate 800 (Header Detail)
  headerSkyBlue:  '0284C7', // Sky 600 (Header Finansial / SAP)
  headerDeepBlue: '0369A1', // Sky 700 (Header Identitas)
  headerEmerald:  '047857', // Emerald 700 (Header Total Biaya)

  // Status Validasi & Notifikasi
  validBg:     'D1FAE5', // Hijau Lembut (Lolos Validasi)
  validText:   '065F46', // Teks Hijau Tua
  warningBg:   'FEF3C7', // Kuning/Amber Lembut (Peringatan)
  warningText: '92400E', // Teks Amber Tua
  rejectBg:    'FFE4E6', // Merah Muda Lembut (Ditolak)
  rejectText:  '9F1239', // Teks Merah Marun

  // Highlighting Sel Khusus
  totalFeeBg:    'ECFDF5', // Mint Lembut untuk Total Uang
  totalFeeText:  '065F46', // Teks Hijau Zamrud
  docNumberBg:   'F0F9FF', // Biru Lembut untuk Nomor Dokumen
  docNumberText: '0284C7', // Teks Biru SAP
  cancelDocText: 'E11D48', // Teks Merah Batal
  jvInputBg:     'FEF9C3', // Kuning Terang (Indikator Sel Input Admin)
  jvInputText:   '854D0E', // Teks Cokelat Tua
  jvBorder:      'F59E0B', // Border Oranye Penanda Input

  // Grid & Striping
  zebraRow:   'F8FAFC', // Abu-abu Sangat Muda untuk Baris Ganjil
  subtotalBg: 'E2E8F0', // Abu-abu Slate untuk Subtotal
  borderGrid: 'CBD5E1', // Border Tipis Kisi Tabel
  borderDark: '0F172A'  // Border Garis Ganda Akuntansi
};
```

---

## 3. Reusable Style Objects

Bentuk objek style yang sering dipakai untuk mempermudah penataan sel:

```javascript
export const EXCEL_STYLES = {
  // 1. Garis Kisi Tipis
  borderThin: {
    top:    { style: 'thin', color: { rgb: EXCEL_PALETTE.borderGrid } },
    bottom: { style: 'thin', color: { rgb: EXCEL_PALETTE.borderGrid } },
    left:   { style: 'thin', color: { rgb: EXCEL_PALETTE.borderGrid } },
    right:  { style: 'thin', color: { rgb: EXCEL_PALETTE.borderGrid } }
  },

  // 2. Garis Ganda Akuntansi (Double Bottom Underline untuk Grand Total)
  borderDoubleBottom: {
    top:    { style: 'thin', color: { rgb: EXCEL_PALETTE.borderGrid } },
    bottom: { style: 'double', color: { rgb: EXCEL_PALETTE.borderDark } },
    left:   { style: 'thin', color: { rgb: EXCEL_PALETTE.borderGrid } },
    right:  { style: 'thin', color: { rgb: EXCEL_PALETTE.borderGrid } }
  },

  // 3. Header Standar Gelap
  headerCell: {
    fill: { fgColor: { rgb: EXCEL_PALETTE.headerDarkNavy } },
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
  },

  // 4. Format Angka Rupiah Rata Kanan
  currencyCell: {
    font: { name: 'Calibri', sz: 10 },
    alignment: { horizontal: 'right', vertical: 'center' },
    numFmt: '#,##0'
  },

  // 5. Format Angka Tengah (NIK, Tanggal, Kode)
  centerCell: {
    font: { name: 'Calibri', sz: 10 },
    alignment: { horizontal: 'center', vertical: 'center' }
  }
};
```

---

## 4. Trik Wajib: Mencegah Notasi Ilmiah (`1.23E+15`)

Nomor NIK (16 digit), No Rekening, dan No Dokumen SAP akan otomatis diubah Excel menjadi notasi ilmiah (`3.20123E+15`) jika tipenya numerik. Gunakan trik tipe `'s'` (String Murni):

```javascript
function enforceStringColumns(worksheet, rowCount, columnIndices) {
  for (let R = 1; R <= rowCount; R++) {
    columnIndices.forEach(colIdx => {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: colIdx });
      if (worksheet[cellRef] && worksheet[cellRef].v !== undefined) {
        worksheet[cellRef].t = 's'; // Tipe String
        worksheet[cellRef].v = String(worksheet[cellRef].v);
      }
    });
  }
}
```

---

## 5. Menuliskan Rumus Dinamis (`=XLOOKUP`) Lintas Sheet

Saat menuliskan formula Excel modern seperti `XLOOKUP`, tambahkan prefiks `_xlfn.` agar kompatibel dengan Excel versi lama maupun baru tanpa menimbulkan error *#NAME?*:

```javascript
// Contoh: Mengambil Dokumen dari Sheet 'Group by...' berdasarkan NIK di Kolom U
const rowNum = idx + 2; // Row Excel (1-indexed, row 1 adalah header)
const formula = `_xlfn.XLOOKUP(U${rowNum},'Group by...'!$H$2:$H$1000,'Group by...'!$S$2:$S$1000,"")`;

const cellObject = {
  f: formula,
  v: '' // Nilai fallback sebelum dihitung Excel
};
```

---

## 6. Template Boilerplate Pembuatan Sheet Lengkap

```javascript
import XLSX from 'xlsx-js-style';

export function createStyledSheet(headers, rows) {
  const data = [headers];

  rows.forEach(r => {
    data.push([
      r.id,
      r.nama,
      r.nik,
      r.nominal,
      r.status
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(data);

  // 1. Warna Tab Sheet
  ws['!sheetPr'] = { tabColor: { rgb: '0284C7' } };

  // 2. Tinggi Baris
  ws['!rows'] = [{ hpt: 28 }]; // Header lebih tinggi
  rows.forEach(() => ws['!rows'].push({ hpt: 20 }));

  // 3. Lebar Kolom
  ws['!cols'] = [
    { wch: 8 },  // id
    { wch: 24 }, // nama
    { wch: 20 }, // nik
    { wch: 16 }, // nominal
    { wch: 14 }  // status
  ];

  // 4. Styling Header
  for (let c = 0; c < headers.length; c++) {
    const cRef = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[cRef]) {
      ws[cRef].s = {
        fill: { fgColor: { rgb: '0F172A' } },
        font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: EXCEL_STYLES.borderThin
      };
    }
  }

  // 5. Styling Data Rows & Zebra Striping
  rows.forEach((r, idx) => {
    const R = idx + 1;
    const isEven = idx % 2 === 0;
    const isReject = r.status === 'REJECT';

    for (let c = 0; c < headers.length; c++) {
      const cRef = XLSX.utils.encode_cell({ r: R, c });
      if (!ws[cRef]) continue;

      let cellStyle = {
        fill: { fgColor: { rgb: isReject ? 'FFE4E6' : (isEven ? 'FFFFFF' : 'F8FAFC') } },
        font: { name: 'Calibri', sz: 10, color: { rgb: isReject ? '9F1239' : '0F172A' } },
        border: EXCEL_STYLES.borderThin,
        alignment: { vertical: 'center' }
      };

      if (c === 3) {
        // Nominal Finansial -> Rata Kanan + NumFmt
        cellStyle.alignment.horizontal = 'right';
        cellStyle.numFmt = '#,##0';
        cellStyle.font.bold = true;
      } else if (c === 2 || c === 0) {
        // ID & NIK -> Rata Tengah
        cellStyle.alignment.horizontal = 'center';
        if (c === 2) ws[cRef].t = 's'; // Force string NIK
      } else if (c === 4) {
        // Status Badge
        cellStyle.alignment.horizontal = 'center';
        cellStyle.font.bold = true;
      } else {
        cellStyle.alignment.horizontal = 'left';
      }

      ws[cRef].s = cellStyle;
    }
  });

  return ws;
}
```

---

## 7. Generator File SAP TXT Murni Baris Data (Tanpa Header)

Untuk file yang diunggah langsung ke SAP (BDC/LSMW/SHDB):
1. **Dilarang memuat baris header** (baris 1 langsung berisi data transaksi pertama).
2. Pemisah kolom menggunakan titik-koma (`;`).
3. Akhiran baris menggunakan standar Windows CRLF (`\r\n`).

```javascript
export function generateSAPTxt(dataRows) {
  const lines = [];

  dataRows.forEach(r => {
    const cols = [
      r.vendorNo,
      r.postingDate,
      r.nik,
      r.postingDate,
      'KR',
      r.amount,
      'IDR',
      'M0',
      r.itemText,
      r.glAccount,
      r.amount,
      r.driverName,
      r.costCenter,
      r.businessArea
    ];
    lines.push(cols.join(';'));
  });

  return lines.join('\r\n');
}
```

### Download Berurutan Tanpa ZIP di Browser:
```javascript
export async function downloadFilesSequential(fileList) {
  for (const file of fileList) {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Delay 250ms agar browser tidak memblokir multiple download otomatis
    await new Promise(res => setTimeout(res, 250));
  }
}
```

---

## 8. Ringkasan Checklist untuk Proyek Lain

- [ ] Gunakan `xlsx-js-style` alih-alih `xlsx`.
- [ ] Atur tinggi header minimal `28pt` - `30pt` dan data rows `20pt`.
- [ ] Atur lebar kolom eksplisit dengan `ws['!cols'] = [{ wch: 15 }, ...]`.
- [ ] Set tipe string murni (`t = 's'`) untuk kolom angka panjang agar tidak berubah jadi scientific notation.
- [ ] Gunakan `numFmt: '#,##0'` untuk kolom uang/rupiah dan ratakan kanan.
- [ ] Beri warna tab yang kontras antar sheet via `ws['!sheetPr'] = { tabColor: { rgb: '...' } }`.
- [ ] Gunakan garis ganda akuntansi (`double bottom underline`) untuk baris Grand Total.
- [ ] Berikan warna khusus (seperti kuning muda `#FEF9C3` berborder oranye) pada sel yang dimaksudkan untuk diisi manual oleh user/admin lain.
- [ ] Untuk ekspor TXT SAP, hilangkan header kolom agar tidak ditolak oleh batch LSMW.
