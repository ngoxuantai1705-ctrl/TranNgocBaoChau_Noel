/**
 * MAGIC CHRISTMAS TREE — Main Interactive Controller
 * Classic script compatible with BOTH file:// and http://localhost/https://
 * Connects 3D Particle Universe (Three.js WebGL + 3D Canvas Fallback) + MediaPipe Hand Tracking
 * + Wish Ornaments + 3D Messages + Super Magic Mode + Mouse/Touch Controls.
 */
(function (global) {
  'use strict';

  const NS = global.MagicTreeApp || {};
  const { SPECIAL_3D_MESSAGES, STYLE_LABELS, loadWishes, saveWishes, createWish } = NS.Wishes;
  const magicSound = NS.sound;

  const PINCH_HOLD_MS = 45;
  const PINCH_RELEASE_GRACE_MS = 85;
  const ONE_FINGER_RELEASE_GRACE_MS = 100;
  const POST_PINCH_GUARD_MS = 220;
  const SUPER_MAGIC_CHARGE_MS = 380;
  const SUPER_MAGIC_DURATION_MS = 6200;
  const PINCH_CIRCUMFERENCE = 2 * Math.PI * 24;
  const SUPER_CIRCUMFERENCE = 2 * Math.PI * 50;

  const GESTURE_META = {
    NONE: { label: 'SẴN SÀNG', icon: '✦', guideKey: null },
    MOVE: { label: 'DI CHUYỂN', icon: '↔', guideKey: 'MOVE' },
    OPEN_PALM: { label: 'XÒE TAY', icon: '🖐', guideKey: 'OPEN_PALM' },
    FIST: { label: 'NẮM TAY', icon: '✊', guideKey: 'FIST' },
    ONE_FINGER: { label: '1 NGÓN TAY', icon: '☝', guideKey: 'ONE_FINGER' },
    PINCH: { label: 'CHỤM NGÓN', icon: '🤏', guideKey: 'PINCH' },
    TWO_HANDS: { label: 'HAI TAY', icon: '🙌', guideKey: 'TWO_HANDS' },
    TWO_OPEN_PALMS: { label: 'SIÊU PHÉP THUẬT', icon: '⚡', guideKey: 'TWO_HANDS' },
  };

  const state = {
    wishes: [],
    photos: [],
    photoUrls: new Map(),
    orbitCardEls: new Map(),
    photosActive: false,
    photosOpenedByGesture: false,
    oneFingerReleaseSince: 0,

    currentWishIndex: 0,
    currentMode: 'tree',
    current3DMessageIdx: 0,
    cameraActive: false,

    lastModeChangeAt: 0,

    pinchTargetId: null,
    pinchTargetSince: 0,
    pinchCooldownUntil: 0,
    wishOpenedByPinch: false,
    pinchReleaseSince: 0,
    postPinchGuardUntil: 0,

    twoOpenStartAt: 0,
    superExplosionTriggered: false,
    superMagicActive: false,
    superMagicTimeout: null,
    skyWishInterval: null,

    selectedColor: '#ff1e56',
    selectedStyle: 'classic',
  };

  const dom = {};
  let scene3D = null;
  let handTracker = null;

  function cacheDom() {
    dom.canvasContainer = document.getElementById('magicCanvasContainer');
    dom.webglFallback = document.getElementById('webglFallback');
    dom.webglFallbackText = document.getElementById('webglFallbackText');
    dom.skyWishesLayer = document.getElementById('skyWishesLayer');

    dom.openMessageBtn = document.getElementById('openMessageBtn');
    dom.openAddWishBtn = document.getElementById('openAddWishBtn');
    dom.wishCountBadge = document.getElementById('wishCountBadge');
    dom.toggleGuideBtn = document.getElementById('toggleGuideBtn');
    dom.toggleSoundBtn = document.getElementById('toggleSoundBtn');
    dom.soundIcon = document.getElementById('soundIcon');
    dom.topCameraBtn = document.getElementById('topCameraBtn');
    dom.topCamDot = document.getElementById('topCamDot');
    dom.topCamLabel = document.getElementById('topCamLabel');

    dom.magicBanner = document.getElementById('magicBanner');
    dom.magicBannerKicker = document.getElementById('magicBannerKicker');
    dom.magicBannerTitle = document.getElementById('magicBannerTitle');

    dom.pinchCursor = document.getElementById('handPinchCursor');
    dom.pinchProgressCircle = document.getElementById('pinchProgressCircle');
    dom.pinchCursorLabel = document.getElementById('pinchCursorLabel');
    dom.superMagicCharge = document.getElementById('superMagicCharge');
    dom.superChargeCircle = document.getElementById('superChargeCircle');

    dom.gestureGuidePanel = document.getElementById('gestureGuidePanel');
    dom.activeGesturePill = document.getElementById('activeGesturePill');
    dom.activeGestureIcon = document.getElementById('activeGestureIcon');
    dom.activeGestureText = document.getElementById('activeGestureText');
    dom.gestureItems = document.querySelectorAll('.gesture-item');

    dom.cameraStatusDot = document.getElementById('cameraStatusDot');
    dom.cameraStatusText = document.getElementById('cameraStatusText');
    dom.toggleCameraBtn = document.getElementById('toggleCameraBtn');
    dom.webcamVideo = document.getElementById('webcamVideo');
    dom.cameraOverlayCanvas = document.getElementById('cameraOverlayCanvas');
    dom.cameraPlaceholder = document.getElementById('cameraPlaceholder');
    dom.cameraGestureBadge = document.getElementById('cameraGestureBadge');
    dom.cameraGestureIcon = document.getElementById('cameraGestureIcon');
    dom.cameraGestureName = document.getElementById('cameraGestureName');

    dom.interactionModeHint = document.getElementById('interactionModeHint');
    dom.dockChips = document.querySelectorAll('.dock-chip');
    dom.dockPhotoCount = document.getElementById('dockPhotoCount');
    dom.emptyPhotosPill = document.getElementById('emptyPhotosPill');
    dom.closeEmptyPhotosBtn = document.getElementById('closeEmptyPhotosBtn');
    dom.orbitingPhotosLayer = document.getElementById('orbitingPhotosLayer');
    dom.treePhotoLightbox = document.getElementById('treePhotoLightbox');
    dom.treePhotoLightboxImg = document.getElementById('treePhotoLightboxImg');
    dom.treePhotoLightboxTitle = document.getElementById('treePhotoLightboxTitle');
    dom.treePhotoLightboxMeta = document.getElementById('treePhotoLightboxMeta');

    dom.messagePanel = document.getElementById('messagePanel');
    dom.presetMsgBtns = document.querySelectorAll('.preset-msg-btn');
    dom.customMessageForm = document.getElementById('customMessageForm');
    dom.customMessageInput = document.getElementById('customMessageInput');
    dom.cycleMessageBtn = document.getElementById('cycleMessageBtn');
    dom.returnToTreeBtn = document.getElementById('returnToTreeBtn');

    dom.addWishModal = document.getElementById('addWishModal');
    dom.addWishForm = document.getElementById('addWishForm');
    dom.wishTextInput = document.getElementById('wishTextInput');
    dom.wishAuthorInput = document.getElementById('wishAuthorInput');
    dom.colorSwatches = document.querySelectorAll('.color-swatch');
    dom.stylePills = document.querySelectorAll('.style-pill');

    dom.wishCardModal = document.getElementById('wishCardModal');
    dom.wishCardBackdrop = document.getElementById('wishCardBackdrop');
    dom.wishEnvelope = document.getElementById('wishEnvelope');
    dom.wishCardGlow = document.getElementById('wishCardGlow');
    dom.wishCardOrbDot = document.getElementById('wishCardOrbDot');
    dom.wishCardBadge = document.getElementById('wishCardBadge');
    dom.wishCardText = document.getElementById('wishCardText');
    dom.wishCardAuthor = document.getElementById('wishCardAuthor');
    dom.wishCardStyleTag = document.getElementById('wishCardStyleTag');
    dom.wishCardPinchHint = document.getElementById('wishCardPinchHint');
    dom.closeWishCardBtn = document.getElementById('closeWishCardBtn');
    dom.prevWishCardBtn = document.getElementById('prevWishCardBtn');
    dom.nextWishCardBtn = document.getElementById('nextWishCardBtn');

    dom.toastContainer = document.getElementById('magicToastContainer');
  }

  function showToast(message, variant = 'info', duration = 3800) {
    if (!dom.toastContainer) return;
    const el = document.createElement('div');
    el.className = `magic-toast magic-toast--${variant}`;
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, duration);
  }

  function setBanner({ kicker, title, isSuper = false }) {
    if (kicker) dom.magicBannerKicker.textContent = kicker;
    if (title) dom.magicBannerTitle.textContent = title;
    dom.magicBanner.classList.toggle('is-super', Boolean(isSuper));
    dom.magicBanner.classList.remove('is-flash');
    void dom.magicBanner.offsetWidth;
    dom.magicBanner.classList.add('is-flash');
  }

  function updateActiveDock(mode) {
    dom.dockChips.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === mode);
    });
  }

  function highlightGestureUI(gestureKey) {
    const meta = GESTURE_META[gestureKey] || GESTURE_META.NONE;
    dom.activeGestureIcon.textContent = meta.icon;
    dom.activeGestureText.textContent = meta.label;
    dom.activeGesturePill.classList.toggle('is-detected', gestureKey !== 'NONE');

    dom.gestureItems.forEach((item) => {
      item.classList.toggle('is-active', Boolean(meta.guideKey && item.dataset.gesture === meta.guideKey));
    });

    if (state.cameraActive) {
      dom.cameraGestureBadge.classList.remove('hidden');
      dom.cameraGestureIcon.textContent = meta.icon;
      dom.cameraGestureName.textContent =
        gestureKey === 'NONE' ? 'Đưa bàn tay vào khung hình...' : `Nhận diện: ${meta.label}`;
    }
  }

  function stopSuperMagicEffects() {
    state.superMagicActive = false;
    if (state.superMagicTimeout) {
      clearTimeout(state.superMagicTimeout);
      state.superMagicTimeout = null;
    }
    if (state.skyWishInterval) {
      clearInterval(state.skyWishInterval);
      state.skyWishInterval = null;
    }
    dom.skyWishesLayer.innerHTML = '';
  }

  function spawnSkyWishPill(text) {
    const pill = document.createElement('div');
    pill.className = 'sky-wish-pill';
    pill.textContent = `✦ ${text}`;
    pill.style.left = `${14 + Math.random() * 72}%`;
    pill.style.top = `${24 + Math.random() * 54}%`;
    dom.skyWishesLayer.appendChild(pill);
    setTimeout(() => pill.remove(), 6300);
  }

  function enterTreeMode(fromGesture = false) {
    stopSuperMagicEffects();
    setPhotoShowcaseActive(false);
    state.currentMode = 'tree';
    scene3D.setMode('tree');
    updateActiveDock('tree');
    setBanner({
      kicker: fromGesture ? 'CỬ CHỈ: NẮM TAY • TÁI TẠO PHÉP MÀU' : 'CÂY THÔNG GIÁNG SINH PHÉP THUẬT',
      title: 'TIN VÀO PHÉP MÀU GIÁNG SINH!',
      isSuper: false,
    });
    magicSound.playReform();
  }

  function enterGalaxyMode(fromGesture = false) {
    stopSuperMagicEffects();
    setPhotoShowcaseActive(false);
    state.currentMode = 'galaxy';
    scene3D.setMode('galaxy');
    updateActiveDock('galaxy');
    setBanner({
      kicker: fromGesture ? 'CỬ CHỈ: XÒE TAY • BÙNG NỔ NGÂN HÀ' : 'CHẾ ĐỘ DẢI NGÂN HÀ GIÁNG SINH',
      title: 'ĐỂ PHÉP MÀU GIÁNG SINH BẮT ĐẦU!',
      isSuper: false,
    });
    magicSound.playExplode();
  }

  function enter3DMessageMode(message) {
    stopSuperMagicEffects();
    setPhotoShowcaseActive(false);
    const phrase = (message || SPECIAL_3D_MESSAGES[state.current3DMessageIdx]).trim().toUpperCase();
    state.currentMode = 'text';
    scene3D.setMode('text', { message: phrase });
    updateActiveDock('text');

    dom.presetMsgBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.message === phrase);
    });

    setBanner({
      kicker: 'HIỆU ỨNG LỜI CHÚC HẠT 3D',
      title: phrase,
      isSuper: false,
    });
    magicSound.playChime();
  }

  /* ========================================================================
     Personal IndexedDB Photos Showcase on Tree (Triggered by 1 Finger!)
     ======================================================================== */

  async function loadUserPhotosFromIndexedDB() {
    if (!global.NoelPhotoDB) return;
    try {
      await global.NoelPhotoDB.openDB();
      const records = await global.NoelPhotoDB.getAllPhotos();

      // Revoke stale Object URLs cleanly
      const validIds = new Set(records.map((r) => r.id));
      for (const [id, url] of state.photoUrls.entries()) {
        if (!validIds.has(id)) {
          URL.revokeObjectURL(url);
          state.photoUrls.delete(id);
        }
      }

      const items = records
        .filter((r) => r && r.blob instanceof Blob)
        .map((r) => {
          let url = state.photoUrls.get(r.id);
          if (!url) {
            url = URL.createObjectURL(r.blob);
            state.photoUrls.set(r.id, url);
          }
          return {
            id: r.id,
            name: r.name || 'Kỷ niệm Giáng Sinh',
            width: r.width,
            height: r.height,
            isFeatured: Boolean(r.isFeatured),
            createdAt: r.createdAt,
            url,
          };
        });

      state.photos = items;
      if (dom.dockPhotoCount) {
        dom.dockPhotoCount.textContent = `(${items.length})`;
      }
      if (scene3D && typeof scene3D.setPhotos === 'function') {
        scene3D.setPhotos(items);
      }
      buildOrbitingPhotoCards(items);
    } catch (_) {
      // IndexedDB may be unavailable in restricted private contexts
    }
  }

  /**
   * Builds real native <img> Christmas Polaroid DOM cards so every floating photo
   * orbiting the Christmas Tree renders at 100% Retina original sharpness without blocking the tree!
   */
  function buildOrbitingPhotoCards(items) {
    if (!dom.orbitingPhotosLayer) return;
    dom.orbitingPhotosLayer.innerHTML = '';
    state.orbitCardEls.clear();

    const list = Array.isArray(items) ? items.slice(0, 18) : [];
    for (const photo of list) {
      const card = document.createElement('div');
      card.className = `orbit-photo-card${photo.isFeatured ? ' is-featured' : ''}`;
      card.style.display = 'none';

      const img = document.createElement('img');
      img.className = 'orbit-photo-card__img';
      img.src = photo.url;
      img.alt = photo.name || 'Ảnh kỷ niệm Giáng Sinh';
      img.decoding = 'async';
      img.draggable = false;
      card.appendChild(img);

      if (photo.isFeatured) {
        const star = document.createElement('span');
        star.className = 'orbit-photo-card__star';
        star.textContent = '★';
        card.appendChild(star);
      }

      const cap = document.createElement('div');
      cap.className = 'orbit-photo-card__caption';
      cap.textContent = `❄ ${photo.name || 'Kỷ niệm Giáng Sinh'}`;
      card.appendChild(cap);

      card.addEventListener('click', (e) => {
        e.stopPropagation();
        openTreePhotoLightbox(photo);
      });

      dom.orbitingPhotosLayer.appendChild(card);
      state.orbitCardEls.set(photo.id, card);
    }
  }

  function syncOrbitingPhotoCardsLoop() {
    global.requestAnimationFrame(syncOrbitingPhotoCardsLoop);
    if (!scene3D || !scene3D.getProjectedPhotoRing || state.orbitCardEls.size === 0) return;

    const projected = scene3D.getProjectedPhotoRing();
    if (projected.length === 0) {
      for (const el of state.orbitCardEls.values()) {
        if (el.style.display !== 'none') el.style.display = 'none';
      }
      return;
    }

    const seen = new Set();
    for (const item of projected) {
      const el = state.orbitCardEls.get(item.id);
      if (!el) continue;
      seen.add(item.id);
      el.style.display = 'flex';
      el.style.zIndex = String(item.zIndex);
      el.style.opacity = item.opacity.toFixed(3);
      el.style.transform = `translate3d(${item.sx.toFixed(1)}px, ${item.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${item.scale.toFixed(3)})`;
    }
    for (const [id, el] of state.orbitCardEls.entries()) {
      if (!seen.has(id) && el.style.display !== 'none') {
        el.style.display = 'none';
      }
    }
  }

  function setPhotoShowcaseActive(active, fromGesture = false) {
    state.photosActive = Boolean(active);
    state.photosOpenedByGesture = Boolean(active && fromGesture);
    state.oneFingerReleaseSince = 0;

    if (scene3D && typeof scene3D.setPhotoShowcase === 'function') {
      scene3D.setPhotoShowcase(state.photosActive && state.photos.length > 0);
    }

    if (dom.emptyPhotosPill) {
      dom.emptyPhotosPill.classList.toggle('hidden', !(state.photosActive && state.photos.length === 0));
    }

    if (state.photosActive) {
      updateActiveDock('photos');
    } else if (state.currentMode) {
      updateActiveDock(state.currentMode);
    }
  }

  function enterPhotoShowcaseMode(fromGesture = false) {
    stopSuperMagicEffects();
    if (state.currentMode !== 'tree') {
      state.currentMode = 'tree';
      scene3D.setMode('tree');
    }
    setPhotoShowcaseActive(true, fromGesture);

    if (state.photos.length > 0) {
      setBanner({
        kicker: fromGesture
          ? `CỬ CHỈ: 1 NGÓN TAY • ${state.photos.length} ẢNH KỶ NIỆM`
          : `KỶ NIỆM GIÁNG SINH • ${state.photos.length} ẢNH`,
        title: 'NHỮNG KỶ NIỆM GIÁNG SINH DIỆU KỲ!',
        isSuper: false,
      });
      magicSound.playWishOpen();
    } else {
      setBanner({
        kicker: fromGesture ? 'CỬ CHỈ: 1 NGÓN TAY • CHƯA CÓ ẢNH' : 'KỶ NIỆM GIÁNG SINH',
        title: 'HÃY THÊM ẢNH ĐỂ BAY QUANH CÂY THÔNG!',
        isSuper: false,
      });
      magicSound.playChime();
    }
  }

  function openTreePhotoLightbox(photo) {
    if (!photo || !dom.treePhotoLightbox) return;
    dom.treePhotoLightboxImg.src = photo.url;
    dom.treePhotoLightboxImg.alt = photo.name;
    dom.treePhotoLightboxTitle.textContent = photo.name || 'Kỷ niệm Giáng Sinh';
    const dims = photo.width && photo.height ? `${photo.width}×${photo.height}px` : '';
    dom.treePhotoLightboxMeta.textContent = [dims, photo.isFeatured ? '★ Ảnh đại diện chính' : ''].filter(Boolean).join(' • ');
    openModal(dom.treePhotoLightbox);
    magicSound.playChime();
  }

  function triggerSuperExplosionPreview() {
    scene3D.triggerShockwave(0xff4ecd, 18);
    scene3D.triggerShockwave(0x00f0ff, 14);
    for (let i = 0; i < 4; i++) {
      setTimeout(() => scene3D && scene3D.spawnFirework(), i * 160);
    }
    setBanner({
      kicker: 'HAI TAY XÒE • SIÊU BÙNG NỔ GIÁNG SINH',
      title: 'GIÁNG SINH AN LÀNH 2026!',
      isSuper: true,
    });
    magicSound.playExplode();
  }

  function activateSuperMagicMode() {
    if (state.superMagicActive) return;

    stopSuperMagicEffects();
    setPhotoShowcaseActive(false);
    state.superMagicActive = true;
    state.currentMode = 'super';
    scene3D.setMode('super');
    updateActiveDock('super');
    dom.superMagicCharge.classList.add('hidden');

    setBanner({
      kicker: '✦ CHẾ ĐỘ SIÊU PHÉP THUẬT ĐÃ KÍCH HOẠT ✦',
      title: 'ĐÂY CHÍNH LÀ PHÉP MÀU GIÁNG SINH!',
      isSuper: true,
    });

    magicSound.playSuperMagic();

    const pool = [...state.wishes.map((w) => w.text), ...SPECIAL_3D_MESSAGES];
    let idx = 0;

    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (state.superMagicActive) {
          spawnSkyWishPill(pool[idx++ % pool.length]);
        }
      }, i * 380);
    }

    state.skyWishInterval = setInterval(() => {
      if (!state.superMagicActive) return;
      spawnSkyWishPill(pool[idx++ % pool.length]);
      scene3D.spawnFirework();
    }, 1150);

    state.superMagicTimeout = setTimeout(() => {
      if (state.superMagicActive) {
        enterTreeMode(false);
        showToast('✨ Các hạt ánh sáng đã hội tụ trở lại thành Cây Thông Noel!', 'gold');
      }
    }, SUPER_MAGIC_DURATION_MS);
  }

  function syncWishesToScene() {
    dom.wishCountBadge.textContent = String(state.wishes.length);
    if (scene3D) {
      scene3D.setWishes(state.wishes);
    }
  }

  function openWishCardById(wishId, options = {}) {
    const idx = state.wishes.findIndex((w) => w.id === wishId);
    if (idx === -1) return;
    openWishCardAtIndex(idx, options);
  }

  function openWishCardAtIndex(idx, options = {}) {
    if (state.wishes.length === 0) return;
    state.currentWishIndex = (idx + state.wishes.length) % state.wishes.length;
    const wish = state.wishes[state.currentWishIndex];

    const fromPinch = Boolean(options.fromPinch);
    state.wishOpenedByPinch = fromPinch;
    state.pinchReleaseSince = 0;

    dom.wishCardOrbDot.style.background = wish.color;
    dom.wishCardOrbDot.style.boxShadow = `0 0 18px ${wish.color}`;
    dom.wishCardGlow.style.background = `radial-gradient(circle, ${wish.color}66, rgba(255,215,0,0.22), transparent 72%)`;

    dom.wishCardBadge.textContent = `LỜI CHÚC GIÁNG SINH ${state.currentWishIndex + 1} / ${state.wishes.length}`;
    dom.wishCardText.textContent = `“${wish.text}”`;
    dom.wishCardAuthor.textContent = `— ${wish.author}`;
    dom.wishCardStyleTag.textContent = STYLE_LABELS[wish.style] || STYLE_LABELS.classic;
    if (dom.wishCardPinchHint) {
      dom.wishCardPinchHint.classList.toggle('hidden', !fromPinch);
    }

    dom.wishCardModal.classList.remove('hidden');
    dom.wishEnvelope.style.animation = 'none';
    void dom.wishEnvelope.offsetWidth;
    dom.wishEnvelope.style.animation = '';

    if (scene3D) scene3D.celebrateOrnament(wish.id);
    magicSound.playWishOpen();
  }

  function closeWishCard() {
    dom.wishCardModal.classList.add('hidden');
    state.wishOpenedByPinch = false;
    state.pinchReleaseSince = 0;
    if (dom.wishCardPinchHint) {
      dom.wishCardPinchHint.classList.add('hidden');
    }
    if (scene3D) scene3D.selectedOrnamentId = null;
  }

  function releasePinchWishBackToTree(timestamp) {
    closeWishCard();
    resetPinchCursor();
    state.postPinchGuardUntil = timestamp + POST_PINCH_GUARD_MS;
    state.lastModeChangeAt = timestamp;
    if (state.currentMode !== 'tree') {
      enterTreeMode(false);
    } else {
      scene3D.triggerShockwave(0xffd700, 10);
      setBanner({
        kicker: 'THẾ GIỚI GIÁNG SINH DIỆU KỲ',
        title: 'TIN VÀO PHÉP MÀU GIÁNG SINH!',
        isSuper: false,
      });
    }
  }

  function resetPinchCursor() {
    dom.pinchCursor.classList.add('hidden');
    dom.pinchCursor.classList.remove('is-locking');
    dom.pinchProgressCircle.style.strokeDashoffset = String(PINCH_CIRCUMFERENCE);
    state.pinchTargetId = null;
    state.pinchTargetSince = 0;
    if (scene3D) scene3D.setHoveredOrnament(null);
  }

  function resetSuperCharge() {
    state.twoOpenStartAt = 0;
    state.superExplosionTriggered = false;
    dom.superMagicCharge.classList.add('hidden');
    dom.superChargeCircle.style.strokeDashoffset = String(SUPER_CIRCUMFERENCE);
  }

  function handleHandFrame(frame) {
    const { handsCount, gesture, handX, handY, pinchX, pinchY, twoHandSpan, timestamp } = frame;

    highlightGestureUI(gesture);

    // If a Wish Card was opened via PINCH, releasing the pinch (hand returns to normal)
    // automatically closes the Wish Card and returns smoothly to the Christmas Tree!
    if (state.wishOpenedByPinch) {
      if (gesture === 'PINCH' && handsCount === 1) {
        // Still holding pinch to read the wish card — keep card open steadily
        state.pinchReleaseSince = 0;
        dom.pinchCursor.classList.add('hidden');
        return;
      }
      if (!state.pinchReleaseSince) {
        state.pinchReleaseSince = timestamp;
      }
      if (timestamp - state.pinchReleaseSince >= PINCH_RELEASE_GRACE_MS) {
        releasePinchWishBackToTree(timestamp);
      }
      return;
    }

    // If Personal Photos Showcase was opened via ONE_FINGER gesture:
    // keep crisp Polaroid cards orbiting around the Christmas Tree while holding 1 finger,
    // rotate the 3D photo ring smoothly with hand motion, and retract when finger lowers!
    if (state.photosOpenedByGesture) {
      if (gesture === 'ONE_FINGER' && handsCount === 1) {
        state.oneFingerReleaseSince = 0;
        const normX = (handX - 0.5) * 2;
        const normY = (0.5 - handY) * 2;
        scene3D.applyHandMotion(normX, normY);
        return;
      }
      if (!state.oneFingerReleaseSince) {
        state.oneFingerReleaseSince = timestamp;
      }
      if (timestamp - state.oneFingerReleaseSince >= ONE_FINGER_RELEASE_GRACE_MS) {
        setPhotoShowcaseActive(false);
        state.postPinchGuardUntil = timestamp + POST_PINCH_GUARD_MS;
        setBanner({
          kicker: 'THẾ GIỚI GIÁNG SINH DIỆU KỲ',
          title: 'TIN VÀO PHÉP MÀU GIÁNG SINH!',
          isSuper: false,
        });
      }
      return;
    }

    if (handsCount === 0 || gesture === 'NONE') {
      resetPinchCursor();
      resetSuperCharge();
      return;
    }

    // GESTURE 4: Smooth Hand Movement (Tree Rotation + Parallax + Camera Elevation)
    const normX = (handX - 0.5) * 2;
    const normY = (0.5 - handY) * 2;
    if (gesture !== 'PINCH') {
      scene3D.applyHandMotion(normX, normY);
    }

    // GESTURE 5: TWO HANDS (Zoom + Super Christmas Explosion + Super Magic Mode)
    if (handsCount >= 2) {
      resetPinchCursor();

      const normalizedSpan = Math.max(0, Math.min(1, (twoHandSpan - 0.14) / 0.56));
      scene3D.setTargetScale(0.65 + normalizedSpan * 1.15);

      if (gesture === 'TWO_OPEN_PALMS' && !state.superMagicActive) {
        if (!state.twoOpenStartAt) {
          state.twoOpenStartAt = timestamp;
        }
        if (!state.superExplosionTriggered) {
          state.superExplosionTriggered = true;
          triggerSuperExplosionPreview();
        }

        const elapsed = timestamp - state.twoOpenStartAt;
        const progress = Math.min(1, elapsed / SUPER_MAGIC_CHARGE_MS);
        dom.superMagicCharge.classList.remove('hidden');
        dom.superChargeCircle.style.strokeDashoffset = String(SUPER_CIRCUMFERENCE * (1 - progress));

        if (progress >= 1) {
          resetSuperCharge();
          activateSuperMagicMode();
        }
      } else {
        resetSuperCharge();
      }
      return;
    }

    resetSuperCharge();

    // GESTURE 3: PINCH — Instant Effortless Wish Ornament Picker!
    if (gesture === 'PINCH') {
      const screenX = pinchX * global.innerWidth;
      const screenY = pinchY * global.innerHeight;

      dom.pinchCursor.classList.remove('hidden');
      dom.pinchCursor.style.left = `${screenX}px`;
      dom.pinchCursor.style.top = `${screenY}px`;

      // Generous magnetic lock (160px), or auto-pick closest visible wish ornament so pinch opens INSTANTLY!
      const hit =
        scene3D.pickOrnamentAtScreen(screenX, screenY, 165) ||
        scene3D.pickOrnamentAtScreen(screenX, screenY, 9999);

      if (hit) {
        scene3D.setHoveredOrnament(hit.wish.id);
        dom.pinchCursor.classList.add('is-locking');
        dom.pinchCursorLabel.textContent = 'ĐANG MỞ LỜI CHÚC...';

        if (state.pinchTargetId !== hit.wish.id) {
          state.pinchTargetId = hit.wish.id;
          state.pinchTargetSince = timestamp;
        }

        const dwell = Math.min(1, (timestamp - state.pinchTargetSince) / Math.max(1, PINCH_HOLD_MS));
        dom.pinchProgressCircle.style.strokeDashoffset = String(PINCH_CIRCUMFERENCE * (1 - dwell));

        if (dwell >= 1 && timestamp > state.pinchCooldownUntil) {
          state.pinchCooldownUntil = timestamp + 320;
          state.pinchTargetId = null;
          dom.pinchCursor.classList.add('hidden');
          openWishCardById(hit.wish.id, { fromPinch: true });
        }
      } else {
        scene3D.setHoveredOrnament(null);
        dom.pinchCursor.classList.remove('is-locking');
        dom.pinchCursorLabel.textContent = 'ĐƯA TỚI QUẢ CHÂU';
        dom.pinchProgressCircle.style.strokeDashoffset = String(PINCH_CIRCUMFERENCE);
        state.pinchTargetId = null;
      }
      return;
    }

    resetPinchCursor();

    // Brief guard after relaxing from Pinch so naturally uncurling fingers don't trigger Galaxy explosion
    if (timestamp < state.postPinchGuardUntil) {
      return;
    }

    // GESTURE: ONE FINGER — Float all personal IndexedDB photos around the Christmas Tree!
    if (gesture === 'ONE_FINGER' && !state.superMagicActive) {
      resetPinchCursor();
      closeWishCard();
      if (!state.photosActive) {
        enterPhotoShowcaseMode(true);
      }
      return;
    }

    // GESTURE 1: OPEN PALM (near-instant switching!)
    const cooldownOk = timestamp - state.lastModeChangeAt > 180;
    if (gesture === 'OPEN_PALM' && state.currentMode !== 'galaxy' && !state.superMagicActive && cooldownOk) {
      state.lastModeChangeAt = timestamp;
      closeWishCard();
      enterGalaxyMode(true);
      return;
    }

    // GESTURE 2: FIST
    if (gesture === 'FIST' && state.currentMode !== 'tree' && cooldownOk) {
      state.lastModeChangeAt = timestamp;
      closeWishCard();
      enterTreeMode(true);
    }
  }

  function handleCameraStatus({ state: status, text, error }) {
    dom.cameraStatusText.textContent = text || '';

    const applyDot = (dotEl) => {
      dotEl.classList.remove('is-loading', 'is-live', 'is-error');
      if (status === 'loading') dotEl.classList.add('is-loading');
      else if (status === 'live') dotEl.classList.add('is-live');
      else if (status === 'error') dotEl.classList.add('is-error');
    };

    applyDot(dom.cameraStatusDot);
    applyDot(dom.topCamDot);

    if (status === 'live') {
      state.cameraActive = true;
      dom.cameraPlaceholder.classList.add('hidden');
      dom.cameraGestureBadge.classList.remove('hidden');
      dom.toggleCameraBtn.textContent = 'Tắt Camera';
      dom.toggleCameraBtn.classList.add('is-live');
      dom.topCamLabel.textContent = 'Tắt Camera';
      dom.topCameraBtn.classList.add('is-live');
      dom.interactionModeHint.textContent =
        'Đang nhận diện cử chỉ bàn tay trực tiếp • Vẫn hỗ trợ chuột & cảm ứng';
      showToast('✋ Camera đã bật! Đưa bàn tay vào khung hình để điều khiển cây thông 3D.', 'success');
    } else if (status === 'loading') {
      dom.toggleCameraBtn.textContent = 'Đang tải...';
      dom.topCamLabel.textContent = 'Đang tải...';
    } else {
      state.cameraActive = false;
      resetPinchCursor();
      resetSuperCharge();
      highlightGestureUI('NONE');
      dom.cameraPlaceholder.classList.remove('hidden');
      dom.cameraGestureBadge.classList.add('hidden');
      dom.toggleCameraBtn.textContent = 'Bật Camera';
      dom.toggleCameraBtn.classList.remove('is-live');
      dom.topCamLabel.textContent = 'Bật Camera';
      dom.topCameraBtn.classList.remove('is-live');
      dom.interactionModeHint.textContent =
        'Chế độ Chuột/Cảm ứng: Kéo để xoay • Cuộn để phóng to • Nhấp quả châu để mở lời chúc';

      if (status === 'error' && error) {
        showToast(error, 'error', 6200);
      }
    }
  }

  async function toggleCamera() {
    if (!handTracker) return;
    if (handTracker.isActive()) {
      handTracker.stop();
      showToast('📷 Đã tắt hoàn toàn camera.', 'info', 2500);
    } else {
      await handTracker.start();
    }
  }

  function bindCanvasPointerControls() {
    const el = dom.canvasContainer;
    let isDragging = false;
    let pointerMoved = false;
    let lastX = 0;
    let lastY = 0;
    let pinchTouchDist = 0;

    el.addEventListener('pointerdown', (e) => {
      isDragging = true;
      pointerMoved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    });

    global.addEventListener('pointermove', (e) => {
      if (!scene3D) return;

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.hypot(dx, dy) > 4) pointerMoved = true;
        lastX = e.clientX;
        lastY = e.clientY;
        scene3D.addRotationDelta(dx * 0.0085, dy * 0.015);
        return;
      }

      if (!state.cameraActive || dom.pinchCursor.classList.contains('hidden')) {
        const photoHit = scene3D.pickPhotoAtScreen ? scene3D.pickPhotoAtScreen(e.clientX, e.clientY) : null;
        if (photoHit) {
          scene3D.setHoveredOrnament(null);
          el.classList.add('is-hovering-ornament');
          return;
        }
        const hit = scene3D.pickOrnamentAtScreen(e.clientX, e.clientY, 34);
        scene3D.setHoveredOrnament(hit ? hit.wish.id : null);
        el.classList.toggle('is-hovering-ornament', Boolean(hit));
      }
    });

    global.addEventListener('pointerup', (e) => {
      if (!isDragging) return;
      isDragging = false;
      if (!pointerMoved && scene3D) {
        const photoHit = scene3D.pickPhotoAtScreen ? scene3D.pickPhotoAtScreen(e.clientX, e.clientY) : null;
        if (photoHit) {
          openTreePhotoLightbox(photoHit.photo);
          return;
        }
        const hit = scene3D.pickOrnamentAtScreen(e.clientX, e.clientY, 44);
        if (hit) openWishCardById(hit.wish.id);
      }
    });

    el.addEventListener(
      'wheel',
      (e) => {
        if (!scene3D) return;
        e.preventDefault();
        scene3D.adjustScale(-e.deltaY * 0.0008);
      },
      { passive: false }
    );

    el.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 2) {
          pinchTouchDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      },
      { passive: true }
    );

    el.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 2 && scene3D) {
          const nextDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (pinchTouchDist > 0) {
            scene3D.adjustScale((nextDist - pinchTouchDist) * 0.003);
          }
          pinchTouchDist = nextDist;
        }
      },
      { passive: true }
    );
  }

  function openModal(el) {
    el.classList.remove('hidden');
  }

  function closeModal(el) {
    el.classList.add('hidden');
  }

  function bindUIEvents() {
    dom.toggleCameraBtn.addEventListener('click', toggleCamera);
    dom.topCameraBtn.addEventListener('click', toggleCamera);

    dom.toggleGuideBtn.addEventListener('click', () => {
      const collapsed = dom.gestureGuidePanel.classList.toggle('is-collapsed');
      dom.toggleGuideBtn.setAttribute('aria-pressed', String(!collapsed));
    });

    dom.toggleSoundBtn.addEventListener('click', () => {
      const next = dom.toggleSoundBtn.getAttribute('aria-pressed') !== 'true';
      dom.toggleSoundBtn.setAttribute('aria-pressed', String(next));
      magicSound.setEnabled(next);
      dom.soundIcon.textContent = next ? '♪' : '✕';
    });

    dom.dockChips.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        if (mode === 'tree') enterTreeMode(false);
        else if (mode === 'photos') {
          if (state.photosActive) enterTreeMode(false);
          else enterPhotoShowcaseMode(false);
        } else if (mode === 'galaxy') enterGalaxyMode(false);
        else if (mode === 'text') enter3DMessageMode(SPECIAL_3D_MESSAGES[state.current3DMessageIdx]);
        else if (mode === 'super') activateSuperMagicMode();
      });
    });

    if (dom.closeEmptyPhotosBtn) {
      dom.closeEmptyPhotosBtn.addEventListener('click', () => setPhotoShowcaseActive(false));
    }

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        const modalEl = document.getElementById(el.dataset.closeModal);
        if (modalEl) closeModal(modalEl);
      });
    });

    dom.openMessageBtn.addEventListener('click', () => openModal(dom.messagePanel));

    dom.presetMsgBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = btn.dataset.message;
        const foundIdx = SPECIAL_3D_MESSAGES.indexOf(msg);
        if (foundIdx >= 0) state.current3DMessageIdx = foundIdx;
        enter3DMessageMode(msg);
        closeModal(dom.messagePanel);
      });
    });

    dom.customMessageForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = dom.customMessageInput.value.trim();
      if (!val) return;
      enter3DMessageMode(val);
      dom.customMessageInput.value = '';
      closeModal(dom.messagePanel);
    });

    dom.cycleMessageBtn.addEventListener('click', () => {
      state.current3DMessageIdx = (state.current3DMessageIdx + 1) % SPECIAL_3D_MESSAGES.length;
      enter3DMessageMode(SPECIAL_3D_MESSAGES[state.current3DMessageIdx]);
    });

    dom.returnToTreeBtn.addEventListener('click', () => {
      enterTreeMode(false);
      closeModal(dom.messagePanel);
    });

    dom.openAddWishBtn.addEventListener('click', () => {
      openModal(dom.addWishModal);
      dom.wishTextInput.focus();
    });

    dom.colorSwatches.forEach((swatch) => {
      swatch.addEventListener('click', () => {
        state.selectedColor = swatch.dataset.color;
        dom.colorSwatches.forEach((s) => s.classList.toggle('is-selected', s === swatch));
      });
    });

    dom.stylePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.selectedStyle = pill.dataset.style;
        dom.stylePills.forEach((p) => p.classList.toggle('is-selected', p === pill));
      });
    });

    dom.addWishForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = dom.wishTextInput.value.trim();
      if (!text) return;

      const newWish = createWish({
        text,
        author: dom.wishAuthorInput.value,
        color: state.selectedColor,
        style: state.selectedStyle,
      });

      state.wishes.push(newWish);
      saveWishes(state.wishes);
      syncWishesToScene();

      dom.wishTextInput.value = '';
      dom.wishAuthorInput.value = '';
      closeModal(dom.addWishModal);

      if (state.currentMode !== 'tree') enterTreeMode(false);

      scene3D.celebrateOrnament(newWish.id);
      magicSound.playWishOpen();
      showToast('✦ Đã treo quả châu lời chúc mới lên Cây Thông Noel và lưu tự động!', 'gold', 4200);
    });

    dom.closeWishCardBtn.addEventListener('click', closeWishCard);
    dom.wishCardBackdrop.addEventListener('click', closeWishCard);
    dom.prevWishCardBtn.addEventListener('click', () => openWishCardAtIndex(state.currentWishIndex - 1));
    dom.nextWishCardBtn.addEventListener('click', () => openWishCardAtIndex(state.currentWishIndex + 1));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeWishCard();
        closeModal(dom.messagePanel);
        closeModal(dom.addWishModal);
        if (dom.treePhotoLightbox) closeModal(dom.treePhotoLightbox);
        if (state.photosActive) enterTreeMode(false);
      }
    });

    // Auto-refresh IndexedDB photos when returning from index.html tab
    global.addEventListener('focus', () => loadUserPhotosFromIndexedDB());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') loadUserPhotosFromIndexedDB();
    });

    const cleanupCamera = () => {
      if (handTracker) handTracker.stop();
      for (const url of state.photoUrls.values()) {
        URL.revokeObjectURL(url);
      }
    };
    global.addEventListener('pagehide', cleanupCamera);
    global.addEventListener('beforeunload', cleanupCamera);
  }

  function init() {
    cacheDom();
    state.wishes = loadWishes();
    dom.wishCountBadge.textContent = String(state.wishes.length);

    if (global.innerWidth <= 720) {
      dom.gestureGuidePanel.classList.add('is-collapsed');
      dom.toggleGuideBtn.setAttribute('aria-pressed', 'false');
    }

    try {
      scene3D = NS.createScene(dom.canvasContainer);
      syncWishesToScene();
      loadUserPhotosFromIndexedDB();
      global.requestAnimationFrame(syncOrbitingPhotoCardsLoop);
    } catch (err) {
      dom.webglFallback.classList.remove('hidden');
      dom.webglFallbackText.textContent = 'Không thể khởi tạo khung vẽ 3D. Vui lòng thử trình duyệt mới hơn.';
      console.error('MagicTree init error:', err);
      return;
    }

    handTracker = new NS.MagicHandTracker({
      videoEl: dom.webcamVideo,
      canvasEl: dom.cameraOverlayCanvas,
      onStatus: handleCameraStatus,
      onFrame: handleHandFrame,
    });

    bindCanvasPointerControls();
    bindUIEvents();

    // Initialize Always-Visible Christmas Music Box Widget + Topbar Toggle
    if (global.ChristmasMusic) {
      global.ChristmasMusic.bindMusicWidget({
        rootEl: 'magicMusicWidget',
        playBtn: 'magicMusicPlayBtn',
        prevBtn: 'magicMusicPrevBtn',
        nextBtn: 'magicMusicNextBtn',
        titleEl: 'magicMusicTitle',
        subEl: 'magicMusicSub',
        volEl: 'magicMusicVol',
        fileInput: 'magicMusicFileInput',
        uploadBtn: 'magicMusicUploadBtn',
        trackListEl: 'magicMusicTrackList',
        headerBtn: 'magicMusicToggleBtn',
      });

      const expandBtn = document.getElementById('magicMusicExpandBtn');
      const drawer = document.getElementById('magicMusicDrawer');
      if (expandBtn && drawer) {
        expandBtn.addEventListener('click', () => drawer.classList.toggle('hidden'));
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
