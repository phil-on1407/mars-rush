// Offline GLB model & texture loader for Mars Rush 3D using vendored Three.js + GLTFLoader.
// Converts sRGB vertex-color GLB kits to linear space and caches shared textures & sprites.

import * as THREE from '../vendor/three.min.js';
import { GLTFLoader } from '../vendor/three.min.js';
import { applyHeroStyling } from './geometry.js';

const CORE_MODELS = [
  'astronaut',
  'starship_lander',
  'landing_pad',
  'cargo_crate',
  'mars_rover',
  'cargo_rover',
  'command_center',
  'greenhouse',
  'habitat_small',
  'solar_array',
  'optimus_bot',
  'data_terminal',
  'comms_tower',
  'mars_flag',
  'ice_extractor',
  'observation_dome',
  'propellant_plant',
  'sample_rock',
  'starlink_dish',
  'survey_drone',
  'beacon_light',
];

const FLAG_PLOT_MODELS = [
  'plot_available',
  'plot_reserved',
  'plot_empty',
  'flagpole_blank',
  'flagpole_purple_sample',
];

const JOURNEY_TEXTURES = [
  'starbase-valley',
  'cabin-orbit',
  'mars_dust',
  'road_surface',
  'command_center',
  'greenhouse',
  'habitat_small',
  'solar_array',
  'comms_tower',
  'data_terminal',
  'mars_flag',
  'optimus_bot',
  'landing_pad',
  'astronaut',
  'starship_lander',
];

const paletteGeomCache = new WeakMap();
const paletteMatCache = new WeakMap();

function convertPaletteGeometry(source) {
  const cached = paletteGeomCache.get(source);
  if (cached) return cached;
  const clone = source.clone();
  const colors = source.getAttribute('color');
  if (colors) {
    const out = new Float32Array(colors.count * colors.itemSize);
    const linear = new THREE.Float32BufferAttribute(out, colors.itemSize);
    const tmp = new THREE.Color();
    for (let i = 0; i < colors.count; i += 1) {
      tmp.setRGB(colors.getX(i), colors.getY(i), colors.getZ(i)).convertSRGBToLinear();
      linear.setXYZ(i, tmp.r, tmp.g, tmp.b);
      if (colors.itemSize === 4) linear.setW(i, colors.getW(i));
    }
    clone.setAttribute('color', linear);
  }
  paletteGeomCache.set(source, clone);
  return clone;
}

function convertPaletteMaterial(source) {
  const cached = paletteMatCache.get(source);
  if (cached) return cached;
  const mat = source.clone();
  if (mat.isMeshStandardMaterial) {
    mat.metalness = 0;
    mat.roughness = 1;
    mat.flatShading = true;
    mat.toneMapped = false;
  }
  paletteMatCache.set(source, mat);
  return mat;
}

export function clonePaletteScene(scene, shadows = true) {
  const copy = scene.clone(true);
  copy.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry = convertPaletteGeometry(node.geometry);
    node.material = Array.isArray(node.material)
      ? node.material.map(convertPaletteMaterial)
      : convertPaletteMaterial(node.material);
    if (shadows) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  return copy;
}

function buildContactShadowTexture() {
  const sz = 32;
  const px = new Uint8Array(sz * sz * 4);
  for (let y = 0; y < sz; y += 1) {
    for (let x = 0; x < sz; x += 1) {
      const r = Math.hypot(((x + 0.5) / sz) * 2 - 1, ((y + 0.5) / sz) * 2 - 1);
      const alpha = Math.round(122 * Math.max(0, 1 - r * r) ** 2);
      const idx = (y * sz + x) * 4;
      px[idx] = 24;
      px[idx + 1] = 13;
      px[idx + 2] = 26;
      px[idx + 3] = alpha;
    }
  }
  const tex = new THREE.DataTexture(px, sz, sz);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class MarsAssetBank {
  constructor() {
    this.gltf = new GLTFLoader();
    this.texLoader = new THREE.TextureLoader();
    this.models = new Map();
    this.flagPlots = new Map();
    this.textures = new Map();
    this.contactShadow = buildContactShadowTexture();
    this.loaded = false;
  }

  async loadAll(onProgress) {
    if (this.loaded) return;
    const queue = [
      ...CORE_MODELS.map((id) => ({ kind: 'model', id })),
      ...FLAG_PLOT_MODELS.map((id) => ({ kind: 'plot', id })),
      ...JOURNEY_TEXTURES.map((id) => ({ kind: 'tex', id })),
    ];
    const total = queue.length;
    let done = 0;
    let cursor = 0;

    const runWorker = async () => {
      while (cursor < queue.length) {
        const item = queue[cursor++];
        try {
          if (item.kind === 'model') {
            const res = await this.gltf.loadAsync(`./assets/models/${item.id}.glb`);
            if (res?.scene) this.models.set(item.id, res.scene);
          } else if (item.kind === 'plot') {
            const res = await this.gltf.loadAsync(`./assets/flag-plots/${item.id}.glb`);
            if (res?.scene) this.flagPlots.set(item.id, res.scene);
          } else {
            const tex = await this.texLoader.loadAsync(`./assets/journey-art/${item.id}.webp`);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            this.textures.set(item.id, tex);
          }
        } catch {
          // Non-fatal fallback handled at spawn time
        } finally {
          done += 1;
          if (onProgress) onProgress(Math.min(1, done / total));
        }
      }
    };

    const concurrency = 6;
    await Promise.all(Array.from({ length: concurrency }, () => runWorker()));
    this.loaded = true;
  }

  spawnModel(id, { scale = 1, heroFinish = false, shadows = true } = {}) {
    const src = this.models.get(id);
    if (!src) {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: '#c48d85', roughness: 0.9 }),
      );
      fallback.position.y = 0.5;
      return fallback;
    }
    const obj = clonePaletteScene(src, shadows);
    if (heroFinish && (id === 'astronaut' || id === 'starship_lander')) {
      applyHeroStyling(obj, id);
    }
    if (Array.isArray(scale)) {
      obj.scale.set(scale[0], scale[1], scale[2]);
    } else {
      obj.scale.setScalar(scale);
    }
    return obj;
  }

  getFlagPlotScene(id) {
    return this.flagPlots.get(id) ?? null;
  }

  getTexture(id) {
    return this.textures.get(id) ?? null;
  }
}
