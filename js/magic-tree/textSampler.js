/**
 * 3D Particle Text Point-Cloud Sampler
 * Converts any Christmas greeting string into glowing 3D particle coordinates
 * centered in the 3D universe, with automatic multi-line wrapping.
 */
(function (global) {
  'use strict';

  const NS = (global.MagicTreeApp = global.MagicTreeApp || {});

  function wrapTextLines(text, maxCharsPerLine = 15) {
    const clean = (text || 'GIÁNG SINH AN LÀNH').trim().toUpperCase();
    if (clean.length <= maxCharsPerLine) return [clean];

    const words = clean.split(/\s+/);
    const lines = [];
    let current = '';

    for (const word of words) {
      if (!current) {
        current = word;
      } else if (`${current} ${word}`.length <= maxCharsPerLine) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);

    return lines.slice(0, 3);
  }

  function sampleTextTo3DPoints(text, targetCount) {
    const canvas = document.createElement('canvas');
    const width = 1024;
    const height = 420;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    const lines = wrapTextLines(text, 16);
    const longestLen = Math.max(...lines.map((l) => l.length), 6);
    const fontSize = Math.max(
      46,
      Math.min(
        110,
        Math.floor((width * 0.86) / (longestLen * 0.68)),
        Math.floor((height * 0.82) / lines.length)
      )
    );

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${fontSize}px "Be Vietnam Pro", "Cinzel", "Arial Black", sans-serif`;

    const lineHeight = fontSize * 1.18;
    const totalHeight = lineHeight * lines.length;
    const startY = height / 2 - totalHeight / 2 + lineHeight / 2;

    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, startY + idx * lineHeight);
    });

    const imageData = ctx.getImageData(0, 0, width, height).data;
    const sampled = [];

    const step = lines.length > 2 ? 3 : 4;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const alpha = imageData[(y * width + x) * 4 + 3];
        if (alpha > 110) {
          sampled.push({
            nx: (x - width / 2) / (width / 2),
            ny: (height / 2 - y) / (height / 2),
          });
        }
      }
    }

    const positions = new Float32Array(targetCount * 3);
    const colors = new Float32Array(targetCount * 3);

    const palette = [
      [1.0, 0.86, 0.25], // gold
      [0.0, 0.94, 1.0], // cyan
      [1.0, 0.3, 0.8], // neon pink
      [1.0, 0.16, 0.36], // neon red
      [0.95, 0.98, 1.0], // metallic white
    ];

    const textParticleQuota = Math.floor(targetCount * 0.78);
    const worldHalfW = 10.6;
    const worldHalfH = 4.4;

    for (let i = 0; i < targetCount; i++) {
      const i3 = i * 3;

      if (i < textParticleQuota && sampled.length > 0) {
        const p = sampled[Math.floor((i / textParticleQuota) * sampled.length)];
        const jitter = 0.06;
        positions[i3] = p.nx * worldHalfW + (Math.random() - 0.5) * jitter;
        positions[i3 + 1] = p.ny * worldHalfH + 1.0 + (Math.random() - 0.5) * jitter;
        positions[i3 + 2] = (Math.random() - 0.5) * 0.65;

        const t = (p.nx + 1) * 0.5;
        const cIdx = Math.min(palette.length - 1, Math.floor(t * (palette.length - 0.01)));
        const col = palette[cIdx];
        colors[i3] = col[0];
        colors[i3 + 1] = col[1];
        colors[i3 + 2] = col[2];
      } else {
        const angle = Math.random() * Math.PI * 2;
        const radius = 8.5 + Math.random() * 10.5;
        positions[i3] = Math.cos(angle) * radius;
        positions[i3 + 1] = (Math.random() - 0.5) * 11 + 1.0;
        positions[i3 + 2] = Math.sin(angle) * radius - 1.5;

        const col = palette[i % palette.length];
        colors[i3] = col[0];
        colors[i3 + 1] = col[1];
        colors[i3 + 2] = col[2];
      }
    }

    return { positions, colors };
  }

  NS.sampleTextTo3DPoints = sampleTextTo3DPoints;
})(window);
