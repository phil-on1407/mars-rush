// High-FPS painted space flight renderer for Mars Rush 3D (Earth -> Deep Space -> Mars).
// Draws transfer artwork, orbital anomaly scan beacons, thruster plumes, and obstacle sprites.

import {
  NOMINAL_SPEED_KM_S,
  SHIP_HITBOX_X,
  flightProgress,
  isFireballObstacle,
  obstacleRadiusPx,
} from './simulation.js';

const TAU = Math.PI * 2;
const SATELLITE_KEYS = ['orbital-satellite', 'relay-satellite', 'orbital-probe'];
const OBSTACLE_ART_KEYS = [
  ...SATELLITE_KEYS,
  'meteoroid',
  'asteroid',
  'large-asteroid',
  'asteroid-cluster',
  'fireball',
];

function chooseObstacleSprite(ob) {
  if (ob.kind === 'satellite') {
    return SATELLITE_KEYS[ob.spin < -0.8 ? 0 : ob.spin < 0.8 ? 1 : 2];
  }
  if (ob.kind === 'debris') return 'asteroid-cluster';
  if (isFireballObstacle(ob)) return 'fireball';
  if (ob.radius < 0.034) return 'meteoroid';
  if (ob.radius > 0.046) return ob.spin < -1.25 ? 'asteroid-cluster' : 'large-asteroid';
  return 'asteroid';
}

function sliceTransferArtwork(source) {
  const mkCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const cropPlanet = (sx, sy, w, h) => {
    const c = mkCanvas(w, h);
    const g = c.getContext('2d');
    g.beginPath();
    g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, TAU);
    g.clip();
    g.drawImage(source, -sx, -sy);
    return c;
  };

  const shipCanvas = mkCanvas(253, 85);
  const sCtx = shipCanvas.getContext('2d');
  sCtx.translate(-824, -414);
  sCtx.beginPath();
  const hullPts = [
    [828, 441], [835, 438], [837, 433], [824, 414], [879, 414], [917, 432],
    [969, 432], [973, 428], [1004, 428], [1004, 432], [1025, 435], [1057, 446],
    [1076, 455], [1055, 466], [1023, 478], [1004, 479], [1002, 485], [973, 485],
    [971, 480], [911, 480], [877, 496], [827, 498], [836, 477], [825, 472], [824, 447],
  ];
  hullPts.forEach(([px, py], i) => (i === 0 ? sCtx.moveTo(px, py) : sCtx.lineTo(px, py)));
  sCtx.closePath();
  sCtx.clip();
  sCtx.drawImage(source, 0, 0);

  const skyCanvas = mkCanvas(1672, 600);
  const kCtx = skyCanvas.getContext('2d');
  kCtx.drawImage(source, 0, 0, 1672, 220, 0, 0, 1672, 220);
  kCtx.drawImage(source, 0, 727, 1672, 214, 0, 386, 1672, 214);
  kCtx.globalCompositeOperation = 'destination-in';
  const fade = kCtx.createLinearGradient(0, 0, 0, 600);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.2, '#fff');
  fade.addColorStop(220 / 600, 'transparent');
  fade.addColorStop(386 / 600, 'transparent');
  fade.addColorStop(0.79, '#fff');
  fade.addColorStop(1, '#fff');
  kCtx.fillStyle = fade;
  kCtx.fillRect(0, 0, 1672, 600);

  return {
    earth: cropPlanet(123, 228, 496, 487),
    mars: cropPlanet(1202, 298, 323, 317),
    ship: shipCanvas,
    sky: skyCanvas,
  };
}

function drawRadialGlow(ctx, x, y, radius, color) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawPoly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export class FlightCanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = 1280;
    this.height = 560;
    this.transferArt = null;
    this.sprites = {};
    this.stars = this.#createStarfield(1977);
    this.#preloadArt();
  }

  #createStarfield(seed) {
    let s = seed;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    return Array.from({ length: 145 }, () => ({
      x: rnd(),
      y: rnd(),
      depth: 0.16 + rnd() * 0.84,
      brightness: 0.24 + rnd() * 0.68,
    }));
  }

  #preloadArt() {
    const transferImg = new Image();
    transferImg.onload = () => {
      this.transferArt = sliceTransferArtwork(transferImg);
    };
    transferImg.src = './assets/rush-art/transfer-art.webp';

    for (const key of OBSTACLE_ART_KEYS) {
      const img = new Image();
      img.src = `./assets/rush-art/${key}.webp`;
      this.sprites[key] = img;
    }
  }

  resize(width, height) {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    return { width: this.width, height: this.height };
  }

  render(run, nowMs, reducedMotion = false) {
    const ctx = this.ctx;
    if (!ctx || !run) return;
    const w = this.width;
    const h = this.height;
    const p = flightProgress(run);
    const t = reducedMotion ? 0 : run.cruiseElapsedSeconds;
    const speedRatio = run.effectiveSpeedKmS / NOMINAL_SPEED_KM_S;
    const impact = Math.max(0, 1 - run.impactAgeSeconds / 0.6);
    const unit = Math.min(w, h);
    const art = this.transferArt;

    ctx.setTransform(this.canvas.width / w, 0, 0, this.canvas.height / h, 0, 0);
    ctx.fillStyle = '#060d20';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    if (!reducedMotion && impact > 0) {
      ctx.translate(Math.sin(nowMs * 0.09) * impact * 5.5, Math.cos(nowMs * 0.07) * impact * 4.5);
    }

    // Cosmic nebula wash
    drawRadialGlow(ctx, w * 0.22, h * 0.04, w * 0.66, '#35215e66');
    drawRadialGlow(ctx, w * 0.82, h * 0.96, w * 0.62, '#27356e66');

    if (art) {
      const skyW = Math.max(w, h * 1.95) * 1.08;
      const skyX = (w - skyW) * 0.5 - (reducedMotion ? 0 : p * w * 0.025);
      ctx.drawImage(art.sky, skyX, 0, skyW, h);
    }

    // Parallax stars & warp streaks when boosting
    const streakBoost = run.ship.boosting ? 1.85 : 1.0;
    for (const star of this.stars) {
      const sx = (((star.x - t * 0.0085 * star.depth * streakBoost) % 1) + 1) % 1 * w;
      const sy = star.y * h - run.ship.y * star.depth * 6;
      ctx.fillStyle = `rgba(208,223,255,${star.brightness})`;
      const sz = star.depth > 0.8 ? 1.8 : 1.1;
      ctx.fillRect(sx, sy, sz, sz);
      if (!reducedMotion && star.depth > 0.84) {
        ctx.strokeStyle = run.ship.boosting
          ? `rgba(125,211,252,${star.brightness * 0.42})`
          : `rgba(148,168,220,${star.brightness * 0.22})`;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (12 + speedRatio * 22) * streakBoost, sy);
        ctx.stroke();
      }
    }

    // Departing Earth
    if (art && p < 0.44) {
      const size = unit * (1.03 - p * 1.4);
      const ex = w * 0.11 - p * w * 0.52;
      const ey = h * 0.68 + p * h * 0.84;
      ctx.globalAlpha = Math.max(0, (1 - p / 0.44) * 0.82);
      drawRadialGlow(ctx, ex, ey, size * 0.68, '#2d9cfa9c');
      const eh = (size * art.earth.height) / art.earth.width;
      ctx.drawImage(art.earth, ex - size * 0.5, ey - eh * 0.5, size, eh);
      ctx.globalAlpha = 1;
    }

    // Mid-journey Sol glare
    const sunAlpha = Math.max(0, 1 - Math.abs(p - 0.5) * 3);
    if (sunAlpha > 0) {
      ctx.globalAlpha = sunAlpha;
      drawRadialGlow(ctx, w * 0.81, h * 0.19, unit * 0.31, '#d8a67c33');
      drawRadialGlow(ctx, w * 0.81, h * 0.19, unit * 0.065, '#fff4c599');
      ctx.fillStyle = '#fff4db';
      ctx.beginPath();
      ctx.arc(w * 0.81, h * 0.19, unit * 0.012, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Approaching Mars
    if (art) {
      const size = unit * (0.14 + p * 0.25 + Math.pow(p, 3.8) * 0.94);
      const mx = w * (0.93 - p * 0.08);
      const my = h * (0.23 + p * 0.12);
      ctx.globalAlpha = 0.6 + p * 0.22;
      drawRadialGlow(ctx, mx, my, size * 0.76, '#eb784675');
      const mh = (size * art.mars.height) / art.mars.width;
      ctx.drawImage(art.mars, mx - size * 0.5, my - mh * 0.5, size, mh);
      ctx.globalAlpha = 1;
    }

    // Orbital Anomaly Beacons (scannable targets that replenish fuel & log discoveries)
    for (const beacon of run.beacons) {
      if (!beacon.active) continue;
      const bx = beacon.x * w;
      const by = beacon.y * h;
      const pulse = 1 + Math.sin(nowMs * 0.008) * 0.16;
      const br = unit * 0.032;

      drawRadialGlow(ctx, bx, by, br * 2.8, 'rgba(56, 224, 255, 0.36)');
      ctx.save();
      ctx.translate(bx, by);
      ctx.strokeStyle = 'rgba(116, 240, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, br * 1.45 * pulse, 0, TAU);
      ctx.stroke();

      ctx.rotate(nowMs * 0.002);
      drawPoly(
        ctx,
        [[0, -br * 0.85], [br * 0.7, 0], [0, br * 0.85], [-br * 0.7, 0]],
        '#7ef6ff',
      );
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, br * 0.26, 0, TAU);
      ctx.fill();
      ctx.restore();

      // Readable anomaly tag
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = '#b4f8ff';
      ctx.textAlign = 'center';
      ctx.fillText(`ANOMALY · PRESS F / FLY NEAR`, bx, by - br * 1.85);
    }

    // Active Obstacles
    for (const ob of run.obstacles) {
      if (!ob.active) continue;
      ctx.save();
      ctx.translate(ob.x * w, ob.y * h);
      const rad = obstacleRadiusPx(ob.radius, { width: w, height: h });
      this.#drawObstacle(ctx, ob, t, rad);
      ctx.restore();
    }

    // Ship + Exhaust + Scanner Pulse Wave
    const shipX = run.ship.x * w;
    const shipY = run.ship.y * h;
    const shipLen = Math.min(w * SHIP_HITBOX_X * 1.92, h * 0.3);

    if (run.scanPulse > 0) {
      const expand = (1 - run.scanPulse) * unit * 0.56;
      ctx.save();
      ctx.strokeStyle = `rgba(110, 245, 255, ${run.scanPulse * 0.78})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(shipX, shipY, Math.max(12, expand), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(shipX, shipY);
    ctx.rotate(reducedMotion ? 0 : Math.max(-0.16, Math.min(0.16, run.ship.vy * 0.34)));

    const boostScale = run.ship.boosting ? 1.55 : 1.0;
    const thrustLen = shipLen * (0.55 + speedRatio * 0.36) * boostScale * (reducedMotion ? 1 : 1 + Math.sin(t * 42) * 0.08);
    const nozzle = -shipLen * 0.49;

    drawRadialGlow(ctx, nozzle, 0, shipLen * (run.ship.boosting ? 0.62 : 0.44), run.ship.boosting ? '#5ce1ff85' : '#ff964f6e');
    const exhaustGrad = ctx.createLinearGradient(nozzle, 0, nozzle - thrustLen, 0);
    exhaustGrad.addColorStop(0, '#fff7d6');
    exhaustGrad.addColorStop(0.28, run.ship.boosting ? '#5eead4d8' : '#fba15ec2');
    exhaustGrad.addColorStop(1, '#7c7cee00');
    ctx.beginPath();
    ctx.moveTo(nozzle - thrustLen, 0);
    ctx.quadraticCurveTo(nozzle - thrustLen * 0.18, -shipLen * 0.052, nozzle, -shipLen * 0.072);
    ctx.lineTo(nozzle, shipLen * 0.072);
    ctx.quadraticCurveTo(nozzle - thrustLen * 0.18, shipLen * 0.052, nozzle - thrustLen, 0);
    ctx.fillStyle = exhaustGrad;
    ctx.fill();

    if (art) {
      const sh = (shipLen * art.ship.height) / art.ship.width;
      ctx.drawImage(art.ship, -shipLen * 0.5, -sh * 0.5, shipLen, sh);
    } else {
      drawPoly(
        ctx,
        [
          [shipLen * 0.5, 0],
          [shipLen * 0.22, -shipLen * 0.12],
          [-shipLen * 0.49, -shipLen * 0.12],
          [-shipLen * 0.49, shipLen * 0.12],
          [shipLen * 0.22, shipLen * 0.12],
        ],
        '#e6e7f0',
      );
    }

    if (impact > 0) {
      drawRadialGlow(ctx, 0, 0, shipLen * 0.68, `rgba(255, 224, 198, ${impact * 0.36})`);
    }
    ctx.restore();
    ctx.restore();
  }

  #drawObstacle(ctx, ob, t, rad) {
    const key = chooseObstacleSprite(ob);
    const sprite = this.sprites[key];
    const spin = ob.spin * 0.2 + Math.sin(t * 0.8 + ob.spin) * 0.12;

    if (!sprite || !sprite.complete || !sprite.naturalWidth) {
      ctx.rotate(spin);
      ctx.fillStyle = ob.kind === 'satellite' ? '#8c96c8' : '#968186';
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.85, 0, TAU);
      ctx.fill();
      return;
    }

    if (key === 'fireball') {
      const scale = rad / 113;
      ctx.rotate(Math.PI * 0.25 + spin * 0.22);
      ctx.drawImage(sprite, -124 * scale, -273 * scale, sprite.naturalWidth * scale, sprite.naturalHeight * scale);
      return;
    }

    const sw = sprite.naturalWidth;
    const sh = sprite.naturalHeight;
    const c = Math.abs(Math.cos(spin));
    const s = Math.abs(Math.sin(spin));
    const scale = (rad / Math.max(sw * c + sh * s, sw * s + sh * c)) * 1.9;
    ctx.rotate(spin);
    ctx.drawImage(sprite, (-sw * scale) * 0.5, (-sh * scale) * 0.5, sw * scale, sh * scale);
  }
}
