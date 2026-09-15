/**
 * UNIVERSAL CLIENT-SIDE IMAGE COMPRESSOR
 * Engine kompresi gambar berbasis HTML5 Canvas & WebP/JPEG re-encoding.
 * Bekerja 100% di browser pengguna tanpa dependensi library eksternal (Zero-Dependency).
 */

export interface CompressionOptions {
  maxWidth?: number;      // Lebar maksimal piksel (default: 1920px untuk dokumen)
  maxHeight?: number;     // Tinggi maksimal piksel (default: 1920px)
  quality?: number;       // Kualitas kompresi 0.1 - 1.0 (default: 0.85)
  outputFormat?: 'image/webp' | 'image/jpeg';
}

/**
 * Profil Standar Kompresi Operasional
 */
export const COMPRESSION_PROFILES = {
  // Bukti Visit / Dokumen Lapangan Umum (Hemat Kuota)
  EVIDENCE: { maxWidth: 1280, maxHeight: 1280, quality: 0.75, outputFormat: 'image/webp' as const },
  // Foto Profil / Thumbnail Avatar
  AVATAR: { maxWidth: 400, maxHeight: 400, quality: 0.80, outputFormat: 'image/webp' as const },
  // Dokumen Teks Penting / Absensi / Notulensi / Berita Acara (Resolusi Tinggi & Tanda Tangan Tajam)
  HI_RES_DOC: { maxWidth: 1920, maxHeight: 1920, quality: 0.85, outputFormat: 'image/webp' as const },
} as const;

/**
 * Mengompres file gambar (File atau Blob) menjadi Data URL (Base64)
 */
export async function compressImageToDataUrl(
  file: File | Blob,
  options: CompressionOptions = COMPRESSION_PROFILES.HI_RES_DOC
): Promise<string> {
  const { maxWidth = 1920, maxHeight = 1920, quality = 0.85, outputFormat = 'image/webp' } = options;

  return new Promise((resolve, reject) => {
    // Jika bukan tipe gambar, tolak agar pemanggil dapat melakukan fallback
    if (file.type && !file.type.startsWith('image/')) {
      reject(new Error(`Tipe file ${file.type} bukan gambar yang didukung canvas.`));
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);

    reader.onload = (event) => {
      const src = event.target?.result as string;
      if (!src) {
        reject(new Error('Gagal membaca data URL file.'));
        return;
      }

      const img = new Image();
      img.src = src;

      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Hitung aspek rasio proporsional
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        // Buat virtual canvas
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src); // Fallback ke gambar asli jika context 2D gagal
          return;
        }

        // Optimasi rendering agar teks & tanda tangan tetap tajam dan halus
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Gambar ulang pada kanvas
        ctx.drawImage(img, 0, 0, width, height);

        // Ekspor ke WebP dengan fallback otomatis ke JPEG
        let compressedDataUrl = canvas.toDataURL(outputFormat, quality);
        if (outputFormat === 'image/webp' && !compressedDataUrl.startsWith('data:image/webp')) {
          compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        resolve(compressedDataUrl);
      };

      img.onerror = (err) => reject(new Error('Gagal memproses decoding gambar: ' + err));
    };

    reader.onerror = (err) => reject(new Error('Gagal membaca file gambar: ' + err));
  });
}

/**
 * Mengompres File gambar dan mengembalikannya sebagai objek File biner
 * Menjamin file PDF atau non-gambar langsung di-bypass apa adanya.
 * Jika file hasil kompresi lebih besar dari aslinya, otomatis mempertahankan file asli.
 */
export async function compressImageToFile(
  file: File,
  newFileName?: string,
  options: CompressionOptions = COMPRESSION_PROFILES.HI_RES_DOC
): Promise<File> {
  // Jika file bukan image (misal PDF), langsung kembalikan as-is tanpa kompresi
  if (!file.type || !file.type.startsWith('image/')) {
    return file;
  }

  try {
    const dataUrl = await compressImageToDataUrl(file, options);
    const response = await fetch(dataUrl);
    const blob = await response.blob();

    // Jika ukuran setelah kompresi justru >= file awal, tetap gunakan file awal agar kualitas 100%
    if (blob.size >= file.size) {
      return file;
    }

    const isWebp = dataUrl.startsWith('data:image/webp');
    const ext = isWebp ? '.webp' : '.jpg';
    const baseName = (newFileName || file.name).replace(/\.[^/.]+$/, "");
    const finalName = `${baseName}${ext}`;
    const mimeType = isWebp ? 'image/webp' : 'image/jpeg';

    return new File([blob], finalName, { type: mimeType, lastModified: Date.now() });
  } catch (error) {
    console.warn('[compressImageToFile] Kompresi gagal, fallback aman ke file asli:', error);
    return file;
  }
}
