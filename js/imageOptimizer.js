/**
 * Image Validator & Smart Optimizer
 * - Hỗ trợ chặt chẽ: JPG, JPEG, PNG, WEBP
 * - Tối ưu dung lượng thông minh trước khi lưu IndexedDB nhưng vẫn giữ độ sắc nét & đúng tỷ lệ nguyên bản.
 */
(function (global) {
  'use strict';

  const ALLOWED_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp)$/i;

  // High-resolution ceiling so photos remain crisp on Retina/4K displays while avoiding bloated 15MB raw files
  const MAX_DIMENSION = 2400;
  // Files smaller than this and within MAX_DIMENSION are preserved 100% untouched
  const PASSTHROUGH_MAX_BYTES = 1.2 * 1024 * 1024;
  const OUTPUT_QUALITY = 0.88;

  let cachedWebpSupport = null;

  function supportsWebpEncode() {
    if (cachedWebpSupport !== null) return cachedWebpSupport;
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      cachedWebpSupport = c.toDataURL('image/webp').startsWith('data:image/webp');
    } catch (_) {
      cachedWebpSupport = false;
    }
    return cachedWebpSupport;
  }

  function validateImageFile(file) {
    if (!file) {
      return { valid: false, reason: 'Tệp không hợp lệ.' };
    }

    const mime = (file.type || '').toLowerCase();
    const hasAllowedMime = mime ? ALLOWED_MIMES.has(mime) : false;
    const hasAllowedExt = ALLOWED_EXT_REGEX.test(file.name || '');

    if (!hasAllowedMime && !hasAllowedExt) {
      return {
        valid: false,
        reason: `"${file.name}" không đúng định dạng hỗ trợ (chỉ hỗ trợ JPG, JPEG, PNG, WEBP).`,
      };
    }

    if (file.size === 0) {
      return {
        valid: false,
        reason: `"${file.name}" là tệp rỗng (0 byte).`,
      };
    }

    return { valid: true };
  }

  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const tempUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(tempUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(tempUrl);
        reject(new Error(`Không thể đọc dữ liệu ảnh "${file.name}". Tệp có thể bị lỗi.`));
      };
      img.src = tempUrl;
    });
  }

  async function decodeImage(file) {
    // createImageBitmap respects EXIF orientation cleanly in modern browsers
    if (typeof global.createImageBitmap === 'function') {
      try {
        const bitmap = await global.createImageBitmap(file, { imageOrientation: 'from-image' });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      } catch (_) {
        // Fallback to HTMLImageElement
      }
    }

    const img = await loadImageElement(file);
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => {},
    };
  }

  function canvasToBlob(canvas, mimeType, quality) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    });
  }

  function cleanDisplayName(fileName) {
    if (!fileName) return 'Kỷ niệm Giáng Sinh';
    return fileName.replace(/\.(jpe?g|png|webp)$/i, '').trim() || fileName;
  }

  function generateId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return `photo_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  /**
   * Optimizes a single image file gently if needed, keeping exact aspect ratio & high visual quality.
   */
  async function processImageFile(file) {
    const check = validateImageFile(file);
    if (!check.valid) {
      throw new Error(check.reason);
    }

    const decoded = await decodeImage(file);
    try {
      const origW = decoded.width;
      const origH = decoded.height;
      if (!origW || !origH) {
        throw new Error(`Không xác định được kích thước ảnh "${file.name}".`);
      }

      const longestSide = Math.max(origW, origH);
      const needsResize = longestSide > MAX_DIMENSION;
      const needsCompression = file.size > PASSTHROUGH_MAX_BYTES;

      // Keep original file untouched if already compact and within high-res limit
      if (!needsResize && !needsCompression) {
        return {
          id: generateId(),
          name: cleanDisplayName(file.name),
          originalFileName: file.name,
          mimeType: file.type || 'image/jpeg',
          width: origW,
          height: origH,
          size: file.size,
          originalSize: file.size,
          optimized: false,
          blob: file,
        };
      }

      const scale = needsResize ? MAX_DIMENSION / longestSide : 1;
      const targetW = Math.max(1, Math.round(origW * scale));
      const targetH = Math.max(1, Math.round(origH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

      const originalMime = (file.type || '').toLowerCase();
      let targetMime = 'image/jpeg';
      if (supportsWebpEncode()) {
        // WebP supports both high-quality photos and alpha transparency cleanly
        targetMime = 'image/webp';
      } else if (originalMime === 'image/png') {
        targetMime = 'image/png';
      }

      const optimizedBlob = await canvasToBlob(canvas, targetMime, OUTPUT_QUALITY);

      // Only adopt the re-encoded version if it is genuinely smaller (or resize was required)
      if (optimizedBlob && (needsResize || optimizedBlob.size < file.size * 0.96)) {
        return {
          id: generateId(),
          name: cleanDisplayName(file.name),
          originalFileName: file.name,
          mimeType: optimizedBlob.type || targetMime,
          width: targetW,
          height: targetH,
          size: optimizedBlob.size,
          originalSize: file.size,
          optimized: true,
          blob: optimizedBlob,
        };
      }

      return {
        id: generateId(),
        name: cleanDisplayName(file.name),
        originalFileName: file.name,
        mimeType: file.type || 'image/jpeg',
        width: origW,
        height: origH,
        size: file.size,
        originalSize: file.size,
        optimized: false,
        blob: file,
      };
    } finally {
      decoded.cleanup();
    }
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    const val = bytes / Math.pow(1024, i);
    return `${val >= 100 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
  }

  global.NoelImageOptimizer = {
    validateImageFile,
    processImageFile,
    formatBytes,
  };
})(window);
