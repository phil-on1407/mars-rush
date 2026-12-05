// Deterministic 120 Hz interplanetary transfer flight simulation (Earth -> Mars).
// Includes thruster fuel & afterburner boost, orbital anomaly scanning, collision recovery,
// and persistent personal-best mission telemetry.

import {
  CLEAN_CRUISE_SECONDS,
  MISSION_DISTANCE_KM,
  MISSION_DURATION_DAYS,
  ORBITAL_ANOMALIES,
  STORAGE_KEYS,
} from './config.js';

const SECONDS_PER_DAY = 86_400;
const REFERENCE_FLIGHT_SECONDS = MISSION_DURATION_DAYS * SECONDS_PER_DAY;
const SIM_SECONDS_PER_REAL_SECOND = REFERENCE_FLIGHT_SECONDS / CLEAN_CRUISE_SECONDS;
export const NOMINAL_SPEED_KM_S = MISSION_DISTANCE_KM / REFERENCE_FLIGHT_SECONDS;

export const SHIP_HITBOX_X = 0.045;
export const SHIP_HITBOX_Y = 0.032;
export const OBSTACLE_SCALE = 1.48;

const FIXED_DT = 1 / 120;
const MAX_FRAME_DT = 0.1;
const POOL_SIZE = 32;
const SHIP_BOUNDS = { minX: 0.15, maxX: 0.36, minY: 0.08, maxY: 0.92 };
const IMPACT_SPEED_FACTOR = 0.45;
const IMPACT_HOLD_SEC = 2.4;
const IMPACT_RECOVER_SEC = 3.4;
const IMPACT_INVULN_SEC = 1.2;
const OBSTACLE_BASE_MULT = 1.46;
const FINAL_STRETCH_SEC = 15;
const FINAL_STRETCH_MULT = 1.4;
const WAVE_RATE_MULT = OBSTACLE_BASE_MULT * 1.55;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function nextRand(state) {
  let x = state.rng;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rng = x >>> 0;
  return state.rng / 0x1_0000_0000;
}

export function isFireballObstacle(ob) {
  return ob.kind === 'rock' && ob.spin > 1.25;
}

export function obstacleRadiusPx(radius, viewport) {
  return radius * Math.min(viewport.width, viewport.height) * OBSTACLE_SCALE;
}

export function flightProgress(run) {
  return run.totalDistanceKm > 0 ? clamp(run.traveledDistanceKm / run.totalDistanceKm, 0, 1) : 0;
}

export function flightRegion(run) {
  const p = flightProgress(run);
  if (p < 0.16) return 'earth';
  if (p < 0.84) return 'space';
  return 'mars';
}

export function formatMissionTime(ms) {
  const safe = Math.max(0, Number.isFinite(ms) ? Math.floor(ms) : 0);
  const mins = Math.floor(safe / 60_000);
  const secs = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function createFlightRun(seed) {
  const normalizedSeed = (Number.isFinite(seed) ? seed >>> 0 : 0) || 0x6d2b79f5;
  const obstacles = Array.from({ length: POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 0.03,
    kind: 'rock',
    spin: 0,
  }));

  const beacons = ORBITAL_ANOMALIES.map((meta, idx) => ({
    ...meta,
    triggerProgress: 0.12 + idx * 0.23,
    spawned: false,
    active: false,
    scanned: false,
    x: 1.08,
    y: 0.24 + ((idx * 37 + (normalizedSeed % 17)) % 52) / 100,
    radius: 0.044,
  }));

  const run = {
    seed: normalizedSeed,
    ship: { x: 0.24, y: 0.5, vx: 0, vy: 0, boosting: false },
    obstacles,
    beacons,
    fuel: 100,
    science: 0,
    scannedBeacons: 0,
    scanPulse: 0,
    scanCooldown: 0,
    traveledDistanceKm: 0,
    remainingDistanceKm: MISSION_DISTANCE_KM,
    totalDistanceKm: MISSION_DISTANCE_KM,
    effectiveSpeedKmS: NOMINAL_SPEED_KM_S,
    simulatedMissionDays: 0,
    elapsedRealTimeMs: 0,
    collisionCount: 0,
    cruiseElapsedSeconds: 0,
    impactAgeSeconds: Infinity,
    arrived: false,
    paused: false,
    _sim: {
      acc: 0,
      rng: normalizedSeed,
      waveTimer: 0,
      firstSpawned: false,
      gapCenter: 0.5,
    },
  };

  spawnObstacleWave(run);
  return run;
}

function activateObstacle(run, y, kind, radius, xOffset = 0) {
  const ob = run.obstacles.find((c) => !c.active);
  if (!ob) return;
  ob.active = true;
  ob.x = 1.06 + xOffset;
  ob.y = clamp(y, radius + 0.02, 1 - radius - 0.02);
  ob.radius = radius;
  ob.kind = kind;
  ob.spin = (nextRand(run._sim) * 2 - 1) * 2.4;
}

function spawnObstacleWave(run) {
  const sim = run._sim;
  if (!sim.firstSpawned) {
    activateObstacle(run, 0.5, 'satellite', 0.042);
    sim.firstSpawned = true;
    sim.waveTimer = 2.0 / WAVE_RATE_MULT;
    return;
  }

  const sector = flightRegion(run);
  if (sector === 'mars') {
    activateObstacle(run, 0.16 + nextRand(sim) * 0.68, 'rock', 0.028 + nextRand(sim) * 0.022);
    sim.waveTimer = (2.6 + nextRand(sim) * 1.3) / (WAVE_RATE_MULT * 1.4);
    return;
  }

  sim.gapCenter = clamp(sim.gapCenter + (nextRand(sim) - 0.5) * 0.46, 0.18, 0.82);
  const jitter = nextRand(sim) * 0.08 - 0.04;
  const lanes = [0.16, 0.36, 0.56, 0.76, 0.88]
    .map((v) => clamp(v + jitter, 0.1, 0.9))
    .filter((v) => Math.abs(v - sim.gapCenter) >= 0.17);

  const maxPerWave = sector === 'earth' ? 2 : 3;
  const count = Math.min(lanes.length, 1 + Math.floor(nextRand(sim) * maxPerWave));

  for (let i = 0; i < count; i += 1) {
    const pick = Math.floor(nextRand(sim) * lanes.length);
    const [laneY] = lanes.splice(pick, 1);
    const roll = nextRand(sim);
    const kind = sector === 'earth'
      ? (roll < 0.46 ? 'satellite' : roll < 0.9 ? 'debris' : 'rock')
      : 'rock';
    const radius = kind === 'satellite' ? 0.04 : 0.025 + nextRand(sim) * (kind === 'rock' ? 0.03 : 0.018);
    activateObstacle(run, laneY, kind, radius, i * 0.08);
  }

  const ramp = clamp((flightProgress(run) - 0.15) / 0.7, 0, 1);
  const interval = sector === 'earth'
    ? 1.65 + nextRand(sim) * 0.68
    : 1.65 - ramp * 0.38 + nextRand(sim) * 0.62;
  sim.waveTimer = interval / WAVE_RATE_MULT;
}

function obstacleBaseSpeed(ob) {
  if (isFireballObstacle(ob)) return 0.35;
  if (ob.kind === 'debris') return 0.31;
  if (ob.kind === 'satellite') return 0.27;
  return 0.25;
}

function impactRecoveryFactor(age) {
  if (age < IMPACT_HOLD_SEC) return IMPACT_SPEED_FACTOR;
  const rec = age - IMPACT_HOLD_SEC;
  if (rec < IMPACT_RECOVER_SEC) {
    return IMPACT_SPEED_FACTOR + (1 - IMPACT_SPEED_FACTOR) * (rec / IMPACT_RECOVER_SEC);
  }
  return 1;
}

export function triggerOrbitalScan(run) {
  if (run.paused || run.arrived || run.scanCooldown > 0) return { fired: false, found: null };
  run.scanPulse = 1.0;
  run.scanCooldown = 1.1;

  let discovered = null;
  for (const b of run.beacons) {
    if (!b.active || b.scanned) continue;
    const dist = Math.hypot(b.x - run.ship.x, b.y - run.ship.y);
    if (dist <= 0.38) {
      b.scanned = true;
      b.active = false;
      run.scannedBeacons += 1;
      run.science += b.scienceGain;
      run.fuel = clamp(run.fuel + b.fuelGain, 0, 100);
      discovered = b;
      break;
    }
  }
  return { fired: true, found: discovered };
}

export function stepFlightRun(run, dtSec, input, viewport, callbacks = {}) {
  if (run.paused || run.arrived || !Number.isFinite(dtSec) || dtSec <= 0) return;

  run.elapsedRealTimeMs += dtSec * 1000;
  const sim = run._sim;
  sim.acc += Math.min(dtSec, MAX_FRAME_DT);

  const steps = Math.floor((sim.acc + 1e-9) / FIXED_DT);
  sim.acc -= steps * FIXED_DT;

  const vw = Math.max(1, viewport?.width ?? 1280);
  const vh = Math.max(1, viewport?.height ?? 720);
  const unit = Math.min(vw, vh) * OBSTACLE_SCALE;
  const scaleX = unit / vw;
  const scaleY = unit / vh;

  for (let s = 0; s < steps && !run.arrived; s += 1) {
    // Ship steering (keyboard or pointer target)
    let ax = clamp(input.x || 0, -1, 1);
    let ay = clamp(input.y || 0, -1, 1);
    if (input.target) {
      ax = clamp((input.target.x - run.ship.x) * 7, -1, 1);
      ay = clamp((input.target.y - run.ship.y) * 7, -1, 1);
    }
    const len = Math.hypot(ax, ay);
    if (len > 1) {
      ax /= len;
      ay /= len;
    }

    const wantBoost = Boolean(input.boost) && run.fuel > 1.5;
    run.ship.boosting = wantBoost;
    if (wantBoost) {
      run.fuel = Math.max(0, run.fuel - 16.5 * FIXED_DT);
    } else {
      run.fuel = Math.min(100, run.fuel + 2.4 * FIXED_DT);
    }

    const damping = Math.exp(-5.6 * FIXED_DT);
    const accel = wantBoost ? 1.62 : 1.38;
    run.ship.vx = run.ship.vx * damping + ax * accel * FIXED_DT;
    run.ship.vy = run.ship.vy * damping + ay * accel * FIXED_DT;
    const maxV = wantBoost ? 0.44 : 0.38;
    const curV = Math.hypot(run.ship.vx, run.ship.vy);
    if (curV > maxV) {
      run.ship.vx = (run.ship.vx / curV) * maxV;
      run.ship.vy = (run.ship.vy / curV) * maxV;
    }

    run.ship.x += run.ship.vx * FIXED_DT;
    run.ship.y += run.ship.vy * FIXED_DT;
    if (run.ship.x <= SHIP_BOUNDS.minX || run.ship.x >= SHIP_BOUNDS.maxX) {
      run.ship.x = clamp(run.ship.x, SHIP_BOUNDS.minX, SHIP_BOUNDS.maxX);
      run.ship.vx = 0;
    }
    if (run.ship.y <= SHIP_BOUNDS.minY || run.ship.y >= SHIP_BOUNDS.maxY) {
      run.ship.y = clamp(run.ship.y, SHIP_BOUNDS.minY, SHIP_BOUNDS.maxY);
      run.ship.vy = 0;
    }

    // Decay scan pulse & cooldown
    if (run.scanPulse > 0) run.scanPulse = Math.max(0, run.scanPulse - FIXED_DT * 1.65);
    if (run.scanCooldown > 0) run.scanCooldown = Math.max(0, run.scanCooldown - FIXED_DT);

    // Spawn orbital anomaly beacons along the route
    const prog = flightProgress(run);
    for (const b of run.beacons) {
      if (!b.spawned && prog >= b.triggerProgress) {
        b.spawned = true;
        b.active = true;
      }
      if (b.active) {
        b.x -= 0.19 * (wantBoost ? 1.24 : 1) * FIXED_DT;
        if (b.x < -0.08) {
          b.active = false;
        } else if (Math.hypot(b.x - run.ship.x, b.y - run.ship.y) <= 0.095) {
          // Fly-through auto-scan reward
          b.scanned = true;
          b.active = false;
          run.scannedBeacons += 1;
          run.science += b.scienceGain;
          run.fuel = clamp(run.fuel + b.fuelGain, 0, 100);
          run.scanPulse = 0.85;
          if (callbacks.onAnomalyFound) callbacks.onAnomalyFound(b);
        }
      }
    }

    // Waves & obstacles
    sim.waveTimer -= FIXED_DT;
    if (sim.waveTimer <= 0) spawnObstacleWave(run);

    const nomRem = (1 - prog) * CLEAN_CRUISE_SECONDS;
    const stretch = clamp(1 - nomRem / FINAL_STRETCH_SEC, 0, 1);
    const speedMult = OBSTACLE_BASE_MULT * (1 + stretch * (FINAL_STRETCH_MULT - 1)) * (wantBoost ? 1.22 : 1);

    for (const ob of run.obstacles) {
      if (!ob.active) continue;
      const rx = ob.radius * scaleX;
      const ry = ob.radius * scaleY;
      ob.x -= obstacleBaseSpeed(ob) * speedMult * FIXED_DT;
      if (ob.x + rx < -0.02) {
        ob.active = false;
        continue;
      }
      const dx = (run.ship.x - ob.x) / (SHIP_HITBOX_X + rx);
      const dy = (run.ship.y - ob.y) / (SHIP_HITBOX_Y + ry);
      if (dx * dx + dy * dy <= 1) {
        ob.active = false;
        if (run.impactAgeSeconds >= IMPACT_INVULN_SEC) {
          run.collisionCount += 1;
          run.impactAgeSeconds = 0;
          if (callbacks.onImpact) callbacks.onImpact();
        }
      }
    }

    // Distance & speed integration
    const boostFactor = wantBoost ? 1.36 : 1.0;
    const effSpeed = NOMINAL_SPEED_KM_S * impactRecoveryFactor(run.impactAgeSeconds) * boostFactor;
    const distStep = effSpeed * SIM_SECONDS_PER_REAL_SECOND * FIXED_DT;
    const frac = Math.min(1, run.remainingDistanceKm / Math.max(1, distStep));
    const usedSec = FIXED_DT * frac;

    run.traveledDistanceKm = Math.min(run.totalDistanceKm, run.traveledDistanceKm + distStep);
    run.remainingDistanceKm = Math.max(0, run.totalDistanceKm - run.traveledDistanceKm);
    run.cruiseElapsedSeconds += usedSec;
    run.simulatedMissionDays += (usedSec * SIM_SECONDS_PER_REAL_SECOND) / SECONDS_PER_DAY;
    if (Number.isFinite(run.impactAgeSeconds)) run.impactAgeSeconds += usedSec;
    run.effectiveSpeedKmS = effSpeed;

    if (run.remainingDistanceKm <= 0) {
      run.arrived = true;
      for (const ob of run.obstacles) ob.active = false;
      for (const b of run.beacons) b.active = false;
    }
  }
}

export function loadMissionStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.stats);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        runs: Number(parsed.runs) || 0,
        bestTimeMs: Number.isFinite(parsed.bestTimeMs) ? parsed.bestTimeMs : null,
        bestCleanMs: Number.isFinite(parsed.bestCleanMs) ? parsed.bestCleanMs : null,
        totalScience: Number(parsed.totalScience) || 0,
        latest: parsed.latest ?? null,
      };
    }
  } catch {
    // Fallback below
  }
  return { runs: 0, bestTimeMs: null, bestCleanMs: null, totalScience: 0, latest: null };
}

export function saveMissionResult(run, surfaceScience = 0) {
  const stats = loadMissionStats();
  const missionSec = Math.max(1, run.simulatedMissionDays * SECONDS_PER_DAY);
  const result = {
    timeMs: Math.round(run.elapsedRealTimeMs),
    collisionCount: run.collisionCount,
    distanceKm: run.traveledDistanceKm,
    averageSpeedKmS: run.traveledDistanceKm / missionSec,
    science: run.science + surfaceScience,
    scannedBeacons: run.scannedBeacons,
    seed: run.seed,
    completedAt: new Date().toISOString(),
  };

  const isBest = stats.bestTimeMs === null || result.timeMs < stats.bestTimeMs;
  stats.runs += 1;
  if (isBest) stats.bestTimeMs = result.timeMs;
  if (result.collisionCount === 0 && (stats.bestCleanMs === null || result.timeMs < stats.bestCleanMs)) {
    stats.bestCleanMs = result.timeMs;
  }
  stats.totalScience += result.science;
  stats.latest = result;

  try {
    localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
  return { result, stats, isBest };
}
