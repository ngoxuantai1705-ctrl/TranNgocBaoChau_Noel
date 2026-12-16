/**
 * Main Application Controller
 * - Personal Photo Manager (Upload, Drag & Drop, Preview Staging, Reorder, Featured, Delete)
 * - Christmas Photo Gallery (Balanced Masonry Grid, Scroll Reveal, Hover Info, Snowfall, Lightbox)
 * - Persistent IndexedDB Integration & Quota Error Handling
 */
(function (global) {
  'use strict';

  const DB = global.NoelPhotoDB;
  const Optimizer = global.NoelImageOptimizer;

  const state = {
    photos: [], // Saved photos from IndexedDB sorted by custom order
    photoUrls: new Map(), // Map<photoId, objectUrl> (runtime only, never persisted)
    staging: [], // Pending preview items before user confirms save
    stagingFeaturedId: null,
    sortMode: 'custom', // 'custom' | 'newest' | 'oldest'
    reorderMode: false,
    snowEnabled: true,
    draggedPhotoId: null,
    currentColCount: 0,
    isSaving: false,
  };

  // DOM References
  const dom = {};
  let globalSnow = null;
  let gallerySnow = null;
  let lightbox = null;
  let revealObserver = null;
  let confirmResolve = null;

  function cacheDom() {
    dom.fileInput = document.getElementById('photoFileInput');
    dom.uploadTriggers = document.querySelectorAll('.js-trigger-upload');
    dom.dropZone = document.getElementById('uploadDropZone');

    dom.snowToggleBtn = document.getElementById('snowToggleBtn');
    dom.navPhotoCount = document.getElementById('navPhotoCount');
    dom.heroPhotoCount = document.getElementById('heroPhotoCount');
    dom.heroStorageUsage = document.getElementById('heroStorageUsage');

    // Featured showcase
    dom.featuredEmptyState = document.getElementById('featuredEmptyState');
    dom.featuredPhotoView = document.getElementById('featuredPhotoView');
    dom.featuredPhotoStage = document.getElementById('featuredPhotoStage');
    dom.featuredBackdropImg = document.getElementById('featuredBackdropImg');
    dom.featuredMainImg = document.getElementById('featuredMainImg');
    dom.featuredPhotoName = document.getElementById('featuredPhotoName');
    dom.featuredPhotoMeta = document.getElementById('featuredPhotoMeta');
    dom.featuredFullscreenBtn = document.getElementById('featuredFullscreenBtn');

    // Staging
    dom.stagingPanel = document.getElementById('stagingPanel');
    dom.stagingCountBadge = document.getElementById('stagingCountBadge');
    dom.stagingSummary = document.getElementById('stagingSummary');
    dom.stagingGrid = document.getElementById('stagingGrid');
    dom.clearStagingBtn = document.getElementById('clearStagingBtn');
    dom.confirmUploadBtn = document.getElementById('confirmUploadBtn');
    dom.confirmUploadLabel = document.getElementById('confirmUploadLabel');
    dom.stagingProgress = document.getElementById('stagingProgress');
    dom.stagingProgressFill = document.getElementById('stagingProgressFill');
    dom.stagingProgressText = document.getElementById('stagingProgressText');

    // Manager dashboard & strip
    dom.storageMetricsText = document.getElementById('storageMetricsText');
    dom.storageBarFill = document.getElementById('storageBarFill');
    dom.managerEmptyStrip = document.getElementById('managerEmptyStrip');
    dom.managerPhotoStrip = document.getElementById('managerPhotoStrip');

    // Gallery
    dom.galleryTotalNum = document.getElementById('galleryTotalNum');
    dom.gallerySortSelect = document.getElementById('gallerySortSelect');
    dom.toggleReorderModeBtn = document.getElementById('toggleReorderModeBtn');
    dom.reorderBanner = document.getElementById('reorderBanner');
    dom.doneReorderBtn = document.getElementById('doneReorderBtn');
    dom.galleryEmptyState = document.getElementById('galleryEmptyState');
    dom.masonryGrid = document.getElementById('masonryGrid');

    // Confirmation modal
    dom.confirmModal = document.getElementById('confirmModal');
    dom.confirmModalBackdrop = document.getElementById('confirmModalBackdrop');
    dom.confirmModalTitle = document.getElementById('confirmModalTitle');
    dom.confirmModalDesc = document.getElementById('confirmModalDesc');
    dom.confirmCancelBtn = document.getElementById('confirmCancelBtn');
    dom.confirmOkBtn = document.getElementById('confirmOkBtn');

    // Toasts
    dom.toastContainer = document.getElementById('toastContainer');
  }

  /* ========================================================================
     Helpers & Formatting
     ======================================================================== */

  function formatDate(ts) {
    if (!ts) return '';
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch (_) {
      return '';
    }
  }

  function getPhotoUrl(id) {
    return state.photoUrls.get(id) || '';
  }

  function syncRuntimeObjectUrls(records) {
    const validIds = new Set(records.map((r) => r.id));

    // Revoke URLs of removed photos
    for (const [id, url] of state.photoUrls.entries()) {
      if (!validIds.has(id)) {
        URL.revokeObjectURL(url);
        state.photoUrls.delete(id);
      }
    }

    // Create fresh Object URLs from IndexedDB Blobs for any new record
    for (const rec of records) {
      if (!state.photoUrls.has(rec.id) && rec.blob instanceof Blob) {
        state.photoUrls.set(rec.id, URL.createObjectURL(rec.blob));
      }
    }
  }

  function getDisplayedPhotos() {
    const list = [...state.photos];
    if (state.sortMode === 'newest') {
      list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    } else if (state.sortMode === 'oldest') {
      list.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
    } else {
      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return list;
  }

  function getColumnCount() {
    const w = global.innerWidth;
    if (w >= 1180) return 4;
    if (w >= 840) return 3;
    if (w >= 520) return 2;
    return 1;
  }

  /* ========================================================================
     Toast Notifications
     ======================================================================== */

  function showToast({ type = 'info', title = '', message = '', duration = 4200 }) {
    if (!dom.toastContainer) return;

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;

    const dot = document.createElement('span');
    dot.className = 'toast__dot';

    const body = document.createElement('div');
    body.className = 'toast__body';

    if (title) {
      const titleEl = document.createElement('div');
      titleEl.className = 'toast__title';
      titleEl.textContent = title;
      body.appendChild(titleEl);
    }

    const msgEl = document.createElement('div');
    msgEl.className = 'toast__msg';
    msgEl.textContent = message;
    body.appendChild(msgEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast__close';
    closeBtn.setAttribute('aria-label', 'Đóng thông báo');
    closeBtn.textContent = '×';

    const dismiss = () => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 260);
    };

    closeBtn.addEventListener('click', dismiss);

    toast.append(dot, body, closeBtn);
    dom.toastContainer.appendChild(toast);

    if (duration > 0) {
      setTimeout(dismiss, duration);
    }
  }

  /* ========================================================================
     Confirmation Modal
     ======================================================================== */

  function askConfirm({ title, description, okText = 'Xác nhận' }) {
    return new Promise((resolve) => {
      confirmResolve = resolve;
      dom.confirmModalTitle.textContent = title;
      dom.confirmModalDesc.textContent = description;
      dom.confirmOkBtn.textContent = okText;
      dom.confirmModal.classList.remove('hidden');
      dom.confirmOkBtn.focus();
    });
  }

  function closeConfirmModal(result) {
    dom.confirmModal.classList.add('hidden');
    if (confirmResolve) {
      const fn = confirmResolve;
      confirmResolve = null;
      fn(result);
    }
  }

  /* ========================================================================
     File Selection, Drag & Drop, and Preview Staging
     ======================================================================== */

  function triggerFilePicker() {
    if (!dom.fileInput) return;
    dom.fileInput.value = '';
    dom.fileInput.click();
  }

  async function handleIncomingFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const validFiles = [];
    const invalidReasons = [];

    for (const file of files) {
      const check = Optimizer.validateImageFile(file);
      if (check.valid) {
        validFiles.push(file);
      } else {
        invalidReasons.push(check.reason);
      }
    }

    if (invalidReasons.length > 0) {
      const previewMsg =
        invalidReasons.length === 1
          ? invalidReasons[0]
          : `${invalidReasons.length} tệp không hợp lệ (chỉ hỗ trợ JPG, JPEG, PNG, WEBP).`;
      showToast({
        type: 'error',
        title: 'Định dạng ảnh không hỗ trợ',
        message: previewMsg,
        duration: 5500,
      });
    }

    if (validFiles.length === 0) return;

    dom.stagingPanel.classList.remove('hidden');
    dom.stagingProgress.classList.remove('hidden');
    dom.confirmUploadBtn.disabled = true;

    let processedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const pct = Math.round(((i + 0.5) / validFiles.length) * 100);
      dom.stagingProgressFill.style.width = `${pct}%`;
      dom.stagingProgressText.textContent = `Đang chuẩn bị xem trước (${i + 1}/${validFiles.length}): ${file.name}`;

      try {
        const processed = await Optimizer.processImageFile(file);
        const previewUrl = URL.createObjectURL(processed.blob);
        state.staging.push({
          ...processed,
          previewUrl,
        });
        processedCount++;
      } catch (err) {
        failedCount++;
        showToast({
          type: 'error',
          title: 'Không thể xử lý ảnh',
          message: err.message || `Tệp "${file.name}" bị lỗi.`,
          duration: 5000,
        });
      }
    }

    dom.stagingProgressFill.style.width = '100%';
    setTimeout(() => {
      dom.stagingProgress.classList.add('hidden');
      dom.stagingProgressFill.style.width = '0%';
    }, 260);

    dom.confirmUploadBtn.disabled = state.staging.length === 0;
    renderStagingPanel();

    if (processedCount > 0) {
      dom.stagingPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      showToast({
        type: 'warning',
        title: `Đã sẵn sàng xem trước ${processedCount} ảnh`,
        message: 'Hãy kiểm tra lại và nhấn "Xác nhận lưu ảnh" để thêm vào bộ sưu tập Noel.',
      });
    } else if (failedCount > 0 && state.staging.length === 0) {
      dom.stagingPanel.classList.add('hidden');
    }
  }

  function removeStagingItem(id) {
    const idx = state.staging.findIndex((item) => item.id === id);
    if (idx === -1) return;
    const [removed] = state.staging.splice(idx, 1);
    if (removed && removed.previewUrl) {
      URL.revokeObjectURL(removed.previewUrl);
    }
    if (state.stagingFeaturedId === id) {
      state.stagingFeaturedId = null;
    }
    renderStagingPanel();
  }

  function clearStagingQueue() {
    for (const item of state.staging) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    state.staging = [];
    state.stagingFeaturedId = null;
    renderStagingPanel();
  }

  function renderStagingPanel() {
    const count = state.staging.length;
    if (count === 0) {
      dom.stagingPanel.classList.add('hidden');
      dom.stagingGrid.innerHTML = '';
      return;
    }

    dom.stagingPanel.classList.remove('hidden');
    dom.stagingCountBadge.textContent = `${count} ảnh`;
    dom.confirmUploadLabel.textContent = `Xác nhận lưu (${count} ảnh)`;
    dom.confirmUploadBtn.disabled = state.isSaving;

    const totalSize = state.staging.reduce((sum, item) => sum + item.size, 0);
    const totalOrig = state.staging.reduce((sum, item) => sum + item.originalSize, 0);
    const savedPct = totalOrig > totalSize ? Math.round(((totalOrig - totalSize) / totalOrig) * 100) : 0;

    dom.stagingSummary.textContent =
      savedPct >= 5
        ? `Tổng dung lượng sau tối ưu: ${Optimizer.formatBytes(totalSize)} (tiết kiệm ${savedPct}% mà vẫn giữ độ nét cao).`
        : `Tổng dung lượng dự kiến lưu cục bộ: ${Optimizer.formatBytes(totalSize)}.`;

    const frag = document.createDocumentFragment();

    for (const item of state.staging) {
      const isFeatured = state.stagingFeaturedId === item.id;
      const card = document.createElement('div');
      card.className = `staging-card${isFeatured ? ' is-featured' : ''}`;

      const media = document.createElement('div');
      media.className = 'staging-card__media';

      const img = document.createElement('img');
      img.src = item.previewUrl;
      img.alt = item.name;
      media.appendChild(img);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'staging-card__remove';
      removeBtn.title = 'Xóa khỏi danh sách xem trước';
      removeBtn.setAttribute('aria-label', `Xóa ${item.name} khỏi hàng chờ`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => removeStagingItem(item.id));
      media.appendChild(removeBtn);

      const body = document.createElement('div');
      body.className = 'staging-card__body';

      const nameEl = document.createElement('div');
      nameEl.className = 'staging-card__name';
      nameEl.textContent = item.name;
      nameEl.title = item.originalFileName || item.name;

      const metaEl = document.createElement('div');
      metaEl.className = 'staging-card__meta';
      const sizeInfo = item.optimized
        ? `${Optimizer.formatBytes(item.originalSize)} → ${Optimizer.formatBytes(item.size)}`
        : Optimizer.formatBytes(item.size);
      metaEl.textContent = `${item.width}×${item.height} • ${sizeInfo}`;

      const starBtn = document.createElement('button');
      starBtn.type = 'button';
      starBtn.className = 'staging-card__star';
      starBtn.innerHTML = isFeatured ? '★ Đã chọn làm ảnh đại diện' : '☆ Đặt làm ảnh đại diện';
      starBtn.addEventListener('click', () => {
        state.stagingFeaturedId = isFeatured ? null : item.id;
        renderStagingPanel();
      });

      body.append(nameEl, metaEl, starBtn);
      card.append(media, body);
      frag.appendChild(card);
    }

    dom.stagingGrid.innerHTML = '';
    dom.stagingGrid.appendChild(frag);
  }

  async function confirmStagingUpload() {
    if (state.staging.length === 0 || state.isSaving) return;

    state.isSaving = true;
    dom.confirmUploadBtn.disabled = true;
    dom.stagingProgress.classList.remove('hidden');
    dom.stagingProgressFill.style.width = '55%';
    dom.stagingProgressText.textContent = `Đang lưu ${state.staging.length} ảnh vào IndexedDB...`;

    const recordsToSave = state.staging.map((item, idx) => ({
      id: item.id,
      name: item.name,
      mimeType: item.mimeType,
      width: item.width,
      height: item.height,
      size: item.size,
      originalSize: item.originalSize,
      createdAt: Date.now() + idx,
      blob: item.blob,
    }));

    const featuredId = state.stagingFeaturedId;

    try {
      const saved = await DB.addPhotos(recordsToSave, { featuredId });
      dom.stagingProgressFill.style.width = '100%';

      clearStagingQueue();
      await reloadPhotosAndRender();

      showToast({
        type: 'success',
        title: 'Tải ảnh thành công!',
        message: `Đã lưu ${saved.length} ảnh vào bộ sưu tập Noel (IndexedDB). Ảnh vẫn được giữ nguyên sau khi F5.`,
      });
    } catch (err) {
      const isQuota = DB.isQuotaError(err);
      showToast({
        type: 'error',
        title: isQuota ? 'Bộ nhớ trình duyệt không đủ' : 'Tải ảnh thất bại',
        message:
          err.message ||
          'Không thể lưu ảnh vào IndexedDB. Hãy thử xóa bớt ảnh cũ hoặc giảm số lượng ảnh lưu mỗi lần.',
        duration: 6500,
      });
    } finally {
      state.isSaving = false;
      dom.confirmUploadBtn.disabled = state.staging.length === 0;
      dom.stagingProgress.classList.add('hidden');
      dom.stagingProgressFill.style.width = '0%';
    }
  }

  /* ========================================================================
     Photo Actions: Featured, Reorder, Delete
     ======================================================================== */

  async function handleSetFeatured(id) {
    try {
      await DB.setFeaturedPhoto(id);
      await reloadPhotosAndRender();
      showToast({
        type: 'success',
        title: 'Đã cập nhật ảnh đại diện chính',
        message: 'Ảnh đại diện Giáng Sinh trên khung nổi bật đã được thay đổi.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Cập nhật thất bại',
        message: err.message || 'Không thể đổi ảnh đại diện.',
      });
    }
  }

  async function handleRequestDelete(id) {
    const target = state.photos.find((p) => p.id === id);
    if (!target) return;

    const ok = await askConfirm({
      title: 'Xóa ảnh này khỏi bộ sưu tập?',
      description: `"${target.name}" sẽ được xóa trực tiếp khỏi IndexedDB trên trình duyệt hiện tại.`,
      okText: 'Xóa ảnh',
    });

    if (!ok) return;

    try {
      await DB.deletePhoto(id);
      await reloadPhotosAndRender();
      showToast({
        type: 'success',
        title: 'Đã xóa ảnh',
        message: `Đã xóa "${target.name}" khỏi bộ sưu tập và giải phóng dung lượng IndexedDB.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Xóa ảnh thất bại',
        message: err.message || 'Không thể xóa ảnh khỏi IndexedDB.',
      });
    }
  }

  async function applyNewOrder(orderedIds, showNotification = false) {
    try {
      // Ensure custom mode so user sees their exact manual arrangement immediately
      if (state.sortMode !== 'custom') {
        state.sortMode = 'custom';
        dom.gallerySortSelect.value = 'custom';
      }
      await DB.updateOrder(orderedIds);
      await reloadPhotosAndRender();
      if (showNotification) {
        showToast({
          type: 'success',
          title: 'Đã cập nhật thứ tự ảnh',
          message: 'Thứ tự hiển thị mới đã được lưu vào IndexedDB.',
          duration: 2400,
        });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Sắp xếp thất bại',
        message: err.message || 'Không thể lưu thứ tự ảnh mới.',
      });
    }
  }

  async function movePhotoByOffset(id, offset) {
    const displayed = getDisplayedPhotos();
    const idx = displayed.findIndex((p) => p.id === id);
    const targetIdx = idx + offset;
    if (idx === -1 || targetIdx < 0 || targetIdx >= displayed.length) return;

    const reordered = [...displayed];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    await applyNewOrder(
      reordered.map((p) => p.id),
      false
    );
  }

  async function reorderByDrag(sourceId, targetId) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const displayed = getDisplayedPhotos();
    const fromIdx = displayed.findIndex((p) => p.id === sourceId);
    const toIdx = displayed.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const reordered = [...displayed];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);

    await applyNewOrder(
      reordered.map((p) => p.id),
      true
    );
  }

  /* ========================================================================
     Rendering: Stats, Featured Hero, Manager Strip, Masonry Gallery
     ======================================================================== */

  async function updateStorageStats() {
    const count = state.photos.length;
    dom.navPhotoCount.textContent = String(count);
    dom.heroPhotoCount.textContent = String(count);
    dom.galleryTotalNum.textContent = String(count);

    const est = await DB.getStorageEstimate(state.photos);
    const storedFormatted = Optimizer.formatBytes(est.storedBytes);
    dom.heroStorageUsage.textContent = storedFormatted;

    if (est.quota) {
      const pct = Math.min(100, Math.max(count > 0 ? 2 : 0, (est.usage / est.quota) * 100));
      dom.storageBarFill.style.width = `${pct.toFixed(1)}%`;
      dom.storageMetricsText.textContent = `${count} ảnh • Đã dùng ${storedFormatted} / ${Optimizer.formatBytes(est.quota)}`;
    } else {
      dom.storageBarFill.style.width = count > 0 ? '12%' : '0%';
      dom.storageMetricsText.textContent = `${count} ảnh • ${storedFormatted}`;
    }
  }

  function renderFeaturedShowcase() {
    const featured = state.photos.find((p) => p.isFeatured) || state.photos[0] || null;

    if (!featured) {
      dom.featuredEmptyState.classList.remove('hidden');
      dom.featuredPhotoView.classList.add('hidden');
      dom.featuredMainImg.removeAttribute('src');
      dom.featuredBackdropImg.removeAttribute('src');
      return;
    }

    const url = getPhotoUrl(featured.id);
    dom.featuredEmptyState.classList.add('hidden');
    dom.featuredPhotoView.classList.remove('hidden');

    dom.featuredBackdropImg.src = url;
    dom.featuredMainImg.src = url;
    dom.featuredMainImg.alt = featured.name || 'Ảnh đại diện chính';
    dom.featuredPhotoName.textContent = featured.name || 'Kỷ niệm Giáng Sinh';
    dom.featuredPhotoMeta.textContent = `${featured.width}×${featured.height}px • ${formatDate(featured.createdAt)}`;

    const openFeaturedInLightbox = () => {
      const displayed = getDisplayedPhotos();
      const idx = displayed.findIndex((p) => p.id === featured.id);
      lightbox.open(displayed, idx >= 0 ? idx : 0);
    };

    dom.featuredPhotoStage.onclick = openFeaturedInLightbox;
    dom.featuredPhotoStage.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openFeaturedInLightbox();
      }
    };
    dom.featuredFullscreenBtn.onclick = openFeaturedInLightbox;
  }

  function attachDragHandlers(el, photoId) {
    el.setAttribute('draggable', 'true');

    el.addEventListener('dragstart', (e) => {
      state.draggedPhotoId = photoId;
      el.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', photoId);
      }
    });

    el.addEventListener('dragend', () => {
      state.draggedPhotoId = null;
      el.classList.remove('is-dragging');
      document.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
    });

    el.addEventListener('dragover', (e) => {
      if (!state.draggedPhotoId || state.draggedPhotoId === photoId) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      el.classList.add('is-drop-target');
    });

    el.addEventListener('dragleave', () => {
      el.classList.remove('is-drop-target');
    });

    el.addEventListener('drop', (e) => {
      if (!state.draggedPhotoId || state.draggedPhotoId === photoId) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('is-drop-target');
      const sourceId = state.draggedPhotoId;
      state.draggedPhotoId = null;
      reorderByDrag(sourceId, photoId);
    });
  }

  function renderManagerStrip() {
    const displayed = getDisplayedPhotos();

    if (displayed.length === 0) {
      dom.managerEmptyStrip.classList.remove('hidden');
      dom.managerPhotoStrip.classList.add('hidden');
      dom.managerPhotoStrip.innerHTML = '';
      return;
    }

    dom.managerEmptyStrip.classList.add('hidden');
    dom.managerPhotoStrip.classList.remove('hidden');

    const frag = document.createDocumentFragment();

    displayed.forEach((photo, idx) => {
      const tile = document.createElement('div');
      tile.className = `manager-tile${photo.isFeatured ? ' is-featured' : ''}`;
      attachDragHandlers(tile, photo.id);

      const thumb = document.createElement('div');
      thumb.className = 'manager-tile__thumb';

      const img = document.createElement('img');
      img.src = getPhotoUrl(photo.id);
      img.alt = photo.name;
      img.loading = 'lazy';
      img.draggable = false;

      const orderBadge = document.createElement('span');
      orderBadge.className = 'manager-tile__order';
      orderBadge.textContent = `#${idx + 1}`;

      thumb.append(img, orderBadge);

      const name = document.createElement('div');
      name.className = 'manager-tile__name';
      name.textContent = photo.name;
      name.title = photo.name;

      const controls = document.createElement('div');
      controls.className = 'manager-tile__controls';

      const leftBtn = document.createElement('button');
      leftBtn.type = 'button';
      leftBtn.className = 'mini-btn';
      leftBtn.title = 'Di chuyển lên trước';
      leftBtn.disabled = idx === 0;
      leftBtn.textContent = '←';
      leftBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        movePhotoByOffset(photo.id, -1);
      });

      const rightBtn = document.createElement('button');
      rightBtn.type = 'button';
      rightBtn.className = 'mini-btn';
      rightBtn.title = 'Di chuyển ra sau';
      rightBtn.disabled = idx === displayed.length - 1;
      rightBtn.textContent = '→';
      rightBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        movePhotoByOffset(photo.id, 1);
      });

      const starBtn = document.createElement('button');
      starBtn.type = 'button';
      starBtn.className = `mini-btn mini-btn--star${photo.isFeatured ? ' is-active' : ''}`;
      starBtn.title = photo.isFeatured ? 'Đang là ảnh đại diện chính' : 'Chọn làm ảnh đại diện chính';
      starBtn.textContent = photo.isFeatured ? '★' : '☆';
      starBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleSetFeatured(photo.id);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn mini-btn--danger';
      delBtn.title = 'Xóa ảnh';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleRequestDelete(photo.id);
      });

      controls.append(leftBtn, rightBtn, starBtn, delBtn);
      tile.append(thumb, name, controls);
      frag.appendChild(tile);
    });

    dom.managerPhotoStrip.innerHTML = '';
    dom.managerPhotoStrip.appendChild(frag);
  }

  function setupScrollRevealObserver() {
    if (revealObserver) {
      revealObserver.disconnect();
    }

    if (typeof global.IntersectionObserver !== 'function') {
      return null;
    }

    revealObserver = new global.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: '0px 0px -30px 0px',
        threshold: 0.06,
      }
    );

    return revealObserver;
  }

  function buildGalleryCard(photo, idx, total) {
    const card = document.createElement('article');
    card.className = `photo-card${photo.isFeatured ? ' is-featured' : ''}`;
    card.dataset.photoId = photo.id;
    card.style.transitionDelay = `${Math.min(idx % 6, 5) * 55}ms`;
    attachDragHandlers(card, photo.id);

    const media = document.createElement('div');
    media.className = 'photo-card__media';

    const img = document.createElement('img');
    img.className = 'photo-card__img';
    img.src = getPhotoUrl(photo.id);
    img.alt = photo.name || 'Ảnh Giáng Sinh';
    img.loading = 'lazy';
    img.draggable = false;
    if (photo.width && photo.height) {
      img.width = photo.width;
      img.height = photo.height;
    }

    // Top badges (Order index + Featured Star)
    const badges = document.createElement('div');
    badges.className = 'photo-card__badges';

    const orderBadge = document.createElement('span');
    orderBadge.className = 'card-badge card-badge--order';
    orderBadge.textContent = `#${idx + 1}`;
    badges.appendChild(orderBadge);

    if (photo.isFeatured) {
      const featBadge = document.createElement('span');
      featBadge.className = 'card-badge card-badge--featured';
      featBadge.textContent = '★ Ảnh đại diện';
      badges.appendChild(featBadge);
    }

    // Hover Info & Quick Actions Overlay
    const overlay = document.createElement('div');
    overlay.className = 'photo-card__overlay';

    const info = document.createElement('div');
    info.className = 'photo-card__info';

    const nameEl = document.createElement('h3');
    nameEl.className = 'photo-card__name';
    nameEl.textContent = photo.name;

    const metaEl = document.createElement('div');
    metaEl.className = 'photo-card__meta';
    metaEl.textContent = `${photo.width}×${photo.height} • ${formatDate(photo.createdAt)}`;

    info.append(nameEl, metaEl);

    const actions = document.createElement('div');
    actions.className = 'photo-card__actions';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'photo-card__action-group';

    const movePrevBtn = document.createElement('button');
    movePrevBtn.type = 'button';
    movePrevBtn.className = 'card-action-btn';
    movePrevBtn.title = 'Di chuyển sang trước';
    movePrevBtn.setAttribute('aria-label', 'Di chuyển ảnh sang trước');
    movePrevBtn.disabled = idx === 0;
    movePrevBtn.textContent = '←';
    movePrevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      movePhotoByOffset(photo.id, -1);
    });

    const moveNextBtn = document.createElement('button');
    moveNextBtn.type = 'button';
    moveNextBtn.className = 'card-action-btn';
    moveNextBtn.title = 'Di chuyển sang sau';
    moveNextBtn.setAttribute('aria-label', 'Di chuyển ảnh sang sau');
    moveNextBtn.disabled = idx === total - 1;
    moveNextBtn.textContent = '→';
    moveNextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      movePhotoByOffset(photo.id, 1);
    });

    leftGroup.append(movePrevBtn, moveNextBtn);

    const rightGroup = document.createElement('div');
    rightGroup.className = 'photo-card__action-group';

    const starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.className = `card-action-btn${photo.isFeatured ? ' is-featured' : ''}`;
    starBtn.title = photo.isFeatured ? 'Đang là ảnh đại diện chính' : 'Đặt làm ảnh đại diện chính';
    starBtn.setAttribute('aria-label', 'Đặt làm ảnh đại diện chính');
    starBtn.textContent = photo.isFeatured ? '★' : '☆';
    starBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleSetFeatured(photo.id);
    });

    const zoomBtn = document.createElement('button');
    zoomBtn.type = 'button';
    zoomBtn.className = 'card-action-btn';
    zoomBtn.title = 'Xem toàn màn hình';
    zoomBtn.setAttribute('aria-label', 'Xem ảnh toàn màn hình');
    zoomBtn.innerHTML =
      '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
    zoomBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      lightbox.open(getDisplayedPhotos(), idx);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'card-action-btn card-action-btn--danger';
    delBtn.title = 'Xóa ảnh';
    delBtn.setAttribute('aria-label', 'Xóa ảnh này');
    delBtn.innerHTML =
      '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleRequestDelete(photo.id);
    });

    rightGroup.append(starBtn, zoomBtn, delBtn);
    actions.append(leftGroup, rightGroup);
    overlay.append(info, actions);

    media.append(img, badges, overlay);
    card.appendChild(media);

    // Click card to open Fullscreen Lightbox
    card.addEventListener('click', () => {
      lightbox.open(getDisplayedPhotos(), idx);
    });

    return card;
  }

  function renderMasonryGallery() {
    const displayed = getDisplayedPhotos();

    if (displayed.length === 0) {
      dom.galleryEmptyState.classList.remove('hidden');
      dom.masonryGrid.classList.add('hidden');
      dom.masonryGrid.innerHTML = '';
      if (state.reorderMode) {
        setReorderMode(false);
      }
      return;
    }

    dom.galleryEmptyState.classList.add('hidden');
    dom.masonryGrid.classList.remove('hidden');
    dom.masonryGrid.classList.toggle('reorder-mode', state.reorderMode);

    const numCols = getColumnCount();
    state.currentColCount = numCols;

    const columns = [];
    const colHeights = new Array(numCols).fill(0);

    for (let c = 0; c < numCols; c++) {
      const colEl = document.createElement('div');
      colEl.className = 'masonry-column';
      columns.push(colEl);
    }

    const observer = setupScrollRevealObserver();

    displayed.forEach((photo, idx) => {
      // Shortest-column Masonry placement (naturally places first N items left-to-right!)
      let targetCol = 0;
      for (let c = 1; c < numCols; c++) {
        if (colHeights[c] < colHeights[targetCol]) {
          targetCol = c;
        }
      }

      const aspectRatio =
        photo.width && photo.height ? photo.height / photo.width : 1;
      // Add vertical aspect height plus small card gap weight
      colHeights[targetCol] += aspectRatio + 0.08;

      const card = buildGalleryCard(photo, idx, displayed.length);
      columns[targetCol].appendChild(card);

      if (observer) {
        observer.observe(card);
      } else {
        card.classList.add('is-visible');
      }
    });

    dom.masonryGrid.innerHTML = '';
    columns.forEach((col) => dom.masonryGrid.appendChild(col));

    // Refresh gallery snow canvas size when masonry height grows/shrinks
    if (gallerySnow) {
      requestAnimationFrame(() => gallerySnow.resize());
    }
  }

  function setReorderMode(active) {
    state.reorderMode = Boolean(active);
    dom.toggleReorderModeBtn.setAttribute('aria-pressed', String(state.reorderMode));
    dom.reorderBanner.classList.toggle('hidden', !state.reorderMode);
    dom.masonryGrid.classList.toggle('reorder-mode', state.reorderMode);
  }

  async function reloadPhotosAndRender() {
    const records = await DB.getAllPhotos();
    state.photos = records;
    syncRuntimeObjectUrls(records);

    await updateStorageStats();
    renderFeaturedShowcase();
    renderManagerStrip();
    renderMasonryGallery();

    if (lightbox) {
      lightbox.syncPhotos(getDisplayedPhotos());
    }
  }

  /* ========================================================================
     Event Bindings & Bootstrapping
     ======================================================================== */

  function bindEvents() {
    // All "ADD YOUR PHOTOS" triggers
    dom.uploadTriggers.forEach((btn) => {
      btn.addEventListener('click', triggerFilePicker);
    });

    dom.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleIncomingFiles(e.target.files);
      }
    });

    // Prevent browser from opening dropped image file directly
    ['dragover', 'drop'].forEach((evtName) => {
      global.addEventListener(evtName, (e) => {
        if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
        }
      });
    });

    // Drop Zone Drag & Drop
    let dragCounter = 0;

    dom.dropZone.addEventListener('dragenter', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
        dragCounter++;
        dom.dropZone.classList.add('is-dragover');
      }
    });

    dom.dropZone.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });

    dom.dropZone.addEventListener('dragleave', () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) {
        dom.dropZone.classList.remove('is-dragover');
      }
    });

    dom.dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      dom.dropZone.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleIncomingFiles(e.dataTransfer.files);
      }
    });

    // Staging actions
    dom.clearStagingBtn.addEventListener('click', () => {
      clearStagingQueue();
      showToast({
        type: 'warning',
        title: 'Đã hủy hàng chờ xem trước',
        message: 'Các ảnh xem trước chưa được lưu vào bộ sưu tập.',
      });
    });

    dom.confirmUploadBtn.addEventListener('click', confirmStagingUpload);

    // Gallery sorting & reorder toggle
    dom.gallerySortSelect.addEventListener('change', (e) => {
      state.sortMode = e.target.value;
      renderManagerStrip();
      renderMasonryGallery();
    });

    dom.toggleReorderModeBtn.addEventListener('click', () => {
      if (state.photos.length === 0) {
        showToast({
          type: 'warning',
          title: 'Chưa có ảnh để sắp xếp',
          message: 'Hãy tải lên ít nhất 2 ảnh để bắt đầu thay đổi thứ tự hiển thị.',
        });
        return;
      }
      setReorderMode(!state.reorderMode);
    });

    dom.doneReorderBtn.addEventListener('click', () => setReorderMode(false));

    // Snow toggle
    dom.snowToggleBtn.addEventListener('click', () => {
      state.snowEnabled = !state.snowEnabled;
      dom.snowToggleBtn.setAttribute('aria-pressed', String(state.snowEnabled));
      document.body.classList.toggle('snow-paused', !state.snowEnabled);
      if (state.snowEnabled) {
        if (globalSnow) globalSnow.start();
        if (gallerySnow) gallerySnow.start();
      } else {
        if (globalSnow) globalSnow.stop();
        if (gallerySnow) gallerySnow.stop();
      }
    });

    // Confirm modal events
    dom.confirmCancelBtn.addEventListener('click', () => closeConfirmModal(false));
    dom.confirmModalBackdrop.addEventListener('click', () => closeConfirmModal(false));
    dom.confirmOkBtn.addEventListener('click', () => closeConfirmModal(true));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.confirmModal.classList.contains('hidden')) {
        e.preventDefault();
        closeConfirmModal(false);
      }
    });

    // Responsive Masonry re-layout on breakpoint change
    let resizeTimer = null;
    global.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const nextCols = getColumnCount();
        if (nextCols !== state.currentColCount && state.photos.length > 0) {
          renderMasonryGallery();
        }
      }, 150);
    });

    // Cleanup Object URLs on unload
    global.addEventListener('beforeunload', () => {
      for (const url of state.photoUrls.values()) {
        URL.revokeObjectURL(url);
      }
      for (const item of state.staging) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    });
  }

  async function init() {
    cacheDom();

    // Initialize Snowfall Canvases (global + dedicated gentle gallery snowfall)
    globalSnow = new global.NoelSnowfall(document.getElementById('globalSnowCanvas'), {
      density: 0.000075,
      minFlakes: 34,
      maxFlakes: 90,
      minRadius: 1.1,
      maxRadius: 3.4,
      minSpeed: 0.35,
      maxSpeed: 1.15,
    });
    globalSnow.init();

    gallerySnow = new global.NoelSnowfall(document.getElementById('gallerySnowCanvas'), {
      density: 0.000095,
      minFlakes: 26,
      maxFlakes: 78,
      minRadius: 1.2,
      maxRadius: 3.2,
      minSpeed: 0.28,
      maxSpeed: 0.9,
      goldTintChance: 0.25,
    });
    gallerySnow.init();

    // Initialize Lightbox
    lightbox = new global.NoelPhotoLightbox({
      getPhotoUrl,
      formatDate,
      onSetFeatured: handleSetFeatured,
      onRequestDelete: handleRequestDelete,
    });

    bindEvents();

    // Initialize Christmas Music Player widget
    if (global.ChristmasMusic) {
      global.ChristmasMusic.bindMusicWidget({
        rootEl: 'christmasMusicWidget',
        playBtn: 'musicPlayBtn',
        prevBtn: 'musicPrevBtn',
        nextBtn: 'musicNextBtn',
        titleEl: 'musicTrackTitle',
        subEl: 'musicTrackSub',
        volEl: 'musicVolumeSlider',
        fileInput: 'musicFileInput',
        uploadBtn: 'musicUploadBtn',
        trackListEl: 'musicTrackList',
        headerBtn: 'headerMusicBtn',
      });
      const expandBtn = document.getElementById('musicExpandBtn');
      const drawer = document.getElementById('musicDrawer');
      if (expandBtn && drawer) {
        expandBtn.addEventListener('click', () => drawer.classList.toggle('hidden'));
      }
    }

    try {
      await DB.openDB();
      await reloadPhotosAndRender();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Lỗi khởi tạo bộ nhớ IndexedDB',
        message: err.message || 'Trình duyệt không cho phép truy cập IndexedDB trong chế độ hiện tại.',
        duration: 7000,
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
