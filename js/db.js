/**
 * IndexedDB Photo Storage Layer
 * Lưu trữ trực tiếp dữ liệu ảnh (Blob) và thứ tự hiển thị trên trình duyệt hiện tại.
 * Không lưu Object URL tạm thời — luôn tạo Object URL mới từ Blob khi đọc.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'TranNgocBaoChauNoelDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'photos';

  let dbPromise = null;

  function isQuotaError(err) {
    if (!err) return false;
    const name = err.name || '';
    const message = String(err.message || '');
    return (
      name === 'QuotaExceededError' ||
      name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014 ||
      /quota/i.test(message)
    );
  }

  function createQuotaError(originalErr) {
    const err = new Error(
      'Dung lượng lưu trữ trên trình duyệt không đủ để lưu thêm ảnh. Hãy xóa bớt ảnh cũ hoặc giải phóng bộ nhớ thiết bị.'
    );
    err.name = 'QuotaExceededError';
    err.cause = originalErr;
    return err;
  }

  function openDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        reject(new Error('Trình duyệt hiện tại không hỗ trợ IndexedDB để lưu ảnh cục bộ.'));
        return;
      }

      const request = global.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('order', 'order', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(request.error || new Error('Không thể mở cơ sở dữ liệu IndexedDB.'));
      };

      request.onblocked = () => {
        reject(new Error('Cơ sở dữ liệu đang bị khóa bởi tab khác. Hãy tải lại trang.'));
      };
    });

    return dbPromise;
  }

  async function getAllPhotos() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => {
          const orderDiff = (a.order ?? 0) - (b.order ?? 0);
          if (orderDiff !== 0) return orderDiff;
          return (a.createdAt ?? 0) - (b.createdAt ?? 0);
        });
        resolve(rows);
      };

      req.onerror = () => reject(req.error || new Error('Không thể đọc danh sách ảnh từ IndexedDB.'));
    });
  }

  async function addPhotos(newRecords, options = {}) {
    if (!Array.isArray(newRecords) || newRecords.length === 0) return [];

    const db = await openDB();
    const existing = await getAllPhotos();
    const featuredIncomingId = options.featuredId || null;

    // Check estimated quota before writing if browser exposes storage.estimate()
    if (global.navigator && global.navigator.storage && global.navigator.storage.estimate) {
      try {
        const est = await global.navigator.storage.estimate();
        if (typeof est.quota === 'number' && typeof est.usage === 'number') {
          const incomingBytes = newRecords.reduce((sum, r) => sum + (r.size || r.blob?.size || 0), 0);
          const available = est.quota - est.usage;
          // Leave a small safety buffer (~2MB)
          if (incomingBytes > available - 2 * 1024 * 1024 && available > 0) {
            throw createQuotaError();
          }
        }
      } catch (err) {
        if (isQuotaError(err)) throw err;
      }
    }

    const hasExistingFeatured = existing.some((p) => p.isFeatured);
    let nextOrder = existing.length > 0 ? Math.max(...existing.map((p) => p.order ?? 0)) + 1 : 0;

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const saved = [];

      // If an incoming photo is explicitly marked featured, clear previous featured flags
      if (featuredIncomingId) {
        for (const item of existing) {
          if (item.isFeatured) {
            store.put({ ...item, isFeatured: false });
          }
        }
      }

      newRecords.forEach((rec, index) => {
        const shouldBeFeatured = featuredIncomingId
          ? rec.id === featuredIncomingId
          : !hasExistingFeatured && index === 0;

        const recordToStore = {
          id: rec.id,
          name: rec.name,
          mimeType: rec.mimeType,
          width: rec.width,
          height: rec.height,
          size: rec.size,
          originalSize: rec.originalSize,
          order: nextOrder++,
          isFeatured: shouldBeFeatured,
          createdAt: rec.createdAt || Date.now() + index,
          blob: rec.blob,
        };

        store.add(recordToStore);
        saved.push(recordToStore);
      });

      tx.oncomplete = () => resolve(saved);

      tx.onabort = () => {
        const err = tx.error;
        reject(isQuotaError(err) ? createQuotaError(err) : err || new Error('Lưu ảnh vào IndexedDB thất bại.'));
      };

      tx.onerror = () => {
        const err = tx.error;
        reject(isQuotaError(err) ? createQuotaError(err) : err || new Error('Lỗi ghi dữ liệu IndexedDB.'));
      };
    });
  }

  async function deletePhoto(id) {
    const db = await openDB();
    const all = await getAllPhotos();
    const target = all.find((p) => p.id === id);
    if (!target) return { deleted: false, newFeaturedId: null };

    const remaining = all.filter((p) => p.id !== id);
    let newFeaturedId = null;

    if (target.isFeatured && remaining.length > 0) {
      remaining[0] = { ...remaining[0], isFeatured: true };
      newFeaturedId = remaining[0].id;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      store.delete(id);

      remaining.forEach((item, idx) => {
        const needsUpdate = item.order !== idx || (newFeaturedId && item.id === newFeaturedId);
        if (needsUpdate) {
          store.put({ ...item, order: idx });
        }
      });

      tx.oncomplete = () => resolve({ deleted: true, newFeaturedId });
      tx.onabort = () => reject(tx.error || new Error('Không thể xóa ảnh khỏi IndexedDB.'));
      tx.onerror = () => reject(tx.error || new Error('Lỗi xóa ảnh khỏi IndexedDB.'));
    });
  }

  async function setFeaturedPhoto(id) {
    const db = await openDB();
    const all = await getAllPhotos();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      for (const item of all) {
        const nextFeatured = item.id === id;
        if (Boolean(item.isFeatured) !== nextFeatured) {
          store.put({ ...item, isFeatured: nextFeatured });
        }
      }

      tx.oncomplete = () => resolve(id);
      tx.onabort = () => reject(tx.error || new Error('Không thể cập nhật ảnh đại diện.'));
      tx.onerror = () => reject(tx.error || new Error('Lỗi cập nhật ảnh đại diện.'));
    });
  }

  async function updateOrder(orderedIds) {
    if (!Array.isArray(orderedIds)) return;
    const db = await openDB();
    const all = await getAllPhotos();
    const map = new Map(all.map((p) => [p.id, p]));

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      orderedIds.forEach((id, idx) => {
        const item = map.get(id);
        if (item && item.order !== idx) {
          store.put({ ...item, order: idx });
        }
      });

      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Không thể lưu thứ tự ảnh mới.'));
      tx.onerror = () => reject(tx.error || new Error('Lỗi lưu thứ tự ảnh.'));
    });
  }

  async function getStorageEstimate(photosList) {
    const storedBytes = Array.isArray(photosList)
      ? photosList.reduce((acc, p) => acc + (p.size || p.blob?.size || 0), 0)
      : 0;

    let quota = null;
    let usage = storedBytes;

    if (global.navigator && global.navigator.storage && global.navigator.storage.estimate) {
      try {
        const est = await global.navigator.storage.estimate();
        if (typeof est.quota === 'number' && est.quota > 0) {
          quota = est.quota;
        }
        if (typeof est.usage === 'number' && est.usage > storedBytes) {
          usage = est.usage;
        }
      } catch (_) {
        // Ignore estimate errors in restricted contexts
      }
    }

    return { storedBytes, usage, quota };
  }

  global.NoelPhotoDB = {
    openDB,
    getAllPhotos,
    addPhotos,
    deletePhoto,
    setFeaturedPhoto,
    updateOrder,
    getStorageEstimate,
    isQuotaError,
  };
})(window);
