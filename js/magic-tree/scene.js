/**
 * Realistic & Magical 3D Christmas Tree Universe
 * - Sculpted multi-tiered Evergreen Pine Tree with distinct radial drooping boughs,
 *   deep-to-bright forest shading, snow-dusted tips, cedar trunk, snowy base,
 *   catenary-draped golden & multicolor fairy lights, glossy glass Wish Ornaments,
 *   sculpted 5-point metallic Golden Star topper, 3D wrapped gift boxes,
 *   Aurora Borealis, Shooting Stars, Fireworks & Snowfall.
 * - Morphs seamlessly into Milky Way Galaxy (Open Palm), 3D Neon Text, and Super Magic Halo!
 * - Primary engine: Three.js WebGL (`window.THREE`) + Automatic Painter-Sorted 3D Canvas fallback.
 */
(function (global) {
  'use strict';

  const NS = (global.MagicTreeApp = global.MagicTreeApp || {});

  /* ========================================================================
     GLSL Shaders (Refined for Crisp Pine Needles & Delicate Twinkling Lights)
     ======================================================================== */

  const PARTICLE_VERTEX_SHADER = `
    attribute float aSize;
    attribute float aPhase;
    attribute vec3 aColor;
    attribute float aKind; // 0.0 = pine needle / snow, 1.0 = twinkling fairy bulb

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uGlowBoost;

    varying vec3 vColor;
    varying float vTwinkle;
    varying float vKind;

    void main() {
      vKind = aKind;
      float wave = 0.5 + 0.5 * sin(uTime * 3.0 + aPhase + position.y * 0.65);
      float glint = pow(0.5 + 0.5 * sin(uTime * 4.5 + aPhase * 1.9), 4.0);
      vTwinkle = mix(0.88 + 0.12 * wave, 0.65 + 0.55 * wave + glint * 0.75, aKind);
      vColor = aColor;

      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;

      float sizeScale = mix(1.0, 0.85 + 0.45 * wave + glint * 0.4, aKind);
      float boost = mix(1.0, uGlowBoost, aKind);
      gl_PointSize = clamp(aSize * sizeScale * boost * uPixelRatio * (20.0 / max(1.0, -mvPosition.z)), 1.6, 38.0);
    }
  `;

  const PARTICLE_FRAGMENT_SHADER = `
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vKind;

    void main() {
      vec2 uv = gl_PointCoord - vec2(0.5);
      float d = length(uv);
      if (d > 0.5) discard;

      if (vKind < 0.5) {
        // Soft natural pine-needle / frost cluster (keeps lush green tones instead of white washout)
        float body = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(vColor * vTwinkle, body * 0.88);
      } else {
        // Crisp glowing fairy light bulb with bright warm filament center & soft halo
        float core = smoothstep(0.2, 0.0, d);
        float halo = pow(max(0.0, 1.0 - d * 2.0), 2.2);
        vec3 lit = mix(vColor * 1.35, vec3(1.0, 0.99, 0.94), core * 0.78);
        gl_FragColor = vec4(lit * vTwinkle, clamp(halo * 0.92 + core * 0.75, 0.0, 1.0));
      }
    }
  `;

  const AURORA_VERTEX_SHADER = `
    varying vec2 vUv;
    uniform float uTime;
    void main() {
      vUv = uv;
      vec3 pos = position;
      pos.z += sin(uv.x * 7.0 + uTime * 0.75) * 2.5 + cos(uv.x * 4.0 - uTime * 0.5) * 1.5;
      pos.y += sin(uv.x * 5.0 + uTime * 0.6) * 0.9;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `;

  const AURORA_FRAGMENT_SHADER = `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uIntensity;
    void main() {
      float curtain = sin(vUv.x * 14.0 + uTime * 0.9) * 0.5 + 0.5;
      float curtain2 = sin(vUv.x * 22.0 - uTime * 0.65) * 0.5 + 0.5;
      float rays = pow(curtain * 0.65 + curtain2 * 0.35, 1.9);

      float vFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
      float hFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);

      vec3 cEmerald = vec3(0.04, 0.88, 0.58);
      vec3 cCyan = vec3(0.05, 0.85, 0.98);
      vec3 cViolet = vec3(0.58, 0.22, 0.96);
      vec3 cRose = vec3(0.96, 0.28, 0.68);

      float m1 = 0.5 + 0.5 * sin(vUv.x * 4.5 + uTime * 0.4);
      float m2 = 0.5 + 0.5 * cos(vUv.x * 3.2 - uTime * 0.3);
      vec3 col = mix(mix(cEmerald, cCyan, m1), mix(cViolet, cRose, m2), vUv.y * 0.78 + 0.12);

      gl_FragColor = vec4(col * 1.15, rays * vFade * hFade * 0.32 * uIntensity);
    }
  `;

  function createSoftGlowTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.24, 'rgba(255,255,255,0.78)');
    grad.addColorStop(0.56, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createStarburstTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const cx = 128;
    const cy = 128;

    const radial = ctx.createRadialGradient(cx, cy, 4, cx, cy, 120);
    radial.addColorStop(0, 'rgba(255,250,220,0.9)');
    radial.addColorStop(0.22, 'rgba(255,215,90,0.55)');
    radial.addColorStop(0.55, 'rgba(255,170,40,0.14)');
    radial.addColorStop(1, 'rgba(255,160,30,0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 256, 256);

    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      const len = i % 2 === 0 ? 116 : 68;
      const w = i % 2 === 0 ? 4 : 2.5;
      const g = ctx.createLinearGradient(0, -len, 0, len);
      g.addColorStop(0, 'rgba(255,235,160,0)');
      g.addColorStop(0.5, 'rgba(255,248,215,0.75)');
      g.addColorStop(1, 'rgba(255,235,160,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-w / 2, -len, w, len * 2);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createPineBoughSpriteCanvas(shadeLevel = 0.5, frosted = false) {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 128;
    const ctx = c.getContext('2d');
    const cx = 80;
    const cy = 44;

    // Deep royal blue-spruce shadow core behind needles for rich winter luxury contrast
    const r0 = Math.round(4 + shadeLevel * 10);
    const g0 = Math.round(30 + shadeLevel * 58);
    const b0 = Math.round(28 + shadeLevel * 44);
    const coreGrad = ctx.createRadialGradient(cx, cy + 16, 4, cx, cy + 18, 56);
    coreGrad.addColorStop(0, `rgba(${r0}, ${g0}, ${b0}, 0.96)`);
    coreGrad.addColorStop(0.65, `rgba(${Math.max(3, r0 - 3)}, ${Math.max(16, g0 - 16)}, ${Math.max(15, b0 - 12)}, 0.75)`);
    coreGrad.addColorStop(1, 'rgba(3, 20, 18, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 18, 58, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Paint 75 crisp individual radiating alpine blue-spruce pine needles fanning outward & drooping downward
    ctx.lineCap = 'round';
    const subTwigs = [
      { ox: 0, oy: 0, baseAng: Math.PI * 0.5, len: 52 },
      { ox: -16, oy: 4, baseAng: Math.PI * 0.74, len: 54 },
      { ox: 16, oy: 4, baseAng: Math.PI * 0.26, len: 54 },
      { ox: -28, oy: 14, baseAng: Math.PI * 0.88, len: 46 },
      { ox: 28, oy: 14, baseAng: Math.PI * 0.12, len: 46 },
    ];

    subTwigs.forEach((twig, tIdx) => {
      // Woody inner twig stem
      const tx2 = cx + twig.ox + Math.cos(twig.baseAng) * (twig.len * 0.72);
      const ty2 = cy + twig.oy + Math.sin(twig.baseAng) * (twig.len * 0.62);
      ctx.strokeStyle = 'rgba(48, 28, 15, 0.58)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + twig.ox * 0.35, cy + twig.oy * 0.35);
      ctx.lineTo(tx2, ty2);
      ctx.stroke();

      // Fan of fine jewel blue-spruce pine needles along each sub-twig
      const needles = 18;
      for (let n = 0; n < needles; n++) {
        const u = n / (needles - 1);
        const bx = cx + twig.ox * 0.35 + (tx2 - (cx + twig.ox * 0.35)) * u;
        const by = cy + twig.oy * 0.35 + (ty2 - (cy + twig.oy * 0.35)) * u;

        for (const side of [-1, 1]) {
          const spread = twig.baseAng + side * (0.48 + ((n * 19 + tIdx * 7) % 10) * 0.032);
          const nLen = (16 + (1 - Math.abs(u - 0.55)) * 16) * (0.85 + ((n * 13) % 5) * 0.06);
          const nx = bx + Math.cos(spread) * nLen;
          const ny = by + Math.sin(spread) * nLen * 0.88;

          const lift = u * 0.36 + (side === -1 ? 0.08 : 0);
          // Rich jewel alpine emerald-teal blue-spruce tones (makes gold & crimson decorations pop!)
          const nr = Math.min(220, Math.round(6 + (shadeLevel + lift) * 26));
          const ng = Math.min(225, Math.round(44 + (shadeLevel + lift) * 114));
          const nb = Math.min(215, Math.round(38 + (shadeLevel + lift) * 82));

          ctx.strokeStyle = `rgba(${nr}, ${ng}, ${nb}, 0.95)`;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // Delicate moonlit frost & snow crystals resting naturally on upper needle tips
          if (frosted && u > 0.42 && (n + tIdx) % 3 === 0) {
            ctx.strokeStyle = `rgba(230, 248, 255, ${0.46 + shadeLevel * 0.42})`;
            ctx.lineWidth = 1.65;
            ctx.beginPath();
            ctx.moveTo(bx + (nx - bx) * 0.52, by + (ny - by) * 0.52);
            ctx.lineTo(nx, ny);
            ctx.stroke();
          }
        }
      }
    });

    return c;
  }

  function createPineBoughTexture(THREE, shadeLevel = 0.65, frosted = true) {
    const tex = new THREE.CanvasTexture(createPineBoughSpriteCanvas(shadeLevel, frosted));
    tex.needsUpdate = true;
    return tex;
  }

  function createFramedPhotoCanvas(img, caption, isFeatured) {
    const natW = img.naturalWidth || img.width || 600;
    const natH = img.naturalHeight || img.height || 600;
    const ratio = natW / natH;

    // Fit photo inside 420x420 preserving EXACT aspect ratio (zero crop, zero distortion!)
    let photoW, photoH;
    if (ratio >= 1) {
      photoW = 420;
      photoH = Math.max(160, Math.round(420 / ratio));
    } else {
      photoH = 420;
      photoW = Math.max(160, Math.round(420 * ratio));
    }

    const pad = 22;
    const footerH = 54;
    const totalW = photoW + pad * 2;
    const totalH = photoH + pad + footerH;

    const c = document.createElement('canvas');
    c.width = totalW;
    c.height = totalH;
    const ctx = c.getContext('2d');

    // Rounded Christmas velvet-glass Polaroid frame
    const r = 20;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(totalW - r, 0);
    ctx.quadraticCurveTo(totalW, 0, totalW, r);
    ctx.lineTo(totalW, totalH - r);
    ctx.quadraticCurveTo(totalW, totalH, totalW - r, totalH);
    ctx.lineTo(r, totalH);
    ctx.quadraticCurveTo(0, totalH, 0, totalH - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();

    const bgGrad = ctx.createLinearGradient(0, 0, totalW, totalH);
    bgGrad.addColorStop(0, '#171c36');
    bgGrad.addColorStop(1, '#261224');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Glowing gold-crimson Christmas border
    const borderGrad = ctx.createLinearGradient(0, 0, totalW, totalH);
    borderGrad.addColorStop(0, '#ffe680');
    borderGrad.addColorStop(0.5, '#ff3b5c');
    borderGrad.addColorStop(1, '#ffd740');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 7;
    ctx.stroke();

    // Draw actual user photo at exact natural aspect ratio
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, photoW, photoH);
    ctx.clip();
    ctx.drawImage(img, pad, pad, photoW, photoH);
    ctx.restore();

    // Thin inner golden mat line around photo
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, photoW, photoH);

    // Featured golden star badge
    if (isFeatured) {
      ctx.fillStyle = 'rgba(255, 215, 64, 0.94)';
      ctx.beginPath();
      ctx.arc(totalW - pad - 18, pad + 18, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b0d06';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', totalW - pad - 18, pad + 19);
    }

    // Caption text on bottom Polaroid strip
    const label = (caption || 'Kỷ niệm Giáng Sinh').slice(0, 28);
    ctx.fillStyle = '#fff5d6';
    ctx.font = '600 20px "Be Vietnam Pro", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`❄ ${label}`, totalW / 2, pad + photoH + footerH / 2 + 2);

    return { canvas: c, aspect: totalW / totalH };
  }

  function createStarGeometry(THREE, outerR = 0.96, innerR = 0.4, depth = 0.24) {
    const shape = new THREE.Shape();
    const points = 5;
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    geo.center();
    return geo;
  }

  /* ========================================================================
     1. PRIMARY THREE.JS WEBGL REALISTIC + MAGICAL CHRISTMAS TREE UNIVERSE
     ======================================================================== */

  class ThreeMagicTreeScene {
    constructor(container) {
      const THREE = global.THREE;
      this.THREE = THREE;
      this.engineType = 'webgl-three';
      this.container = container;
      this.width = container.clientWidth || global.innerWidth;
      this.height = container.clientHeight || global.innerHeight;

      const isSmallScreen = global.innerWidth < 768;
      const cores = (global.navigator && global.navigator.hardwareConcurrency) || 4;
      this.particleCount = isSmallScreen || cores <= 4 ? 7600 : 13800;
      this.snowCount = isSmallScreen ? 950 : 1800;
      this.starCount = isSmallScreen ? 1600 : 3000;
      this.fairyDustCount = isSmallScreen ? 180 : 340;

      this.mode = 'tree';
      this.time = 0;
      this.clock = new THREE.Clock();
      this.disposed = false;

      this.targetRotY = 0;
      this.currentRotY = 0;
      this.autoSpinSpeed = 0.22;
      this.targetCamY = 1.05;
      this.currentCamY = 1.05;
      this.targetScale = 0.85;
      this.currentScale = 0.85;
      this.targetParallaxX = 0;
      this.targetParallaxY = 0;
      this.currentParallaxX = 0;
      this.currentParallaxY = 0;

      this.snowIntensity = 1.0;
      this.targetSnowIntensity = 1.0;
      this.fireworkRate = 0.5;
      this.fireworkCooldown = 0.85;
      this.meteorCooldown = 2.2;
      this.giftsOpenProgress = 0;
      this.targetGiftsOpen = 0;
      this.canopyOpacity = 1.0;
      this.targetCanopyOpacity = 1.0;
      this.photoShowcaseProgress = 0.0;
      this.targetPhotoShowcase = 0.0;

      this.ornamentEntries = [];
      this.photoEntries = [];
      this.hoveredOrnamentId = null;
      this.selectedOrnamentId = null;
      this.giftBoxes = [];
      this.fireworks = [];
      this.shockwaves = [];
      this.meteors = [];
      this.garlandMeshes = [];
      this.canopyMaterials = [];
      this.baseRings = [];

      this.raycaster = new THREE.Raycaster();
      this.glowTexture = createSoftGlowTexture(THREE);
      this.starburstTexture = createStarburstTexture(THREE);

      this.initRenderer();
      this.initScene();
      this.buildBackgroundUniverse();
      this.buildAuroraBorealis();
      this.buildRealisticPineCanopyAndTrunk();
      this.buildParticleTreeSystem();
      this.buildCatenaryGarlands();
      this.buildSnowyBaseAndRings();
      this.buildTopStar();
      this.buildGiftBoxes();
      this.buildFairyDust();
      this.buildSnowfall();
      this.bindResize();

      this.animate = this.animate.bind(this);
      this.rafId = global.requestAnimationFrame(this.animate);
    }

    initRenderer() {
      const THREE = this.THREE;
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
      this.renderer.setSize(this.width, this.height);
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.18;

      this.container.innerHTML = '';
      this.container.appendChild(this.renderer.domElement);
    }

    initScene() {
      const THREE = this.THREE;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x040715);
      this.scene.fog = new THREE.FogExp2(0x050919, 0.011);

      this.camera = new THREE.PerspectiveCamera(48, this.width / this.height, 0.1, 200);
      this.camera.position.set(0, 1.05, 20.8);
      this.camera.lookAt(0, 0.45, 0);

      // Rich theatrical Christmas studio lighting for realistic foliage shading & glossy baubles
      this.scene.add(new THREE.AmbientLight(0x6e85b8, 0.85));

      const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.6);
      keyLight.position.set(8, 14, 12);
      this.scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x4fd8ff, 1.15);
      rimLight.position.set(-10, 8, -8);
      this.scene.add(rimLight);

      const starLight = new THREE.PointLight(0xffd257, 4.4, 34);
      starLight.position.set(0, 7.6, 1.8);
      this.scene.add(starLight);

      const warmCoreLight = new THREE.PointLight(0xff9b3d, 2.8, 22);
      warmCoreLight.position.set(0, 0.5, 4.2);
      this.scene.add(warmCoreLight);

      const festivePinkLight = new THREE.PointLight(0xff4fa8, 1.8, 28);
      festivePinkLight.position.set(9, -1, 7);
      this.scene.add(festivePinkLight);

      this.worldRig = new THREE.Group();
      this.scene.add(this.worldRig);

      this.canopyGroup = new THREE.Group();
      this.worldRig.add(this.canopyGroup);

      this.ornamentGroup = new THREE.Group();
      this.worldRig.add(this.ornamentGroup);

      this.photoGroup = new THREE.Group();
      this.worldRig.add(this.photoGroup);

      this.giftGroup = new THREE.Group();
      this.worldRig.add(this.giftGroup);
    }

    buildBackgroundUniverse() {
      const THREE = this.THREE;
      this.bgGroup = new THREE.Group();
      this.scene.add(this.bgGroup);

      const starPositions = new Float32Array(this.starCount * 3);
      const starColors = new Float32Array(this.starCount * 3);
      const starSizes = new Float32Array(this.starCount);
      const starPhases = new Float32Array(this.starCount);
      const starKinds = new Float32Array(this.starCount);

      const skyColors = [
        new THREE.Color(0xc8ecff),
        new THREE.Color(0xffe6a3),
        new THREE.Color(0x99d6ff),
        new THREE.Color(0xdcb3ff),
        new THREE.Color(0xffffff),
      ];

      for (let i = 0; i < this.starCount; i++) {
        const i3 = i * 3;
        const isMilkyWay = i < this.starCount * 0.44;
        if (isMilkyWay) {
          const u = (Math.random() - 0.5) * 124;
          const spread = (Math.random() - 0.5) * 17 * Math.exp(-Math.abs(u) * 0.013);
          const tilt = 0.36;
          starPositions[i3] = u * Math.cos(tilt) - spread * Math.sin(tilt);
          starPositions[i3 + 1] = u * Math.sin(tilt) + spread * Math.cos(tilt) + 5;
          starPositions[i3 + 2] = -34 - Math.random() * 32;
          starSizes[i] = 1.2 + Math.random() * 2.5;
        } else {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const r = 46 + Math.random() * 52;
          starPositions[i3] = r * Math.sin(phi) * Math.cos(theta);
          starPositions[i3 + 1] = r * Math.cos(phi);
          starPositions[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
          starSizes[i] = 0.9 + Math.random() * 2.0;
        }
        const c = skyColors[i % skyColors.length];
        starColors[i3] = c.r;
        starColors[i3 + 1] = c.g;
        starColors[i3 + 2] = c.b;
        starPhases[i] = Math.random() * Math.PI * 2;
        starKinds[i] = 1.0;
      }

      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
      starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
      starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
      starGeo.setAttribute('aKind', new THREE.BufferAttribute(starKinds, 1));

      this.starUniforms = {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(global.devicePixelRatio || 1, 2) },
        uGlowBoost: { value: 1.0 },
      };

      const starMat = new THREE.ShaderMaterial({
        uniforms: this.starUniforms,
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      this.starField = new THREE.Points(starGeo, starMat);
      this.bgGroup.add(this.starField);
    }

    buildAuroraBorealis() {
      const THREE = this.THREE;
      this.auroraUniforms = {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 },
      };

      const auroraGeo = new THREE.PlaneGeometry(78, 18, 64, 8);
      const auroraMat = new THREE.ShaderMaterial({
        uniforms: this.auroraUniforms,
        vertexShader: AURORA_VERTEX_SHADER,
        fragmentShader: AURORA_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });

      const ribbon1 = new THREE.Mesh(auroraGeo, auroraMat);
      ribbon1.position.set(0, 12.6, -28);
      ribbon1.rotation.x = 0.18;
      this.bgGroup.add(ribbon1);

      const ribbon2 = new THREE.Mesh(auroraGeo, auroraMat);
      ribbon2.position.set(4, 15.2, -34);
      ribbon2.rotation.x = 0.22;
      ribbon2.rotation.z = -0.08;
      this.bgGroup.add(ribbon2);
    }

    /**
     * Builds the realistic 3D spruce tree body:
     * - Sturdy wooden cedar trunk
     * - Deep evergreen inner core
     * - Hundreds of layered feathery 3D pine-needle bough sprites arranged in 11 natural whorls
     *   so the outer silhouette has authentic jagged pine needles and frosted tips!
     */
    buildRealisticPineCanopyAndTrunk() {
      const THREE = this.THREE;

      // 1. Real sturdy wooden cedar trunk
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x5c3419,
        emissive: 0x1a0c05,
        roughness: 0.92,
        metalness: 0.05,
        transparent: true,
        opacity: 1,
      });
      this.canopyMaterials.push(trunkMat);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.74, 3.6, 16), trunkMat);
      trunk.position.set(0, -4.25, 0);
      this.canopyGroup.add(trunk);

      // 2. Dark spruce inner shadow core so light never leaks awkwardly through the center
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x072916,
        emissive: 0x020f08,
        roughness: 0.95,
        metalness: 0.02,
        transparent: true,
        opacity: 0.96,
      });
      this.canopyMaterials.push(coreMat);
      const innerCore = new THREE.Mesh(new THREE.ConeGeometry(3.6, 10.6, 20), coreMat);
      innerCore.position.set(0, 1.85, 0);
      this.canopyGroup.add(innerCore);

      // 3. Layered feathery 3D pine-needle bough sprigs (pre-baked realistic needle textures)
      const texDark = createPineBoughTexture(THREE, 0.32, false);
      const texMid = createPineBoughTexture(THREE, 0.62, false);
      const texFrost = createPineBoughTexture(THREE, 0.82, true);
      const boughMats = [texDark, texMid, texFrost].map((map) => {
        const m = new THREE.SpriteMaterial({
          map,
          transparent: true,
          opacity: 0.98,
          depthWrite: false,
        });
        this.canopyMaterials.push(m);
        return m;
      });

      const whorls = 12;
      for (let w = 0; w < whorls; w++) {
        const wf = w / (whorls - 1);
        const branches = Math.max(5, Math.round(16 - wf * 10));
        const maxR = (1 - wf * 0.89) * 4.55 + 0.25;
        // Lift lowest pine skirt cleanly so the warm wooden trunk & velvet tree skirt shine proudly!
        const baseY = -2.65 + wf * 9.65;

        for (let b = 0; b < branches; b++) {
          const ang = (b / branches) * Math.PI * 2 + w * 0.59;
          for (let seg = 0; seg < 2; seg++) {
            const dist = maxR * (seg === 0 ? 0.56 : 0.96);
            const droop = seg === 0 ? 0.12 : 0.52 * (1 - wf * 0.55);
            const matIdx = seg === 0 ? 0 : (b + w) % 2 === 0 ? 2 : 1;
            const sprite = new THREE.Sprite(boughMats[matIdx]);
            const scaleW = ((seg === 0 ? 2.65 : 2.25) * (1 - wf * 0.56) + 0.65);
            sprite.scale.set(scaleW, scaleW * 0.8, 1);
            sprite.position.set(Math.cos(ang) * dist, baseY - droop, Math.sin(ang) * dist);
            this.canopyGroup.add(sprite);
          }
        }
      }
    }

    buildParticleTreeSystem() {
      const THREE = this.THREE;
      const count = this.particleCount;

      this.currentPositions = new Float32Array(count * 3);
      this.currentColors = new Float32Array(count * 3);
      this.sizes = new Float32Array(count);
      this.phases = new Float32Array(count);
      this.kinds = new Float32Array(count);

      this.treePositions = new Float32Array(count * 3);
      this.treeColors = new Float32Array(count * 3);
      this.galaxyPositions = new Float32Array(count * 3);
      this.galaxyColors = new Float32Array(count * 3);
      this.superPositions = new Float32Array(count * 3);
      this.superColors = new Float32Array(count * 3);
      this.textPositions = new Float32Array(count * 3);
      this.textColors = new Float32Array(count * 3);

      this.targetPositions = this.treePositions;
      this.targetColors = this.treeColors;
      this.burstVelocities = new Float32Array(count * 3);

      // Authentic rich Evergreen Pine palette
      const cDarkSpruce = new THREE.Color(0x093a21);
      const cPineGreen = new THREE.Color(0x14693b);
      const cBrightPine = new THREE.Color(0x229954);
      const cFrostTip = new THREE.Color(0xd9f2ff);

      // Luxurious festive Christmas light palette (warm champagne gold dominant + jewel accents)
      const cWarmGold = new THREE.Color(0xffe082);
      const cAmberGold = new THREE.Color(0xffb833);
      const cRubyRed = new THREE.Color(0xff2e55);
      const cIceCyan = new THREE.Color(0x3cecff);
      const cRosePink = new THREE.Color(0xff5eb8);
      const cAmethyst = new THREE.Color(0xc56bff);
      const cPearl = new THREE.Color(0xfff9eb);

      const fairyLights = [cWarmGold, cAmberGold, cWarmGold, cRubyRed, cPearl, cWarmGold, cIceCyan, cRosePink, cAmethyst, cAmberGold];
      const galaxyNeon = [cRubyRed, cWarmGold, cIceCyan, cRosePink, cAmethyst, cBrightPine, cPearl];

      const numWhorls = 10;

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const ratio = i / count;

        // ---------- 1. REALISTIC EVERGREEN NEEDLES + RICH MULTI-STRAND FAIRY LIGHTS ----------
        let tx, ty, tz, tColor;

        if (ratio < 0.54) {
          // 54% Lush evergreen pine needle clusters organized into 10 realistic radial branch whorls
          const whorlIdx = Math.floor(Math.pow(Math.random(), 0.78) * numWhorls);
          const wf = whorlIdx / (numWhorls - 1);
          const branchesInWhorl = Math.max(5, 13 - Math.floor(wf * 7));
          const branchIdx = i % branchesInWhorl;
          const baseBranchAng = (branchIdx / branchesInWhorl) * Math.PI * 2 + whorlIdx * 0.61;

          const along = 0.15 + Math.pow(Math.random(), 0.55) * 0.85;
          const maxBoughLen = (1.0 - wf * 0.88) * 4.85 + 0.35;
          const dist = along * maxBoughLen;

          const fanSpread = (Math.random() - 0.5) * 0.42 * (1.0 - along * 0.35);
          const ang = baseBranchAng + fanSpread;
          const droop = Math.pow(along, 1.75) * 0.85 * (1.0 - wf * 0.55);
          const branchY = -3.75 + wf * 10.45 - droop + (Math.random() - 0.5) * 0.28;

          tx = Math.cos(ang) * dist;
          ty = branchY;
          tz = Math.sin(ang) * dist;

          if (along > 0.88 && Math.random() < 0.38) {
            tColor = cFrostTip.clone().lerp(cBrightPine, 0.28);
            this.sizes[i] = 1.85 + Math.random() * 1.2;
          } else {
            tColor = cDarkSpruce
              .clone()
              .lerp(cPineGreen, Math.min(1, along * 1.1))
              .lerp(cBrightPine, Math.max(0, (along - 0.55) * 1.7));
            this.sizes[i] = 1.9 + Math.random() * 1.4;
          }
          this.kinds[i] = 0.0;
        } else if (ratio < 0.84) {
          // 30% Dense 4-strand catenary fairy light garlands with area-proportional spacing (zero top-tip washout!)
          const strand = i % 4;
          const rawU = (ratio - 0.54) / 0.3;
          // Power curve spaces bulbs evenly by arc-length (more on wide lower tiers, crisp & airy near crown!)
          const u = 1.0 - Math.pow(1.0 - rawU, 0.58);
          const turns = strand % 2 === 0 ? 7.5 : 6.0;
          const angle = u * Math.PI * 2 * turns + (strand * Math.PI) / 2;
          const r = Math.max(0.28, (1.0 - u) * 4.82 + 0.34);
          const sag = Math.abs(Math.sin(angle * 3.5)) * 0.35 * (1.0 - u * 0.55);

          tx = Math.cos(angle) * r + (Math.random() - 0.5) * 0.06;
          ty = -3.15 + u * 10.15 - sag + (Math.random() - 0.5) * 0.05;
          tz = Math.sin(angle) * r + (Math.random() - 0.5) * 0.06;

          if (strand === 0) tColor = Math.random() < 0.78 ? cWarmGold : cPearl;
          else if (strand === 1) tColor = Math.random() < 0.55 ? cAmberGold : cRubyRed;
          else if (strand === 2) tColor = fairyLights[Math.floor(u * 48 + i) % fairyLights.length];
          else tColor = Math.random() < 0.55 ? cWarmGold : cIceCyan;

          this.sizes[i] = 2.0 + Math.random() * 1.4;
          this.kinds[i] = 1.0;
        } else {
          // 16% Abundant twinkling fairy light bulbs distributed proportionally across surface area
          const u = 1.0 - Math.pow(Math.random(), 0.56);
          const angle = Math.random() * Math.PI * 2;
          const r = Math.max(0.25, (1.0 - u) * 4.72 + 0.3);
          tx = Math.cos(angle) * r;
          ty = -3.75 + u * 10.55 + (Math.random() - 0.5) * 0.22;
          tz = Math.sin(angle) * r;

          tColor = fairyLights[i % fairyLights.length];
          this.sizes[i] = 2.1 + Math.random() * 1.5;
          this.kinds[i] = 1.0;
        }

        this.treePositions[i3] = tx;
        this.treePositions[i3 + 1] = ty;
        this.treePositions[i3 + 2] = tz;
        this.treeColors[i3] = tColor.r;
        this.treeColors[i3 + 1] = tColor.g;
        this.treeColors[i3 + 2] = tColor.b;

        this.currentPositions[i3] = tx;
        this.currentPositions[i3 + 1] = ty;
        this.currentPositions[i3 + 2] = tz;
        this.currentColors[i3] = tColor.r;
        this.currentColors[i3 + 1] = tColor.g;
        this.currentColors[i3 + 2] = tColor.b;

        // ---------- 2. MILKY WAY GALAXY FORMATION (OPEN PALM) ----------
        const armCount = 5;
        const armIndex = i % armCount;
        const gRadius = 1.0 + Math.pow(Math.random(), 0.72) * 15.2;
        const spinAngle = gRadius * 0.48 + (armIndex / armCount) * Math.PI * 2;
        const scatter = (Math.random() - 0.5) * (0.65 + gRadius * 0.19);

        this.galaxyPositions[i3] = Math.cos(spinAngle) * gRadius + scatter;
        this.galaxyPositions[i3 + 1] = (Math.random() - 0.5) * (2.6 + gRadius * 0.24) + 0.6;
        this.galaxyPositions[i3 + 2] = Math.sin(spinAngle) * gRadius + scatter;

        const gColor = galaxyNeon[(armIndex + Math.floor(gRadius * 0.35)) % galaxyNeon.length]
          .clone()
          .lerp(cPearl, Math.max(0, 1 - gRadius / 5.5) * 0.55);
        this.galaxyColors[i3] = gColor.r;
        this.galaxyColors[i3 + 1] = gColor.g;
        this.galaxyColors[i3 + 2] = gColor.b;

        // ---------- 3. SUPER MAGIC COSMIC RING FORMATION ----------
        const ringA = Math.random() * Math.PI * 2;
        const isOuterRing = i % 3 !== 0;
        const majorR = isOuterRing ? 10.6 + (Math.random() - 0.5) * 2.5 : 5.6 + (Math.random() - 0.5) * 1.8;
        const minorA = Math.random() * Math.PI * 2;
        const tubeR = isOuterRing ? 1.4 * Math.random() : 0.9 * Math.random();

        this.superPositions[i3] = (majorR + Math.cos(minorA) * tubeR) * Math.cos(ringA);
        this.superPositions[i3 + 1] = Math.sin(minorA) * tubeR + Math.sin(ringA * 3) * (isOuterRing ? 1.5 : -1.2) + 0.6;
        this.superPositions[i3 + 2] = (majorR + Math.cos(minorA) * tubeR) * Math.sin(ringA);

        const sColor = galaxyNeon[i % galaxyNeon.length].clone().lerp(cWarmGold, 0.25);
        this.superColors[i3] = sColor.r;
        this.superColors[i3 + 1] = sColor.g;
        this.superColors[i3 + 2] = sColor.b;

        this.phases[i] = Math.random() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(this.currentPositions, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(this.currentColors, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(this.phases, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(this.kinds, 1));

      this.treeUniforms = {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(global.devicePixelRatio || 1, 2) },
        uGlowBoost: { value: 1.2 },
      };

      const mat = new THREE.ShaderMaterial({
        uniforms: this.treeUniforms,
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      this.particleMesh = new THREE.Points(geo, mat);
      this.worldRig.add(this.particleMesh);
    }

    buildCatenaryGarlands() {
      const THREE = this.THREE;
      this.garlandGroup = new THREE.Group();
      this.worldRig.add(this.garlandGroup);

      // 4 rich crisscrossing garlands & fairy-light cords + decorative 3D baubles & velvet bows
      const configs = [
        { color: 0xffd76a, turns: 6.5, phase: 0, radiusOffset: 0.24, radius: 0.048, opacity: 0.85 },
        { color: 0xff3b5c, turns: 5.5, phase: Math.PI * 0.5, radiusOffset: 0.28, radius: 0.036, opacity: 0.72 },
        { color: 0xffe8a3, turns: 7.0, phase: Math.PI, radiusOffset: 0.26, radius: 0.032, opacity: 0.75 },
        { color: 0x5cecff, turns: 5.0, phase: Math.PI * 1.5, radiusOffset: 0.3, radius: 0.028, opacity: 0.6 },
      ];

      for (const cfg of configs) {
        const pts = [];
        const steps = 180;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const angle = u * Math.PI * 2 * cfg.turns + cfg.phase;
          const r = (1.0 - u) * 4.78 + cfg.radiusOffset;
          const sag = Math.abs(Math.sin(angle * 3.5)) * 0.36 * (1 - u * 0.55);
          const y = -3.15 + u * 10.1 - sag;
          pts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, 180, cfg.radius, 6, false);
        const mat = new THREE.MeshStandardMaterial({
          color: cfg.color,
          emissive: cfg.color,
          emissiveIntensity: 0.95,
          metalness: 0.74,
          roughness: 0.2,
          transparent: true,
          opacity: cfg.opacity,
        });
        const mesh = new THREE.Mesh(geo, mat);
        this.garlandGroup.add(mesh);
        this.garlandMeshes.push({ mesh, baseOpacity: cfg.opacity });
      }

      // 32 realistic glossy decorative mini-baubles + 14 crimson velvet ribbon bows nestled on the 3D tree
      const decorPalette = [0xd91c3e, 0xffd75e, 0xf2f7ff, 0x1e88ff, 0xe84a8a, 0xd91c3e, 0xffc83d];
      const baubleGeo = new THREE.SphereGeometry(0.24, 16, 16);
      const bowLoopGeo = new THREE.TorusGeometry(0.18, 0.06, 8, 16);
      const bowMat = new THREE.MeshStandardMaterial({
        color: 0xd91636,
        emissive: 0x450510,
        roughness: 0.45,
        metalness: 0.15,
        transparent: true,
        opacity: 0.96,
      });
      this.canopyMaterials.push(bowMat);

      for (let i = 0; i < 34; i++) {
        const u = 0.07 + (i / 34) * 0.82;
        const ang = i * 2.39996 + 1.85;
        const r = (1.0 - u) * 4.55 + 0.36;
        const y = -3.4 + u * 10.0;
        const col = decorPalette[i % decorPalette.length];
        const bMat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.32,
          metalness: 0.78,
          roughness: 0.12,
          transparent: true,
          opacity: 0.96,
        });
        this.canopyMaterials.push(bMat);
        const m = new THREE.Mesh(baubleGeo, bMat);
        m.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        m.scale.setScalar(0.8 + (i % 3) * 0.24);
        this.canopyGroup.add(m);
      }

      for (let i = 0; i < 14; i++) {
        const u = 0.12 + (i / 14) * 0.72;
        const ang = i * 2.39996 + 0.95;
        const r = (1.0 - u) * 4.58 + 0.42;
        const y = -3.2 + u * 9.5;
        const bowGroup = new THREE.Group();
        const leftL = new THREE.Mesh(bowLoopGeo, bowMat);
        leftL.position.x = -0.15;
        leftL.rotation.z = 0.3;
        const rightL = new THREE.Mesh(bowLoopGeo, bowMat);
        rightL.position.x = 0.15;
        rightL.rotation.z = -0.3;
        bowGroup.add(leftL, rightL);
        bowGroup.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        bowGroup.lookAt(Math.cos(ang) * (r + 5), y, Math.sin(ang) * (r + 5));
        this.canopyGroup.add(bowGroup);
      }
    }

    buildSnowyBaseAndRings() {
      const THREE = this.THREE;
      this.baseGroup = new THREE.Group();
      this.baseGroup.position.set(0, -5.8, 0);

      // 1. Royal Crimson Velvet Christmas Tree Skirt with Gold Trim around the wooden trunk!
      const velvetMat = new THREE.MeshStandardMaterial({
        color: 0xa8102c,
        emissive: 0x30040d,
        roughness: 0.72,
        metalness: 0.14,
        transparent: true,
        opacity: 0.96,
      });
      this.canopyMaterials.push(velvetMat);
      const skirtMesh = new THREE.Mesh(new THREE.ConeGeometry(3.55, 0.72, 48), velvetMat);
      skirtMesh.position.y = 0.26;
      this.baseGroup.add(skirtMesh);

      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: 0xffd75e,
        emissive: 0x8f5b00,
        metalness: 0.82,
        roughness: 0.2,
        transparent: true,
        opacity: 0.96,
      });
      this.canopyMaterials.push(goldTrimMat);
      const trimRing = new THREE.Mesh(new THREE.TorusGeometry(3.52, 0.08, 12, 64), goldTrimMat);
      trimRing.rotation.x = Math.PI / 2;
      trimRing.position.y = -0.05;
      this.baseGroup.add(trimRing);

      // 2. Soft sculpted snowdrift pillow beneath the velvet tree skirt & presents
      const snowMoundMat = new THREE.MeshStandardMaterial({
        color: 0xe8f5ff,
        emissive: 0x1e355a,
        roughness: 0.82,
        metalness: 0.05,
        transparent: true,
        opacity: 0.9,
      });
      this.canopyMaterials.push(snowMoundMat);

      const moundGeo = new THREE.SphereGeometry(6.0, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.48);
      const mound = new THREE.Mesh(moundGeo, snowMoundMat);
      mound.scale.set(1.0, 0.14, 1.0);
      mound.position.y = -0.34;
      this.baseGroup.add(mound);

      // 3. Soft warm golden reflection aura on the snowy floor
      const ringDefs = [
        { inner: 5.5, outer: 5.64, color: 0xffe07d, speed: 0.26, opacity: 0.52 },
        { inner: 6.25, outer: 6.36, color: 0x4deeff, speed: -0.2, opacity: 0.34 },
      ];
      for (const rd of ringDefs) {
        const mesh = new THREE.Mesh(
          new THREE.RingGeometry(rd.inner, rd.outer, 72),
          new THREE.MeshBasicMaterial({
            color: rd.color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: rd.opacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = -0.14;
        this.baseGroup.add(mesh);
        this.baseRings.push({ mesh, speed: rd.speed, baseOpacity: rd.opacity });
      }

      this.worldRig.add(this.baseGroup);
    }

    buildTopStar() {
      const THREE = this.THREE;
      this.topStarGroup = new THREE.Group();
      this.topStarGroup.position.set(0, 7.25, 0);

      // Sculpted crisp metallic 5-point golden star (clearly defined star silhouette!)
      const starGeo = createStarGeometry(THREE, 0.96, 0.4, 0.26);
      const starMat = new THREE.MeshStandardMaterial({
        color: 0xffdf6b,
        emissive: 0xd98a00,
        emissiveIntensity: 1.45,
        metalness: 0.78,
        roughness: 0.16,
      });
      this.topStarMesh = new THREE.Mesh(starGeo, starMat);
      this.topStarGroup.add(this.topStarMesh);

      // Tasteful warm starburst halo behind the star (doesn't wash out the star shape!)
      const burstMat = new THREE.SpriteMaterial({
        map: this.starburstTexture,
        color: 0xffe48c,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.topStarBurst = new THREE.Sprite(burstMat);
      this.topStarBurst.scale.set(4.6, 4.6, 1);
      this.topStarBurst.position.z = -0.15;
      this.topStarGroup.add(this.topStarBurst);

      this.worldRig.add(this.topStarGroup);
    }

    buildGiftBoxes() {
      const THREE = this.THREE;
      const giftConfigs = [
        { pos: [-2.75, -5.25, 2.55], size: [1.22, 0.96, 1.22], boxCol: 0xd61e3e, ribbonCol: 0xffd760, float: false },
        { pos: [2.85, -5.2, 2.25], size: [1.1, 1.12, 1.1], boxCol: 0x1778d6, ribbonCol: 0xffe48c, float: false },
        { pos: [0.3, -5.3, 3.65], size: [1.38, 0.88, 1.04], boxCol: 0x168053, ribbonCol: 0xff3b5c, float: false },
        { pos: [-2.1, -5.25, -2.55], size: [1.15, 1.0, 1.15], boxCol: 0x9b2de0, ribbonCol: 0xffd760, float: false },
        { pos: [2.35, -5.25, -2.35], size: [1.22, 0.94, 1.22], boxCol: 0xe68a19, ribbonCol: 0xd61e3e, float: false },
        { pos: [-6.9, 1.4, -1.8], size: [0.86, 0.86, 0.86], boxCol: 0xd61e3e, ribbonCol: 0xffd760, float: true },
        { pos: [7.1, 2.1, -1.4], size: [0.82, 0.82, 0.82], boxCol: 0x9b2de0, ribbonCol: 0x3cecff, float: true },
      ];

      giftConfigs.forEach((cfg, idx) => {
        const group = new THREE.Group();
        const [w, h, d] = cfg.size;

        const boxMat = new THREE.MeshStandardMaterial({
          color: cfg.boxCol,
          emissive: cfg.boxCol,
          emissiveIntensity: 0.24,
          metalness: 0.2,
          roughness: 0.35,
        });

        const ribbonMat = new THREE.MeshStandardMaterial({
          color: cfg.ribbonCol,
          emissive: cfg.ribbonCol,
          emissiveIntensity: 0.55,
          metalness: 0.68,
          roughness: 0.2,
        });

        const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.78, d), boxMat);
        baseMesh.position.y = -h * 0.11;
        group.add(baseMesh);

        const band1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h * 0.79, d * 0.17), ribbonMat);
        band1.position.y = -h * 0.11;
        group.add(band1);

        const band2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.17, h * 0.79, d + 0.04), ribbonMat);
        band2.position.y = -h * 0.11;
        group.add(band2);

        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, h * 0.28, -d * 0.5);

        const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, h * 0.24, d * 1.07), boxMat);
        lidMesh.position.set(0, h * 0.1, d * 0.5);
        lidPivot.add(lidMesh);

        const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(w * 0.17, w * 0.045, 24, 6), ribbonMat);
        bow.position.set(0, h * 0.28, d * 0.5);
        lidPivot.add(bow);

        group.add(lidPivot);

        const innerGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTexture,
            color: cfg.ribbonCol,
            transparent: true,
            opacity: 0.2,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        innerGlow.scale.set(w * 2.1, w * 2.1, 1);
        innerGlow.position.y = h * 0.35;
        group.add(innerGlow);

        group.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
        group.rotation.y = idx * 0.78;

        this.giftGroup.add(group);
        this.giftBoxes.push({
          group,
          lidPivot,
          innerGlow,
          basePos: new THREE.Vector3(...cfg.pos),
          isFloating: cfg.float,
          phase: idx * 1.15,
        });
      });
    }

    buildFairyDust() {
      const THREE = this.THREE;
      const n = this.fairyDustCount;
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const speeds = new Float32Array(n);
      const phases = new Float32Array(n);
      const palette = [0xffe082, 0x3cecff, 0xff6ec7, 0x6bffc6, 0xfff5d6];

      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        const rad = 3.2 + Math.random() * 8.5;
        const ang = Math.random() * Math.PI * 2;
        pos[i3] = Math.cos(ang) * rad;
        pos[i3 + 1] = -6 + Math.random() * 16;
        pos[i3 + 2] = Math.sin(ang) * rad;

        const c = new THREE.Color(palette[i % palette.length]);
        col[i3] = c.r;
        col[i3 + 1] = c.g;
        col[i3 + 2] = c.b;
        speeds[i] = 0.45 + Math.random() * 1.1;
        phases[i] = Math.random() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

      const mat = new THREE.PointsMaterial({
        size: 0.34,
        map: this.glowTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      this.fairyDust = new THREE.Points(geo, mat);
      this.fairySpeeds = speeds;
      this.fairyPhases = phases;
      this.worldRig.add(this.fairyDust);
    }

    buildSnowfall() {
      const THREE = this.THREE;
      const count = this.snowCount;
      const positions = new Float32Array(count * 3);
      const speeds = new Float32Array(count);
      const drifts = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        positions[i3] = (Math.random() - 0.5) * 50;
        positions[i3 + 1] = (Math.random() - 0.5) * 34;
        positions[i3 + 2] = (Math.random() - 0.5) * 42;
        speeds[i] = 0.8 + Math.random() * 1.9;
        drifts[i] = Math.random() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        size: 0.25,
        map: this.glowTexture,
        color: 0xeef8ff,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      this.snowPoints = new THREE.Points(geo, mat);
      this.snowSpeeds = speeds;
      this.snowDrifts = drifts;
      this.scene.add(this.snowPoints);
    }

    spawnShootingStar() {
      const THREE = this.THREE;
      const palette = [0x90f0ff, 0xffe48c, 0xff80d5, 0xffffff];
      const color = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);

      const start = new THREE.Vector3(
        (Math.random() - 0.5) * 46,
        8 + Math.random() * 14,
        -18 - Math.random() * 18
      );
      const dir = new THREE.Vector3((Math.random() > 0.5 ? 1 : -1) * (16 + Math.random() * 12), -(6 + Math.random() * 6), 0);

      const trailGeo = new THREE.BufferGeometry().setFromPoints([start.clone(), start.clone()]);
      const trailMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(trailGeo, trailMat);
      this.scene.add(line);

      const head = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.starburstTexture,
          color: 0xffffff,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      head.scale.set(2.0, 2.0, 1);
      head.position.copy(start);
      this.scene.add(head);

      this.meteors.push({ line, head, start, dir, age: 0, duration: 0.95 + Math.random() * 0.45 });
    }

    setWishes(wishes) {
      const THREE = this.THREE;
      while (this.ornamentGroup.children.length > 0) {
        this.ornamentGroup.remove(this.ornamentGroup.children[0]);
      }
      this.ornamentEntries = [];

      const total = Math.max(1, wishes.length);
      wishes.forEach((wish, index) => {
        const u = 0.14 + (index / Math.max(total, 1)) * 0.72;
        const goldenAngle = index * 2.39996 + 0.55;
        const radius = (1.0 - u) * 4.58 + 0.62;
        const y = -3.7 + u * 9.5;

        const treePos = new THREE.Vector3(Math.cos(goldenAngle) * radius, y, Math.sin(goldenAngle) * radius);
        const orbitAngle = (index / total) * Math.PI * 2;
        const orbitPos = new THREE.Vector3(
          Math.cos(orbitAngle) * 8.6,
          Math.sin(orbitAngle * 2) * 2.3 + 0.7,
          Math.sin(orbitAngle) * 8.6
        );

        const entry = this.createOrnamentMesh(wish, treePos, orbitPos, index);
        this.ornamentGroup.add(entry.group);
        this.ornamentEntries.push(entry);
      });
    }

    createOrnamentMesh(wish, treePos, orbitPos, index) {
      const THREE = this.THREE;
      const group = new THREE.Group();
      group.position.copy(treePos);

      const color = new THREE.Color(wish.color || '#ffd700');
      const style = wish.style || 'classic';

      // Glossy blown-glass Christmas bauble material
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.85,
        metalness: 0.62,
        roughness: 0.12,
      });

      let coreGeo;
      if (style === 'crystal') coreGeo = new THREE.OctahedronGeometry(0.46, 0);
      else if (style === 'star') coreGeo = createStarGeometry(THREE, 0.48, 0.22, 0.16);
      else coreGeo = new THREE.SphereGeometry(0.42, 28, 28);

      const coreMesh = new THREE.Mesh(coreGeo, mat);
      coreMesh.userData.wishId = wish.id;
      group.add(coreMesh);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 0.16, 14),
        new THREE.MeshStandardMaterial({ color: 0xffd760, emissive: 0x775200, metalness: 0.88, roughness: 0.18 })
      );
      cap.position.y = 0.44;
      group.add(cap);

      const loop = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.018, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xffe48c, metalness: 0.9, roughness: 0.2 })
      );
      loop.position.y = 0.54;
      group.add(loop);

      if (style === 'ringed') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.6, 0.045, 10, 32),
          new THREE.MeshBasicMaterial({
            color: 0xfff5d6,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
          })
        );
        ring.rotation.x = Math.PI * 0.36;
        group.add(ring);
      }

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTexture,
          color,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(2.05, 2.05, 1);
      group.add(halo);

      return { wish, group, coreMesh, material: mat, halo, treePos, orbitPos, phase: index * 1.1, currentScale: 1 };
    }

    setPhotos(photoItems) {
      const THREE = this.THREE;
      // Clean up old photo frame textures & meshes
      for (const entry of this.photoEntries) {
        if (entry.texture) entry.texture.dispose();
        if (entry.mesh && entry.mesh.geometry) entry.mesh.geometry.dispose();
        if (entry.material) entry.material.dispose();
      }
      while (this.photoGroup.children.length > 0) {
        this.photoGroup.remove(this.photoGroup.children[0]);
      }
      this.photoEntries = [];

      const items = Array.isArray(photoItems) ? photoItems.slice(0, 18) : [];
      const total = Math.max(1, items.length);

      items.forEach((photo, idx) => {
        const img = new Image();
        img.onload = () => {
          if (this.disposed) return;
          const framed = createFramedPhotoCanvas(img, photo.name, photo.isFeatured);
          const tex = new THREE.CanvasTexture(framed.canvas);
          tex.needsUpdate = true;

          const baseH = 3.05;
          const baseW = Math.min(4.2, Math.max(1.8, baseH * framed.aspect));

          const geo = new THREE.PlaneGeometry(baseW, baseH);
          const mat = new THREE.MeshBasicMaterial({
            map: tex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.userData.photoId = photo.id;

          const group = new THREE.Group();
          group.add(mesh);

          // Soft warm golden glow behind floating Polaroid card
          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: this.glowTexture,
              color: photo.isFeatured ? 0xffd740 : 0xff6b8b,
              transparent: true,
              opacity: 0,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          halo.scale.set(baseW * 1.48, baseH * 1.48, 1);
          halo.position.z = -0.08;
          group.add(halo);

          // Distribute around the Christmas Tree in a balanced floating memory ring
          const ringAngle = (idx / total) * Math.PI * 2;
          const ringRadius = total <= 4 ? 6.4 : 7.3;
          const targetY = 0.8 + Math.sin(ringAngle * 2) * 1.35 + (total > 8 ? ((idx % 2) * 2.1 - 1.0) : 0);

          group.position.set(0, 1.0, 0);
          group.scale.setScalar(0.01);
          this.photoGroup.add(group);

          this.photoEntries.push({
            photo,
            group,
            mesh,
            material: mat,
            texture: tex,
            halo,
            ringAngle,
            ringRadius,
            targetY,
            phase: idx * 0.9,
          });
        };
        img.src = photo.url;
      });
    }

    setPhotoShowcase(active) {
      const next = active ? 1.0 : 0.0;
      if (next > 0.5 && this.targetPhotoShowcase < 0.5) {
        this.triggerShockwave(0xffd740, 14);
        this.spawnFirework();
      }
      this.targetPhotoShowcase = next;
    }

    pickPhotoAtScreen(clientX, clientY) {
      if (this.photoShowcaseProgress < 0.35 || this.photoEntries.length === 0) return null;
      const THREE = this.THREE;
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
      const hits = this.raycaster.intersectObjects(
        this.photoEntries.map((e) => e.mesh),
        false
      );
      if (hits.length > 0 && hits[0].object.userData.photoId) {
        return this.photoEntries.find((e) => e.photo.id === hits[0].object.userData.photoId) || null;
      }
      return null;
    }

    pickOrnamentAtScreen(clientX, clientY, maxPixelRadius = 72) {
      const THREE = this.THREE;
      const rect = this.renderer.domElement.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;

      const ndcX = (px / rect.width) * 2 - 1;
      const ndcY = -(py / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
      const meshes = this.ornamentEntries.map((e) => e.coreMesh);
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length > 0 && hits[0].object.userData.wishId) {
        return this.ornamentEntries.find((e) => e.wish.id === hits[0].object.userData.wishId) || null;
      }

      let closest = null;
      let bestDist = maxPixelRadius;
      const worldVec = new THREE.Vector3();

      for (const entry of this.ornamentEntries) {
        entry.group.getWorldPosition(worldVec);
        worldVec.project(this.camera);
        if (worldVec.z > 1) continue;
        const sx = (worldVec.x * 0.5 + 0.5) * rect.width;
        const sy = (-worldVec.y * 0.5 + 0.5) * rect.height;
        const dist = Math.hypot(sx - px, sy - py);
        if (dist < bestDist) {
          bestDist = dist;
          closest = entry;
        }
      }
      return closest;
    }

    setHoveredOrnament(wishId) {
      this.hoveredOrnamentId = wishId || null;
    }

    celebrateOrnament(wishId) {
      const THREE = this.THREE;
      this.selectedOrnamentId = wishId || null;
      const entry = this.ornamentEntries.find((e) => e.wish.id === wishId);
      if (entry) {
        const wp = new THREE.Vector3();
        entry.group.getWorldPosition(wp);
        this.spawnFirework(wp, new THREE.Color(entry.wish.color || '#ffd700'), 100);
        this.spawnShockwave(wp, new THREE.Color(entry.wish.color || '#ffd700'), 6.0);
      }
    }

    triggerShockwave(colorHex = 0x00f0ff, maxRadius = 16) {
      const THREE = this.THREE;
      this.spawnShockwave(new THREE.Vector3(0, 0.5, 0), new THREE.Color(colorHex), maxRadius);
    }

    spawnShockwave(origin, color, maxRadius = 15) {
      const THREE = this.THREE;
      const geo = new THREE.RingGeometry(0.45, 0.88, 64);
      const mat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      mesh.rotation.x = Math.PI * 0.42;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, age: 0, duration: 1.4, maxRadius });
    }

    spawnFirework(customOrigin = null, customColor = null, count = 115) {
      const THREE = this.THREE;
      const origin =
        customOrigin ||
        new THREE.Vector3((Math.random() - 0.5) * 30, 3.8 + Math.random() * 10, -12 - Math.random() * 15);

      const palette = [0xff2e55, 0xffd760, 0x3cecff, 0xc56bff, 0xff5eb8, 0x22e890, 0xffffff];
      const baseColor = customColor || new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
      const altColor = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);

      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const velocities = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        positions[i3] = origin.x;
        positions[i3 + 1] = origin.y;
        positions[i3 + 2] = origin.z;

        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const isInner = i % 3 === 0;
        const speed = isInner ? 2.6 + Math.random() * 2.6 : 5.2 + Math.random() * 5.0;
        velocities[i3] = Math.sin(phi) * Math.cos(theta) * speed;
        velocities[i3 + 1] = Math.cos(phi) * speed;
        velocities[i3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

        const c = isInner ? altColor : baseColor;
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.PointsMaterial({
        size: 0.44,
        map: this.glowTexture,
        vertexColors: true,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const points = new THREE.Points(geo, mat);
      this.scene.add(points);
      this.fireworks.push({ points, velocities, age: 0, duration: 1.7 + Math.random() * 0.5 });
    }

    injectRadialBurst(strength = 0.25) {
      for (let i = 0; i < this.particleCount; i++) {
        const i3 = i * 3;
        const x = this.currentPositions[i3];
        const y = this.currentPositions[i3 + 1];
        const z = this.currentPositions[i3 + 2];
        const len = Math.hypot(x, y, z) || 1;
        const impulse = strength * (0.6 + Math.random() * 1.15);
        this.burstVelocities[i3] = (x / len) * impulse;
        this.burstVelocities[i3 + 1] = (y / len) * impulse + 0.04;
        this.burstVelocities[i3 + 2] = (z / len) * impulse;
      }
    }

    setMode(nextMode, options = {}) {
      this.mode = nextMode;
      const kindAttr = this.particleMesh.geometry.attributes.aKind;

      if (nextMode === 'tree') {
        this.targetPositions = this.treePositions;
        this.targetColors = this.treeColors;
        this.targetCanopyOpacity = 1.0;
        this.targetSnowIntensity = 1.0;
        this.fireworkRate = 0.5;
        this.targetGiftsOpen = 0;
        this.treeUniforms.uGlowBoost.value = 1.2;
        this.auroraUniforms.uIntensity.value = 1.0;
        // Restore natural pine needle rendering vs glowing fairy bulbs
        for (let i = 0; i < this.particleCount; i++) {
          kindAttr.array[i] = i / this.particleCount < 0.54 ? 0.0 : 1.0;
        }
        kindAttr.needsUpdate = true;
      } else {
        this.targetCanopyOpacity = 0.0;
        // In Galaxy / Text / Super Magic modes, turn ALL particles into radiant glowing starlight!
        kindAttr.array.fill(1.0);
        kindAttr.needsUpdate = true;

        if (nextMode === 'galaxy') {
          this.targetPositions = this.galaxyPositions;
          this.targetColors = this.galaxyColors;
          this.targetSnowIntensity = 2.6;
          this.fireworkRate = 1.7;
          this.targetGiftsOpen = 0.25;
          this.treeUniforms.uGlowBoost.value = 1.48;
          this.auroraUniforms.uIntensity.value = 1.45;
          this.injectRadialBurst(0.6);
          this.triggerShockwave(0x00f0ff, 18);
          this.triggerShockwave(0xff4ecd, 14);
          for (let k = 0; k < 4; k++) this.spawnFirework();
        } else if (nextMode === 'text') {
          const phrase = options.message || 'GIÁNG SINH AN LÀNH 2026';
          const sampled = NS.sampleTextTo3DPoints(phrase, this.particleCount);
          this.textPositions = sampled.positions;
          this.textColors = sampled.colors;
          this.targetPositions = this.textPositions;
          this.targetColors = this.textColors;
          this.targetSnowIntensity = 1.45;
          this.fireworkRate = 1.1;
          this.targetGiftsOpen = 0.15;
          this.treeUniforms.uGlowBoost.value = 1.35;
          this.auroraUniforms.uIntensity.value = 1.25;
          this.targetRotY = 0;
          this.triggerShockwave(0xffd700, 13);
          this.spawnFirework();
        } else if (nextMode === 'super') {
          this.targetPositions = this.superPositions;
          this.targetColors = this.superColors;
          this.targetSnowIntensity = 3.4;
          this.fireworkRate = 3.6;
          this.targetGiftsOpen = 1.0;
          this.treeUniforms.uGlowBoost.value = 1.75;
          this.auroraUniforms.uIntensity.value = 1.8;
          this.injectRadialBurst(0.92);
          this.triggerShockwave(0xffd700, 22);
          this.triggerShockwave(0xff1e56, 17);
          this.triggerShockwave(0x00f0ff, 13);
          for (let k = 0; k < 6; k++) this.spawnFirework();
        }
      }
    }

    applyHandMotion(normX, normY) {
      this.targetRotY = normX * Math.PI * 1.15;
      this.targetCamY = 1.35 + normY * 4.4;
      this.targetParallaxX = normX * 2.5;
      this.targetParallaxY = normY * 1.6;
    }

    addRotationDelta(dx, dy) {
      this.targetRotY += dx;
      this.targetCamY = Math.max(-2.6, Math.min(7.2, this.targetCamY + dy));
    }

    setTargetScale(scale) {
      this.targetScale = Math.max(0.58, Math.min(1.85, scale));
    }

    adjustScale(delta) {
      this.setTargetScale(this.targetScale + delta);
    }

    animate() {
      if (this.disposed) return;
      this.rafId = global.requestAnimationFrame(this.animate);

      const THREE = this.THREE;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.time += dt;

      this.treeUniforms.uTime.value = this.time;
      this.starUniforms.uTime.value = this.time;
      this.auroraUniforms.uTime.value = this.time;

      if (this.mode !== 'text') {
        this.targetRotY += dt * this.autoSpinSpeed * (this.mode === 'super' ? 2.5 : 1.0);
      }
      const damp = 1 - Math.exp(-dt * 15.5);
      this.currentRotY += (this.targetRotY - this.currentRotY) * damp;
      this.currentCamY += (this.targetCamY - this.currentCamY) * damp;
      this.currentScale += (this.targetScale - this.currentScale) * damp;
      this.currentParallaxX += (this.targetParallaxX - this.currentParallaxX) * damp;
      this.currentParallaxY += (this.targetParallaxY - this.currentParallaxY) * damp;
      this.snowIntensity += (this.targetSnowIntensity - this.snowIntensity) * damp;
      this.giftsOpenProgress += (this.targetGiftsOpen - this.giftsOpenProgress) * (1 - Math.exp(-dt * 10.5));
      this.canopyOpacity += (this.targetCanopyOpacity - this.canopyOpacity) * (1 - Math.exp(-dt * 12.5));
      this.photoShowcaseProgress += (this.targetPhotoShowcase - this.photoShowcaseProgress) * (1 - Math.exp(-dt * 13.5));

      // Fade solid pine canopy smoothly during Tree <-> Explosion transitions
      this.canopyGroup.visible = this.canopyOpacity > 0.02;
      for (const m of this.canopyMaterials) {
        m.opacity = this.canopyOpacity * 0.96;
      }
      this.garlandGroup.visible = this.canopyOpacity > 0.05;
      for (const g of this.garlandMeshes) {
        g.mesh.material.opacity = g.baseOpacity * this.canopyOpacity;
      }

      this.worldRig.rotation.y = this.mode === 'text' ? this.currentRotY * 0.14 : this.currentRotY;
      this.worldRig.scale.setScalar(this.currentScale);

      this.camera.position.x = this.currentParallaxX * 0.72;
      this.camera.position.y = this.currentCamY;
      this.camera.lookAt(0, 0.7, 0);

      this.bgGroup.position.x = -this.currentParallaxX * 1.45;
      this.bgGroup.position.y = -this.currentParallaxY * 1.05;
      this.bgGroup.rotation.y = this.time * 0.012;

      const posAttr = this.particleMesh.geometry.attributes.position;
      const colAttr = this.particleMesh.geometry.attributes.aColor;
      const pArr = posAttr.array;
      const cArr = colAttr.array;
      const tPos = this.targetPositions;
      const tCol = this.targetColors;
      const vel = this.burstVelocities;
      const morphRate = Math.min(1, dt * (this.mode === 'text' ? 12.5 : 10.5));
      const swirlAmt = this.mode === 'galaxy' ? 0.0085 : this.mode === 'super' ? 0.016 : 0;

      for (let i = 0; i < this.particleCount; i++) {
        const i3 = i * 3;
        if (Math.abs(vel[i3]) + Math.abs(vel[i3 + 1]) + Math.abs(vel[i3 + 2]) > 0.0004) {
          pArr[i3] += vel[i3];
          pArr[i3 + 1] += vel[i3 + 1];
          pArr[i3 + 2] += vel[i3 + 2];
          vel[i3] *= 0.91;
          vel[i3 + 1] *= 0.91;
          vel[i3 + 2] *= 0.91;
        }
        if (swirlAmt > 0) {
          const x = pArr[i3];
          const z = pArr[i3 + 2];
          pArr[i3] = x * Math.cos(swirlAmt) - z * Math.sin(swirlAmt);
          pArr[i3 + 2] = x * Math.sin(swirlAmt) + z * Math.cos(swirlAmt);
        }
        pArr[i3] += (tPos[i3] - pArr[i3]) * morphRate;
        pArr[i3 + 1] += (tPos[i3 + 1] - pArr[i3 + 1]) * morphRate;
        pArr[i3 + 2] += (tPos[i3 + 2] - pArr[i3 + 2]) * morphRate;

        cArr[i3] += (tCol[i3] - cArr[i3]) * morphRate;
        cArr[i3 + 1] += (tCol[i3 + 1] - cArr[i3 + 1]) * morphRate;
        cArr[i3 + 2] += (tCol[i3 + 2] - cArr[i3 + 2]) * morphRate;
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      for (const r of this.baseRings) {
        r.mesh.rotation.z += dt * r.speed * (this.mode === 'super' ? 3.0 : 1.0);
        const vis = this.mode === 'tree' ? 1.0 : this.mode === 'super' ? 1.4 : 0.2;
        r.mesh.material.opacity += (r.baseOpacity * vis - r.mesh.material.opacity) * damp;
      }

      const starTargetScale = this.mode === 'tree' ? 1.05 : this.mode === 'super' ? 1.45 : 0.45;
      const starTargetY = this.mode === 'tree' ? 7.25 : this.mode === 'text' ? 6.6 : 8.0;
      this.topStarGroup.position.y += (starTargetY - this.topStarGroup.position.y) * damp;
      this.topStarGroup.scale.lerp(new THREE.Vector3(starTargetScale, starTargetScale, starTargetScale), damp);
      this.topStarMesh.rotation.y = this.time * 1.1;
      this.topStarBurst.material.rotation = this.time * 0.35;
      this.topStarBurst.scale.setScalar(4.4 + Math.sin(this.time * 3.8) * 0.5);

      const fdPos = this.fairyDust.geometry.attributes.position;
      const fdArr = fdPos.array;
      for (let i = 0; i < this.fairyDustCount; i++) {
        const i3 = i * 3;
        fdArr[i3 + 1] += this.fairySpeeds[i] * dt * (this.mode === 'super' ? 2.4 : 1.0);
        fdArr[i3] += Math.sin(this.time * 1.2 + this.fairyPhases[i]) * dt * 0.35;
        if (fdArr[i3 + 1] > 10.5) fdArr[i3 + 1] = -6.0;
      }
      fdPos.needsUpdate = true;

      const isOrbiting = this.mode === 'galaxy' || this.mode === 'super';
      const isTextMode = this.mode === 'text';

      for (const entry of this.ornamentEntries) {
        let dest = entry.treePos;
        if (isOrbiting) {
          const ang = Math.atan2(entry.orbitPos.z, entry.orbitPos.x) + this.time * (this.mode === 'super' ? 0.92 : 0.38);
          const rad = this.mode === 'super' ? 9.8 : 8.4;
          dest = new THREE.Vector3(
            Math.cos(ang) * rad,
            entry.orbitPos.y + Math.sin(this.time * 2.2 + entry.phase) * 0.5,
            Math.sin(ang) * rad
          );
        } else if (isTextMode) {
          dest = new THREE.Vector3(entry.orbitPos.x * 1.2, entry.orbitPos.y * 1.4 - 0.5, -4.5);
        }

        const floatY = Math.sin(this.time * 2.0 + entry.phase) * 0.12;
        entry.group.position.x += (dest.x - entry.group.position.x) * damp;
        entry.group.position.y += (dest.y + floatY - entry.group.position.y) * damp;
        entry.group.position.z += (dest.z - entry.group.position.z) * damp;
        entry.coreMesh.rotation.y = this.time * 0.8 + entry.phase;

        const isHovered = entry.wish.id === this.hoveredOrnamentId;
        const isSelected = entry.wish.id === this.selectedOrnamentId;
        const desiredScale = isSelected ? 1.65 : isHovered ? 1.45 : 1.0;
        entry.currentScale += (desiredScale - entry.currentScale) * 0.16;
        entry.group.scale.setScalar(entry.currentScale);

        entry.material.emissiveIntensity = isHovered || isSelected ? 2.2 : 0.85 + Math.sin(this.time * 3 + entry.phase) * 0.2;
        entry.halo.scale.setScalar(isHovered || isSelected ? 3.2 : 2.05 + Math.sin(this.time * 2.5 + entry.phase) * 0.2);
      }

      for (const g of this.giftBoxes) {
        if (g.isFloating) {
          g.group.position.y = g.basePos.y + Math.sin(this.time * 1.4 + g.phase) * 0.55;
          g.group.rotation.y = this.time * 0.45 + g.phase;
        } else {
          g.group.position.y = g.basePos.y + this.giftsOpenProgress * 0.48;
        }
        g.lidPivot.rotation.x = -this.giftsOpenProgress * 1.78;
        g.innerGlow.material.opacity = 0.2 + this.giftsOpenProgress * 0.78;
        g.innerGlow.scale.setScalar(1.8 + this.giftsOpenProgress * 2.2);
      }

      // Animate Floating 3D Christmas Photo Frames (bloom out when raising 1 finger!)
      const pProg = this.photoShowcaseProgress;
      this.photoGroup.visible = pProg > 0.02;
      if (pProg > 0.02) {
        const ease = 1 - Math.pow(1 - pProg, 3);
        const camWorldPos = this.camera.position;
        const tempWorld = new THREE.Vector3();

        for (const entry of this.photoEntries) {
          const ang = entry.ringAngle + this.time * 0.14;
          const r = entry.ringRadius * ease;
          const bob = Math.sin(this.time * 1.9 + entry.phase) * 0.22;

          entry.group.position.set(
            Math.cos(ang) * r,
            1.0 + (entry.targetY - 1.0) * ease + bob,
            Math.sin(ang) * r
          );

          // Always face smoothly toward the camera so user reads every photo cleanly
          entry.group.lookAt(camWorldPos);
          entry.group.getWorldPosition(tempWorld);
          const frontBoost = tempWorld.z > 2.5 ? 1.0 + Math.min(0.24, (tempWorld.z - 2.5) * 0.045) : 1.0;

          entry.group.scale.setScalar(Math.max(0.01, ease * frontBoost));
          entry.material.opacity = Math.min(1, pProg * 1.2);
          entry.halo.material.opacity = Math.min(0.45, pProg * 0.45);
        }
      }

      const snowPos = this.snowPoints.geometry.attributes.position;
      const sArr = snowPos.array;
      for (let i = 0; i < this.snowCount; i++) {
        const i3 = i * 3;
        sArr[i3 + 1] -= this.snowSpeeds[i] * dt * this.snowIntensity;
        sArr[i3] += Math.sin(this.time * 0.95 + this.snowDrifts[i]) * dt * 0.55 * this.snowIntensity;
        if (sArr[i3 + 1] < -14) {
          sArr[i3 + 1] = 17;
          sArr[i3] = (Math.random() - 0.5) * 50;
        }
      }
      snowPos.needsUpdate = true;

      this.meteorCooldown -= dt;
      if (this.meteorCooldown <= 0) {
        this.spawnShootingStar();
        this.meteorCooldown = 2.4 + Math.random() * 2.8;
      }
      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.age += dt;
        const t = m.age / m.duration;
        if (t >= 1) {
          this.scene.remove(m.line);
          this.scene.remove(m.head);
          m.line.geometry.dispose();
          m.line.material.dispose();
          m.head.material.dispose();
          this.meteors.splice(i, 1);
        } else {
          const headPos = m.start.clone().addScaledVector(m.dir, t);
          const tailPos = m.start.clone().addScaledVector(m.dir, Math.max(0, t - 0.22));
          const arr = m.line.geometry.attributes.position.array;
          arr[0] = tailPos.x; arr[1] = tailPos.y; arr[2] = tailPos.z;
          arr[3] = headPos.x; arr[4] = headPos.y; arr[5] = headPos.z;
          m.line.geometry.attributes.position.needsUpdate = true;
          m.head.position.copy(headPos);
          const fade = Math.sin(t * Math.PI);
          m.line.material.opacity = fade * 0.9;
          m.head.material.opacity = fade;
        }
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.age += dt;
        const t = sw.age / sw.duration;
        if (t >= 1) {
          this.scene.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          sw.mesh.material.dispose();
          this.shockwaves.splice(i, 1);
        } else {
          const ease = 1 - Math.pow(1 - t, 3);
          sw.mesh.scale.setScalar(1 + ease * sw.maxRadius);
          sw.mesh.material.opacity = (1 - t) * 0.92;
        }
      }

      this.fireworkCooldown -= dt;
      if (this.fireworkCooldown <= 0) {
        this.spawnFirework();
        this.fireworkCooldown = Math.max(0.22, (1 / this.fireworkRate) * (0.65 + Math.random() * 0.7));
      }
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const fw = this.fireworks[i];
        fw.age += dt;
        const t = fw.age / fw.duration;
        if (t >= 1) {
          this.scene.remove(fw.points);
          fw.points.geometry.dispose();
          fw.points.material.dispose();
          this.fireworks.splice(i, 1);
        } else {
          const attr = fw.points.geometry.attributes.position;
          const arr = attr.array;
          const v = fw.velocities;
          for (let k = 0; k < arr.length; k += 3) {
            arr[k] += v[k] * dt;
            arr[k + 1] += v[k + 1] * dt;
            arr[k + 2] += v[k + 2] * dt;
            v[k] *= 0.97;
            v[k + 1] = v[k + 1] * 0.97 - 2.6 * dt;
            v[k + 2] *= 0.97;
          }
          attr.needsUpdate = true;
          fw.points.material.opacity = Math.max(0, 1 - Math.pow(t, 1.45));
        }
      }

      this.renderer.render(this.scene, this.camera);
    }

    bindResize() {
      this.handleResize = () => {
        if (this.disposed) return;
        this.width = this.container.clientWidth || global.innerWidth;
        this.height = this.container.clientHeight || global.innerHeight;
        this.camera.aspect = this.width / this.height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.width, this.height);
      };
      global.addEventListener('resize', this.handleResize, { passive: true });
    }

    dispose() {
      this.disposed = true;
      global.cancelAnimationFrame(this.rafId);
      global.removeEventListener('resize', this.handleResize);
      this.renderer.dispose();
    }
  }

  /* ========================================================================
     2. REALISTIC PAINTER-SORTED 3D CANVAS FALLBACK ENGINE
     Draws a lush layered evergreen spruce tree with real shaded pine boughs,
     frosted needle tips, wooden cedar trunk, snowy hill, draped golden garlands,
     delicate twinkling fairy lights, glossy glass Wish Ornaments, 5-point metallic
     golden star topper, 3D perspective gift boxes, Aurora, Shooting Stars & Fireworks!
     ======================================================================== */

  class Canvas3DFallbackScene {
    constructor(container) {
      this.engineType = 'canvas-3d-fallback';
      this.container = container;
      this.canvas = document.createElement('canvas');
      this.canvas.style.width = '100%';
      this.canvas.style.height = '100%';
      this.canvas.style.display = 'block';
      this.container.innerHTML = '';
      this.container.appendChild(this.canvas);
      this.ctx = this.canvas.getContext('2d');

      this.particleCount = 4200;
      this.mode = 'tree';
      this.time = 0;
      this.lastFrame = performance.now();
      this.disposed = false;

      this.targetRotY = 0;
      this.currentRotY = 0;
      this.targetCamY = 1.05;
      this.currentCamY = 1.05;
      this.targetScale = 0.85;
      this.currentScale = 0.85;
      this.targetParallaxX = 0;
      this.targetParallaxY = 0;
      this.treeSolidAlpha = 1.0;
      this.targetTreeSolidAlpha = 1.0;
      this.photoShowcaseProgress = 0.0;
      this.targetPhotoShowcase = 0.0;

      this.hoveredOrnamentId = null;
      this.selectedOrnamentId = null;
      this.ornaments = [];
      this.photoEntries = [];
      this.shockwaves = [];
      this.fireworks = [];
      this.meteors = [];
      this.fireworkCooldown = 0.8;
      this.fireworkRate = 0.55;
      this.meteorCooldown = 2.0;
      this.snowIntensity = 1.0;

      this.initBoughSprites();
      this.initParticles();
      this.initStarsAndSnow();
      this.resize();
      this.handleResize = () => this.resize();
      global.addEventListener('resize', this.handleResize, { passive: true });

      this.animate = this.animate.bind(this);
      this.rafId = global.requestAnimationFrame(this.animate);
    }

    resize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.width = this.container.clientWidth || global.innerWidth;
      this.height = this.container.clientHeight || global.innerHeight;
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /**
     * Pre-renders 6 realistic feathery spruce-needle bough sprites (from deep shadow to sunlit snow-frosted)
     * and arranges them in 12 natural 3D whorls + decorative mini glass baubles around the tree!
     */
    initBoughSprites() {
      // Pre-bake 6 feathery needle sprig sprites for ultra-fast, lifelike rendering
      this.boughTextures = [
        createPineBoughSpriteCanvas(0.18, false),
        createPineBoughSpriteCanvas(0.42, false),
        createPineBoughSpriteCanvas(0.66, false),
        createPineBoughSpriteCanvas(0.84, false),
        createPineBoughSpriteCanvas(0.58, true),
        createPineBoughSpriteCanvas(0.88, true),
      ];

      this.boughs = [];
      const whorls = 12;
      for (let w = 0; w < whorls; w++) {
        const wf = w / (whorls - 1);
        const count = Math.max(5, Math.round(18 - wf * 11));
        const maxR = (1 - wf * 0.89) * 4.55 + 0.25;
        // Lift lowest pine skirt gracefully so the wooden cedar trunk & velvet tree skirt look regal!
        const baseY = -2.6 + wf * 9.6;

        for (let b = 0; b < count; b++) {
          const ang = (b / count) * Math.PI * 2 + w * 0.59;
          for (let seg = 0; seg < 2; seg++) {
            const dist = maxR * (seg === 0 ? 0.52 : 0.96);
            const droop = seg === 0 ? 0.14 : 0.54 * (1 - wf * 0.55);
            this.boughs.push({
              x: Math.cos(ang) * dist,
              y: baseY - droop,
              z: Math.sin(ang) * dist,
              scaleW: (seg === 0 ? 2.55 : 2.15) * (1 - wf * 0.56) + 0.62,
              isTip: seg === 1,
              hasSnow: seg === 1 && (b + w) % 2 === 0,
              wf,
            });
          }
        }
      }

      // 38 decorative glossy glass baubles + 16 red velvet ribbon bows + 12 candy canes & pinecones!
      const accentCols = ['#e61e43', '#ffd748', '#f5f9ff', '#209cff', '#ff4d88', '#ffd748', '#d91636'];
      this.accentBaubles = [];
      for (let i = 0; i < 38; i++) {
        const u = 0.07 + (i / 38) * 0.83;
        const ang = i * 2.39996 + 1.9;
        const r = (1 - u) * 4.55 + 0.38;
        this.accentBaubles.push({
          x: Math.cos(ang) * r,
          y: -3.3 + u * 10.0,
          z: Math.sin(ang) * r,
          color: accentCols[i % accentCols.length],
          rad: 5.8 + (i % 3) * 1.9,
        });
      }

      this.ribbonBows = [];
      for (let i = 0; i < 16; i++) {
        const u = 0.1 + (i / 16) * 0.76;
        const ang = i * 2.39996 + 0.85;
        const r = (1 - u) * 4.58 + 0.42;
        this.ribbonBows.push({
          x: Math.cos(ang) * r,
          y: -3.2 + u * 9.65,
          z: Math.sin(ang) * r,
          scale: 0.78 + (1 - u) * 0.38,
        });
      }

      this.candyCanes = [];
      for (let i = 0; i < 12; i++) {
        const u = 0.12 + (i / 12) * 0.7;
        const ang = i * 2.39996 + 2.8;
        const r = (1 - u) * 4.55 + 0.4;
        this.candyCanes.push({
          x: Math.cos(ang) * r,
          y: -3.25 + u * 9.4,
          z: Math.sin(ang) * r,
          tilt: i % 2 === 0 ? -0.35 : 0.35,
        });
      }
    }

    initParticles() {
      const n = this.particleCount;
      this.pos = new Float32Array(n * 3);
      this.treePos = new Float32Array(n * 3);
      this.galaxyPos = new Float32Array(n * 3);
      this.superPos = new Float32Array(n * 3);
      this.textPos = new Float32Array(n * 3);
      this.targetPos = this.treePos;

      this.treeColors = new Array(n);
      this.galaxyColors = new Array(n);
      this.superColors = new Array(n);
      this.textColors = new Array(n);
      this.targetColors = this.treeColors;
      this.sizes = new Float32Array(n);
      this.phases = new Float32Array(n);
      this.isBulb = new Uint8Array(n);

      const pineGreens = ['#0c4a2a', '#13663a', '#1b854b', '#27a35e', '#d6f2ff'];
      const fairyPalette = ['#ffe28a', '#ffbe3d', '#ffe28a', '#ff335c', '#fff7e0', '#3eeeff', '#ff64bc', '#c975ff'];
      const galaxyNeon = ['#ff2e55', '#ffd760', '#3cecff', '#ff5eb8', '#b829ff', '#22e890', '#ffffff'];

      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        const ratio = i / n;
        this.phases[i] = Math.random() * Math.PI * 2;

        if (ratio < 0.36) {
          // 36% Fine evergreen pine needle highlights & frost dust on boughs
          const u = Math.pow(Math.random(), 0.82);
          const maxR = Math.max(0.2, (1 - u) * 4.85);
          const r = Math.pow(Math.random(), 0.35) * maxR;
          const ang = Math.random() * Math.PI * 2;
          const lobes = 10;
          const lobe = 0.88 + 0.14 * Math.sin(ang * lobes + u * 12);
          this.treePos[i3] = Math.cos(ang) * r * lobe;
          this.treePos[i3 + 1] = -4.0 + u * 10.85 + (Math.random() - 0.5) * 0.25;
          this.treePos[i3 + 2] = Math.sin(ang) * r * lobe;
          this.treeColors[i] = r > maxR * 0.88 && Math.random() < 0.4 ? pineGreens[4] : pineGreens[i % 4];
          this.sizes[i] = 1.55;
          this.isBulb[i] = 0;
        } else if (ratio < 0.84) {
          // 48% Lush 4-strand catenary fairy-light strings with even arc-length spacing (no top washout!)
          const strand = i % 4;
          const rawU = (ratio - 0.36) / 0.48;
          const u = 1.0 - Math.pow(1.0 - rawU, 0.56);
          const turns = strand % 2 === 0 ? 7.5 : 6.0;
          const ang = u * Math.PI * 2 * turns + (strand * Math.PI) / 2;
          const r = Math.max(0.28, (1 - u) * 4.8 + 0.3);
          const sag = Math.abs(Math.sin(ang * 3.5)) * 0.35 * (1 - u * 0.55);
          this.treePos[i3] = Math.cos(ang) * r + (Math.random() - 0.5) * 0.07;
          this.treePos[i3 + 1] = -3.15 + u * 10.1 - sag + (Math.random() - 0.5) * 0.05;
          this.treePos[i3 + 2] = Math.sin(ang) * r + (Math.random() - 0.5) * 0.07;
          if (strand === 0) this.treeColors[i] = i % 4 === 0 ? '#fff6d6' : '#ffd85e';
          else if (strand === 1) this.treeColors[i] = i % 2 === 0 ? '#ff2e55' : '#ffb833';
          else if (strand === 2) this.treeColors[i] = fairyPalette[i % fairyPalette.length];
          else this.treeColors[i] = i % 2 === 0 ? '#ffdd73' : '#3eeeff';
          this.sizes[i] = 2.05;
          this.isBulb[i] = 1;
        } else {
          // 16% Extra scattered sparkling micro fairy bulbs balanced by cone surface area
          const u = 1.0 - Math.pow(Math.random(), 0.56);
          const ang = Math.random() * Math.PI * 2;
          const r = Math.max(0.25, (1 - u) * 4.72 + 0.28);
          this.treePos[i3] = Math.cos(ang) * r;
          this.treePos[i3 + 1] = -3.7 + u * 10.55 + (Math.random() - 0.5) * 0.22;
          this.treePos[i3 + 2] = Math.sin(ang) * r;
          this.treeColors[i] = fairyPalette[i % fairyPalette.length];
          this.sizes[i] = 2.15;
          this.isBulb[i] = 1;
        }

        // Galaxy
        const arm = i % 5;
        const gr = 1.2 + Math.pow(Math.random(), 0.72) * 13.5;
        const ga = gr * 0.5 + (arm / 5) * Math.PI * 2;
        this.galaxyPos[i3] = Math.cos(ga) * gr + (Math.random() - 0.5) * 1.2;
        this.galaxyPos[i3 + 1] = (Math.random() - 0.5) * 3.0 + 0.6;
        this.galaxyPos[i3 + 2] = Math.sin(ga) * gr + (Math.random() - 0.5) * 1.2;
        this.galaxyColors[i] = galaxyNeon[(arm + Math.floor(gr * 0.32)) % galaxyNeon.length];

        // Super Ring
        const ra = Math.random() * Math.PI * 2;
        const mr = i % 3 === 0 ? 5.4 : 9.8;
        this.superPos[i3] = Math.cos(ra) * mr + (Math.random() - 0.5) * 1.5;
        this.superPos[i3 + 1] = Math.sin(ra * 3) * 1.7 + (Math.random() - 0.5) * 1.2 + 0.6;
        this.superPos[i3 + 2] = Math.sin(ra) * mr + (Math.random() - 0.5) * 1.5;
        this.superColors[i] = galaxyNeon[i % galaxyNeon.length];

        this.pos[i3] = this.treePos[i3];
        this.pos[i3 + 1] = this.treePos[i3 + 1];
        this.pos[i3 + 2] = this.treePos[i3 + 2];
      }
    }

    initStarsAndSnow() {
      const starCols = ['#ffffff', '#d8f1ff', '#ffe9a8', '#c9d9ff'];
      this.snow = Array.from({ length: 210 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 1 + Math.random() * 2.2,
        vy: 0.038 + Math.random() * 0.088,
        phase: Math.random() * Math.PI * 2,
      }));
      this.stars = Array.from({ length: 300 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.65 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
        color: starCols[i % starCols.length],
      }));
      // Dreamy cinematic winter bokeh light orbs floating softly in the background
      const bokehCols = ['rgba(255, 215, 110, 0.14)', 'rgba(255, 100, 175, 0.12)', 'rgba(72, 236, 255, 0.12)', 'rgba(160, 110, 255, 0.11)'];
      this.bokehOrbs = Array.from({ length: 18 }, (_, i) => ({
        x: Math.random(),
        y: 0.1 + Math.random() * 0.78,
        r: 18 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
        speed: 0.25 + Math.random() * 0.45,
        color: bokehCols[i % bokehCols.length],
      }));
      // Rich cluster of 8 shaded 3D Christmas presents arranged around the visible trunk & velvet skirt
      this.giftDefs = [
        { x: -3.2, y: -5.3, z: 2.3, w: 36, h: 30, top: '#ff3b5c', left: '#9e102a', right: '#d91a3d', ribbon: '#ffd966' },
        { x: -1.5, y: -5.4, z: 3.15, w: 30, h: 24, top: '#ffd766', left: '#a87412', right: '#d99b1e', ribbon: '#d91a3d' },
        { x: 0.25, y: -5.45, z: 3.55, w: 42, h: 28, top: '#24b878', left: '#0d633d', right: '#188f5b', ribbon: '#ff3b5c' },
        { x: 1.95, y: -5.35, z: 3.05, w: 28, h: 34, top: '#f7fbff', left: '#9fb4cc', right: '#cde0f2', ribbon: '#e61e43' },
        { x: 3.3, y: -5.25, z: 2.05, w: 34, h: 32, top: '#2ca6ff', left: '#125aa3', right: '#1c7ed6', ribbon: '#ffe899' },
        { x: -2.4, y: -5.25, z: -2.25, w: 32, h: 26, top: '#b85cff', left: '#6820a6', right: '#8c33d6', ribbon: '#ffd966' },
        { x: 2.4, y: -5.25, z: -2.15, w: 32, h: 26, top: '#ff66aa', left: '#a6205c', right: '#d6337b', ribbon: '#ffe899' },
        { x: 0.0, y: -5.2, z: -2.85, w: 34, h: 28, top: '#e61e43', left: '#8f0d26', right: '#bf1536', ribbon: '#ffd966' },
      ];
    }

    setWishes(wishes) {
      const total = Math.max(1, wishes.length);
      this.ornaments = wishes.map((wish, idx) => {
        const u = 0.14 + (idx / total) * 0.72;
        const ang = idx * 2.39996 + 0.55;
        const r = (1 - u) * 4.55 + 0.58;
        return {
          wish,
          tx: Math.cos(ang) * r,
          ty: -3.7 + u * 9.5,
          tz: Math.sin(ang) * r,
          ox: Math.cos((idx / total) * Math.PI * 2) * 8.4,
          oy: Math.sin(idx * 1.5) * 2.2 + 0.6,
          oz: Math.sin((idx / total) * Math.PI * 2) * 8.4,
          x: Math.cos(ang) * r,
          y: -3.7 + u * 9.5,
          z: Math.sin(ang) * r,
          sx: 0,
          sy: 0,
          sr: 14,
        };
      });
    }

    project(x, y, z) {
      const rot = this.mode === 'text' ? this.currentRotY * 0.14 : this.currentRotY;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const rx = (x * cosR - z * sinR) * this.currentScale;
      const rz = (x * sinR + z * cosR) * this.currentScale;
      const ry = (y - this.currentCamY * 0.3) * this.currentScale;

      const camZ = 20.6;
      const depth = camZ - rz;
      if (depth <= 1) return null;
      const fov = Math.min(this.width, this.height) * 0.92;
      const scale = fov / depth;
      return {
        x: this.width * 0.5 + rx * scale,
        y: this.height * 0.545 - ry * scale,
        scale,
        depth,
        rz,
      };
    }

    setPhotos(photoItems) {
      this.photoEntries = [];
      const items = Array.isArray(photoItems) ? photoItems.slice(0, 18) : [];
      const total = Math.max(1, items.length);

      items.forEach((photo, idx) => {
        const img = new Image();
        img.onload = () => {
          if (this.disposed) return;
          const framed = createFramedPhotoCanvas(img, photo.name, photo.isFeatured);
          const ringAngle = (idx / total) * Math.PI * 2;
          const ringRadius = total <= 4 ? 6.4 : 7.3;
          const targetY = 0.8 + Math.sin(ringAngle * 2) * 1.35 + (total > 8 ? ((idx % 2) * 2.0 - 1.0) : 0);

          this.photoEntries.push({
            photo,
            canvas: framed.canvas,
            aspect: framed.aspect,
            ringAngle,
            ringRadius,
            targetY,
            phase: idx * 0.9,
            sx: 0,
            sy: 0,
            sw: 0,
            sh: 0,
          });
        };
        img.src = photo.url;
      });
    }

    setPhotoShowcase(active) {
      const next = active ? 1.0 : 0.0;
      if (next > 0.5 && this.targetPhotoShowcase < 0.5) {
        this.triggerShockwave(0xffd740);
        this.spawnFirework();
      }
      this.targetPhotoShowcase = next;
    }

    pickPhotoAtScreen(clientX, clientY) {
      if (this.photoShowcaseProgress < 0.35 || this.photoEntries.length === 0) return null;
      const rect = this.canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      // Check front-most photo first
      for (let i = this.photoEntries.length - 1; i >= 0; i--) {
        const e = this.photoEntries[i];
        if (
          px >= e.sx - e.sw * 0.5 &&
          px <= e.sx + e.sw * 0.5 &&
          py >= e.sy - e.sh * 0.5 &&
          py <= e.sy + e.sh * 0.5
        ) {
          return e;
        }
      }
      return null;
    }

    pickOrnamentAtScreen(clientX, clientY, maxRadius = 68) {
      const rect = this.canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      let best = null;
      let bestD = maxRadius;
      for (const o of this.ornaments) {
        const d = Math.hypot(o.sx - px, o.sy - py);
        if (d < bestD) {
          bestD = d;
          best = o;
        }
      }
      return best;
    }

    setHoveredOrnament(id) {
      this.hoveredOrnamentId = id || null;
    }

    celebrateOrnament(id) {
      this.selectedOrnamentId = id || null;
      this.triggerShockwave(0xffd700);
      this.spawnFirework();
      this.spawnFirework();
    }

    triggerShockwave(colorHex = 0x00f0ff) {
      this.shockwaves.push({
        age: 0,
        duration: 1.25,
        color: `#${Number(colorHex).toString(16).padStart(6, '0')}`,
      });
    }

    spawnFirework() {
      const cx = this.width * (0.12 + Math.random() * 0.76);
      const cy = this.height * (0.1 + Math.random() * 0.42);
      const palette = ['#ff2e55', '#ffd760', '#3cecff', '#ff5eb8', '#b829ff', '#22e890', '#ffffff'];
      const color1 = palette[Math.floor(Math.random() * palette.length)];
      const color2 = palette[Math.floor(Math.random() * palette.length)];
      const sparks = Array.from({ length: 56 }, (_, i) => {
        const a = Math.random() * Math.PI * 2;
        const sp = i % 3 === 0 ? 45 + Math.random() * 55 : 92 + Math.random() * 125;
        return { x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: i % 3 === 0 ? color2 : color1 };
      });
      this.fireworks.push({ sparks, age: 0, duration: 1.55 });
    }

    spawnShootingStar() {
      const palette = ['#88f0ff', '#ffe28a', '#ff7dd5', '#ffffff'];
      this.meteors.push({
        x: this.width * (0.15 + Math.random() * 0.7),
        y: this.height * (0.04 + Math.random() * 0.24),
        vx: (Math.random() > 0.5 ? 1 : -1) * (420 + Math.random() * 260),
        vy: 145 + Math.random() * 110,
        color: palette[Math.floor(Math.random() * palette.length)],
        age: 0,
        duration: 0.75 + Math.random() * 0.35,
      });
    }

    setMode(nextMode, options = {}) {
      this.mode = nextMode;
      if (nextMode === 'tree') {
        this.targetPos = this.treePos;
        this.targetColors = this.treeColors;
        this.targetTreeSolidAlpha = 1.0;
        this.snowIntensity = 1.0;
        this.fireworkRate = 0.55;
      } else {
        this.targetTreeSolidAlpha = 0.0;
        if (nextMode === 'galaxy') {
          this.targetPos = this.galaxyPos;
          this.targetColors = this.galaxyColors;
          this.snowIntensity = 2.6;
          this.fireworkRate = 1.8;
          this.triggerShockwave(0x00f0ff);
          this.triggerShockwave(0xff4ecd);
          this.spawnFirework();
          this.spawnFirework();
        } else if (nextMode === 'text') {
          const sampled = NS.sampleTextTo3DPoints(options.message || 'GIÁNG SINH AN LÀNH 2026', this.particleCount);
          this.textPos = sampled.positions;
          for (let i = 0; i < this.particleCount; i++) {
            const i3 = i * 3;
            this.textColors[i] = `rgb(${Math.round(sampled.colors[i3] * 255)},${Math.round(sampled.colors[i3 + 1] * 255)},${Math.round(sampled.colors[i3 + 2] * 255)})`;
          }
          this.targetPos = this.textPos;
          this.targetColors = this.textColors;
          this.targetRotY = 0;
          this.snowIntensity = 1.4;
          this.fireworkRate = 1.1;
          this.triggerShockwave(0xffd700);
        } else if (nextMode === 'super') {
          this.targetPos = this.superPos;
          this.targetColors = this.superColors;
          this.snowIntensity = 3.2;
          this.fireworkRate = 3.4;
          this.triggerShockwave(0xff4ecd);
          this.triggerShockwave(0xffd700);
          this.spawnFirework();
          this.spawnFirework();
          this.spawnFirework();
        }
      }
    }

    applyHandMotion(normX, normY) {
      this.targetRotY = normX * Math.PI * 1.1;
      this.targetCamY = 1.3 + normY * 4.0;
      this.targetParallaxX = normX * 28;
      this.targetParallaxY = normY * 18;
    }

    addRotationDelta(dx, dy) {
      this.targetRotY += dx;
      this.targetCamY = Math.max(-2.5, Math.min(6.5, this.targetCamY + dy));
    }

    setTargetScale(s) {
      this.targetScale = Math.max(0.58, Math.min(1.85, s));
    }

    adjustScale(delta) {
      this.setTargetScale(this.targetScale + delta);
    }

    drawAurora(ctx, w, h) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bands = [
        { y: h * 0.15, c1: 'rgba(12, 224, 180, 0.14)', c2: 'rgba(130, 56, 240, 0.12)', freq: 0.004, speed: 0.85 },
        { y: h * 0.22, c1: 'rgba(20, 210, 255, 0.11)', c2: 'rgba(240, 72, 180, 0.11)', freq: 0.0052, speed: -0.65 },
      ];
      for (const b of bands) {
        const grad = ctx.createLinearGradient(0, b.y - 70, w, b.y + 70);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.28, b.c1);
        grad.addColorStop(0.7, b.c2);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, b.y);
        for (let x = 0; x <= w; x += 48) {
          const wave = Math.sin(x * b.freq + this.time * b.speed) * 30 + Math.cos(x * 0.008 - this.time) * 14;
          ctx.lineTo(x, b.y + wave);
        }
        ctx.lineTo(w, b.y + 120);
        ctx.lineTo(0, b.y + 120);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    draw5PointStar(ctx, cx, cy, outerR, innerR) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    drawIsometricGift(ctx, cx, cy, w, h, g) {
      const hw = w * 0.5;
      const topH = h * 0.34;
      const bodyH = h * 0.72;

      // Grounded soft contact shadow beneath each present on the snowy floor
      ctx.fillStyle = 'rgba(4, 10, 26, 0.38)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + bodyH * 0.56 + topH * 0.58, hw * 1.12, topH * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Left shaded face
      ctx.fillStyle = g.left;
      ctx.beginPath();
      ctx.moveTo(cx - hw, cy - bodyH * 0.45);
      ctx.lineTo(cx, cy - bodyH * 0.45 + topH);
      ctx.lineTo(cx, cy + bodyH * 0.55 + topH);
      ctx.lineTo(cx - hw, cy + bodyH * 0.55);
      ctx.closePath();
      ctx.fill();

      // Right lit face
      ctx.fillStyle = g.right;
      ctx.beginPath();
      ctx.moveTo(cx + hw, cy - bodyH * 0.45);
      ctx.lineTo(cx, cy - bodyH * 0.45 + topH);
      ctx.lineTo(cx, cy + bodyH * 0.55 + topH);
      ctx.lineTo(cx + hw, cy + bodyH * 0.55);
      ctx.closePath();
      ctx.fill();

      // Top lid face
      ctx.fillStyle = g.top;
      ctx.beginPath();
      ctx.moveTo(cx, cy - bodyH * 0.45 - topH);
      ctx.lineTo(cx + hw, cy - bodyH * 0.45);
      ctx.lineTo(cx, cy - bodyH * 0.45 + topH);
      ctx.lineTo(cx - hw, cy - bodyH * 0.45);
      ctx.closePath();
      ctx.fill();

      // Golden ribbon stripes
      ctx.strokeStyle = g.ribbon;
      ctx.lineWidth = Math.max(2.5, w * 0.13);
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.5, cy - bodyH * 0.45 - topH * 0.5);
      ctx.lineTo(cx + hw * 0.5, cy - bodyH * 0.45 + topH * 0.5);
      ctx.moveTo(cx + hw * 0.5, cy - bodyH * 0.45 - topH * 0.5);
      ctx.lineTo(cx - hw * 0.5, cy - bodyH * 0.45 + topH * 0.5);
      ctx.moveTo(cx - hw * 0.5, cy - bodyH * 0.45 + topH * 0.5);
      ctx.lineTo(cx - hw * 0.5, cy + bodyH * 0.55 + topH * 0.5);
      ctx.moveTo(cx + hw * 0.5, cy - bodyH * 0.45 + topH * 0.5);
      ctx.lineTo(cx + hw * 0.5, cy + bodyH * 0.55 + topH * 0.5);
      ctx.stroke();

      // Ribbon Bow on top
      ctx.fillStyle = g.ribbon;
      ctx.beginPath();
      ctx.ellipse(cx - w * 0.14, cy - bodyH * 0.45 - topH * 0.18, w * 0.16, h * 0.1, -0.35, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.14, cy - bodyH * 0.45 - topH * 0.18, w * 0.16, h * 0.1, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    drawGlossyBauble(ctx, x, y, rad, colorHex, isHighlighted) {
      // Soft ambient glow behind ornament
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(x, y, rad * 0.2, x, y, rad * (isHighlighted ? 3.0 : 2.1));
      halo.addColorStop(0, colorHex);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = isHighlighted ? 0.85 : 0.48;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, rad * (isHighlighted ? 3.0 : 2.1), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Golden hanging cap
      ctx.fillStyle = '#ffd966';
      ctx.fillRect(x - rad * 0.28, y - rad * 1.18, rad * 0.56, rad * 0.3);

      // 3D Shaded Blown-Glass Sphere Body
      const sphere = ctx.createRadialGradient(x - rad * 0.32, y - rad * 0.34, rad * 0.08, x, y, rad);
      sphere.addColorStop(0, '#ffffff');
      sphere.addColorStop(0.28, colorHex);
      sphere.addColorStop(0.85, colorHex);
      sphere.addColorStop(1, 'rgba(6, 10, 20, 0.85)');
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();

      // Crisp glass specular reflection dot
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath();
      ctx.ellipse(x - rad * 0.32, y - rad * 0.34, rad * 0.22, rad * 0.13, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    drawVelvetBow(ctx, x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      // Hanging ribbon tails
      ctx.strokeStyle = '#c41230';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, 2);
      ctx.quadraticCurveTo(-7, 10, -10, 17);
      ctx.moveTo(2, 2);
      ctx.quadraticCurveTo(7, 10, 10, 17);
      ctx.stroke();

      // Left & right velvet bow wings with bright crimson sheen
      const wingGrad = ctx.createLinearGradient(-12, -7, 12, 7);
      wingGrad.addColorStop(0, '#ff3355');
      wingGrad.addColorStop(0.5, '#cc1030');
      wingGrad.addColorStop(1, '#990a22');
      ctx.fillStyle = wingGrad;
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 0.8;

      ctx.beginPath();
      ctx.ellipse(-7, -1, 7.5, 4.8, -0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(7, -1, 7.5, 4.8, 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Golden center knot
      ctx.fillStyle = '#ffe07a';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawCandyCane(ctx, x, y, s, tilt) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.scale(s, s);
      ctx.lineCap = 'round';
      // White sugar body
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, -6);
      ctx.arc(4.5, -6, 4.5, Math.PI, 0, false);
      ctx.stroke();

      // Classic red peppermint stripes
      ctx.strokeStyle = '#e61e3c';
      ctx.lineWidth = 4.2;
      ctx.setLineDash([3.5, 4.5]);
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, -6);
      ctx.arc(4.5, -6, 4.5, Math.PI, 0, false);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    animate(now) {
      if (this.disposed) return;
      this.rafId = global.requestAnimationFrame(this.animate);

      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.time += dt;

      if (this.mode !== 'text') {
        this.targetRotY += dt * (this.mode === 'super' ? 0.65 : 0.22);
      }
      const damp = 1 - Math.exp(-dt * 15.5);
      this.currentRotY += (this.targetRotY - this.currentRotY) * damp;
      this.currentCamY += (this.targetCamY - this.currentCamY) * damp;
      this.currentScale += (this.targetScale - this.currentScale) * damp;
      this.treeSolidAlpha += (this.targetTreeSolidAlpha - this.treeSolidAlpha) * (1 - Math.exp(-dt * 12.5));
      this.photoShowcaseProgress += (this.targetPhotoShowcase - this.photoShowcaseProgress) * (1 - Math.exp(-dt * 13.5));

      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      // Deep Winter Night Sky
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 25, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      bg.addColorStop(0, '#10183a');
      bg.addColorStop(0.45, '#080c24');
      bg.addColorStop(1, '#030510');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      this.drawAurora(ctx, w, h);

      // Twinkling Background Stars
      for (const s of this.stars) {
        const a = 0.3 + 0.65 * Math.sin(this.time * 2.5 + s.phase);
        ctx.globalAlpha = a;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x * w - this.targetParallaxX * 0.4, s.y * h - this.targetParallaxY * 0.4, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Dreamy Cinematic Winter Bokeh Orbs in background depth
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const orb of this.bokehOrbs) {
        const ox = orb.x * w + Math.sin(this.time * orb.speed + orb.phase) * 26 - this.targetParallaxX * 0.7;
        const oy = orb.y * h + Math.cos(this.time * orb.speed * 0.8 + orb.phase) * 18 - this.targetParallaxY * 0.6;
        const og = ctx.createRadialGradient(ox, oy, orb.r * 0.1, ox, oy, orb.r);
        og.addColorStop(0, orb.color);
        og.addColorStop(0.6, orb.color);
        og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ---------- SOLID REALISTIC TREE BODY (Sculpted Snow Base + Velvet Skirt + Cedar Trunk + Blue-Spruce Boughs) ----------
      if (this.treeSolidAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = this.treeSolidAlpha;

        // 1. Multi-layered Rolling Winter Snow Drift Mound + Warm Golden Tree-Light Reflection
        const baseP = this.project(0, -5.6, 0);
        if (baseP) {
          const rx = 212 * this.currentScale * (baseP.scale / 36);
          const ry = rx * 0.26;

          // Soft ambient outer winter floor glow
          const floorGlow = ctx.createRadialGradient(baseP.x, baseP.y + 4, rx * 0.15, baseP.x, baseP.y + 4, rx * 1.45);
          floorGlow.addColorStop(0, 'rgba(255, 214, 118, 0.32)');
          floorGlow.addColorStop(0.5, 'rgba(92, 168, 255, 0.18)');
          floorGlow.addColorStop(1, 'rgba(10, 20, 50, 0)');
          ctx.fillStyle = floorGlow;
          ctx.beginPath();
          ctx.ellipse(baseP.x, baseP.y + 4, rx * 1.45, ry * 1.42, 0, 0, Math.PI * 2);
          ctx.fill();

          // Soft sculpted snowdrifts (3 overlapping organic winter snow pillows)
          const snowDrifts = [
            { ox: 0, oy: 2, sx: 1.15, sy: 1.1, a: 0.92 },
            { ox: -rx * 0.34, oy: 6, sx: 0.72, sy: 0.78, a: 0.78 },
            { ox: rx * 0.36, oy: 5, sx: 0.74, sy: 0.8, a: 0.8 },
          ];
          for (const d of snowDrifts) {
            const sg = ctx.createRadialGradient(
              baseP.x + d.ox,
              baseP.y + d.oy - ry * 0.35,
              rx * 0.06,
              baseP.x + d.ox,
              baseP.y + d.oy,
              rx * d.sx
            );
            sg.addColorStop(0, `rgba(246, 251, 255, ${d.a})`);
            sg.addColorStop(0.52, `rgba(196, 224, 248, ${d.a * 0.82})`);
            sg.addColorStop(0.84, `rgba(98, 146, 202, ${d.a * 0.38})`);
            sg.addColorStop(1, 'rgba(30, 60, 110, 0)');
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.ellipse(baseP.x + d.ox, baseP.y + d.oy, rx * d.sx, ry * d.sy, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // 2. Royal Crimson Velvet Christmas Tree Skirt with Golden Embroidered Trim!
          const skirtRx = rx * 0.68;
          const skirtRy = ry * 0.7;
          const skirtY = baseP.y - 4;

          // Skirt drop shadow on snow
          ctx.fillStyle = 'rgba(8, 16, 38, 0.36)';
          ctx.beginPath();
          ctx.ellipse(baseP.x, skirtY + 5, skirtRx * 1.05, skirtRy * 1.08, 0, 0, Math.PI * 2);
          ctx.fill();

          // Rich crimson velvet gradient with soft drapery folds
          const velvetGrad = ctx.createRadialGradient(
            baseP.x,
            skirtY - skirtRy * 0.35,
            skirtRx * 0.08,
            baseP.x,
            skirtY,
            skirtRx
          );
          velvetGrad.addColorStop(0, '#dc1f42');
          velvetGrad.addColorStop(0.55, '#9e0e29');
          velvetGrad.addColorStop(1, '#590516');
          ctx.fillStyle = velvetGrad;
          ctx.beginPath();
          ctx.ellipse(baseP.x, skirtY, skirtRx, skirtRy, 0, 0, Math.PI * 2);
          ctx.fill();

          // Shimmering gold embroidered outer hem on the velvet skirt
          ctx.strokeStyle = '#ffd96a';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(baseP.x, skirtY, skirtRx * 0.96, skirtRy * 0.95, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 232, 150, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.ellipse(baseP.x, skirtY, skirtRx * 0.84, skirtRy * 0.82, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 3. Sculpted Warm Cedar Wood Trunk (clearly visible between lower boughs & velvet skirt!)
        const trunkTop = this.project(0, -2.2, 0);
        const trunkBot = this.project(0, -5.5, 0);
        if (trunkTop && trunkBot) {
          const twTop = 18 * this.currentScale * (trunkTop.scale / 36);
          const twBot = 28 * this.currentScale * (trunkBot.scale / 36);
          const tGrad = ctx.createLinearGradient(trunkBot.x - twBot, trunkBot.y, trunkBot.x + twBot, trunkBot.y);
          tGrad.addColorStop(0, '#241107');
          tGrad.addColorStop(0.32, '#693b1f');
          tGrad.addColorStop(0.58, '#854d2a');
          tGrad.addColorStop(0.82, '#42220f');
          tGrad.addColorStop(1, '#1d0d05');
          ctx.fillStyle = tGrad;
          ctx.beginPath();
          ctx.moveTo(trunkTop.x - twTop, trunkTop.y);
          ctx.lineTo(trunkTop.x + twTop, trunkTop.y);
          ctx.lineTo(trunkBot.x + twBot, trunkBot.y);
          ctx.quadraticCurveTo(trunkBot.x, trunkBot.y + 8, trunkBot.x - twBot, trunkBot.y);
          ctx.closePath();
          ctx.fill();

          // Subtle vertical wood bark highlights
          ctx.strokeStyle = 'rgba(255, 200, 130, 0.16)';
          ctx.lineWidth = 1.4;
          for (let bk = -1; bk <= 1; bk++) {
            ctx.beginPath();
            ctx.moveTo(trunkTop.x + bk * twTop * 0.42, trunkTop.y + 10);
            ctx.lineTo(trunkBot.x + bk * twBot * 0.45, trunkBot.y - 4);
            ctx.stroke();
          }

          // Ornate golden tree collar hugging the trunk where it meets the velvet skirt
          ctx.fillStyle = '#d49a24';
          ctx.strokeStyle = '#ffe58f';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(trunkBot.x, trunkBot.y - 2, twBot * 1.15, twBot * 0.32, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Warm golden candlelight glow radiating softly from inside the tree boughs
        const innerGlowP = this.project(0, 0.5, 0);
        if (innerGlowP) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const ig = ctx.createRadialGradient(innerGlowP.x, innerGlowP.y, 12, innerGlowP.x, innerGlowP.y, 210 * this.currentScale);
          ig.addColorStop(0, 'rgba(255, 198, 92, 0.2)');
          ig.addColorStop(0.55, 'rgba(30, 210, 160, 0.08)');
          ig.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = ig;
          ctx.beginPath();
          ctx.arc(innerGlowP.x, innerGlowP.y, 210 * this.currentScale, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Project and depth-sort all feathery evergreen pine bough sprites (back-to-front Painter's Algorithm!)
        const projectedBoughs = [];
        for (const b of this.boughs) {
          const p = this.project(b.x, b.y, b.z);
          if (p) projectedBoughs.push({ b, p });
        }
        projectedBoughs.sort((a, b) => b.p.depth - a.p.depth);

        for (const { b, p } of projectedBoughs) {
          const drawW = b.scaleW * p.scale * 1.05;
          const drawH = drawW * 0.8;
          const depthLit = Math.max(0.0, Math.min(1.0, (p.rz + 4.8) / 9.2));

          let texIdx;
          if (b.hasSnow && depthLit > 0.45) {
            texIdx = depthLit > 0.7 ? 5 : 4;
          } else if (depthLit < 0.28) {
            texIdx = 0;
          } else if (depthLit < 0.52) {
            texIdx = 1;
          } else if (depthLit < 0.76) {
            texIdx = 2;
          } else {
            texIdx = 3;
          }

          ctx.drawImage(this.boughTextures[texIdx], p.x - drawW * 0.5, p.y - drawH * 0.42, drawW, drawH);
        }

        // Multi-strand Draped Fairy-Light Cords & Golden Bead Garlands (4 layered crisscross strands!)
        const garlandStrands = [
          { turns: 7.5, phase: 0, color: 'rgba(255, 218, 108, 0.82)', width: 2.3, beaded: true },
          { turns: 6.0, phase: Math.PI * 0.5, color: 'rgba(22, 46, 28, 0.72)', width: 1.6, beaded: false },
          { turns: 7.0, phase: Math.PI, color: 'rgba(255, 92, 118, 0.62)', width: 1.8, beaded: false },
          { turns: 5.5, phase: Math.PI * 1.5, color: 'rgba(255, 240, 185, 0.66)', width: 1.6, beaded: true },
        ];

        for (const gs of garlandStrands) {
          ctx.strokeStyle = gs.color;
          ctx.lineWidth = gs.width;
          let drawing = false;
          ctx.beginPath();
          for (let s = 0; s <= 150; s++) {
            const u = s / 150;
            const ang = u * Math.PI * 2 * gs.turns + gs.phase;
            const rad = (1 - u) * 4.78 + 0.26;
            const sag = Math.abs(Math.sin(ang * 3.5)) * 0.36 * (1 - u * 0.55);
            const py = -3.15 + u * 10.1 - sag;
            const pt = this.project(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
            if (pt && pt.rz > -0.35) {
              if (!drawing) { ctx.moveTo(pt.x, pt.y); drawing = true; }
              else ctx.lineTo(pt.x, pt.y);
            } else {
              drawing = false;
            }
          }
          ctx.stroke();

          // Tiny golden shimmer beads along bead garlands
          if (gs.beaded) {
            ctx.fillStyle = '#ffe285';
            for (let s = 0; s <= 150; s += 2) {
              const u = s / 150;
              const ang = u * Math.PI * 2 * gs.turns + gs.phase;
              const rad = (1 - u) * 4.78 + 0.27;
              const sag = Math.abs(Math.sin(ang * 3.5)) * 0.36 * (1 - u * 0.55);
              const py = -3.85 + u * 10.75 - sag;
              const pt = this.project(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
              if (pt && pt.rz > -0.25) {
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 1.9 * this.currentScale, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }

        // Accent festive glass mini-baubles, velvet crimson ribbon bows & candy canes nestled in boughs
        for (const ab of this.accentBaubles) {
          const p = this.project(ab.x, ab.y, ab.z);
          if (!p || p.rz < -0.4) continue;
          const rad = ab.rad * Math.max(0.68, p.scale / 38);
          this.drawGlossyBauble(ctx, p.x, p.y, rad, ab.color, false);
        }

        for (const cc of this.candyCanes) {
          const p = this.project(cc.x, cc.y, cc.z);
          if (!p || p.rz < -0.15) continue;
          this.drawCandyCane(ctx, p.x, p.y, Math.max(0.65, p.scale / 38), cc.tilt);
        }

        for (const rb of this.ribbonBows) {
          const p = this.project(rb.x, rb.y, rb.z);
          if (!p || p.rz < -0.15) continue;
          this.drawVelvetBow(ctx, p.x, p.y, rb.scale * Math.max(0.65, p.scale / 38));
        }

        // Realistic 3D Isometric Wrapped Gift Boxes around the snowy base
        const sortedGifts = this.giftDefs
          .map((g) => ({ g, p: this.project(g.x, g.y, g.z) }))
          .filter((item) => item.p)
          .sort((a, b) => b.p.depth - a.p.depth);
        for (const { g, p } of sortedGifts) {
          const k = (p.scale / 36) * this.currentScale;
          this.drawIsometricGift(ctx, p.x, p.y, g.w * k, g.h * k, g);
        }

        ctx.restore();
      }

      // ---------- MORPHING PARTICLES & DELICATE TWINKLING FAIRY LIGHTS ----------
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const morph = Math.min(1, dt * 11.0);
      const inTreeMode = this.mode === 'tree';

      for (let i = 0; i < this.particleCount; i++) {
        const i3 = i * 3;
        this.pos[i3] += (this.targetPos[i3] - this.pos[i3]) * morph;
        this.pos[i3 + 1] += (this.targetPos[i3 + 1] - this.pos[i3 + 1]) * morph;
        this.pos[i3 + 2] += (this.targetPos[i3 + 2] - this.pos[i3 + 2]) * morph;

        // In tree mode, mostly show front-facing twinkling bulbs & subtle frost glints so tree stays rich emerald
        const p = this.project(this.pos[i3], this.pos[i3 + 1], this.pos[i3 + 2]);
        if (!p) continue;
        if (inTreeMode && p.rz < -0.6) continue;

        const tw = 0.65 + 0.45 * Math.sin(this.time * 3.6 + this.phases[i]);
        const isLightBulb = !inTreeMode || this.isBulb[i] === 1;
        const baseR = isLightBulb ? this.sizes[i] : this.sizes[i] * 0.65;
        const r = Math.max(0.85, Math.min(3.5, baseR * tw * (p.scale / 36)));

        ctx.globalAlpha = isLightBulb ? 0.86 : 0.26;
        ctx.fillStyle = this.targetColors[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (isLightBulb && r > 1.2) {
          // Crisp delicate warm halo around every individual LED fairy bulb (zero white washout)
          const haloR = r * 2.0;
          ctx.globalAlpha = 0.14 * tw;
          ctx.fillStyle = this.targetColors[i];
          ctx.beginPath();
          ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = 0.92;
          ctx.fillStyle = '#fffef2';
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // ---------- GLOSSY 3D WISH ORNAMENTS (Z-sorted) ----------
      const isOrbit = this.mode === 'galaxy' || this.mode === 'super';
      const sortedOrnaments = [];
      for (const o of this.ornaments) {
        const dx = isOrbit ? o.ox : o.tx;
        const dy = (isOrbit ? o.oy : o.ty) + Math.sin(this.time * 2.0 + o.tx) * 0.12;
        const dz = isOrbit ? o.oz : o.tz;
        o.x += (dx - o.x) * damp;
        o.y += (dy - o.y) * damp;
        o.z += (dz - o.z) * damp;
        const p = this.project(o.x, o.y, o.z);
        if (p) {
          o.sx = p.x;
          o.sy = p.y;
          sortedOrnaments.push({ o, p });
        }
      }
      sortedOrnaments.sort((a, b) => b.p.depth - a.p.depth);
      for (const { o, p } of sortedOrnaments) {
        if (inTreeMode && p.rz < -1.0) continue;
        const active = o.wish.id === this.hoveredOrnamentId || o.wish.id === this.selectedOrnamentId;
        const rad = (active ? 17 : 12) * Math.max(0.75, p.scale / 36);
        o.sr = rad;
        this.drawGlossyBauble(ctx, p.x, p.y, rad, o.wish.color || '#ffd700', active);
      }

      // ---------- SCULPTED 5-POINT METALLIC GOLDEN STAR TOPPER ----------
      const starP = this.project(0, this.mode === 'tree' ? 7.2 : 7.8, 0);
      if (starP) {
        const sr = 26 * Math.max(0.75, starP.scale / 36);

        // Soft warm starburst behind star
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const sg = ctx.createRadialGradient(starP.x, starP.y, 4, starP.x, starP.y, sr * 2.6);
        sg.addColorStop(0, 'rgba(255, 240, 170, 0.85)');
        sg.addColorStop(0.4, 'rgba(255, 196, 60, 0.34)');
        sg.addColorStop(1, 'rgba(255, 180, 40, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(starP.x, starP.y, sr * 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Crisp 5-point metallic golden star polygon (clearly visible!)
        const starFill = ctx.createLinearGradient(starP.x - sr, starP.y - sr, starP.x + sr, starP.y + sr);
        starFill.addColorStop(0, '#fff7cc');
        starFill.addColorStop(0.45, '#ffd740');
        starFill.addColorStop(1, '#c97b00');
        ctx.fillStyle = starFill;
        ctx.strokeStyle = '#fff5c2';
        ctx.lineWidth = 1.6;
        this.draw5PointStar(ctx, starP.x, starP.y, sr, sr * 0.42);
        ctx.fill();
        ctx.stroke();
      }

      // ---------- FLOATING 3D CHRISTMAS PHOTO FRAMES (Bloom out on 1 Finger!) ----------
      if (this.photoShowcaseProgress > 0.02 && this.photoEntries.length > 0) {
        const ease = 1 - Math.pow(1 - this.photoShowcaseProgress, 3);
        const projectedPhotos = [];

        for (const entry of this.photoEntries) {
          const ang = entry.ringAngle + this.time * 0.14;
          const r = entry.ringRadius * ease;
          const bob = Math.sin(this.time * 1.9 + entry.phase) * 0.22;
          const px3 = Math.cos(ang) * r;
          const py3 = 1.0 + (entry.targetY - 1.0) * ease + bob;
          const pz3 = Math.sin(ang) * r;

          const p = this.project(px3, py3, pz3);
          if (p) projectedPhotos.push({ entry, p });
        }

        // Painter-sort back-to-front so front memories cleanly overlap back ones!
        projectedPhotos.sort((a, b) => b.p.depth - a.p.depth);

        ctx.save();
        for (const { entry, p } of projectedPhotos) {
          const frontBoost = p.rz > 2.2 ? 1.0 + Math.min(0.24, (p.rz - 2.2) * 0.045) : 1.0;
          const drawH = 3.1 * p.scale * ease * frontBoost;
          const drawW = Math.min(drawH * 1.4, Math.max(drawH * 0.62, drawH * entry.aspect));

          entry.sx = p.x;
          entry.sy = p.y;
          entry.sw = drawW;
          entry.sh = drawH;

          // Warm golden-crimson aura behind card
          ctx.globalAlpha = Math.min(0.42, this.photoShowcaseProgress * 0.42);
          ctx.shadowColor = entry.photo.isFeatured ? '#ffd740' : '#ff4d79';
          ctx.shadowBlur = 22;

          ctx.globalAlpha = Math.min(1, this.photoShowcaseProgress * 1.15);
          ctx.drawImage(entry.canvas, p.x - drawW * 0.5, p.y - drawH * 0.5, drawW, drawH);
          ctx.shadowBlur = 0;
        }
        ctx.restore();
      }

      // ---------- SHOOTING STARS, SHOCKWAVES & FIREWORKS ----------
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      this.meteorCooldown -= dt;
      if (this.meteorCooldown <= 0) {
        this.spawnShootingStar();
        this.meteorCooldown = 2.4 + Math.random() * 2.8;
      }
      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.age += dt;
        const t = m.age / m.duration;
        if (t >= 1) {
          this.meteors.splice(i, 1);
        } else {
          const hx = m.x + m.vx * m.age;
          const hy = m.y + m.vy * m.age;
          const tx = hx - m.vx * 0.16;
          const ty = hy - m.vy * 0.16;
          const grad = ctx.createLinearGradient(tx, ty, hx, hy);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(1, m.color);
          ctx.strokeStyle = grad;
          ctx.globalAlpha = Math.sin(t * Math.PI);
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(hx, hy);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.age += dt;
        const t = sw.age / sw.duration;
        if (t >= 1) {
          this.shockwaves.splice(i, 1);
        } else {
          ctx.strokeStyle = sw.color;
          ctx.globalAlpha = (1 - t) * 0.9;
          ctx.lineWidth = 4.2 * (1 - t) + 1;
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.52, t * Math.min(w, h) * 0.52, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      this.fireworkCooldown -= dt;
      if (this.fireworkCooldown <= 0) {
        this.spawnFirework();
        this.fireworkCooldown = Math.max(0.24, 1 / this.fireworkRate);
      }
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const fw = this.fireworks[i];
        fw.age += dt;
        const t = fw.age / fw.duration;
        if (t >= 1) {
          this.fireworks.splice(i, 1);
        } else {
          ctx.globalAlpha = 1 - t;
          for (const sp of fw.sparks) {
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.vy += 88 * dt;
            ctx.fillStyle = sp.c;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();

      // Snowfall
      ctx.fillStyle = 'rgba(238, 248, 255, 0.84)';
      for (const fl of this.snow) {
        fl.y += fl.vy * dt * this.snowIntensity;
        fl.x += Math.sin(this.time + fl.phase) * 0.008 * dt * this.snowIntensity;
        if (fl.y > 1.02) {
          fl.y = -0.02;
          fl.x = Math.random();
        }
        ctx.beginPath();
        ctx.arc(fl.x * w, fl.y * h, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    dispose() {
      this.disposed = true;
      global.cancelAnimationFrame(this.rafId);
      global.removeEventListener('resize', this.handleResize);
    }
  }

  function hasWebGL() {
    try {
      const c = document.createElement('canvas');
      return Boolean(global.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (_) {
      return false;
    }
  }

  NS.createScene = function createScene(container) {
    if (global.THREE && hasWebGL()) {
      try {
        return new ThreeMagicTreeScene(container);
      } catch (err) {
        console.warn('Three.js WebGL init failed, switching to 3D Canvas fallback:', err);
      }
    }
    return new Canvas3DFallbackScene(container);
  };
})(window);
