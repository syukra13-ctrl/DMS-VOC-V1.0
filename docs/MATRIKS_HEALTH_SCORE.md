# Matriks Health Status & Algoritma Skor (%) Tiket VOC

**Sistem Voice of Customer (VOC) — PT Duta Mitra Solusindo (DMS)**  
*Sumber Logika:* [`src/server/services/VocService.ts`](../src/server/services/VocService.ts) & [`src/components/VOCWizard.tsx`](../src/components/VOCWizard.tsx)

---

## 1. Konsep Dasar & Base Score

Setiap tiket VOC memiliki skor kesehatan awal sempurna **100%**. Skor akhir dihitung dinamis oleh backend setiap kali tiket dimuat dengan rumus:

$$\text{Health Score} = \max\Big(0, \, \min\big(100, \, 100 - \sum \text{Penalti} + \sum \text{Bonus}\big)\Big)$$

### Standar Ambang Batas SLA Default (`MasterSla`)
- **Prioritas `LOW`:** Response SLA **24 jam**, Resolution SLA **24 jam**.
- **Prioritas `HIGH`:** Response SLA **24 jam**, Resolution SLA **48 jam**.
- **Non-Komplain (`Pujian` / `Kritik` / `Saran`):** Berstatus `Non-SLA` (`responseStatus = MET`, `resolutionStatus = MET`).

---

## 2. Matriks Penalti

| No | Kondisi | Trigger Sistem | Penalti |
| :---: | :--- | :--- | :---: |
| **1** | **Response SLA Terlanggar** | `responseStatus === 'OVER_SLA'` (waktu respon melebihi `response_hours`) | **-20%** |
| **2** | **Resolution SLA Terlanggar** | `resolutionStatus === 'OVER_SLA'` (waktu penyelesaian melebihi `resolution_hours`) | **-30%** |
| **3** | **Tiket Open Idle** | `status === 'Open'` dan `elapsedTime > 12 jam` | **-10%** |
| **4** | **Investigasi / Aksi Berlarut** | `status IN ('UNDER INVESTIGATION', 'ACTION IN PROGRESS')` dan `elapsedTime > 48 jam` | **-15%** |
| **5** | **Tiket Dikembalikan (Returned)** | `status === 'RETURNED'` | **-15%** |
| **6** | **Rating CSAT Buruk** | `rating <= 2` (Bintang 1 atau 2) | **-20%** |
| **7** | **Rating CSAT Netral** | `rating === 3` (Bintang 3) | **-10%** |

---

## 3. Matriks Bonus

| No | Kondisi | Trigger Sistem | Bonus |
| :---: | :--- | :--- | :---: |
| **1** | **Rating CSAT Baik** | `rating === 4` (Bintang 4) | **+5%** |
| **2** | **Rating CSAT Sangat Baik** | `rating === 5` (Bintang 5) | **+10%** |

Nilai akhir selalu dibatasi pada rentang **0% hingga 100%** (`Math.max(0, Math.min(100, healthScore))`).

---

## 4. Klasifikasi Status Kesehatan & Indikator Warna

| Rentang Skor | Level | Kode Warna UI | Makna Operasional |
| :---: | :--- | :--- | :--- |
| **90% – 100%** | **Excellent** | `green` (`bg-emerald-500`) | Penanganan sesuai SLA dan kepuasan pelanggan tinggi. |
| **75% – 89%** | **Good** | `blue` (`bg-blue-500`) | Operasional stabil tanpa pelanggaran SLA berat. |
| **60% – 74%** | **Warning** | `yellow` (`bg-amber-400`) | Memerlukan perhatian karena keterlambatan awal atau rating netral. |
| **40% – 59%** | **Critical** | `orange` (`bg-orange-500`) | Kritis; terjadi pelanggaran SLA respon/resolusi atau revisi berulang. |
| **0% – 39%** | **Failed** | `red` (`bg-rose-600`) | Pelanggaran ganda SLA disertai rendahnya kepuasan pelanggan. |

---

## 5. Status Peringatan SLA (Real-Time)

Untuk tiket `Komplain` yang belum `DONE`:
- **On Track:** Sisa rasio waktu SLA > 35%.
- **Warning:** Sisa rasio waktu SLA $\le$ 35% dan > 15%.
- **Critical:** Sisa rasio waktu SLA $\le$ 15%.
- **Over SLA:** Melewati batas waktu respon atau resolusi.
- **Completed:** Tiket telah berstatus `DONE`.
