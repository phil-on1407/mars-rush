// Deterministic screenshot director for Mars Rush 3D (`?shot=<name>`).
// Stages rich, representative gameplay states cleanly so real browser captures showcase
// the complete space exploration loop: orbital transfer, Mars colony & flags, Earth launch, and map.

import {
  DEFAULT_MISSION_SEED,
  MARS_SURVEY_SITES,
  MISSION_DISTANCE_KM,
} from './config.js';
import { createFlightRun, stepFlightRun } from './simulation.js';

export function applyShotPreset(shotName, ctx) {
  if (!shotName) return false;

  const { hud, world3D, flagStore, startFlightState, enterMarsColonyState } = ctx;

  if (shotName === 'orbital-transfer') {
    const run = createFlightRun(DEFAULT_MISSION_SEED);
    // Advance midway toward Mars with boost & scanned anomaly
    run.traveledDistanceKm = MISSION_DISTANCE_KM * 0.56;
    run.remainingDistanceKm = MISSION_DISTANCE_KM - run.traveledDistanceKm;
    run.simulatedMissionDays = 113.6;
    run.elapsedRealTimeMs = 24_820;
    run.fuel = 74;
    run.science = 45;
    run.scannedBeacons = 2;
    run.scanPulse = 0.62;
    run.ship.x = 0.27;
    run.ship.y = 0.48;
    run.ship.boosting = true;
    run.beacons[0].spawned = true;
    run.beacons[0].scanned = true;
    run.beacons[1].spawned = true;
    run.beacons[1].scanned = true;
    run.beacons[2].spawned = true;
    run.beacons[2].active = true;
    run.beacons[2].x = 0.58;
    run.beacons[2].y = 0.36;

    // Seed dramatic mid-flight asteroid/fireball/satellite field
    stepFlightRun(run, 0.05, { x: 0.2, y: -0.1, boost: true }, { width: 1280, height: 540 });
    const stagedObstacles = [
      { x: 0.44, y: 0.22, radius: 0.042, kind: 'satellite', spin: -0.9 },
      { x: 0.51, y: 0.72, radius: 0.048, kind: 'rock', spin: 1.7 },
      { x: 0.68, y: 0.56, radius: 0.052, kind: 'rock', spin: -1.4 },
      { x: 0.76, y: 0.28, radius: 0.036, kind: 'debris', spin: 0.5 },
      { x: 0.84, y: 0.68, radius: 0.044, kind: 'rock', spin: 1.55 },
    ];
    stagedObstacles.forEach((ob, idx) => {
      Object.assign(run.obstacles[idx], { active: true, ...ob });
    });

    hud.clearLogs();
    hud.addLog('Liftoff Cleared', 'Starship exited Starbase Valley on Hohmann transfer.');
    hud.addLog('Cis-Lunar Telemetry Buoy', '+22% Fuel · +20 Science · Lunar gravity assist locked.');
    hud.addLog('Heliospheric Solar Stream', '+26% Fuel · +25 Science · Magnetic sail +8% boost.');
    startFlightState(run, true);
    return true;
  }

  if (shotName === 'mars-colony-garden') {
    flagStore.plantFlag('MARS-023', {
      name: 'NOVA HORIZON',
      tagline: 'First rover convoy across Jezero Ridge!',
      website: 'mars://nova-horizon',
      color: '#1d4d82',
      emblem: 'rover',
    });
    enterMarsColonyState({ x: 18.8, z: -7.2 }, { rover: true, science: 115, scannedIds: ['jezero_ice_vein', 'bio_greenhouse', 'deep_comms_array'] });
    world3D.avatar.heading = 0.85;
    hud.clearLogs();
    hud.addLog('Flag Planted · MARS-023', 'NOVA HORIZON hoisted in Visitor Garden (Free).');
    hud.addLog('Hydroponic Bio-Dome Scanned', '+20 Science · +25% O2 · Dwarf wheat beds nominal.');
    hud.addLog('Subsurface Ice Extractor', '+25 Science · Detected 14% water-ice brines.');
    hud.addLog('Touchdown Confirmed', 'Jezero Outpost reached in 00:54.182 (Clean Flight).');
    return true;
  }

  if (shotName === 'earth-starbase') {
    ctx.enterEarthState({ x: 0.6, z: 3.8 });
    hud.clearLogs();
    hud.addLog('Pre-Launch Telemetry', 'Starship fully fueled on Starbase Valley Pad A.');
    hud.addLog('Transfer Window Open', '470.8M km Earth → Mars Hohmann corridor active.');
    return true;
  }

  if (shotName === 'colony-map-flag') {
    enterMarsColonyState({ x: 2.2, z: 2.9 }, { rover: false, science: 150, scannedIds: MARS_SURVEY_SITES.slice(0, 4).map((s) => s.id) });
    hud.clearLogs();
    hud.addLog('Jezero Basalt Outcrop', '+30 Science · Ancient river delta carbonates confirmed.');
    hud.addLog('Mars Base Core Flag', 'Open access — any explorer can customize & replace.');
    hud.openMap(world3D.scannedSites);
    return true;
  }

  return false;
}
