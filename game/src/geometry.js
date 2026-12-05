// Procedural geometry helpers (beveled rounded box, buffer merging) and hero model styling
// for the Mars Rush 3D astronaut spacesuit and Starship lander.

import * as THREE from '../vendor/three.min.js';

/**
 * Merges an array of non-indexed BufferGeometries sharing identical attribute layouts.
 */
export function mergeBufferGeometries(geometries) {
  const valid = geometries.filter(Boolean);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0].clone();

  const normalized = valid.map((g) => (g.index ? g.toNonIndexed() : g));
  const attrNames = Object.keys(normalized[0].attributes);
  const out = new THREE.BufferGeometry();

  for (const name of attrNames) {
    const first = normalized[0].attributes[name];
    const itemSize = first.itemSize;
    let totalCount = 0;
    for (const g of normalized) {
      const a = g.attributes[name];
      if (!a || a.itemSize !== itemSize) return normalized[0].clone();
      totalCount += a.count;
    }
    const mergedArray = new Float32Array(totalCount * itemSize);
    let offset = 0;
    for (const g of normalized) {
      const a = g.attributes[name];
      mergedArray.set(a.array, offset);
      offset += a.count * itemSize;
    }
    out.setAttribute(name, new THREE.BufferAttribute(mergedArray, itemSize));
  }

  return out;
}

/**
 * Builds a clean rounded-edge box geometry without external three/examples dependencies.
 */
export function createRoundedBox(width, height, depth, radius = 0.06, segments = 2) {
  const r = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  if (r <= 0.001) return new THREE.BoxGeometry(width, height, depth);

  const hw = width * 0.5 - r;
  const hh = height * 0.5 - r;
  const hd = depth * 0.5 - r;
  const geom = new THREE.BoxGeometry(width, height, depth, segments * 2, segments * 2, segments * 2);
  const pos = geom.attributes.position;
  const v = new THREE.Vector3();
  const clamped = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    clamped.set(
      THREE.MathUtils.clamp(v.x, -hw, hw),
      THREE.MathUtils.clamp(v.y, -hh, hh),
      THREE.MathUtils.clamp(v.z, -hd, hd),
    );
    v.sub(clamped);
    if (v.lengthSq() > 1e-8) {
      v.normalize().multiplyScalar(r);
    }
    v.add(clamped);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Vertex-color static batch builder to keep 3D scenery draw calls minimal.
 */
export class SceneryBatch {
  constructor() {
    this.solid = [];
    this.emissive = [];
    this.halos = [];
  }

  addGeometry(rawGeometry, pos, tintHex, lit = false, rot = [0, 0, 0]) {
    const geom = rawGeometry.index ? rawGeometry.toNonIndexed() : rawGeometry.clone();
    const mat = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
    geom.applyMatrix4(mat);
    geom.translate(pos[0], pos[1], pos[2]);
    if (geom.attributes.uv) geom.deleteAttribute('uv');
    if (!geom.attributes.normal) geom.computeVertexNormals();

    const color = new THREE.Color(tintHex);
    const count = geom.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      color.toArray(colors, i);
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (lit ? this.emissive : this.solid).push(geom);
  }

  box(pos, size, colorHex, radius = 0, lit = false, rot = [0, 0, 0]) {
    const geom = radius > 0
      ? createRoundedBox(size[0], size[1], size[2], radius, 1)
      : new THREE.BoxGeometry(size[0], size[1], size[2]);
    this.addGeometry(geom, pos, colorHex, lit, rot);
  }

  disc(pos, topRadius, bottomRadius, height, colorHex, sides = 16, lit = false) {
    const geom = new THREE.CylinderGeometry(topRadius, bottomRadius, height, sides);
    this.addGeometry(geom, pos, colorHex, lit);
  }

  glow(pos, rx, rz, tintHex, alpha) {
    const geom = new THREE.CircleGeometry(1, 16).toNonIndexed();
    const rawPos = geom.attributes.position;
    const count = rawPos.count;
    const color = new THREE.Color(tintHex);
    const colors = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      const dist = Math.hypot(rawPos.getX(i), rawPos.getY(i));
      const base = i * 4;
      colors[base] = color.r;
      colors[base + 1] = color.g;
      colors[base + 2] = color.b;
      colors[base + 3] = dist < 0.05 ? alpha : 0;
    }
    geom.scale(rx, rz, 1);
    geom.rotateX(-Math.PI * 0.5);
    geom.translate(pos[0], pos[1], pos[2]);
    if (geom.attributes.uv) geom.deleteAttribute('uv');
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    this.halos.push(geom);
  }

  buildGroup() {
    const group = new THREE.Group();
    const solidMerged = mergeBufferGeometries(this.solid);
    if (solidMerged) {
      const m = new THREE.Mesh(
        solidMerged,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
      );
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    const litMerged = mergeBufferGeometries(this.emissive);
    if (litMerged) {
      const m = new THREE.Mesh(
        litMerged,
        new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      );
      group.add(m);
    }
    const haloMerged = mergeBufferGeometries(this.halos);
    if (haloMerged) {
      const m = new THREE.Mesh(
        haloMerged,
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      group.add(m);
    }
    return group;
  }
}

// Hero materials for stylized astronaut & starship lander
let heroPalette = null;

function getHeroPalette() {
  if (heroPalette) return heroPalette;
  const enamel = (hex, roughness, metalness = 0.14) =>
    new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });

  // Synthesize sky-and-sun visor reflection matcap
  const sz = 96;
  const px = new Uint8Array(sz * sz * 4);
  for (let y = 0; y < sz; y += 1) {
    for (let x = 0; x < sz; x += 1) {
      const u = (x + 0.5) / sz;
      const v = (y + 0.5) / sz;
      const horizon = 0.48 + 0.04 * Math.sin(u * 20) + 0.016 * Math.sin(u * 44);
      const sky = Math.min(1, Math.max(0, (v - horizon) * 60));
      const dusk = Math.exp(-Math.abs(v - horizon) * 5.2);
      const sun = Math.exp(-((u - 0.6) ** 2 + (v - 0.62) ** 2) * 110);
      const glint = Math.exp(-((u - 0.6) ** 2 + (v - 0.62) ** 2) * 1750);
      const idx = (y * sz + x) * 4;
      px[idx] = Math.min(255, 36 + 22 * sky + dusk * 58 + sun * 158 + glint * 100);
      px[idx + 1] = Math.min(255, 25 + 24 * sky + dusk * 22 + sun * 106 + glint * 112);
      px[idx + 2] = Math.min(255, 32 + 48 * sky + dusk * 18 + sun * 70 + glint * 136);
      px[idx + 3] = 255;
    }
  }
  const matcapTex = new THREE.DataTexture(px, sz, sz);
  matcapTex.colorSpace = THREE.SRGBColorSpace;
  matcapTex.minFilter = THREE.LinearFilter;
  matcapTex.magFilter = THREE.LinearFilter;
  matcapTex.needsUpdate = true;

  heroPalette = {
    ivory: enamel('#f2e6dd', 0.38),
    pearl: enamel('#d9ccd2', 0.44),
    graphite: enamel('#34303d', 0.33, 0.42),
    gasket: enamel('#403640', 0.75),
    seam: enamel('#9a8790', 0.51),
    violet: enamel('#894abe', 0.32),
    cabinGlass: enamel('#433741', 0.16, 0.58),
    amber: new THREE.MeshStandardMaterial({ color: '#ffce7a', emissive: '#ff9f30', emissiveIntensity: 1.5 }),
    indicator: new THREE.MeshStandardMaterial({ color: '#e5afff', emissive: '#be48ff', emissiveIntensity: 1.15 }),
    visor: new THREE.MeshMatcapMaterial({ matcap: matcapTex }),
    unitSphere: new THREE.SphereGeometry(1, 24, 16),
  };
  return heroPalette;
}

function attachPart(parent, geom, mat) {
  const m = new THREE.Mesh(geom, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeLatheSleeve(profile, xOffset, depthScale) {
  const pts = profile.map(([y, rad]) => new THREE.Vector2(rad, y));
  return new THREE.LatheGeometry(pts, 20).scale(1, 1, depthScale).translate(xOffset, 0, 0);
}

function makeFinGeometry(points, rotY) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], idx) => (idx === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.045,
  })
    .translate(0, 0, -0.07)
    .rotateY(rotY);
}

/**
 * Applies rich multi-material detailing to the astronaut or starship_lander GLB hierarchies.
 */
export function applyHeroStyling(root, heroType) {
  const pal = getHeroPalette();
  const prefix = `${heroType}_part_`;

  root.traverse((node) => {
    if (!node.isMesh || !node.name.startsWith(prefix)) return;
    const partIndex = Number(node.name.slice(prefix.length));
    if (!Number.isFinite(partIndex)) return;

    if (heroType === 'astronaut') {
      styleAstronautMesh(node, partIndex, pal);
    } else if (heroType === 'starship_lander') {
      styleStarshipMesh(node, partIndex, pal);
    }
  });
}

function styleAstronautMesh(mesh, i, pal) {
  const side = i === 0 || i === 1 || i === 6 ? -1 : 1;
  const x = 0.28 * side;
  mesh.material = pal.ivory;

  if (i === 0 || i === 2) {
    mesh.geometry = makeLatheSleeve(
      [
        [0.16, 0.11], [0.22, 0.165], [0.3, 0.186], [0.47, 0.15], [0.57, 0.165],
        [0.68, 0.18], [0.88, 0.193], [0.96, 0.175], [0.99, 0.12],
      ],
      x,
      1.13,
    );
    attachPart(mesh, makeLatheSleeve([[0.49, 0.153], [0.51, 0.167], [0.56, 0.173], [0.57, 0.16]], x, 1.14), pal.violet);
    attachPart(mesh, createRoundedBox(0.23, 0.16, 0.11, 0.045).translate(x, 0.52, 0.142), pal.pearl);
  } else if (i === 1 || i === 3) {
    mesh.geometry = createRoundedBox(0.38, 0.22, 0.54, 0.08).translate(x, 0.145, 0.08);
    attachPart(mesh, createRoundedBox(0.395, 0.09, 0.555, 0.038).translate(x, 0.065, 0.08), pal.graphite);
  } else if (i === 4) {
    mesh.geometry = createRoundedBox(0.92, 0.92, 0.65, 0.17).translate(0, 1.35, 0);
    attachPart(mesh, createRoundedBox(0.91, 0.13, 0.67, 0.055).translate(0, 1.1, 0), pal.gasket);
    attachPart(mesh, createRoundedBox(0.4, 0.28, 0.1, 0.042).translate(0, 1.43, 0.324), pal.pearl);
    attachPart(mesh, createRoundedBox(0.24, 0.11, 0.04, 0.015).translate(0, 1.45, 0.382), pal.violet);
    attachPart(mesh, createRoundedBox(0.11, 0.043, 0.015, 0.005).translate(0, 1.45, 0.406), pal.indicator);
  } else if (i === 5) {
    mesh.geometry = createRoundedBox(0.71, 0.83, 0.4, 0.085).translate(0, 1.42, -0.46);
    attachPart(mesh, createRoundedBox(0.52, 0.53, 0.08, 0.034).translate(0, 1.42, -0.66), pal.pearl);
    for (const y of [1.58, 1.5, 1.42]) {
      attachPart(mesh, createRoundedBox(0.36, 0.035, 0.028, 0.01).translate(0, y, -0.704), pal.graphite);
    }
    attachPart(mesh, createRoundedBox(0.22, 0.073, 0.03, 0.01).translate(0, 1.27, -0.704), pal.indicator);
  } else if (i === 6 || i === 7) {
    const armX = 0.595 * side;
    mesh.geometry = makeLatheSleeve(
      [
        [0.99, 0.107], [1.06, 0.137], [1.13, 0.154], [1.22, 0.143],
        [1.28, 0.121], [1.37, 0.155], [1.54, 0.167], [1.68, 0.14], [1.72, 0.09],
      ],
      armX,
      1.13,
    );
    attachPart(mesh, pal.unitSphere.clone().scale(0.185, 0.19, 0.2).translate(armX, 1.62, 0), pal.pearl);
    attachPart(mesh, pal.unitSphere.clone().scale(0.05, 0.097, 0.113).translate(armX + side * 0.148, 1.64, 0), pal.violet);
    attachPart(mesh, createRoundedBox(0.265, 0.23, 0.31, 0.08).translate(armX, 0.985, 0.012), pal.graphite);
  } else if (i === 8) {
    mesh.geometry = pal.unitSphere.clone().scale(0.53, 0.54, 0.505).translate(0, 2.205, 0);
    attachPart(mesh, new THREE.CylinderGeometry(0.35, 0.39, 0.12, 22).translate(0, 1.77, 0), pal.gasket);
    for (const s of [-1, 1]) {
      attachPart(mesh, pal.unitSphere.clone().scale(0.068, 0.14, 0.14).translate(s * 0.5, 2.23, -0.045), pal.seam);
    }
  } else if (i === 9) {
    mesh.geometry = pal.unitSphere.clone().scale(0.444, 0.339, 0.235).translate(0, 2.225, 0.308);
    mesh.material = pal.visor;
    attachPart(mesh, pal.unitSphere.clone().scale(0.468, 0.363, 0.238).translate(0, 2.225, 0.278), pal.graphite);
  }
}

function styleStarshipMesh(mesh, i, pal) {
  mesh.material = pal.graphite;
  if (i === 0) {
    mesh.material = pal.ivory;
    mesh.geometry = mesh.geometry.clone();
    const pos = mesh.geometry.attributes.position;
    const norm = mesh.geometry.attributes.normal;
    if (pos && norm) {
      for (let v = 0; v < pos.count; v += 1) {
        const px = pos.getX(v);
        const pz = pos.getZ(v);
        const rad = Math.hypot(px, pz);
        if (rad > 1) norm.setXYZ(v, px / rad, 0, pz / rad);
      }
    }
    for (const y of [0.79, 2.05, 4.35, 6.48, 8.93, 9.4]) {
      attachPart(mesh, new THREE.CylinderGeometry(1.155, 1.155, 0.04, 16).translate(0, y, 0), pal.seam);
    }
    for (const a of [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5]) {
      attachPart(mesh, createRoundedBox(0.069, 7.98, 0.035, 0.01).translate(0, 4.94, 1.149).rotateY(a), pal.seam);
    }
    for (const y of [1.48, 1.93, 2.38, 2.83, 3.28, 3.73, 6.75, 7.13, 8.53, 8.89]) {
      attachPart(mesh, createRoundedBox(0.12, 0.19, 0.042, 0.015).translate(0, y, 1.17), pal.amber);
    }
    for (const a of [0, Math.PI]) {
      attachPart(mesh, makeFinGeometry([[1.08, 7.13], [1.56, 7.0], [1.52, 8.48], [0.77, 10.38]], a), pal.graphite);
    }
  } else if (i === 1) {
    attachPart(mesh, new THREE.CylinderGeometry(0.49, 1.18, 1.76, 16).translate(0, 10.28, 0), pal.ivory);
  } else if (i === 2) {
    for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
      attachPart(
        mesh,
        new THREE.CylinderGeometry(0.19, 0.285, 0.32, 16, 1, true).translate(Math.cos(a) * 0.65, 0.27, Math.sin(a) * 0.65),
        pal.seam,
      );
    }
  } else if (i === 3 || i === 5) {
    const a = i === 3 ? Math.PI : 0;
    mesh.geometry = makeFinGeometry([[1.02, 0.65], [1.94, 0.24], [1.86, 2.72], [1.08, 4.22]], a);
    attachPart(mesh, new THREE.CylinderGeometry(0.1, 0.13, 0.43, 12).translate(1.86, 0.34, 0).rotateY(a), pal.seam);
  } else if (i === 4 || i === 6) {
    mesh.geometry = new THREE.CylinderGeometry(0.2, 0.31, 0.12, 16).translate(i === 4 ? -1.86 : 1.86, 0.12, 0);
  } else if (i >= 7 && i <= 11) {
    mesh.material = pal.amber;
  } else if (i === 13) {
    mesh.geometry = createRoundedBox(0.71, 0.44, 0.17, 0.07).translate(0, 7.9, 1.25);
    mesh.material = pal.cabinGlass;
  }
}
