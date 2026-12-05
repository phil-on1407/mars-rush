// Offline Mars Selfie Studio & Postcard generator for Mars Rush 3D.
// Composites Mars Base backdrop, OPT-7, astronaut visor portrait (default or uploaded photo),
// and mission telemetry stamps onto a downloadable PNG postcard.

import { formatMissionTime } from './simulation.js';

const PRESETS = {
  first: { title: 'First Day on Mars', badge: 'SOL 01 · JEZERO OUTPOST', accent: '#9be7ff' },
  colony: { title: 'Colony Pioneer', badge: 'MARS VISITOR GARDEN', accent: '#c4a8ff' },
  clean: { title: 'Deep Space Ace', badge: '470.8M KM TRANSFER', accent: '#86efac' },
};

export class MarsSelfieComposer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.images = {};
    this.userPhoto = null;
    this.preset = 'first';
    this.explorerName = 'Commander';
    this.caption = 'Touchdown on the Red Planet. Wish you were here!';
    this.#preload();
  }

  #preload() {
    const paths = {
      bg: './assets/backgrounds/mars_base_hero.webp',
      opt7: './assets/journey-art/optimus_bot.webp',
      astronaut: './assets/journey-art/astronaut.webp',
      starship: './assets/journey-art/starship_lander.webp',
    };
    for (const [k, src] of Object.entries(paths)) {
      const img = new Image();
      img.onload = () => {
        this.images[k] = img;
        this.render(this.lastRecord);
      };
      img.src = src;
    }
  }

  setPhotoFile(file) {
    if (!file) {
      this.userPhoto = null;
      this.render(this.lastRecord);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        this.userPhoto = img;
        this.render(this.lastRecord);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  render(record) {
    this.lastRecord = record;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const presetMeta = PRESETS[this.preset] || PRESETS.first;

    // Mars sky & base backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#1e1633');
    bgGrad.addColorStop(0.55, '#8f473c');
    bgGrad.addColorStop(1, '#4c211d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (this.images.bg) {
      const img = this.images.bg;
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
    }

    // Soft vignette for legible typography
    const vig = ctx.createLinearGradient(0, 0, w, h);
    vig.addColorStop(0, 'rgba(8, 13, 28, 0.78)');
    vig.addColorStop(0.52, 'rgba(8, 13, 28, 0.24)');
    vig.addColorStop(1, 'rgba(8, 13, 28, 0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Starship silhouette on far right
    if (this.images.starship) {
      const s = this.images.starship;
      const sh = h * 0.62;
      const sw = (sh * s.naturalWidth) / s.naturalHeight;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(s, w - sw - 28, h - sh - 26, sw, sh);
      ctx.globalAlpha = 1;
    }

    // OPT-7 companion robot
    if (this.images.opt7) {
      const bot = this.images.opt7;
      const bh = h * 0.56;
      const bw = (bh * bot.naturalWidth) / bot.naturalHeight;
      ctx.drawImage(bot, w * 0.57, h - bh - 12, bw, bh);
    }

    // Astronaut + visor portrait
    if (this.images.astronaut) {
      const astro = this.images.astronaut;
      const ah = h * 0.72;
      const aw = (ah * astro.naturalWidth) / astro.naturalHeight;
      const ax = w * 0.71;
      const ay = h - ah + 12;
      ctx.drawImage(astro, ax, ay, aw, ah);

      if (this.userPhoto) {
        const vx = ax + aw * 0.5;
        const vy = ay + ah * 0.175;
        const rx = aw * 0.24;
        const ry = ah * 0.085;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(vx, vy, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        const pScale = Math.max((rx * 2.2) / this.userPhoto.naturalWidth, (ry * 2.2) / this.userPhoto.naturalHeight);
        const pw = this.userPhoto.naturalWidth * pScale;
        const ph = this.userPhoto.naturalHeight * pScale;
        ctx.drawImage(this.userPhoto, vx - pw * 0.5, vy - ph * 0.5, pw, ph);
        ctx.restore();
      }
    }

    // Postcard frame & typography
    ctx.strokeStyle = 'rgba(180, 215, 255, 0.32)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    ctx.fillStyle = presetMeta.accent;
    ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(presetMeta.badge, 54, 76);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 58px system-ui, -apple-system, sans-serif';
    ctx.fillText('MARS RUSH 3D', 54, 144);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(this.caption.slice(0, 52), 54, 190);

    // Telemetry strip
    const timeText = record ? formatMissionTime(record.timeMs) : '00:54.200';
    const impactsText = record ? String(record.collisionCount) : '0';
    const scienceText = record ? `${record.science} PTS` : '145 PTS';
    const pills = [
      ['EXPLORER', (this.explorerName || 'Commander').toUpperCase()],
      ['FLIGHT TIME', timeText],
      ['IMPACTS', impactsText],
      ['SCIENCE LOGGED', scienceText],
    ];

    let py = h - 196;
    for (const [label, val] of pills) {
      ctx.fillStyle = 'rgba(10, 18, 36, 0.72)';
      ctx.fillRect(54, py, 330, 34);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 13px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(label, 68, py + 22);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(val, 216, py + 22);
      py += 40;
    }
  }

  downloadPng() {
    const link = document.createElement('a');
    link.download = `mars-rush-postcard-${Date.now()}.png`;
    link.href = this.canvas.toDataURL('image/png');
    link.click();
  }
}
