# Panduan Client-Side Pre-Upload Image Compression

**Sistem Voice of Customer (VOC) — PT Duta Mitra Solusindo (DMS)**  
*Implementasi Aktual:* [`src/utils/imageCompressor.ts`](../src/utils/imageCompressor.ts) & [`src/components/VOCWizard.tsx`](../src/components/VOCWizard.tsx)

---

## 1. Tujuan & Manfaat

Saat pengguna di lapangan mengunggah foto bukti keluhan, absensi bimbingan, atau notulensi dari kamera smartphone, ukuran foto mentah umumnya berkisar 4–10 MB. Kompresi *client-side* memproses gambar langsung di browser sebelum dikirim ke server sehingga:

| Parameter | Tanpa Kompresi | Dengan Client-Side Compression |
| :--- | :--- | :--- |
| **Ukuran Berkas Foto** | 4.000 KB – 8.000 KB | **~120 KB – 250 KB** |
| **Kecepatan Unggah (4G Lemah)** | 15 – 35 detik | **< 2 detik** |
| **Konsumsi Storage Cloud** | Boros | **Hemat hingga >90% kuota** |
| **Beban Memori Server** | Tinggi | **Minimal (proses di perangkat klien)** |

---

## 2. Mekanisme Kerja (`src/utils/imageCompressor.ts`)

1. **Resolution Downsampling:** Menyesuaikan dimensi proporsional berdasarkan profil kompresi tanpa merusak aspek rasio.
2. **Re-encoding WebP / JPEG:** Mengonversi kanvas ke format `image/webp` (fallback otomatis ke `image/jpeg` bila browser tidak mendukung WebP).
3. **EXIF Metadata Stripping:** Gambar ulang via HTML5 Canvas otomatis menghapus metadata EXIF kamera yang tidak diperlukan.
4. **Zero External Dependency:** Menggunakan API native browser (`FileReader`, `Image`, `HTMLCanvasElement`).

---

## 3. Profil Kompresi Tersedia

```ts
export const COMPRESSION_PROFILES = {
  EVIDENCE: { maxWidth: 1280, maxHeight: 1280, quality: 0.75 },
  AVATAR: { maxWidth: 400, maxHeight: 400, quality: 0.80 },
  HI_RES_DOC: { maxWidth: 1920, maxHeight: 1920, quality: 0.85 },
} as const;
```

- File non-gambar (seperti **PDF**) dilewatkan langsung tanpa proses kanvas dan tetap divalidasi ukuran maksimalnya.

---

## 4. Validasi Keamanan Sisi Server (`server.ts`)

Meskipun kompresi dilakukan di sisi klien, backend tetap memberlakukan proteksi ketat pada jalur unggah (`/api/voc/:vocNumber/attachment/direct-upload` dan `/api/voc/:vocNumber/attachment/upload-url`):
- **Whitelist MIME & Ekstensi:** Hanya `application/pdf`, `image/jpeg`, `image/png`, dan `image/webp`.
- **Batas Ukuran:** Maksimal **5 MB** per unggahan (ditegakkan oleh Multer dan Vercel Blob client token).
- **Kunci Status Final:** Unggah/ubah/hapus lampiran ditolak apabila tiket berstatus `DONE` / `CLOSED` / `APPROVED`.
- **Akses Privat:** Lampiran yang disimpan di Vercel Blob menggunakan mode `private` dan hanya dapat diakses melalui `GET /api/attachments/proxy` oleh pengguna terautentikasi yang memiliki cakupan akses ke tiket terkait.
