// Three.js 3D scene director for Mars Rush 3D.
// Manages Earth Starbase, Spacecraft Cabin, Launch & Landing cinematics, Mars Colony,
// animated Astronaut + Mars Rover drive mode, 3D surface scan radar ring, and plot raycasting.

import * as THREE from '../vendor/three.min.js';
import { MARS_SURVEY_SITES, ROVER_DOCK, WALK_ZONES } from './config.js';
import { VisitorGarden3D } from './garden.js';
import {
  MARS_HAZE_HEX,
  buildEarthStarbase,
  buildFlightDeck,
  buildMarsOutpost,
  buildStarshipWithPlume,
  buildVaporCloud,
} from './scenery.js';

const ASTRONAUT_JOINTS = [
  { pivot: [-0.28, 0.88, 0], parts: [0, 1], swing: 0.42 },
  { pivot: [0.28, 0.88, 0], parts: [2, 3], swing: -0.42 },
  { pivot: [-0.59, 1.66, 0], parts: [6], swing: -0.3 },
  { pivot: [0.59, 1.66, 0], parts: [7], swing: 0.3 },
];

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export class MarsWorld3D {
  constructor(canvas, assets, flagStore) {
    this.canvas = canvas;
    this.assets = assets;
    this.flagStore = flagStore;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 420);
    this.scene = new THREE.Scene();

    this.mode = null;
    this.avatar = { x: 0, z: 7, heading: 0, moving: false };
    this.inRover = false;
    this.roverPos = { x: ROVER_DOCK.x, z: ROVER_DOCK.z, heading: 0.55 };
    this.scanWave = 0;
    this.waypoint = null;
    this.scannedSites = new Set();

    this.actorGroup = null;
    this.astronautRig = null;
    this.roverRig = null;
    this.shadowDisc = null;
    this.scanRingMesh = null;
    this.waypointBeacon = null;
    this.garden3D = null;
    this.marsRoot = null;
    this.cinematicRefs = null;
    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this.cameraTarget = new THREE.Vector3();

    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(w, h) {
    const width = Math.max(1, Math.round(w));
    const height = Math.max(1, Math.round(h));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  #clearScene() {
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.scene.fog = null;
    this.actorGroup = null;
    this.astronautRig = null;
    this.roverRig = null;
    this.shadowDisc = null;
    this.scanRingMesh = null;
    this.waypointBeacon = null;
    this.cinematicRefs = null;
    this.marsRoot = null;
  }

  #buildAstronautRig() {
    const model = this.assets.spawnModel('astronaut', { heroFinish: true });
    const joints = ASTRONAUT_JOINTS.map(({ pivot, parts, swing }) => {
      const j = new THREE.Group();
      j.position.set(pivot[0], pivot[1], pivot[2]);
      model.add(j);
      for (const idx of parts) {
        const mesh = model.getObjectByName(`astronaut_part_${String(idx).padStart(3, '0')}`);
        if (mesh) j.attach(mesh);
      }
      return { group: j, swing };
    });
    model.scale.setScalar(0.64);
    return { model, joints };
  }

  enterStage(stage, spawnOverride = null) {
    this.#clearScene();
    this.mode = stage;
    this.inRover = false;

    if (stage === 'launch' || stage === 'landing') {
      this.#setupCinematicStage(stage);
      return;
    }

    const isEarth = stage === 'earth';
    const isCabin = stage === 'cabin' || stage === 'airlock';
    const isMars = stage === 'mars';
    const zone = WALK_ZONES[stage] || WALK_ZONES.mars;

    const spawn = spawnOverride ?? zone.spawn;
    this.avatar.x = spawn.x;
    this.avatar.z = spawn.z;
    this.avatar.heading = isMars ? Math.PI : 0;
    this.avatar.moving = false;

    // Atmosphere & lighting
    if (isEarth) {
      this.scene.background = new THREE.Color('#9aa9cd');
      this.scene.fog = new THREE.Fog('#b4a6b8', 30, 95);
      this.scene.add(new THREE.HemisphereLight('#fff1dc', '#8b7992', 1.38));
      const sun = new THREE.DirectionalLight('#ffdfbc', 2.15);
      sun.position.set(12, 16, -10);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -16;
      sun.shadow.camera.right = 16;
      sun.shadow.camera.top = 16;
      sun.shadow.camera.bottom = -16;
      this.scene.add(sun);
      const fill = new THREE.DirectionalLight('#c1d8ff', 0.85);
      fill.position.set(-9, 6, 12);
      this.scene.add(fill);
      this.scene.add(buildEarthStarbase(this.assets, { includeShip: true }));
    } else if (isCabin) {
      this.scene.background = new THREE.Color('#1a213a');
      this.scene.add(new THREE.HemisphereLight('#e1e7ff', '#77669b', 1.42));
      const key = new THREE.DirectionalLight('#e5d7ff', 2.0);
      key.position.set(-6, 12, 4);
      this.scene.add(key);
      const cabinGroup = buildFlightDeck(this.assets, stage === 'airlock');
      cabinGroup.scale.set(1.22, 1, 1);
      this.scene.add(cabinGroup);
    } else {
      this.scene.background = new THREE.Color(MARS_HAZE_HEX);
      this.scene.fog = new THREE.Fog(MARS_HAZE_HEX, 34, 105);
      this.scene.add(new THREE.AmbientLight('#ffffff', 1.54));
      const sun = new THREE.DirectionalLight('#fff5eb', 1.48);
      sun.position.set(-9, 18, 10);
      this.scene.add(sun);

      const marsWrap = new THREE.Group();
      marsWrap.rotation.y = Math.PI;
      marsWrap.add(buildMarsOutpost(this.assets, { withShip: true, withGarden: true, withSurveyNodes: true }));
      this.marsRoot = marsWrap;
      this.scene.add(marsWrap);

      this.garden3D = new VisitorGarden3D(this.assets, this.flagStore);
      this.scene.add(this.garden3D.root);
      this.refreshSurveyMarkers();
    }

    // Objective target ring
    const cabinW = isCabin ? 1.22 : 1;
    const markerY = isMars ? 0.048 : 0.032;
    if (zone.target) {
      const targetGroup = new THREE.Group();
      targetGroup.position.set(zone.target.x * cabinW, markerY, zone.target.z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.78, 0.92, 32),
        new THREE.MeshBasicMaterial({
          color: isEarth ? '#ffe5a5' : isCabin ? '#b9f4ff' : '#c5ffdf',
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      );
      ring.rotation.x = -Math.PI * 0.5;
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12),
        new THREE.MeshBasicMaterial({ color: '#f4ffcb', toneMapped: false }),
      );
      gem.position.y = 0.22;
      targetGroup.add(ring, gem);
      targetGroup.name = 'objective-marker';
      this.scene.add(targetGroup);
    }

    // Player shadow & scanner pulse ring
    const shadowGroup = new THREE.Group();
    const shadowCircle = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 24),
      new THREE.MeshBasicMaterial({ color: '#18151a', transparent: true, opacity: 0.44, depthWrite: false }),
    );
    shadowCircle.rotation.x = -Math.PI * 0.5;
    shadowGroup.add(shadowCircle);
    if (isMars) {
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.57, 32),
        new THREE.MeshBasicMaterial({ color: '#a6f5cf', side: THREE.DoubleSide, toneMapped: false }),
      );
      halo.rotation.x = -Math.PI * 0.5;
      halo.position.y = 0.015;
      shadowGroup.add(halo);
    }
    shadowGroup.position.set(this.avatar.x * cabinW, markerY - 0.002, this.avatar.z);
    this.shadowDisc = shadowGroup;
    this.scene.add(shadowGroup);

    // Expanding surface scan ring
    const scanRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: '#6ff6ff',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    scanRing.rotation.x = -Math.PI * 0.5;
    scanRing.position.y = 0.09;
    scanRing.visible = false;
    this.scanRingMesh = scanRing;
    this.scene.add(scanRing);

    // Optional map waypoint beam
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.45, 7.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#a855f7',
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    beam.visible = false;
    this.waypointBeacon = beam;
    this.scene.add(beam);

    // Astronaut + toggleable Mars Rover player rig
    this.actorGroup = new THREE.Group();
    this.astronautRig = this.#buildAstronautRig();
    this.actorGroup.add(this.astronautRig.model);

    if (isMars) {
      const rover = this.assets.spawnModel('mars_rover', { scale: 0.8 });
      rover.visible = false;
      this.roverRig = rover;
      this.actorGroup.add(rover);
    }

    this.actorGroup.position.set(this.avatar.x * cabinW, 0.04, this.avatar.z);
    this.actorGroup.rotation.y = this.avatar.heading;
    this.scene.add(this.actorGroup);

    // Snap camera immediately
    const pose = this.#computeCameraPose(stage);
    this.camera.position.set(pose.x, pose.y, pose.z);
    this.camera.lookAt(pose.lookX, pose.eye, pose.lookZ);
  }

  #setupCinematicStage(stage) {
    const isLaunch = stage === 'launch';
    this.scene.background = new THREE.Color(isLaunch ? '#94a2ca' : MARS_HAZE_HEX);
    this.scene.fog = new THREE.Fog(isLaunch ? '#c4abb2' : MARS_HAZE_HEX, 38, 128);

    if (isLaunch) {
      this.scene.add(new THREE.HemisphereLight('#fff1dc', '#8b7992', 1.52));
      const sun = new THREE.DirectionalLight('#ffdfbc', 2.15);
      sun.position.set(12, 16, -10);
      this.scene.add(sun);
      const rim = new THREE.DirectionalLight('#b6d5ff', 0.88);
      rim.position.set(15, 10, -12);
      this.scene.add(rim);

      const pad = buildEarthStarbase(this.assets, { includeShip: false, launchBackdrop: true });
      pad.position.set(0, 0, 8.5);
      this.scene.add(pad);
    } else {
      this.scene.add(new THREE.AmbientLight('#ffffff', 1.54));
      const sun = new THREE.DirectionalLight('#fff5eb', 1.48);
      sun.position.set(-9, 18, 10);
      this.scene.add(sun);

      const outpost = buildMarsOutpost(this.assets, { withShip: false, withGarden: false, withSurveyNodes: false });
      outpost.position.set(0, 0, 13);
      this.scene.add(outpost);
    }

    const shipRig = buildStarshipWithPlume(this.assets);
    this.scene.add(shipRig.group);

    const vapor = buildVaporCloud(!isLaunch);
    this.scene.add(vapor.group);

    this.cinematicRefs = {
      isLaunch,
      shipRig,
      vapor,
      skyBackdrop: this.scene.getObjectByName('earth-sky-backdrop'),
    };
    this.updateCinematic(0);
  }

  updateCinematic(progress) {
    if (!this.cinematicRefs) return;
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const { isLaunch, shipRig, vapor, skyBackdrop } = this.cinematicRefs;

    if (isLaunch) {
      const skyColor = new THREE.Color('#94a2ca').lerp(new THREE.Color('#1b2d58'), smoothstep(0.58, 1, p));
      this.scene.background = skyColor;
      if (skyBackdrop && skyBackdrop.material) {
        skyBackdrop.material.opacity = 1 - smoothstep(0.39, 0.58, p);
      }
      const rise = smoothstep(0.24, 0.96, p) * 66;
      const ignition = smoothstep(0.21, 0.29, p) * (1 - smoothstep(0.92, 1, p));
      shipRig.group.position.set(0, 0.37 + rise, 0);
      this.#setExhaustStrength(shipRig, ignition);

      const follow = smoothstep(0.28, 0.88, p);
      let cx = THREE.MathUtils.lerp(22, 14, follow);
      let cy = THREE.MathUtils.lerp(11, 38, follow);
      const cz = THREE.MathUtils.lerp(28, 24, follow);
      if (p > 0.12 && p < 0.82) {
        cx += Math.sin(p * 117) * 0.08;
        cy += Math.cos(p * 93) * 0.06;
      }
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, rise + 4.8, 0);

      const cloudStrength = smoothstep(0.21, 0.32, p) * (1 - smoothstep(0.62, 0.96, p));
      this.#updateVapor(vapor, cloudStrength, false);
    } else {
      const descent = THREE.MathUtils.lerp(49, 0.13, smoothstep(0.02, 0.94, p));
      const engine = (1 - smoothstep(0.94, 0.985, p)) * smoothstep(0.06, 0.18, p);
      shipRig.group.position.set(0, descent, 0);
      this.#setExhaustStrength(shipRig, engine);

      const settle = smoothstep(0.12, 0.9, p);
      let cx = THREE.MathUtils.lerp(25, 19, settle);
      const cy = THREE.MathUtils.lerp(24, 8.5, settle);
      const cz = THREE.MathUtils.lerp(31, 24, settle);
      if (p > 0.58 && p < 0.93) {
        cx += Math.sin(p * 139) * Math.max(0, (1 - Math.abs(p - 0.76) / 0.18) * 0.08);
      }
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, THREE.MathUtils.lerp(descent, 5, settle), 0);

      const dustStrength = smoothstep(0.56, 0.86, p) * (1 - smoothstep(0.9, 1, p) * 0.55);
      this.#updateVapor(vapor, dustStrength, true);
    }
  }

  #setExhaustStrength(rig, strength) {
    rig.exhaust.visible = strength > 0.01;
    if (!rig.exhaust.visible) return;
    rig.light.intensity = 40 * strength;
    rig.outerCone.scale.set(1, 0.7 + strength * 0.65, 1);
    rig.outerCone.material.opacity = 0.88 * strength;
    rig.innerCone.scale.set(1, 0.75 + strength * 0.8, 1);
    rig.innerCone.material.opacity = 0.96 * strength;
  }

  #updateVapor(vapor, intensity, isMars) {
    for (const puff of vapor.puffs) {
      const spread = 1 + intensity * (isMars ? 1.15 : 1.65);
      puff.mesh.position.set(
        puff.base[0] * spread,
        puff.base[1] + intensity * (puff.idx % 3),
        puff.base[2] * spread,
      );
      const sc = (0.55 + (puff.idx % 4) * 0.18) * (0.5 + intensity * 1.8);
      puff.mesh.scale.setScalar(sc);
      puff.mat.opacity = intensity * (isMars ? 0.48 : 0.65);
    }
  }

  toggleRoverMode() {
    if (this.mode !== 'mars' || !this.roverRig || !this.astronautRig) return false;
    this.inRover = !this.inRover;
    this.astronautRig.model.visible = !this.inRover;
    this.roverRig.visible = this.inRover;
    const parked = this.marsRoot?.getObjectByName('parked-mars-rover');
    if (parked) {
      parked.visible = !this.inRover;
      if (!this.inRover) {
        parked.position.set(this.avatar.x + 1.1, 0.05, this.avatar.z + 0.6);
        parked.rotation.y = this.avatar.heading;
      }
    }
    return this.inRover;
  }

  triggerSurfaceScan() {
    if (this.mode !== 'mars') return null;
    this.scanWave = 1.0;
    for (const site of MARS_SURVEY_SITES) {
      if (this.scannedSites.has(site.id)) continue;
      if (Math.hypot(site.x - this.avatar.x, site.z - this.avatar.z) <= 5.2) {
        this.scannedSites.add(site.id);
        this.refreshSurveyMarkers();
        return site;
      }
    }
    return null;
  }

  nearestUnscannedSite() {
    if (this.mode !== 'mars') return null;
    let best = null;
    let bestDist = 4.2;
    for (const site of MARS_SURVEY_SITES) {
      if (this.scannedSites.has(site.id)) continue;
      const d = Math.hypot(site.x - this.avatar.x, site.z - this.avatar.z);
      if (d <= bestDist) {
        bestDist = d;
        best = site;
      }
    }
    return best;
  }

  refreshSurveyMarkers() {
    if (!this.marsRoot) return;
    for (const site of MARS_SURVEY_SITES) {
      const marker = this.marsRoot.getObjectByName(`survey-marker-${site.id}`);
      if (!marker) continue;
      const done = this.scannedSites.has(site.id);
      marker.children.forEach((child) => {
        if (child.material?.color) {
          child.material.color.set(done ? '#4ade80' : '#64f4ff');
        }
      });
    }
  }

  setWaypoint(point) {
    this.waypoint = point;
    if (this.waypointBeacon) {
      this.waypointBeacon.visible = Boolean(point);
      if (point) {
        this.waypointBeacon.position.set(point.x, 3.75, point.z);
      }
    }
  }

  rebuildGarden() {
    if (this.garden3D) this.garden3D.rebuildPlots();
  }

  pickPlotAtClient(clientX, clientY) {
    if (this.mode !== 'mars' || !this.garden3D?.hitboxes) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.garden3D.hitboxes, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      return this.flagStore.plots[hits[0].instanceId]?.code ?? null;
    }
    return null;
  }

  moveAvatar(inputX, inputZ, dt) {
    if (this.mode === 'launch' || this.mode === 'landing' || !this.mode) return false;
    const zone = WALK_ZONES[this.mode];
    if (!zone) return false;
    const mag = Math.hypot(inputX, inputZ);
    if (mag < 0.08) {
      this.avatar.moving = false;
      return false;
    }
    const baseSpeed = this.inRover ? 9.8 : 5.8;
    const step = (baseSpeed * Math.min(dt, 0.05)) / Math.max(1, mag);
    const fits = (tx, tz) =>
      !zone.obstacles.some(([l, r, b, f]) => tx > l && tx < r && tz > b && tz < f);

    const prevX = this.avatar.x;
    const prevZ = this.avatar.z;
    const nx = THREE.MathUtils.clamp(prevX + inputX * step, zone.bounds[0], zone.bounds[1]);
    if (fits(nx, prevZ)) this.avatar.x = nx;
    const nz = THREE.MathUtils.clamp(prevZ + inputZ * step, zone.bounds[2], zone.bounds[3]);
    if (fits(this.avatar.x, nz)) this.avatar.z = nz;

    this.avatar.heading = Math.atan2(inputX, inputZ);
    this.avatar.moving = this.avatar.x !== prevX || this.avatar.z !== prevZ;
    return this.avatar.moving;
  }

  canInteractObjective() {
    const zone = WALK_ZONES[this.mode];
    if (!zone?.target) return false;
    return Math.hypot(zone.target.x - this.avatar.x, zone.target.z - this.avatar.z) <= 1.55;
  }

  #computeCameraPose(stage) {
    const isEarth = stage === 'earth';
    const isCabin = stage === 'cabin' || stage === 'airlock';
    const isMars = stage === 'mars';
    const cabinW = isCabin ? 1.22 : 1;
    const originZ = isEarth ? WALK_ZONES.earth.spawn.z : isCabin ? WALK_ZONES.cabin.spawn.z : 0;
    const trackX = isMars ? 1 : 0.26;
    const trackZ = isMars ? 1 : isEarth ? 0.39 : 0.17;
    const x = this.avatar.x * cabinW * trackX;
    const z = (this.avatar.z - originZ) * trackZ;

    const height = isCabin ? 8.6 : isEarth ? 8.3 : 12.2;
    const offset = isCabin ? 11.0 : isEarth ? 20.4 : 13.4;
    const lead = isCabin ? 0.24 : isEarth ? 3.4 : 3.1;
    const eye = isEarth ? 3.45 : isCabin ? 0.88 : 0.85;
    const side = isEarth ? 0.36 : isCabin ? 0.58 : 4.6;

    const reveal = isMars ? smoothstep(8, 16, this.avatar.x) : 0;
    const lookX = x + reveal * 2.5;
    return {
      lookX,
      lookZ: z - lead - reveal * 2.5,
      x: lookX + side - reveal * 1.7,
      y: height + reveal * 4.2,
      z: z + offset - reveal * 0.8,
      eye,
    };
  }

  updateAndRender(dt, nowMs, reducedMotion = false) {
    if (!this.mode) return;

    if (this.mode !== 'launch' && this.mode !== 'landing' && this.actorGroup) {
      const isCabin = this.mode === 'cabin' || this.mode === 'airlock';
      const cabinW = isCabin ? 1.22 : 1;
      const stride = this.avatar.moving && !reducedMotion && !this.inRover ? Math.sin(nowMs * 0.012) : 0;
      const bob = this.avatar.moving && !reducedMotion ? Math.abs(stride) * (this.inRover ? 0.03 : 0.085) : 0;

      this.actorGroup.position.set(this.avatar.x * cabinW, 0.04 + bob, this.avatar.z);
      this.actorGroup.rotation.y = this.avatar.heading;

      if (this.astronautRig && !this.inRover) {
        for (const j of this.astronautRig.joints) {
          j.group.rotation.x = j.swing * stride;
        }
      }
      if (this.shadowDisc) {
        this.shadowDisc.position.x = this.avatar.x * cabinW;
        this.shadowDisc.position.z = this.avatar.z;
      }

      // Hover colony survey drone
      const drone = this.marsRoot?.getObjectByName('colony-survey-drone');
      if (drone) {
        drone.position.y = 1.65 + Math.sin(nowMs * 0.003) * 0.22;
        drone.rotation.y = nowMs * 0.0012;
      }

      // Rotate objective gem
      const marker = this.scene.getObjectByName('objective-marker');
      if (marker && marker.children[1]) {
        marker.children[1].rotation.y = nowMs * 0.0025;
        marker.children[1].position.y = 0.24 + Math.sin(nowMs * 0.005) * 0.06;
      }

      // Expanding surface radar scan ring
      if (this.scanRingMesh) {
        if (this.scanWave > 0) {
          this.scanWave = Math.max(0, this.scanWave - dt * 1.25);
          this.scanRingMesh.visible = true;
          const r = 1 + (1 - this.scanWave) * 7.2;
          this.scanRingMesh.scale.set(r, r, 1);
          this.scanRingMesh.position.set(this.avatar.x * cabinW, 0.09, this.avatar.z);
          this.scanRingMesh.material.opacity = this.scanWave * 0.85;
        } else {
          this.scanRingMesh.visible = false;
        }
      }

      // Smooth follow camera
      const pose = this.#computeCameraPose(this.mode);
      const alpha = reducedMotion ? 1 : 1 - Math.exp(-9.5 * Math.min(dt, 0.1));
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, pose.x, alpha);
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, pose.y, alpha);
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, pose.z, alpha);
      this.camera.lookAt(
        this.camera.position.x + pose.lookX - pose.x,
        pose.eye,
        this.camera.position.z + pose.lookZ - pose.z,
      );
    }

    this.renderer.render(this.scene, this.camera);
  }
}
