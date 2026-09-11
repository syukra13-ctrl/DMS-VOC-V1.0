# 📊 Matriks Health Status & Algoritma Skor (%) Tiket VOC
**Sistem Voice of Customer (VOC) — PT Duta Mitra Solusindo (DMS)**
*Sumber Rujukan Logika: [`src/server/services/VocService.ts`](file:///d:/Syukra/Antigravity/remix-dms_voc-final%20(14)/src/server/services/VocService.ts#L239-L285) & [`src/components/VOCWizard.tsx`](file:///d:/Syukra/Antigravity/remix-dms_voc-final%20(14)/src/components/VOCWizard.tsx#L612-L622)*

---

## 🎯 1. Konsep Dasar & Base Score

Setiap tiket VOC yang masuk ke sistem secara default diberikan skor kesehatan awal sempurna:
$$\text{Base Health Score} = \mathbf{100\%}$$

Skor akhir dihitung secara dinamis pada backend setiap kali tiket di-fetch atau dimutasi, dengan rumus:
$$\text{Health Score} = \max\Big(0, \, \min\big(100, \, 100 - \sum \text{Penalti} + \sum \text{Bonus}\big)\Big)$$

---

## 📉 2. Matriks Kondisi Penalti (Kapan Saja Skor Berkurang)

Skor akan dipotong otomatis berdasarkan keterlambatan SLA, penundaan alur kerja, penolakan hasil kerja, dan ketidakpuasan pelanggan:

| No | Parameter / Kondisi | Kriteria / Trigger Sistem | Poin Penalti (%) | Dampak Kumulatif |
| :---: | :--- | :--- | :---: | :--- |
| **1** | **Response SLA Terlanggar** | `responseStatus === 'OVER_SLA'`<br>*(Waktu respon awal melebihi batas jam SLA master)* | **-20%** | Skor maksimal menjadi 80% |
| **2** | **Resolution SLA Terlanggar** | `resolutionStatus === 'OVER_SLA'`<br>*(Waktu penyelesaian akhir tiket melebihi batas jam SLA master)* | **-30%** | Skor maksimal menjadi 70% |
| **3** | **Tiket Mangkrak di Awal (Open Idle)** | `status === 'Open'` DAN `elapsedTime > 12 Jam`<br>*(Tiket sudah diterima >12 jam tetapi belum di-dispatch/ditindaklanjuti)* | **-10%** | Mengurangi skor kesigapan tim operasional |
| **4** | **Investigasi / Aksi Berlarut-larut** | `status IN ('UNDER INVESTIGATION', 'ACTION IN PROGRESS')` DAN `elapsedTime > 48 Jam`<br>*(Proses investigasi lapangan memakan waktu lebih dari 2 hari)* | **-15%** | Penalti kelambatan eksekusi teknis |
| **5** | **Tiket Dikembalikan / Revisi (Returned)** | `status === 'RETURNED'`<br>*(Hasil investigasi atau tindakan korektif ditolak oleh Reviewer/Section Head)* | **-15%** | Mengindikasikan kualitas tindakan kurang memadai |
| **6** | **Rating Pelanggan Sangat Buruk (CSAT)** | `rating === 1` ATAU `rating === 2`<br>*(Pelanggan memberikan Bintang 1 atau 2 pada survey kepuasan)* | **-20%** | Penalti berat atas kegagalan *service recovery* |
| **7** | **Rating Pelanggan Kurang / Netral** | `rating === 3`<br>*(Pelanggan memberikan Bintang 3 pada survey kepuasan)* | **-10%** | Penalti moderat atas pelayanan standar/biasa saja |

---

## 📈 3. Matriks Kondisi Bonus (Kapan Saja Skor Bertambah)

Skor dapat memperoleh apresiasi/bonus poin dari hasil evaluasi akhir pelanggan yang puas:

| No | Parameter / Kondisi | Kriteria / Trigger Sistem | Poin Bonus (%) | Catatan Sistem |
| :---: | :--- | :--- | :---: | :--- |
| **1** | **Rating Pelanggan Baik** | `rating === 4`<br>*(Pelanggan memberikan Bintang 4 / Puas)* | **+5%** | Menambah performa tiket (maksimal capped di 100%) |
| **2** | **Rating Pelanggan Sangat Baik** | `rating === 5`<br>*(Pelanggan memberikan Bintang 5 / Sangat Puas)* | **+10%** | Menambah performa tiket (maksimal capped di 100%) |

> [!NOTE]
> Nilai akhir skor selalu dikunci secara aman dalam rentang rentang **0% (minimum)** hingga **100% (maksimum)** melalui fungsi clamping `Math.max(0, Math.min(100, healthScore))`.

---

## ⚡ 4. Matriks Real-time Preview pada Form Client (Wizard)

Saat form VOC Wizard sedang diedit di sisi browser (sebelum tersimpan permanen ke backend), frontend menghitung estimasi skor kesehatan secara langsung melalui fungsi [`computeClientHealthScore`](file:///d:/Syukra/Antigravity/remix-dms_voc-final%20(14)/src/components/VOCWizard.tsx#L612-L622):

| Kondisi Form Wizard | Trigger Input | Nilai Skor |
| :--- | :--- | :---: |
| **Default Awal** | Form baru dibuka / baru dibuat | **100%** |
| **Prioritas Tinggi (High Risk)** | Field `Priority` dipilih **HIGH** | **-10%** |
| **Status Revisi** | Field `Status` bernilai **RETURNED** | **-15%** |
| **Progres Terhambat** | Field `Progress Status` dipilih **Delayed** / **Tertunda** | **-10%** |
| **Rating CSAT Buruk** | Field `Rating` $\le$ **2 Bintang** | **-20%** |
| **Rating CSAT Sempurna** | Field `Rating` = **5 Bintang** | **+10%** |

---

## 🏷️ 5. Matriks Klasifikasi Status Kesehatan & Indikator Warna

Skor persentase akhir dipetakan ke dalam 5 tingkatan (*health level*) dengan kode warna visual di seluruh Dashboard, Detail View, dan Heatmap:

| Rentang Skor (%) | Kategori Status (*Level*) | Indikator Visual | Kode Warna UI | Makna Operasional |
| :---: | :---: | :---: | :---: | :--- |
| **90% – 100%** | **Excellent** | 🟢 Hijau Solid | `bg-emerald-500` / `text-emerald-700` | Tiket berjalan sempurna, respon kilat, tindakan tepat waktu, dan pelanggan puas (Bintang 4–5). |
| **75% – 89%** | **Good / Good Standing** | 🔵 Biru | `bg-blue-500` / `text-blue-700` | Operasional berjalan baik tanpa pelanggaran SLA, respon dan penanganan stabil. |
| **60% – 74%** | **Warning** | 🟡 Kuning / Amber | `bg-amber-400` / `text-amber-700` | Perlu atensi segera; terjadi keterlambatan respon (>12 jam) atau review rating netral (Bintang 3). |
| **40% – 59%** | **Critical** | 🟠 Oranye | `bg-orange-500` / `text-orange-700` | Kritis; terjadi pelanggaran Response SLA (-20%) atau tiket pernah direvisi/dikembalikan (-15%). |
| **0% – 39%** | **Failed** | 🔴 Merah Berkedip | `bg-rose-600` / `text-rose-600 animate-pulse` | Gagal total; terjadi pelanggaran ganda Response & Resolution SLA ditambah kepuasan pelanggan rendah (Bintang 1–2). |

---

## 💡 6. Simulasi Perhitungan Skenario Kasus Nyata

### Skenario A: Tiket Ideal & Pelanggan Sangat Puas
1. Tiket baru dibuat $\rightarrow$ Base: `100%`
2. Direspon dalam 1 jam (Under SLA) $\rightarrow$ `0%`
3. Selesai dalam 18 jam (Under SLA) $\rightarrow$ `0%`
4. Disetujui langsung oleh Reviewer tanpa revisi $\rightarrow$ `0%`
5. Pelanggan memberi Bintang 5 $\rightarrow$ Bonus `+10%`
* **Hasil Akhir**: $\min(100, 100 + 10) =$ **`100%`** $\rightarrow$ **Status: Excellent** 🟢

### Skenario B: Tiket Terlambat Respon Awal, namun Penyelesaian Cepat
1. Tiket baru dibuat $\rightarrow$ Base: `100%`
2. Tiket mangkrak 14 jam sebelum direspon $\rightarrow$ Penalti Open Idle `-10%`
3. Terlambat Response SLA (> 2 jam untuk High) $\rightarrow$ Penalti Response Over SLA `-20%`
4. Penyelesaian fisik cepat & tepat waktu $\rightarrow$ `0%`
5. Rating pelanggan Bintang 4 $\rightarrow$ Bonus `+5%`
* **Hasil Akhir**: $100 - 10 - 20 + 5 =$ **`75%`** $\rightarrow$ **Status: Good** 🔵

### Skenario C: Tiket Dikembalikan (Returned) & Resolusi Terlambat
1. Tiket baru dibuat $\rightarrow$ Base: `100%`
2. Respon tepat waktu $\rightarrow$ `0%`
3. Corrective action ditolak Section Head (status RETURNED) $\rightarrow$ Penalti `-15%`
4. Perbaikan memakan waktu lama sehingga Resolution Over SLA $\rightarrow$ Penalti `-30%`
5. Pelanggan kecewa memberi Bintang 2 $\rightarrow$ Penalti `-20%`
* **Hasil Akhir**: $100 - 15 - 30 - 20 =$ **`35%`** $\rightarrow$ **Status: Failed** 🔴
