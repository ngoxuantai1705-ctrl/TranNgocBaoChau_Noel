/**
 * MediaPipe Hand Landmarker Engine (100% On-Device Local Processing)
 * - Classic script compatible with both file:// and http://localhost
 * - Loads official MediaPipe Tasks Vision (`vision_bundle.mjs`) with unpkg & classic `@mediapipe/hands` fallback
 * - Tracks up to 2 hands in real time, draws mirrored camera feed + bounding box + neon skeleton + 21 landmarks
 * - Classifies OPEN_PALM, FIST, PINCH, MOVE, TWO_HANDS, TWO_OPEN_PALMS with EMA smoothing & anti-jitter hysteresis
 */
(function (global) {
  'use strict';

  const NS = (global.MagicTreeApp = global.MagicTreeApp || {});

  const VISION_SOURCES = [
    {
      bundle: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
      wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    },
    {
      bundle: 'https://unpkg.com/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
      wasm: 'https://unpkg.com/@mediapipe/tasks-vision@0.10.14/wasm',
    },
  ];

  const MODEL_URL =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ];

  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function loadClassicScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Không thể tải script: ${src}`));
      document.head.appendChild(s);
    });
  }

  function classifySingleHand(landmarks, wasPinching = false) {
    const wrist = landmarks[0];
    const indexMcp = landmarks[5];
    const middleMcp = landmarks[9];
    const pinkyMcp = landmarks[17];

    const palmScale = Math.max(0.06, dist2D(wrist, middleMcp));

    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];

    const indexPip = landmarks[6];
    const middlePip = landmarks[10];
    const ringPip = landmarks[14];
    const pinkyPip = landmarks[18];

    const indexExtended = dist2D(wrist, indexTip) > dist2D(wrist, indexPip) * 1.14;
    const middleExtended = dist2D(wrist, middleTip) > dist2D(wrist, middlePip) * 1.14;
    const ringExtended = dist2D(wrist, ringTip) > dist2D(wrist, ringPip) * 1.12;
    const pinkyExtended = dist2D(wrist, pinkyTip) > dist2D(wrist, pinkyPip) * 1.12;
    const thumbExtended = dist2D(thumbTip, pinkyMcp) > palmScale * 0.9;

    const extendedCount =
      (indexExtended ? 1 : 0) +
      (middleExtended ? 1 : 0) +
      (ringExtended ? 1 : 0) +
      (pinkyExtended ? 1 : 0);

    const pinchDistNorm = dist2D(thumbTip, indexTip) / palmScale;

    const palmCenterX = 1 - (wrist.x + middleMcp.x + indexMcp.x + pinkyMcp.x) / 4;
    const palmCenterY = (wrist.y + middleMcp.y + indexMcp.y + pinkyMcp.y) / 4;

    const pinchX = 1 - (thumbTip.x + indexTip.x) * 0.5;
    const pinchY = (thumbTip.y + indexTip.y) * 0.5;

    let pose = 'NEUTRAL';

    // Hysteresis pinch threshold: triggers effortlessly at < 0.44, stays locked until > 0.54!
    const pinchThreshold = wasPinching ? 0.54 : 0.44;
    const notTightFist =
      middleExtended ||
      ringExtended ||
      pinkyExtended ||
      dist2D(wrist, middleTip) > palmScale * 0.96 ||
      dist2D(wrist, ringTip) > palmScale * 0.94;

    if (pinchDistNorm < pinchThreshold && notTightFist) {
      pose = 'PINCH';
    } else if (
      indexExtended &&
      !middleExtended &&
      !ringExtended &&
      !pinkyExtended &&
      pinchDistNorm >= 0.42 &&
      dist2D(wrist, indexTip) > dist2D(wrist, indexPip) * 1.16
    ) {
      pose = 'ONE_FINGER';
    } else if (extendedCount === 4 && thumbExtended) {
      pose = 'OPEN_PALM';
    } else if (
      extendedCount === 0 &&
      dist2D(wrist, indexTip) < palmScale * 1.24 &&
      dist2D(wrist, middleTip) < palmScale * 1.24 &&
      dist2D(wrist, ringTip) < palmScale * 1.22
    ) {
      pose = 'FIST';
    }

    return {
      pose,
      palmX: palmCenterX,
      palmY: palmCenterY,
      pinchX,
      pinchY,
      pinchDistNorm,
      palmScale,
    };
  }

  class MagicHandTracker {
    constructor({ videoEl, canvasEl, onStatus, onFrame }) {
      this.videoEl = videoEl;
      this.canvasEl = canvasEl;
      this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
      this.onStatus = onStatus || (() => {});
      this.onFrame = onFrame || (() => {});

      this.backend = null; // 'tasks-vision' | 'legacy-hands'
      this.landmarker = null;
      this.legacyHands = null;
      this.legacyBusy = false;
      this.latestHands = [];

      this.stream = null;
      this.running = false;
      this.rafId = null;
      this.lastVideoTime = -1;

      // EMA smoothed hand coordinates
      this.smoothHandX = 0.5;
      this.smoothHandY = 0.5;
      this.smoothPinchX = 0.5;
      this.smoothPinchY = 0.5;
      this.smoothTwoHandSpan = 0.35;
      this.hasInitializedSmooth = false;

      // Hysteresis debounce
      this.candidateGesture = 'NONE';
      this.candidateSince = 0;
      this.stableGesture = 'NONE';
      this.lastHandSeenAt = 0;

      this.loop = this.loop.bind(this);
    }

    isActive() {
      return this.running;
    }

    async ensureModelLoaded() {
      if (this.landmarker || this.legacyHands) return;

      this.onStatus({ state: 'loading', text: 'Đang tải MediaPipe AI...' });

      // 1. Try official MediaPipe Tasks Vision (`vision_bundle.mjs`)
      for (const src of VISION_SOURCES) {
        try {
          const visionPkg = await import(src.bundle);
          const FilesetResolver = visionPkg.FilesetResolver || (visionPkg.default && visionPkg.default.FilesetResolver);
          const HandLandmarker = visionPkg.HandLandmarker || (visionPkg.default && visionPkg.default.HandLandmarker);
          if (!FilesetResolver || !HandLandmarker) continue;

          const fileset = await FilesetResolver.forVisionTasks(src.wasm);
          try {
            this.landmarker = await HandLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.55,
              minHandPresenceConfidence: 0.52,
              minTrackingConfidence: 0.52,
            });
          } catch (_) {
            this.landmarker = await HandLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.55,
              minHandPresenceConfidence: 0.52,
              minTrackingConfidence: 0.52,
            });
          }

          this.backend = 'tasks-vision';
          return;
        } catch (_) {
          // Try next CDN source
        }
      }

      // 2. Fallback to classic `@mediapipe/hands` script (works in older browsers too)
      if (!global.Hands) {
        await loadClassicScript('https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js');
      }
      if (global.Hands) {
        this.legacyHands = new global.Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });
        this.legacyHands.setOptions({
          maxNumHands: 2,
          modelComplexity: 1,
          minDetectionConfidence: 0.58,
          minTrackingConfidence: 0.55,
        });
        this.legacyHands.onResults((results) => {
          this.latestHands =
            results && Array.isArray(results.multiHandLandmarks) ? results.multiHandLandmarks : [];
          this.legacyBusy = false;
        });
        this.backend = 'legacy-hands';
        return;
      }

      throw new Error('Không thể tải mô hình MediaPipe Hand Landmarker. Hãy kiểm tra kết nối mạng.');
    }

    async start() {
      if (this.running) return true;

      if (!global.navigator || !global.navigator.mediaDevices || !global.navigator.mediaDevices.getUserMedia) {
        this.onStatus({
          state: 'error',
          text: 'Cần chạy qua localhost để bật Camera',
          error:
            'Trình duyệt chỉ cho phép bật Webcam trên http://localhost hoặc HTTPS. Hãy chạy "python3 -m http.server 8000" rồi mở http://localhost:8000/magic-tree.html — hoặc tiếp tục điều khiển bằng chuột/cảm ứng ngay bây giờ!',
        });
        return false;
      }

      try {
        this.onStatus({ state: 'loading', text: 'Đang xin quyền Camera...' });

        const stream = await global.navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 480 },
            height: { ideal: 300 },
            frameRate: { ideal: 60, min: 24 },
          },
          audio: false,
        });

        this.stream = stream;
        this.videoEl.srcObject = stream;
        await this.videoEl.play();

        await this.ensureModelLoaded();

        this.running = true;
        this.lastVideoTime = -1;
        this.latestHands = [];
        this.legacyBusy = false;
        this.hasInitializedSmooth = false;
        this.candidateGesture = 'NONE';
        this.stableGesture = 'NONE';

        this.onStatus({ state: 'live', text: 'Camera đang theo dõi' });
        this.rafId = global.requestAnimationFrame(this.loop);
        return true;
      } catch (err) {
        this.stop();
        let friendly = err && err.message ? err.message : 'Không thể khởi động Camera.';
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          friendly = 'Bạn đã từ chối quyền Camera. Bạn vẫn có thể điều khiển đầy đủ bằng chuột hoặc cảm ứng.';
        } else if (err && err.name === 'NotFoundError') {
          friendly = 'Không tìm thấy thiết bị Camera trên máy này.';
        }
        this.onStatus({ state: 'error', text: 'Camera chưa khả dụng', error: friendly });
        return false;
      }
    }

    stop() {
      this.running = false;
      if (this.rafId) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.stream) {
        for (const track of this.stream.getTracks()) {
          track.stop();
        }
        this.stream = null;
      }
      if (this.videoEl) {
        this.videoEl.pause();
        this.videoEl.srcObject = null;
      }
      if (this.ctx && this.canvasEl) {
        this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
      }
      this.latestHands = [];
      this.candidateGesture = 'NONE';
      this.stableGesture = 'NONE';
      this.onStatus({ state: 'off', text: 'Camera đang tắt' });
    }

    drawCameraOverlay(handsLandmarks, classifiedHands) {
      const ctx = this.ctx;
      const canvas = this.canvasEl;
      if (!ctx || !canvas) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (this.videoEl && this.videoEl.readyState >= 2) {
        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(this.videoEl, 0, 0, w, h);
        ctx.restore();

        ctx.fillStyle = 'rgba(6, 10, 26, 0.22)';
        ctx.fillRect(0, 0, w, h);
      }

      if (!handsLandmarks || handsLandmarks.length === 0) return;

      handsLandmarks.forEach((lm, handIdx) => {
        const info = classifiedHands[handIdx];
        let minX = 1, maxX = 0, minY = 1, maxY = 0;

        for (const p of lm) {
          const mx = 1 - p.x;
          if (mx < minX) minX = mx;
          if (mx > maxX) maxX = mx;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }

        const pad = 10;
        const bx = Math.max(4, minX * w - pad);
        const by = Math.max(4, minY * h - pad);
        const bw = Math.min(w - bx - 4, (maxX - minX) * w + pad * 2);
        const bh = Math.min(h - by - 4, (maxY - minY) * h + pad * 2);

        ctx.strokeStyle =
          info.pose === 'OPEN_PALM'
            ? '#00f0ff'
            : info.pose === 'FIST'
              ? '#ffd700'
              : info.pose === 'PINCH'
                ? '#ff4ecd'
                : info.pose === 'ONE_FINGER'
                  ? '#ffe066'
                  : '#00f59b';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx, by, bw, bh);

        ctx.strokeStyle = handIdx === 0 ? 'rgba(0, 240, 255, 0.85)' : 'rgba(255, 78, 205, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const [a, b] of HAND_CONNECTIONS) {
          ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
          ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
        }
        ctx.stroke();

        for (let i = 0; i < lm.length; i++) {
          const x = (1 - lm[i].x) * w;
          const y = lm[i].y * h;
          const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
          ctx.beginPath();
          ctx.arc(x, y, isTip ? 3.6 : 2.2, 0, Math.PI * 2);
          ctx.fillStyle = isTip ? '#ffd700' : '#ffffff';
          ctx.fill();
        }

        if (info.pose === 'PINCH') {
          ctx.beginPath();
          ctx.arc(info.pinchX * w, info.pinchY * h, 10, 0, Math.PI * 2);
          ctx.strokeStyle = '#ff4ecd';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else if (info.pose === 'ONE_FINGER') {
          const tipX = (1 - lm[8].x) * w;
          const tipY = lm[8].y * h;
          ctx.beginPath();
          ctx.arc(tipX, tipY, 11, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }
      });

      if (classifiedHands.length === 2) {
        const a = classifiedHands[0];
        const b = classifiedHands[1];
        ctx.beginPath();
        ctx.moveTo(a.palmX * w, a.palmY * h);
        ctx.lineTo(b.palmX * w, b.palmY * h);
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    processHands(hands, now) {
      const wasPinching = this.stableGesture === 'PINCH';
      const classified = hands.map((lm) => classifySingleHand(lm, wasPinching));
      this.drawCameraOverlay(hands, classified);

      if (classified.length === 0) {
        if (now - this.lastHandSeenAt > 110) {
          this.candidateGesture = 'NONE';
          this.stableGesture = 'NONE';
          this.onFrame({
            handsCount: 0,
            gesture: 'NONE',
            handX: this.smoothHandX,
            handY: this.smoothHandY,
            pinchX: this.smoothPinchX,
            pinchY: this.smoothPinchY,
            twoHandSpan: this.smoothTwoHandSpan,
            timestamp: now,
          });
        }
        return;
      }

      this.lastHandSeenAt = now;

      let rawGesture = 'MOVE';
      let targetX = classified[0].palmX;
      let targetY = classified[0].palmY;
      let targetPinchX = classified[0].pinchX;
      let targetPinchY = classified[0].pinchY;
      let targetSpan = this.smoothTwoHandSpan;

      if (classified.length >= 2) {
        const h1 = classified[0];
        const h2 = classified[1];
        targetX = (h1.palmX + h2.palmX) * 0.5;
        targetY = (h1.palmY + h2.palmY) * 0.5;
        targetSpan = Math.hypot(h1.palmX - h2.palmX, h1.palmY - h2.palmY);

        if (h1.pose === 'OPEN_PALM' && h2.pose === 'OPEN_PALM') {
          rawGesture = 'TWO_OPEN_PALMS';
        } else {
          rawGesture = 'TWO_HANDS';
        }
      } else {
        const h1 = classified[0];
        if (h1.pose === 'PINCH') rawGesture = 'PINCH';
        else if (h1.pose === 'ONE_FINGER') rawGesture = 'ONE_FINGER';
        else if (h1.pose === 'OPEN_PALM') rawGesture = 'OPEN_PALM';
        else if (h1.pose === 'FIST') rawGesture = 'FIST';
        else rawGesture = 'MOVE';
      }

      // Ultra-snappy smoothing: zero sluggish lag while keeping coordinates clean & steady
      const alpha = this.hasInitializedSmooth ? 0.62 : 1.0;
      this.smoothHandX += (targetX - this.smoothHandX) * alpha;
      this.smoothHandY += (targetY - this.smoothHandY) * alpha;
      this.smoothPinchX += (targetPinchX - this.smoothPinchX) * (this.hasInitializedSmooth ? 0.76 : 1.0);
      this.smoothPinchY += (targetPinchY - this.smoothPinchY) * (this.hasInitializedSmooth ? 0.76 : 1.0);
      this.smoothTwoHandSpan += (targetSpan - this.smoothTwoHandSpan) * (this.hasInitializedSmooth ? 0.58 : 1.0);
      this.hasInitializedSmooth = true;

      // Instant response: 0ms for continuous gestures, tiny 40ms (1-2 frame) noise filter for pose triggers
      const holdThresholdMs =
        rawGesture === 'PINCH' ||
        rawGesture === 'MOVE' ||
        rawGesture === 'ONE_FINGER' ||
        rawGesture === 'TWO_HANDS'
          ? 0
          : 40;

      if (rawGesture !== this.candidateGesture) {
        this.candidateGesture = rawGesture;
        this.candidateSince = now;
        if (holdThresholdMs === 0) {
          this.stableGesture = rawGesture;
        }
      } else if (now - this.candidateSince >= holdThresholdMs) {
        this.stableGesture = rawGesture;
      }

      this.onFrame({
        handsCount: classified.length,
        gesture: this.stableGesture,
        rawGesture,
        handX: this.smoothHandX,
        handY: this.smoothHandY,
        pinchX: this.smoothPinchX,
        pinchY: this.smoothPinchY,
        twoHandSpan: this.smoothTwoHandSpan,
        timestamp: now,
      });
    }

    loop() {
      if (!this.running) return;
      this.rafId = global.requestAnimationFrame(this.loop);

      const video = this.videoEl;
      if (!video || video.readyState < 2) return;

      const now = performance.now();
      if (video.currentTime === this.lastVideoTime) return;
      this.lastVideoTime = video.currentTime;

      if (this.backend === 'tasks-vision' && this.landmarker) {
        try {
          const result = this.landmarker.detectForVideo(video, now);
          const hands = result && Array.isArray(result.landmarks) ? result.landmarks : [];
          this.processHands(hands, now);
        } catch (_) {
          // Skip transient frame errors cleanly
        }
      } else if (this.backend === 'legacy-hands' && this.legacyHands) {
        if (!this.legacyBusy) {
          this.legacyBusy = true;
          this.legacyHands.send({ image: video }).catch(() => {
            this.legacyBusy = false;
          });
        }
        this.processHands(this.latestHands, now);
      }
    }
  }

  NS.MagicHandTracker = MagicHandTracker;
  NS.classifySingleHand = classifySingleHand;
})(window);
