// 3D world scenery builders for Mars Rush 3D:
// Earth Starbase Valley, Spacecraft Flight Deck, Starship Launch/Landing cinematics,
// and Jezero Mars Outpost with 3D GLB buildings, Rover, and painted Martian horizons.

import * as THREE from '../vendor/three.min.js';
import { MARS_SURVEY_SITES, ROVER_DOCK, SPRITE_MANIFEST } from './config.js';
import { SceneryBatch } from './geometry.js';

export const MARS_HAZE_HEX = '#e3ad94';
const AMBER = '#ffd49a';
const LILAC = '#e5a1ff';
const ICE = '#9deeff';
const HULL = '#c3b6c8';
const GRAPHITE = '#393447';

function createPaintedSprite(assets, id, pos, width) {
  const group = new THREE.Group();
  const tex = assets.getTexture(id);
  const spec = SPRITE_MANIFEST[id];

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.28, width * 0.78),
    new THREE.MeshBasicMaterial({
      map: assets.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.set(pos[0], 0.04, pos[2]);
  group.add(shadow);

  if (tex && tex.image && spec) {
    const height = (width * tex.image.height) / tex.image.width;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      toneMapped: false,
      alphaTest: 0.35,
      transparent: true,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(pos[0], pos[1], pos[2]);
    sprite.scale.set(width, height, 1);
    sprite.center.set(spec.anchor[0], 1 - spec.anchor[1]);
    group.add(sprite);
  } else {
    const fallback = assets.spawnModel(id, { scale: 0.75 });
    fallback.position.set(pos[0], pos[1], pos[2]);
    group.add(fallback);
  }
  return group;
}

export function buildEarthStarbase(assets, { includeShip = true, launchBackdrop = false } = {}) {
  const root = new THREE.Group();

  // Valley horizon artwork
  const valleyTex = assets.getTexture('starbase-valley');
  if (valleyTex) {
    const mat = new THREE.MeshBasicMaterial({
      map: valleyTex,
      toneMapped: false,
      fog: false,
      transparent: launchBackdrop,
      depthWrite: !launchBackdrop,
    });
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(launchBackdrop ? 218 : 108, launchBackdrop ? 71 : 35),
      mat,
    );
    backdrop.name = 'earth-sky-backdrop';
    if (launchBackdrop) {
      backdrop.position.set(-36, 17, -55);
      backdrop.rotation.y = 0.58;
    } else {
      backdrop.position.set(0, 9, -42);
    }
    root.add(backdrop);
  }

  const batch = new SceneryBatch();

  // Faceted valley meadow
  const meadow = new THREE.PlaneGeometry(80, 64, 34, 26).rotateX(-Math.PI * 0.5).translate(0, -0.16, -2);
  const posAttr = meadow.attributes.position;
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i) + Math.sin(i * 11.8) * 0.55;
    const z = posAttr.getZ(i) + Math.cos(i * 5.7) * 0.51;
    const slope = Math.min(1, Math.max(0, (Math.abs(x) - 12.6) / 6, (-z - 15.6) / 7));
    const hill = 0.9 + 0.7 * Math.sin(x * 0.32 + z * 0.22) + 0.48 * Math.cos(z * 0.41);
    posAttr.setXYZ(i, x, -0.18 + slope * hill, z);
  }
  const faceted = meadow.toNonIndexed();
  faceted.computeVertexNormals();
  faceted.deleteAttribute('uv');
  const fPos = faceted.attributes.position;
  const grassCols = new Float32Array(fPos.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < fPos.count; i += 3) {
    const x = fPos.getX(i);
    const z = fPos.getZ(i);
    col.set('#728555').multiplyScalar(0.94 + 0.1 * Math.sin(x * 0.55 + z * 0.72) + 0.03 * Math.cos(i));
    for (let c = 0; c < 3; c += 1) col.toArray(grassCols, (i + c) * 3);
  }
  faceted.setAttribute('color', new THREE.BufferAttribute(grassCols, 3));
  batch.solid.push(faceted);

  // Concrete pad & approach road
  batch.box([0, -0.18, -3.7], [24.3, 0.32, 23.4], '#747082', 0.15);
  batch.box([0, -0.04, 5.5], [5.6, 0.09, 19], '#575667');
  for (const side of [-1, 1]) {
    batch.box([side * 2.7, 0.012, 6.4], [0.088, 0.009, 18], '#eac482');
    for (let z = -2.7; z < 15; z += 1.55) {
      batch.box([side * 2.39, 0.014, z], [0.065, 0.012, 0.79], '#e8ced2');
    }
    for (let z = -2; z < 13; z += 2.85) {
      batch.box([side * 3.12, 0.13, z], [0.27, 0.28, 0.29], GRAPHITE, 0.035);
      batch.glow([side * 3.12, 0.023, z], 1.08, 0.84, '#ffb55e', 0.42);
      batch.box([side * 3.12, 0.34, z], [0.23, 0.15, 0.25], AMBER, 0.035, true);
    }
  }

  // Launch pad apron, safety ring & boarding stairs
  batch.disc([0, 0.13, -8.5], 4.55, 4.65, 0.42, GRAPHITE, 12);
  batch.glow([0, -0.012, -8.5], 5.75, 5.55, '#c780f9', 0.24);
  batch.disc([0, 0.36, -8.5], 4.43, 4.53, 0.13, '#77717d', 12);
  for (let n = 0; n < 12; n += 1) {
    const a = (n * Math.PI) / 6;
    batch.addGeometry(
      new THREE.RingGeometry(3.78, 4.12, 5, 1, a + 0.027, Math.PI / 6 - 0.054),
      [0, 0.43, -8.5],
      '#ffbf57',
      true,
      [-Math.PI * 0.5, 0, 0],
    );
    batch.box([Math.sin(a) * 4.47, 0.2, -8.5 + Math.cos(a) * 4.47], [0.64, 0.09, 0.12], LILAC, 0.025, true, [0, a, 0]);
  }
  for (let s = 0; s < 5; s += 1) {
    const z = -3.18 - s * 0.25;
    const h = 0.1 + s * 0.085;
    batch.box([0, h * 0.5, z], [2.12, h, 0.27], '#ada3aa', 0.025);
    for (const side of [-1, 1]) batch.box([side * 1.1, h, z], [0.095, 0.095, 0.26], AMBER, 0.015, true);
  }

  // Service gantry mast
  const mastX = -5.15;
  for (const dx of [-0.7, 0.7]) {
    for (const dz of [-0.62, 0.62]) batch.box([mastX + dx, 4.75, -8.7 + dz], [0.16, 9.5, 0.16], '#948c9c');
  }
  for (let lvl = 0; lvl < 5; lvl += 1) {
    const y = lvl * 1.9 + 0.17;
    batch.box([mastX, y, -8.7], [1.78, 0.2, 1.63], GRAPHITE, 0.045);
    for (const side of [-1, 1]) {
      batch.box([mastX, y + 0.93, -8.7 + 0.62 * side], [0.1, 2.23, 0.1], '#b2a7b6', 0, false, [0, 0, 0.63 * side]);
    }
    if (lvl % 2 === 0) batch.box([mastX, y + 0.11, -7.87], [1.65, 0.095, 0.08], LILAC, 0, true);
  }
  batch.disc([mastX, 9.56, -8.7], 1.0, 0.91, 0.3, '#736983', 12);
  batch.addGeometry(new THREE.DodecahedronGeometry(0.66), [mastX, 10.22, -8.7], '#e6dbd6');
  batch.box([mastX - 0.8, 10.08, -8.7], [0.09, 1.24, 0.09], LILAC, 0, true);
  for (const y of [2.6, 3.32]) batch.box([-2.91, y, -7.95], [4.55, 0.14, 0.92], '#a097a6');

  // Service bunker & cabinets
  batch.box([-6.24, 1.12, 1], [3.9, 2.24, 3.62], HULL, 0.18);
  batch.box([-6.24, 2.12, 1], [3.96, 0.1, 3.66], LILAC, 0.04, true);
  batch.box([-6.24, 2.27, 1], [3.95, 0.23, 3.67], '#d0c3c7', 0.09);
  batch.box([-6.24, 0.69, 2.82], [0.87, 1.38, 0.11], GRAPHITE, 0.07);
  batch.box([-6.24, 1.46, 2.86], [0.69, 0.075, 0.09], AMBER, 0.02, true);
  for (const dx of [-1.22, 1.22]) {
    batch.box([-6.24 + dx, 1.16, 2.82], [0.89, 0.67, 0.1], GRAPHITE, 0.05);
    batch.box([-6.24 + dx, 1.16, 2.89], [0.72, 0.49, 0.04], '#e4bb8e');
  }
  for (const x of [5.25, 6.8]) {
    batch.box([x, 0.87, 0.23], [1.46, 1.78, 2.15], HULL, 0.1);
    batch.box([x, 1.42, 1.32], [0.98, 0.23, 0.08], GRAPHITE, 0.04);
    batch.box([x, 1.43, 1.37], [0.74, 0.08, 0.026], LILAC, 0.01, true);
    batch.glow([x, -0.008, 1.34], 1.26, 0.85, '#c98aff', 0.34);
  }

  // Ground solar panels
  for (const x of [5.1, 7.7, 10.3]) {
    batch.box([x, 0.73, -12.0], [0.19, 1.48, 0.24], GRAPHITE);
    const tilt = 0.46;
    batch.box([x, 1.42, -12.0], [2.48, 0.12, 1.92], '#c2b4ba', 0.04, false, [tilt, 0, 0]);
    for (let r = 0; r < 3; r += 1) {
      const d = (r - 1) * 0.6;
      for (let c = 0; c < 5; c += 1) {
        batch.box(
          [x + (c - 2) * 0.47, 1.51 - Math.sin(tilt) * d, -12 + Math.cos(tilt) * d],
          [0.43, 0.024, 0.55],
          '#3b4b86',
          0,
          false,
          [tilt, 0, 0],
        );
      }
    }
  }

  // Surrounding pine trees & meadow boulders
  for (let i = 0; i < 88; i += 1) {
    const x = Math.sin(i * 17.81) * 31;
    const z = -23 + ((i * 1.73) % 37);
    if (Math.abs(x) < 12.8 && z > -15.6) continue;
    const sz = 0.57 + ((i * 0.29) % 0.92);
    if (i % 4 === 0) {
      batch.addGeometry(
        new THREE.DodecahedronGeometry(sz).scale(1.25, 0.74, 1),
        [x, 0.06, z],
        i % 8 ? '#807882' : '#686879',
        false,
        [0, i, 0.12],
      );
    } else {
      batch.disc([x, sz * 0.39, z], sz * 0.11, sz * 0.17, sz * 0.9, '#665840', 5);
      for (let tier = 0; tier < 3; tier += 1) {
        batch.disc(
          [x, sz * (0.99 + tier * 0.57), z],
          0,
          sz * (0.85 - tier * 0.17),
          sz * (1.47 - tier * 0.16),
          ['#455d41', '#577146', '#6c8048'][tier],
          6,
        );
      }
    }
  }

  root.add(batch.buildGroup());

  if (includeShip) {
    const ship = assets.spawnModel('starship_lander', { heroFinish: true });
    ship.position.set(0, 0.37, -8.5);
    root.add(ship);
  }
  const crateA = assets.spawnModel('cargo_crate', { scale: 0.64 });
  crateA.position.set(7.4, 0, 2);
  root.add(crateA);
  const crateB = assets.spawnModel('cargo_crate', { scale: 0.44 });
  crateB.position.set(5.95, 0, 2.25);
  root.add(crateB);

  return root;
}

export function buildFlightDeck(assets, landed = false) {
  const root = new THREE.Group();
  const batch = new SceneryBatch();
  const navy = '#34436c';
  const lilacMetal = '#9893ad';

  batch.box([0, -0.21, 0], [7.65, 0.42, 12.5], '#30344a', 0.14);
  for (let n = 0; n < 8; n += 1) {
    batch.box([0, -0.008, -5.37 + n * 1.53], [7.18, 0.025, 1.5], n % 2 ? '#414760' : '#454961');
  }
  batch.box([0, 0.012, 0], [2.48, 0.018, 11.9], '#535e7c', 0.007);
  batch.box([0, 1.59, -6.09], [7.65, 3.6, 0.44], lilacMetal, 0.13);
  batch.box([0, 2.04, -5.85], [5.9, 2.17, 0.2], GRAPHITE, 0.18);
  batch.box([0, 2.04, -5.75], [5.55, 1.88, 0.08], ICE, 0.035, true);
  batch.box([0, 3.19, -5.83], [1.96, 0.09, 0.07], AMBER, 0.025, true);

  for (const side of [-1, 1]) {
    const wall = side * 3.62;
    const bed = side * 2.43;
    for (const [z, h] of [[-4.37, 2.96], [-0.45, 2.36], [3.6, 1.73]]) {
      batch.box([wall, h * 0.5, z], [0.34, h, 4.08], lilacMetal, 0.08);
      batch.box([wall, h, z], [0.35, 0.13, 3.99], '#b4a8bd', 0.05);
      batch.box([wall - side * 0.186, h * 0.71, z], [0.04, 0.12, 2.03], z < 0 ? AMBER : LILAC, 0.015, true);
    }
    for (let z = -4.7; z < 6; z += 1.54) {
      batch.box([side * 1.37, 0.024, z], [0.083, 0.03, 0.91], ICE, 0.012, true);
      batch.glow([side * 1.37, 0.033, z], 0.32, 0.79, '#54cfff', 0.45);
    }
    batch.box([bed, 0.39, -0.16], [1.92, 0.76, 3.02], HULL, 0.15);
    batch.box([bed, 0.78, -0.09], [1.86, 0.29, 2.84], navy, 0.12);
    batch.box([bed, 0.99, -1.58], [1.94, 0.99, 0.23], HULL, 0.1);
    batch.box([bed, 1.0, -1.13], [1.23, 0.26, 0.56], '#d6c5d0', 0.1, false, [0.1, 0, 0]);
    batch.box([bed, 0.42, 1.365], [0.43, 0.056, 0.04], ICE, 0.014, true);

    batch.box([side * 2.95, 0.56, -3.77], [1.03, 1.07, 1.79], HULL, 0.09);
    batch.box([side * 1.29, 0.52, 5.55], [0.31, 1.05, 0.39], HULL, 0.07);
    batch.box([side * 1.29, 0.6, 5.76], [0.1, 0.53, 0.028], ICE, 0.01, true);
  }

  // Helm desk, holographic compass & lamp
  batch.box([0, 0.75, -4.62], [4.22, 0.26, 1.26], '#353751', 0.11);
  for (const x of [-1.8, 1.8]) batch.box([x, 0.34, -4.62], [0.22, 0.69, 0.9], '#353751');
  batch.box([0, 0.91, -4.61], [2.51, 0.13, 0.84], lilacMetal, 0.05);
  batch.box([0, 0.98, -4.61], [2.33, 0.025, 0.68], '#243859', 0.01);
  batch.addGeometry(new THREE.RingGeometry(0.18, 0.2, 24), [0, 0.999, -4.61], ICE, true, [-Math.PI * 0.5, 0, 0]);
  batch.glow([-1.7, 0.894, -4.65], 0.58, 0.51, '#ffba62', 0.82);
  batch.disc([-1.7, 1.02, -4.65], 0.14, 0.19, 0.31, '#8e7367');
  batch.addGeometry(new THREE.SphereGeometry(0.17, 12, 9), [-1.7, 1.23, -4.65], AMBER, true);

  // Pilot chair & airlock threshold
  batch.disc([0, 0.28, -3.62], 0.24, 0.43, 0.52, GRAPHITE);
  batch.box([0, 0.57, -3.62], [0.97, 0.27, 0.89], '#806594', 0.08);
  batch.box([0, 0.96, -3.25], [0.95, 0.76, 0.22], '#a485b2', 0.08);
  batch.box([0, 0.025, 5.58], [2.2, 0.035, 0.55], landed ? AMBER : '#baa69c', 0, landed);

  root.add(batch.buildGroup());

  // Forward viewport window art (Earth orbit vs Mars horizon)
  const orbitTex = assets.getTexture('cabin-orbit');
  if (orbitTex) {
    const geom = new THREE.PlaneGeometry(5.44, 1.77);
    if (landed) {
      const uv = geom.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, 0.52 + 0.48 * uv.getX(i), 0.52 + 0.48 * uv.getY(i));
      }
    }
    const winMesh = new THREE.Mesh(
      geom,
      new THREE.MeshBasicMaterial({ map: orbitTex, toneMapped: false, fog: false }),
    );
    winMesh.position.set(0, 2.04, -5.696);
    root.add(winMesh);
  }

  return root;
}

export function buildMarsOutpost(assets, { withShip = true, withGarden = true, withSurveyNodes = true } = {}) {
  const root = new THREE.Group();

  // Mars regolith ground plane
  const dustTex = assets.getTexture('mars_dust');
  let groundMat;
  if (dustTex) {
    const map = dustTex.clone();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(24, 24);
    map.anisotropy = 8;
    map.needsUpdate = true;
    groundMat = new THREE.MeshStandardMaterial({ map, roughness: 1, toneMapped: false });
  } else {
    groundMat = new THREE.MeshStandardMaterial({ color: '#d0694c', roughness: 1, toneMapped: false });
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(210, 210), groundMat);
  ground.rotation.x = -Math.PI * 0.5;
  ground.position.y = 0.012;
  ground.receiveShadow = true;
  root.add(ground);

  // Horizon & canyon ridges
  const rockTex = dustTex ? dustTex.clone() : null;
  if (rockTex) {
    rockTex.wrapS = THREE.RepeatWrapping;
    rockTex.wrapT = THREE.RepeatWrapping;
    rockTex.repeat.set(1.8, 1.8);
    rockTex.needsUpdate = true;
  }
  const nearRidges = [
    [-18, -8, 3.4, 1.7, 2.6],
    [18, -6, 4.6, 2.2, 2.0],
    withGarden ? [-36, 12, 2.7, 1.3, 2.2] : [-19, 7, 2.7, 1.3, 2.2],
    [18, 11, 3.5, 1.45, 3.3],
    [-8, -20, 3.6, 1.4, 1.8],
    [11, -20, 2.7, 1.3, 3.4],
  ];
  const farRidges = [-43, -28, -13, 2, 17, 33, 49].flatMap((x, i) => [
    [x, -35 - ((i * 13) % 14), 12 + (i % 3) * 3, 3.5 + ((i * 7) % 5), 9],
    [-x, 35 + ((i * 19) % 17), 12 + (i % 2) * 3, 4 + ((i * 9) % 6), 10],
  ]);
  const ridgeGeom = new THREE.DodecahedronGeometry(1, 0);
  const nearMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    color: '#cfa091',
    roughness: 1,
    flatShading: true,
    toneMapped: false,
  });
  const farMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    color: '#be8c83',
    roughness: 1,
    flatShading: true,
    toneMapped: false,
  });

  [...nearRidges, ...farRidges].forEach(([rx, rz, rw, rh, rd], idx) => {
    const m = new THREE.Mesh(ridgeGeom, idx < nearRidges.length ? nearMat : farMat);
    m.position.set(rx, rh * 0.13, rz);
    m.rotation.set(0.07, idx * 1.34, -0.12);
    m.scale.set(rw, rh, rd);
    root.add(m);
  });

  // Colony roads & intersection
  const roadTex = assets.getTexture('road_surface');
  if (roadTex) {
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.anisotropy = 8;
  }
  const hub = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshBasicMaterial({ color: '#423944', toneMapped: false }),
  );
  hub.rotation.x = -Math.PI * 0.5;
  hub.position.y = 0.034;
  root.add(hub);

  const roadRuns = [
    { x: 0, z: -5.05, len: 7.7, rot: 0 },
    { x: 0, z: 8.1, len: 13.8, rot: Math.PI },
    { x: -5.6, z: 0, len: 8.8, rot: Math.PI * 0.5 },
    { x: 5.6, z: 0, len: 8.8, rot: -Math.PI * 0.5 },
  ];
  const curbMat = new THREE.MeshStandardMaterial({ color: '#b4a2a6', roughness: 0.9 });
  for (const run of roadRuns) {
    const g = new THREE.Group();
    g.position.set(run.x, 0.034, run.z);
    g.rotation.y = run.rot;
    const planeGeom = new THREE.PlaneGeometry(2.4, run.len);
    const uv = planeGeom.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setY(i, i < 2 ? run.len / 3.9 : 0);
    }
    const strip = new THREE.Mesh(
      planeGeom,
      roadTex
        ? new THREE.MeshBasicMaterial({ map: roadTex, toneMapped: false })
        : new THREE.MeshBasicMaterial({ color: '#4c404b', toneMapped: false }),
    );
    strip.rotation.x = -Math.PI * 0.5;
    g.add(strip);
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, run.len), curbMat);
      curb.position.set(side * 1.24, 0.026, 0);
      g.add(curb);
    }
    root.add(g);
  }

  // Landing Pad + 6 perimeter beacons (rotated inside base group -> sits at z = -13 local, +13 world)
  const padGroup = new THREE.Group();
  padGroup.position.set(0, 0, -13);
  padGroup.add(assets.spawnModel('landing_pad'));
  const pylonBaseMat = new THREE.MeshStandardMaterial({ color: '#987b89', roughness: 0.85 });
  const pylonBulbMat = new THREE.MeshBasicMaterial({ color: '#ffd7a4', toneMapped: false });
  for (let i = 0; i < 6; i += 1) {
    const a = ((i + 0.5) * Math.PI) / 3;
    const pylon = new THREE.Group();
    pylon.position.set(Math.sin(a) * 3.92, 0.24, Math.cos(a) * 3.92);
    pylon.rotation.y = a;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.48), pylonBaseMat);
    base.position.y = 0.11;
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.135, 0.22, 10), pylonBulbMat);
    bulb.position.y = 0.375;
    pylon.add(base, bulb);
    padGroup.add(pylon);
  }
  root.add(padGroup);

  if (withShip) {
    const lander = assets.spawnModel('starship_lander', { heroFinish: true });
    lander.position.set(0, 0.13, -13);
    root.add(lander);
  }

  // Painted outpost landmarks (rotated PI in world)
  root.add(createPaintedSprite(assets, 'command_center', [-8.6, 0, -6], 6.8));
  root.add(createPaintedSprite(assets, 'greenhouse', [8.6, 0, -7], 7.0));
  root.add(createPaintedSprite(assets, 'habitat_small', [-9, 0, 6.1], 5.7));
  root.add(createPaintedSprite(assets, 'solar_array', [10.3, 0, 5.5], 4.7));
  root.add(createPaintedSprite(assets, 'optimus_bot', [-0.1, 0.04, 0.16], 1.32));
  root.add(createPaintedSprite(assets, 'data_terminal', [6, 0.012, 0.1], 1.8));
  root.add(createPaintedSprite(assets, 'comms_tower', [7.3, 0, -0.45], 3.0));
  root.add(createPaintedSprite(assets, 'mars_flag', [-3.2, 0, 1.7], 2.5));

  // Extra 3D Colony Exploration Structures (placed in world coordinates inside a counter-rotated container)
  if (withSurveyNodes) {
    const worldProps = new THREE.Group();
    worldProps.rotation.y = Math.PI; // Cancel outer PI rotation so coordinates match world X/Z

    const iceExt = assets.spawnModel('ice_extractor', { scale: 0.78 });
    iceExt.position.set(-7.6, 0, -2.8);
    worldProps.add(iceExt);

    const obsDome = assets.spawnModel('observation_dome', { scale: 0.72 });
    obsDome.position.set(-9.5, 0, -10.2);
    worldProps.add(obsDome);

    const dish = assets.spawnModel('starlink_dish', { scale: 0.85 });
    dish.position.set(6.9, 0, 2.4);
    worldProps.add(dish);

    const rockCluster = assets.spawnModel('sample_rock', { scale: 1.25 });
    rockCluster.position.set(-6.2, 0, 9.2);
    worldProps.add(rockCluster);

    const drone = assets.spawnModel('survey_drone', { scale: 0.65 });
    drone.position.set(5.4, 1.6, -4.6);
    drone.name = 'colony-survey-drone';
    worldProps.add(drone);

    // Survey beacon rings on the 5 scannable Mars sites
    for (const site of MARS_SURVEY_SITES) {
      const marker = new THREE.Group();
      marker.name = `survey-marker-${site.id}`;
      marker.position.set(site.x, 0.055, site.z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.76, 28),
        new THREE.MeshBasicMaterial({ color: '#64f4ff', side: THREE.DoubleSide, toneMapped: false }),
      );
      ring.rotation.x = -Math.PI * 0.5;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16),
        new THREE.MeshBasicMaterial({ color: '#7cf9ff', toneMapped: false }),
      );
      crystal.position.y = 0.55;
      marker.add(ring, crystal);
      worldProps.add(marker);
    }

    // Parked Mars Rover at the Rover Dock (can be toggled into drive mode with V!)
    const parkedRover = assets.spawnModel('mars_rover', { scale: 0.78 });
    parkedRover.position.set(ROVER_DOCK.x, 0.05, ROVER_DOCK.z);
    parkedRover.rotation.y = 0.55;
    parkedRover.name = 'parked-mars-rover';
    worldProps.add(parkedRover);

    root.add(worldProps);
  }

  return root;
}

export function buildStarshipWithPlume(assets) {
  const group = new THREE.Group();
  const ship = assets.spawnModel('starship_lander', { heroFinish: true });
  group.add(ship);

  const exhaust = new THREE.Group();
  exhaust.position.y = -0.1;
  const light = new THREE.PointLight('#ff9b43', 38, 18);
  const outerCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 5.2, 10),
    new THREE.MeshBasicMaterial({ color: '#ff8b35', transparent: true, opacity: 0.88, depthWrite: false }),
  );
  outerCone.position.y = -2.3;
  outerCone.rotation.x = Math.PI;
  const innerCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 4.6, 10),
    new THREE.MeshBasicMaterial({ color: '#fff4c1', transparent: true, opacity: 0.96, depthWrite: false }),
  );
  innerCone.position.y = -2.5;
  innerCone.rotation.x = Math.PI;
  exhaust.add(light, outerCone, innerCone);
  exhaust.visible = false;
  group.add(exhaust);

  return { group, exhaust, light, outerCone, innerCone };
}

export function buildVaporCloud(isMars = false) {
  const offsets = [
    [-5.2, 0.2, -1.4], [4.7, 0.4, 0.7], [-3.2, 0.1, 4.1], [2.1, 0.3, -4.8],
    [-6.8, 0.5, 3.8], [6.5, 0.2, -3.2], [-1.2, 0.4, 6.6], [0.6, 0.1, -7.2],
  ];
  const group = new THREE.Group();
  const geom = new THREE.DodecahedronGeometry(1, 0);
  const puffs = offsets.map((base, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: isMars ? '#d8875c' : '#d9e0df',
      transparent: true,
      opacity: 0,
      roughness: 1,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(base[0], base[1], base[2]);
    group.add(mesh);
    return { mesh, mat, base, idx };
  });
  return { group, puffs, isMars };
}
