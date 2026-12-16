/**
 * Fullscreen Christmas Photo Lightbox
 * - Next / Previous navigation
 * - ESC & Arrow keyboard support
 * - Mobile touch swipe support with live drag feedback
 * - Set Featured / Delete integration
 */
(function (global) {
  'use strict';

  class PhotoLightbox {
    constructor(callbacks = {}) {
      this.callbacks = callbacks;
      this.photos = [];
      this.currentIndex = 0;
      this.isOpen = false;
      this.lastFocusedEl = null;

      // Touch swipe state
      this.touchStartX = 0;
      this.touchStartY = 0;
      this.touchDeltaX = 0;
      this.isSwiping = false;

      this.el = document.getElementById('lightbox');
      this.backdrop = document.getElementById('lightboxBackdrop');
      this.stage = document.getElementById('lightboxStage');
      this.imgWrap = document.getElementById('lightboxImgWrap');
      this.img = document.getElementById('lightboxImg');
      this.counter = document.getElementById('lightboxCounter');
      this.title = document.getElementById('lightboxTitle');
      this.meta = document.getElementById('lightboxMeta');
      this.prevBtn = document.getElementById('lightboxPrevBtn');
      this.nextBtn = document.getElementById('lightboxNextBtn');
      this.closeBtn = document.getElementById('lightboxCloseBtn');
      this.featuredBtn = document.getElementById('lightboxFeaturedBtn');
      this.featuredText = document.getElementById('lightboxFeaturedText');
      this.deleteBtn = document.getElementById('lightboxDeleteBtn');

      this.bindEvents();
    }

    bindEvents() {
      if (!this.el) return;

      this.closeBtn.addEventListener('click', () => this.close());
      this.backdrop.addEventListener('click', () => this.close());
      this.prevBtn.addEventListener('click', () => this.prev());
      this.nextBtn.addEventListener('click', () => this.next());

      this.featuredBtn.addEventListener('click', () => {
        const photo = this.photos[this.currentIndex];
        if (photo && this.callbacks.onSetFeatured) {
          this.callbacks.onSetFeatured(photo.id);
        }
      });

      this.deleteBtn.addEventListener('click', () => {
        const photo = this.photos[this.currentIndex];
        if (photo && this.callbacks.onRequestDelete) {
          this.callbacks.onRequestDelete(photo.id);
        }
      });

      // Keyboard navigation (ESC, ArrowLeft, ArrowRight)
      document.addEventListener('keydown', (event) => {
        if (!this.isOpen) return;
        // Don't hijack keys if confirmation modal is open above lightbox
        const confirmModal = document.getElementById('confirmModal');
        if (confirmModal && !confirmModal.classList.contains('hidden')) return;

        if (event.key === 'Escape') {
          event.preventDefault();
          this.close();
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          this.next();
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          this.prev();
        }
      });

      // Touch swipe support on mobile
      this.stage.addEventListener(
        'touchstart',
        (e) => {
          if (!this.isOpen || e.touches.length !== 1) return;
          this.touchStartX = e.touches[0].clientX;
          this.touchStartY = e.touches[0].clientY;
          this.touchDeltaX = 0;
          this.isSwiping = false;
          this.imgWrap.style.transition = 'none';
        },
        { passive: true }
      );

      this.stage.addEventListener(
        'touchmove',
        (e) => {
          if (!this.isOpen || e.touches.length !== 1) return;
          const dx = e.touches[0].clientX - this.touchStartX;
          const dy = e.touches[0].clientY - this.touchStartY;

          if (!this.isSwiping && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
            this.isSwiping = true;
          }

          if (this.isSwiping) {
            this.touchDeltaX = dx;
            const damped = Math.max(-160, Math.min(160, dx * 0.65));
            this.imgWrap.style.transform = `translateX(${damped}px)`;
          }
        },
        { passive: true }
      );

      this.stage.addEventListener('touchend', () => {
        if (!this.isOpen) return;
        this.imgWrap.style.transition = '';
        this.imgWrap.style.transform = '';

        if (this.isSwiping && Math.abs(this.touchDeltaX) >= 48) {
          if (this.touchDeltaX < 0) {
            this.next();
          } else {
            this.prev();
          }
        }
        this.isSwiping = false;
        this.touchDeltaX = 0;
      });
    }

    open(photos, startIndex = 0) {
      if (!Array.isArray(photos) || photos.length === 0) return;

      this.photos = photos;
      this.currentIndex = Math.max(0, Math.min(startIndex, photos.length - 1));
      this.lastFocusedEl = document.activeElement;
      this.isOpen = true;

      this.el.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      this.render();
      this.closeBtn.focus();
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.el.classList.add('hidden');
      document.body.style.overflow = '';
      if (this.lastFocusedEl && typeof this.lastFocusedEl.focus === 'function') {
        this.lastFocusedEl.focus();
      }
    }

    syncPhotos(updatedPhotos) {
      if (!this.isOpen) return;
      if (!Array.isArray(updatedPhotos) || updatedPhotos.length === 0) {
        this.close();
        return;
      }

      const prevPhoto = this.photos[this.currentIndex];
      this.photos = updatedPhotos;

      if (prevPhoto) {
        const newIdx = updatedPhotos.findIndex((p) => p.id === prevPhoto.id);
        if (newIdx !== -1) {
          this.currentIndex = newIdx;
        } else {
          this.currentIndex = Math.min(this.currentIndex, updatedPhotos.length - 1);
        }
      } else {
        this.currentIndex = 0;
      }

      this.render();
    }

    next() {
      if (this.photos.length <= 1) return;
      this.currentIndex = (this.currentIndex + 1) % this.photos.length;
      this.render();
    }

    prev() {
      if (this.photos.length <= 1) return;
      this.currentIndex = (this.currentIndex - 1 + this.photos.length) % this.photos.length;
      this.render();
    }

    render() {
      const photo = this.photos[this.currentIndex];
      if (!photo) return;

      const url = this.callbacks.getPhotoUrl ? this.callbacks.getPhotoUrl(photo.id) : '';
      this.img.src = url;
      this.img.alt = photo.name || 'Ảnh Giáng Sinh';

      this.counter.textContent = `${this.currentIndex + 1} / ${this.photos.length}`;
      this.title.textContent = photo.name || 'Khoảnh khắc Giáng Sinh';

      const dateStr = this.callbacks.formatDate ? this.callbacks.formatDate(photo.createdAt) : '';
      const sizeStr = global.NoelImageOptimizer
        ? global.NoelImageOptimizer.formatBytes(photo.size)
        : '';
      const dims = photo.width && photo.height ? `${photo.width}×${photo.height}px` : '';
      this.meta.textContent = [dims, sizeStr, dateStr].filter(Boolean).join(' • ');

      const hasMultiple = this.photos.length > 1;
      this.prevBtn.disabled = !hasMultiple;
      this.nextBtn.disabled = !hasMultiple;

      if (photo.isFeatured) {
        this.featuredBtn.setAttribute('aria-pressed', 'true');
        this.featuredText.textContent = 'Đang là ảnh đại diện';
      } else {
        this.featuredBtn.setAttribute('aria-pressed', 'false');
        this.featuredText.textContent = 'Đặt làm ảnh đại diện';
      }
    }
  }

  global.NoelPhotoLightbox = PhotoLightbox;
})(window);
