// Free open Colony Flag Registry & 3D Visitor Garden for Mars Rush 3D.
// No payment or server required: any player can claim or replace any of the 100 Visitor Garden
// plots AND the Central Mars Base Flag (MARS-CORE), rendered live on 3D flag cloth textures.

import * as THREE from '../vendor/three.min.js';
import {
  CENTRAL_PLOT_CODE,
  INITIAL_COLONY_FLAGS,
  STORAGE_KEYS,
  createGardenPlotGrid,
} from './config.js';
import { mergeBufferGeometries } from './geometry.js';

const GARDEN_CENTER = { x: 22.2, z: -4.8 };
const PLOT_SCALE = [0.38, 0.54, 0.38];
const CENTRAL_SCALE = [0.86, 1.08, 0.65];
const FLAG_SCALES = [0.82, 0.9, 0.98];

function plotVariety(code) {
  if (code === CENTRAL_PLOT_CODE) return 0;
  const num = Number(code.slice(5)) || 1;
  return (Math.imul(num, 2654435761) >>> 0) % FLAG_SCALES.length;
}

function flagScaleFor(plot) {
  return plot.isCentral ? 1.12 : FLAG_SCALES[plotVariety(plot.code)];
}

function flagDeckY(plot) {
  const sc = plot.isCentral ? CENTRAL_SCALE : PLOT_SCALE;
  return plot.y + 0.3 * sc[1];
}

/**
 * Persistent local storage backing all 100 garden plots + MARS-CORE.
 * Anyone can plant, customize, or replace any flag freely.
 */
export class ColonyFlagStore {
  constructor() {
    this.plots = createGardenPlotGrid();
    this.flags = {};
    this.load();
  }

  load() {
    const seeded = {};
    for (const [code, data] of Object.entries(INITIAL_COLONY_FLAGS)) {
      seeded[code] = { ...data, updatedAt: 'Sol 01' };
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.garden);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.assign(seeded, parsed);
        }
      }
    } catch {
      // Fall back to seeded pioneer flags
    }
    this.flags = seeded;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEYS.garden, JSON.stringify(this.flags));
    } catch {
      // Ignore storage quota restrictions
    }
  }

  getPlot(code) {
    return this.plots.find((p) => p.code === code) ?? null;
  }

  getFlag(code) {
    return this.flags[code] ?? null;
  }

  plantFlag(code, entry) {
    const cleanName = String(entry.name || 'Mars Explorer').trim().slice(0, 32) || 'Mars Explorer';
    const cleanTagline = String(entry.tagline || '').trim().slice(0, 80);
    const cleanSite = String(entry.website || '').trim().slice(0, 64);
    this.flags[code] = {
      name: cleanName,
      tagline: cleanTagline,
      website: cleanSite,
      color: entry.color || '#4b2d6f',
      emblem: entry.emblem || 'starship',
      customImage: entry.customImage || null,
      updatedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    };
    this.save();
    return this.flags[code];
  }

  clearPlot(code) {
    if (code === CENTRAL_PLOT_CODE) {
      this.flags[code] = { ...INITIAL_COLONY_FLAGS[CENTRAL_PLOT_CODE], updatedAt: 'Sol 01' };
    } else {
      delete this.flags[code];
    }
    this.save();
  }

  claimedCount() {
    return this.plots.filter((p) => !p.isCentral && Boolean(this.flags[p.code])).length;
  }

  nearestPlot(x, z) {
    const core = this.plots[this.plots.length - 1];
    if (Math.hypot(core.x - x, core.z - z) <= 2.0) return core.code;
    const col = Math.round((x - 15) / 1.6);
    const row = Math.round((z - -12) / 1.6);
    if (col < 0 || col > 9 || row < 0 || row > 9) return null;
    const p = this.plots[row * 10 + col];
    return Math.hypot(p.x - x, p.z - z) <= 1.05 ? p.code : null;
  }

  nearbyFlaggedPlot(x, z) {
    let best = null;
    let bestDist = 2.1;
    for (const p of this.plots) {
      if (!this.flags[p.code]) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= bestDist) {
        bestDist = d;
        best = p.code;
      }
    }
    return best;
  }
}

/**
 * Paints a crisp 512x256 colony banner onto a CanvasTexture for a 3D flagpole.
 */
export function renderFlagBannerCanvas(flag, customImgEl = null) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Base cloth gradient
  const baseColor = flag.color || '#4b2d6f';
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 256);

  const sheen = ctx.createLinearGradient(0, 0, 512, 256);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.55, 'rgba(0,0,0,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 256);

  // Border trim
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 228);

  if (customImgEl && customImgEl.naturalWidth > 0) {
    const scale = Math.min(430 / customImgEl.naturalWidth, 180 / customImgEl.naturalHeight);
    const dw = customImgEl.naturalWidth * scale;
    const dh = customImgEl.naturalHeight * scale;
    ctx.drawImage(customImgEl, (512 - dw) * 0.5, 22 + (180 - dh) * 0.5, dw, dh);
  } else {
    drawFlagEmblem(ctx, flag.emblem || 'starship', 112, 128, 50);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const title = (flag.name || 'MARS EXPLORER').toUpperCase();
    ctx.fillText(title.slice(0, 24), 184, 108, 298);

    if (flag.tagline) {
      ctx.fillStyle = 'rgba(226,232,240,0.9)';
      ctx.font = '500 17px system-ui, -apple-system, sans-serif';
      ctx.fillText(flag.tagline.slice(0, 36), 184, 146, 298);
    }

    ctx.fillStyle = '#93e5ff';
    ctx.font = '600 15px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText((flag.website || 'MARS COLONY COMMONS').slice(0, 34), 184, 184, 298);
  }

  return canvas;
}

function drawFlagEmblem(ctx, emblem, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#e0f2fe';
  ctx.fillStyle = '#fde68a';
  ctx.lineWidth = 5;

  if (emblem === 'orbit') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(-0.4);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (emblem === 'rover') {
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-r * 0.65, -r * 0.28, r * 1.3, r * 0.46);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-r * 0.15, -r * 0.68, r * 0.3, r * 0.42);
    for (const wx of [-0.48, 0, 0.48]) {
      ctx.beginPath();
      ctx.arc(wx * r, r * 0.42, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblem === 'compass') {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4 - Math.PI * 0.5;
      const rad = i % 2 === 0 ? r : r * 0.36;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  } else if (emblem === 'dome') {
    ctx.beginPath();
    ctx.arc(0, r * 0.2, r * 0.72, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = '#86efac';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-r * 0.82, r * 0.2, r * 1.64, r * 0.24);
  } else if (emblem === 'crater') {
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 0.58, 0, Math.PI * 2);
    ctx.fillStyle = '#fb923c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.18, -r * 0.22, r * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = '#fed7aa';
    ctx.fill();
  } else {
    // Starship silhouette
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.45, -r * 0.25, r * 0.36, r * 0.55);
    ctx.lineTo(r * 0.65, r * 0.85);
    ctx.lineTo(0, r * 0.62);
    ctx.lineTo(-r * 0.65, r * 0.85);
    ctx.lineTo(-r * 0.36, r * 0.55);
    ctx.quadraticCurveTo(-r * 0.45, -r * 0.25, 0, -r);
    ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -r * 0.2, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function extractPlotParts(scene) {
  if (!scene) return [];
  const clone = scene.clone(true);
  clone.updateMatrixWorld(true);
  const groups = new Map();
  const anchorNode = clone.getObjectByName('FlagAnchorBottom');
  const box = anchorNode ? new THREE.Box3().setFromObject(anchorNode) : null;
  const anchor = box ? box.getCenter(new THREE.Vector3()) : null;
  if (anchor && box) anchor.y = box.min.y;

  clone.traverse((obj) => {
    if (!obj.isMesh || !obj.visible || Array.isArray(obj.material)) return;
    const isFabric = obj.name === 'FlagFabric';
    const key = isFabric ? 'fabric' : obj.material.uuid;
    let bucket = groups.get(key);
    if (!bucket) {
      const mat = obj.material.clone();
      if (mat.isMeshStandardMaterial) {
        if (isFabric) {
          mat.map = null;
          mat.color.set('#ffffff');
        }
        if (mat.name === 'purple') {
          mat.color.set('#c188ff');
          mat.emissive.set('#b956ff');
          mat.emissiveIntensity = 1.45;
        } else if (mat.name === 'orange') {
          mat.emissive.set('#ffb34d');
          mat.emissiveIntensity = 1.15;
        } else if (mat.name === 'deck') {
          mat.color.set('#504260');
        }
        mat.needsUpdate = true;
      }
      bucket = { geometries: [], material: mat, fabric: isFabric };
      groups.set(key, bucket);
    }

    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    if (anchor) g.translate(-anchor.x, -anchor.y, -anchor.z);
    if (isFabric) {
      g.computeBoundingBox();
      const edge = g.boundingBox.min.x;
      g.translate(-edge, 0, 0).scale(1.22, 1, 1).translate(edge, 0, 0);
    }
    bucket.geometries.push(g);
  });

  const parts = [];
  for (const { geometries, material, fabric } of groups.values()) {
    const merged = mergeBufferGeometries(geometries);
    if (merged) parts.push({ geometry: merged, material, fabric });
  }
  return parts;
}

function makeRoundedSquarePath(path, half, radius) {
  const s = half - radius;
  path.moveTo(-s, -half);
  path.lineTo(s, -half);
  path.quadraticCurveTo(half, -half, half, -s);
  path.lineTo(half, s);
  path.quadraticCurveTo(half, half, s, half);
  path.lineTo(-s, half);
  path.quadraticCurveTo(-half, half, -half, s);
  path.lineTo(-half, -s);
  path.quadraticCurveTo(-half, -half, -s, -half);
}

function buildGardenLandscape(assets) {
  const group = new THREE.Group();

  // Walkway ring around the 10x10 Visitor Garden
  const makeRing = (outer, inner) => {
    const shape = new THREE.Shape();
    const hole = new THREE.Path();
    makeRoundedSquarePath(shape, outer, 1.3);
    makeRoundedSquarePath(hole, inner, 0.65);
    shape.holes.push(hole);
    return shape;
  };
  const ringGroup = new THREE.Group();
  ringGroup.position.set(GARDEN_CENTER.x, 0, GARDEN_CENTER.z);
  ringGroup.rotation.x = -Math.PI * 0.5;
  const curbMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(makeRing(9.1, 8.05), 8),
    new THREE.MeshBasicMaterial({ color: '#b9a5a4', toneMapped: false }),
  );
  curbMesh.position.z = 0.035;
  const walkMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(makeRing(9.0, 8.16), 8),
    new THREE.MeshBasicMaterial({ color: '#50434b', toneMapped: false }),
  );
  walkMesh.position.z = 0.04;
  ringGroup.add(curbMesh, walkMesh);
  group.add(ringGroup);

  // Connecting road from Mars Base east to Visitor Garden
  const conn = new THREE.Group();
  conn.position.set(11.65, 0, 0);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(3.35, 0.035, 2.4),
    new THREE.MeshBasicMaterial({ color: '#50434b', toneMapped: false }),
  );
  deck.position.y = 0.036;
  conn.add(deck);
  for (const cz of [-1.24, 1.24]) {
    const c = new THREE.Mesh(
      new THREE.BoxGeometry(3.35, 0.08, 0.13),
      new THREE.MeshBasicMaterial({ color: '#b9a5a4', toneMapped: false }),
    );
    c.position.set(0, 0.052, cz);
    conn.add(c);
  }
  group.add(conn);

  // Perimeter bollard lights
  const lightCoords = [-6, -3, 0, 3, 6].flatMap((o) => [
    [GARDEN_CENTER.x + o, GARDEN_CENTER.z + 9.1],
    [GARDEN_CENTER.x + o, GARDEN_CENTER.z - 9.1],
    [GARDEN_CENTER.x + 9.1, GARDEN_CENTER.z + o],
    [GARDEN_CENTER.x - 9.1, GARDEN_CENTER.z + o],
  ]);
  const dummy = new THREE.Object3D();
  const baseInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.073, 0.11, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: '#53424b', roughness: 0.86 }),
    lightCoords.length,
  );
  const bulbInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.1, 0.15, 8),
    new THREE.MeshBasicMaterial({ color: '#ffd39d', toneMapped: false }),
    lightCoords.length,
  );
  lightCoords.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 0.14, lz);
    dummy.updateMatrix();
    baseInst.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 0.32;
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(baseInst, bulbInst);

  // Distant colony background buildings framing the Visitor Garden
  const bgSpecs = [
    ['habitat_small', [16.8, 0, -16], 0.72],
    ['command_center', [28.5, 0, -16.5], 0.74],
    ['greenhouse', [34, 0, -3], 0.74],
  ];
  for (const [id, pos, sc] of bgSpecs) {
    const model = assets.spawnModel(id, { scale: sc });
    model.position.set(pos[0], pos[1], pos[2]);
    group.add(model);
  }

  return group;
}

export class VisitorGarden3D {
  constructor(assets, store) {
    this.assets = assets;
    this.store = store;
    this.root = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.hitboxes = null;
    this.parts = {
      available: extractPlotParts(assets.getFlagPlotScene('plot_available')),
      empty: extractPlotParts(assets.getFlagPlotScene('plot_empty')),
      blankPole: extractPlotParts(assets.getFlagPlotScene('flagpole_blank')),
      purplePole: extractPlotParts(assets.getFlagPlotScene('flagpole_purple_sample')),
    };
    this.bannerTextures = new Map();

    this.root.add(buildGardenLandscape(assets));
    this.root.add(this.dynamicGroup);
    this.rebuildPlots();
  }

  rebuildPlots() {
    // Clean prior dynamic meshes
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    for (const tex of this.bannerTextures.values()) tex.dispose();
    this.bannerTextures.clear();

    const plots = this.store.plots;
    const availPlots = [];
    const claimedPlots = [];
    const blankPolePlots = [];
    const purplePolePlots = [];

    for (const p of plots) {
      const hasFlag = p.isCentral || Boolean(this.store.getFlag(p.code));
      if (!hasFlag) {
        availPlots.push(p);
      } else {
        claimedPlots.push(p);
        if (plotVariety(p.code) % 2 === 0) blankPolePlots.push(p);
        else purplePolePlots.push(p);
      }
    }

    const addPedestalBatch = (partList, targetPlots) => {
      if (targetPlots.length === 0 || partList.length === 0) return;
      const mat4 = new THREE.Matrix4();
      for (const part of partList) {
        const inst = new THREE.InstancedMesh(part.geometry, part.material, targetPlots.length);
        targetPlots.forEach((p, idx) => {
          const sc = p.isCentral ? CENTRAL_SCALE : PLOT_SCALE;
          mat4.makeScale(sc[0], sc[1], sc[2]).setPosition(p.x, p.y, p.z);
          inst.setMatrixAt(idx, mat4);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        this.dynamicGroup.add(inst);
      }
    };

    const addFlagpoleBatch = (partList, targetPlots) => {
      if (targetPlots.length === 0 || partList.length === 0) return;
      const mat4 = new THREE.Matrix4();
      const rot4 = new THREE.Matrix4();
      const tint = new THREE.Color();

      for (const part of partList) {
        const inst = new THREE.InstancedMesh(part.geometry, part.material, targetPlots.length);
        targetPlots.forEach((p, idx) => {
          const sc = flagScaleFor(p);
          const turn = (plotVariety(p.code) * Math.PI) / 5;
          mat4.makeScale(sc, sc, sc).premultiply(rot4.makeRotationY(turn)).setPosition(p.x, flagDeckY(p), p.z);
          inst.setMatrixAt(idx, mat4);
          if (part.fabric) {
            const flag = this.store.getFlag(p.code);
            inst.setColorAt(idx, tint.set(flag?.color || '#4b2d6f'));
          }
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        this.dynamicGroup.add(inst);

        // Overlay crisp dynamic CanvasTexture banners on every claimed flag cloth
        if (part.fabric) {
          for (const p of targetPlots) {
            const flag = this.store.getFlag(p.code);
            if (!flag) continue;
            const sc = flagScaleFor(p);
            const turn = (plotVariety(p.code) * Math.PI) / 5;
            const makeBannerMesh = (imgEl = null) => {
              const canvas = renderFlagBannerCanvas(flag, imgEl);
              const tex = new THREE.CanvasTexture(canvas);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.flipY = false;
              this.bannerTextures.set(p.code, tex);
              const mesh = new THREE.Mesh(
                part.geometry,
                new THREE.MeshStandardMaterial({
                  map: tex,
                  side: part.material.side,
                  roughness: 0.82,
                  polygonOffset: true,
                  polygonOffsetFactor: -2,
                }),
              );
              mesh.position.set(p.x, flagDeckY(p), p.z);
              mesh.scale.set(sc, sc, sc);
              mesh.rotation.y = turn;
              mesh.name = `flag-banner-${p.code}`;
              this.dynamicGroup.add(mesh);
            };

            if (flag.customImage) {
              const img = new Image();
              img.onload = () => makeBannerMesh(img);
              img.onerror = () => makeBannerMesh(null);
              img.src = flag.customImage;
            } else {
              makeBannerMesh(null);
            }
          }
        }
      }
    };

    // Fallback pedestals if GLBs didn't load
    if (this.parts.available.length === 0) {
      const mat4 = new THREE.Matrix4();
      const box = new THREE.BoxGeometry(1.1, 0.25, 1.1);
      const inst = new THREE.InstancedMesh(
        box,
        new THREE.MeshStandardMaterial({ color: '#b578ff', emissive: '#7c3aed', emissiveIntensity: 0.6 }),
        plots.length,
      );
      plots.forEach((p, idx) => {
        mat4.makeTranslation(p.x, p.y + 0.12, p.z);
        inst.setMatrixAt(idx, mat4);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.dynamicGroup.add(inst);
    } else {
      addPedestalBatch(this.parts.available, availPlots);
      addPedestalBatch(this.parts.empty, claimedPlots);
      addFlagpoleBatch(this.parts.blankPole, blankPolePlots);
      addFlagpoleBatch(this.parts.purplePole, purplePolePlots);
    }

    // Raycast hitboxes for mouse clicking any plot in 3D
    const hitInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ visible: false }),
      plots.length,
    );
    const mat4 = new THREE.Matrix4();
    plots.forEach((p, idx) => {
      const hasFlag = p.isCentral || Boolean(this.store.getFlag(p.code));
      const h = hasFlag ? flagDeckY(p) - p.y + flagScaleFor(p) * 3.8 : 0.6;
      const sx = p.isCentral ? 3.2 : 1.44;
      const sz = p.isCentral ? 2.4 : 1.44;
      mat4.makeScale(sx, h, sz).setPosition(p.x, p.y + h * 0.5, p.z);
      hitInst.setMatrixAt(idx, mat4);
    });
    hitInst.instanceMatrix.needsUpdate = true;
    hitInst.computeBoundingSphere();
    this.hitboxes = hitInst;
    this.dynamicGroup.add(hitInst);
  }
}
