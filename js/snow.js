/**
 * Gentle Canvas Snowfall Engine
 * Dùng cho cả hiệu ứng tuyết rơi toàn trang và lớp tuyết dịu nhẹ riêng trong khu vực Gallery.
 */
(function (global) {
  'use strict';

  class SnowfallEngine {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.options = {
        density: options.density || 0.00008, // flakes per px^2
        minFlakes: options.minFlakes || 28,
        maxFlakes: options.maxFlakes || 95,
        minRadius: options.minRadius || 1.2,
        maxRadius: options.maxRadius || 3.6,
        minSpeed: options.minSpeed || 0.35,
        maxSpeed: options.maxSpeed || 1.25,
        goldTintChance: options.goldTintChance || 0.16,
        ...options,
      };

      this.flakes = [];
      this.width = 0;
      this.height = 0;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.running = false;
      this.rafId = null;
      this.resizeObserver = null;

      this.handleResize = this.resize.bind(this);
      this.tick = this.tick.bind(this);
    }

    init() {
      if (!this.canvas || !this.ctx) return;

      this.resize();
      if (typeof global.ResizeObserver === 'function' && this.canvas.parentElement) {
        this.resizeObserver = new global.ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.canvas.parentElement);
      } else {
        global.addEventListener('resize', this.handleResize, { passive: true });
      }

      const prefersReduced =
        global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        this.start();
      }
    }

    resize() {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      const nextW = Math.max(1, Math.floor(rect.width || global.innerWidth));
      const nextH = Math.max(1, Math.floor(rect.height || global.innerHeight));

      if (nextW === this.width && nextH === this.height) return;

      this.width = nextW;
      this.height = nextH;
      this.canvas.width = Math.floor(nextW * this.dpr);
      this.canvas.height = Math.floor(nextH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const desiredCount = Math.max(
        this.options.minFlakes,
        Math.min(this.options.maxFlakes, Math.round(nextW * nextH * this.options.density))
      );

      while (this.flakes.length < desiredCount) {
        this.flakes.push(this.createFlake(true));
      }
      if (this.flakes.length > desiredCount) {
        this.flakes.length = desiredCount;
      }
    }

    createFlake(randomY = false) {
      const { minRadius, maxRadius, minSpeed, maxSpeed, goldTintChance } = this.options;
      const radius = minRadius + Math.random() * (maxRadius - minRadius);
      const isWarmGold = Math.random() < goldTintChance;
      return {
        x: Math.random() * this.width,
        y: randomY ? Math.random() * this.height : -radius * 3,
        r: radius,
        vy: minSpeed + Math.random() * (maxSpeed - minSpeed) * (0.6 + radius / maxRadius),
        vx: (Math.random() - 0.5) * 0.45,
        swayAmp: 0.25 + Math.random() * 0.65,
        swayFreq: 0.008 + Math.random() * 0.015,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.55,
        color: isWarmGold ? '255, 232, 165' : '244, 249, 255',
      };
    }

    start() {
      if (this.running || !this.ctx) return;
      this.running = true;
      this.rafId = global.requestAnimationFrame(this.tick);
    }

    stop() {
      this.running = false;
      if (this.rafId) {
        global.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.ctx) {
        this.ctx.clearRect(0, 0, this.width, this.height);
      }
    }

    tick() {
      if (!this.running) return;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      for (let i = 0; i < this.flakes.length; i++) {
        const f = this.flakes[i];
        f.phase += f.swayFreq;
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.phase) * f.swayAmp;

        if (f.y > this.height + f.r * 3) {
          this.flakes[i] = this.createFlake(false);
          continue;
        }
        if (f.x > this.width + 8) f.x = -8;
        if (f.x < -8) f.x = this.width + 8;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${f.color}, ${f.alpha})`;
        ctx.fill();
      }

      this.rafId = global.requestAnimationFrame(this.tick);
    }
  }

  global.NoelSnowfall = SnowfallEngine;
})(window);
