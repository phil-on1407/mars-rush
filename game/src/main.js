// Main game loop & state machine for Mars Rush 3D.
// Orchestrates Briefing -> Earth Launch Site -> Flight Deck -> Liftoff -> Interplanetary Flight
// -> Mars Touchdown -> Airlock -> Mars Colony & Open Free Visitor Flag Garden + Selfie Studio.

import { MarsAssetBank } from './assets.js';
import { MarsAudioEngine } from './audio.js';
import {
  DEFAULT_MISSION_SEED,
  LANDING_CINEMATIC_SECONDS,
  LAUNCH_CINEMATIC_SECONDS,
  PHASE_MUSIC,
  WALK_ZONES,
} from './config.js';
import { FlightCanvasRenderer } from './flight-canvas.js';
import { ColonyFlagStore } from './garden.js';
import { MarsHudController } from './hud.js';
import { MarsSelfieComposer } from './selfie.js';
import { applyShotPreset } from './shots.js';
import {
  createFlightRun,
  loadMissionStats,
  saveMissionResult,
  stepFlightRun,
  triggerOrbitalScan,
} from './simulation.js';
import { MarsWorld3D } from './world3d.js';

const MOVE_KEYS = new Map([
  ['KeyW', [0, -1]],
  ['ArrowUp', [0, -1]],
  ['KeyS', [0, 1]],
  ['ArrowDown', [0, 1]],
  ['KeyA', [-1, 0]],
  ['ArrowLeft', [-1, 0]],
  ['KeyD', [1, 0]],
  ['ArrowRight', [1, 0]],
]);

async function bootstrapMarsRush() {
  const worldCanvas = document.getElementById('world-canvas');
  const flightCanvas = document.getElementById('flight-canvas');
  const flightArena = document.getElementById('flight-arena');
  const selfieCanvas = document.getElementById('selfie-canvas');

  const audio = new MarsAudioEngine();
  const assets = new MarsAssetBank();
  const flagStore = new ColonyFlagStore();
  const flightRenderer = new FlightCanvasRenderer(flightCanvas);
  const selfieComposer = new MarsSelfieComposer(selfieCanvas);

  let world3D = null;
  let phase = 'briefing';
  let paused = false;
  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let run = null;
  let surfaceScience = 0;
  let suitO2 = 100;
  let cinematicProgress = 0;
  let missionCompleted = false;
  let lastResultSummary = null;
  let pointerSteer = undefined;
  let activePointerId = null;
  let stats = loadMissionStats();
  let flightViewport = { width: 1280, height: 540 };
  let frozenForShot = false;

  const heldKeys = new Set();

  function syncMusic() {
    const track = PHASE_MUSIC[phase] ?? null;
    audio.setMusic(track);
  }

  function enterEarthState(spawn = null) {
    phase = 'earth';
    paused = false;
    missionCompleted = false;
    surfaceScience = 0;
    suitO2 = 100;
    cinematicProgress = 0;
    run = createFlightRun(DEFAULT_MISSION_SEED);
    world3D.scannedSites.clear();
    world3D.enterStage('earth', spawn);
    hud.openPause(false);
    hud.openOpt7(false);
    hud.openResults(null);
    hud.closeMap();
    hud.closeFlagEditor();
    hud.setPhase('earth', stats);
    syncMusic();
  }

  function startFullMission() {
    audio.unlock();
    void audio.playEffect('ui_confirm');
    hud.clearLogs();
    hud.addLog('Mission Initiated', 'Board the Starship at Starbase Valley.');
    enterEarthState();
  }

  function startFlightState(existingRun = null, freeze = false) {
    phase = 'flight';
    paused = false;
    frozenForShot = freeze;
    if (existingRun) run = existingRun;
    hud.setPhase('flight', stats);
    resizeAll();
    syncMusic();
    hud.updateFlightHud(run);
    if (freeze) {
      flightRenderer.render(run, performance.now(), false);
    }
  }

  function enterMarsColonyState(spawn = { x: 14.5, z: 0.4 }, opts = {}) {
    phase = 'explore';
    paused = false;
    missionCompleted = true;
    if (!run) {
      run = createFlightRun(DEFAULT_MISSION_SEED);
      run.elapsedRealTimeMs = 54_182;
    }
    surfaceScience = opts.science ?? surfaceScience;
    suitO2 = 96;
    world3D.scannedSites.clear();
    if (opts.scannedIds) {
      for (const id of opts.scannedIds) world3D.scannedSites.add(id);
    }
    world3D.enterStage('mars', spawn);
    if (opts.rover) world3D.toggleRoverMode();
    hud.openPause(false);
    hud.openOpt7(false);
    hud.openResults(null);
    hud.closeMap();
    hud.closeFlagEditor();
    hud.setPhase('explore', stats);
    syncMusic();
  }

  function openSelfieStudio() {
    audio.unlock();
    const record = lastResultSummary?.result ?? stats.latest;
    selfieComposer.render(record);
    document.getElementById('selfie-modal').classList.remove('hidden');
  }

  function closeSelfieStudio() {
    document.getElementById('selfie-modal').classList.add('hidden');
  }

  const hud = new MarsHudController(flagStore, {
    onStartMission: startFullMission,
    onVisitColony: () => {
      audio.unlock();
      void audio.playEffect('ui_confirm');
      hud.clearLogs();
      hud.addLog('Mars Colony Arrival', 'Open Visitor Garden ready — plant or replace any flag for free.');
      enterMarsColonyState({ x: 14.2, z: 0.4 });
    },
    onReturnBriefing: () => {
      phase = 'briefing';
      paused = false;
      hud.openPause(false);
      hud.setPhase('briefing', stats);
      syncMusic();
    },
    onToggleSound: () => {
      const enabled = audio.toggleMuted();
      hud.setAudioState(enabled);
    },
    onSetAudioEnabled: (enabled) => {
      if (enabled) audio.unlock();
      audio.setMuted(!enabled);
      hud.setAudioState(enabled);
    },
    onSetReduced: (flag) => {
      reducedMotion = flag;
    },
    onTogglePause: () => {
      if (phase === 'briefing') return;
      paused = !paused;
      if (run) run.paused = paused;
      audio.setPaused(paused);
      hud.openPause(paused);
    },
    onOrbitalScan: () => handleOrbitalScan(),
    onWorldInteract: () => handleWorldInteract(),
    onWorldPlantNearest: () => {
      const nearPlot = flagStore.nearestPlot(world3D.avatar.x, world3D.avatar.z);
      if (nearPlot) {
        audio.unlock();
        hud.openFlagEditor(nearPlot);
      }
    },
    onToggleRover: () => {
      audio.unlock();
      const driving = world3D.toggleRoverMode();
      void audio.playEffect('ui_confirm');
      hud.showToast(driving ? 'Mars Rover Engaged · High-Speed Colony Traversal' : 'Exited Mars Rover · On Foot');
      hud.addLog(driving ? 'Mars Rover Active' : 'Rover Parked', driving ? 'Driving 6-wheel rover across Jezero Sector.' : 'Resumed EVA exploration on foot.');
    },
    onSurfaceScan: () => handleSurfaceScan(),
    onToggleMap: () => {
      if (hud.isMapOpen()) hud.closeMap();
      else {
        audio.unlock();
        hud.openMap(world3D.scannedSites);
      }
    },
    onSetWaypoint: (site) => {
      world3D.setWaypoint({ x: site.x, z: site.z });
      hud.showToast(`Waypoint locked: ${site.name} (${site.sector})`);
    },
    onTeleportGarden: () => {
      world3D.avatar.x = 15.2;
      world3D.avatar.z = -3.8;
      world3D.avatar.heading = Math.PI * 0.5;
      hud.showToast('Arrived at the 100-Plot Mars Visitor Garden!');
    },
    onWalkToPlot: (code) => {
      const p = flagStore.getPlot(code);
      if (!p) return;
      world3D.avatar.x = p.isCentral ? p.x : p.x - 0.85;
      world3D.avatar.z = p.z + (p.isCentral ? 1.85 : 0.75);
      world3D.setWaypoint({ x: p.x, z: p.z });
      hud.showToast(`Positioned at ${code} · Press Space to Plant / Replace Flag`);
    },
    onSaveFlag: (code, entry) => {
      audio.unlock();
      const saved = flagStore.plantFlag(code, entry);
      world3D.rebuildGarden();
      void audio.playEffect('flag_claimed');
      hud.showToast(`Flag hoisted on ${code}: "${saved.name}"`);
      hud.addLog(`Flag Planted · ${code}`, `${saved.name} — ${saved.tagline || 'Open Colony Commons'}`);
    },
    onClearFlag: (code) => {
      flagStore.clearPlot(code);
      world3D.rebuildGarden();
      void audio.playEffect('ui_confirm');
      hud.showToast(`Cleared plot ${code}`);
    },
    onCompleteMission: (exploreNow) => {
      hud.openOpt7(false);
      missionCompleted = true;
      void audio.playEffect('mission_complete');
      lastResultSummary = saveMissionResult(run, surfaceScience);
      stats = lastResultSummary.stats;
      hud.addLog('Mission Logged', `Earth → Mars completed in ${document.getElementById('hud-timer').textContent}.`);
      if (exploreNow) {
        phase = 'explore';
        hud.setPhase('explore', stats);
        syncMusic();
      } else {
        hud.openResults(lastResultSummary);
      }
    },
    onExploreColony: () => {
      hud.openResults(null);
      phase = 'explore';
      hud.setPhase('explore', stats);
      syncMusic();
    },
    onOpenSelfie: openSelfieStudio,
    onCloseSelfie: closeSelfieStudio,
  });

  // Wire selfie studio controls
  const selfieName = document.getElementById('selfie-input-name');
  const selfieCaption = document.getElementById('selfie-input-caption');
  const selfiePhoto = document.getElementById('selfie-input-photo');
  selfieName.addEventListener('input', () => {
    selfieComposer.explorerName = selfieName.value;
    selfieComposer.render(lastResultSummary?.result ?? stats.latest);
  });
  selfieCaption.addEventListener('input', () => {
    selfieComposer.caption = selfieCaption.value;
    selfieComposer.render(lastResultSummary?.result ?? stats.latest);
  });
  selfiePhoto.addEventListener('change', (e) => {
    const file = e.target.files?.[0] ?? null;
    selfieComposer.setPhotoFile(file);
  });
  for (const presetKey of ['first', 'colony', 'clean']) {
    document.getElementById(`btn-selfie-preset-${presetKey}`).addEventListener('click', () => {
      selfieComposer.preset = presetKey;
      selfieComposer.render(lastResultSummary?.result ?? stats.latest);
    });
  }
  document.getElementById('btn-selfie-snap').addEventListener('click', () => {
    audio.unlock();
    audio.playShutter();
    selfieComposer.downloadPng();
    hud.showToast('Mars Postcard PNG downloaded!');
  });

  function handleOrbitalScan() {
    if (phase !== 'flight' || !run || paused) return;
    audio.unlock();
    const res = triggerOrbitalScan(run);
    if (!res.fired) return;
    if (res.found) {
      audio.playScanPing(true);
      hud.showToast(`Anomaly Scanned: ${res.found.name} (+${res.found.fuelGain}% Fuel, +${res.found.scienceGain} Science)`);
      hud.addLog(res.found.name, `+${res.found.fuelGain}% Fuel · +${res.found.scienceGain} Science · ${res.found.summary}`);
    } else {
      audio.playScanPing(false);
    }
  }

  function handleSurfaceScan() {
    if ((phase !== 'mars' && phase !== 'explore') || paused) return;
    audio.unlock();
    const found = world3D.triggerSurfaceScan();
    if (found) {
      surfaceScience += found.rewardSamples;
      suitO2 = Math.min(100, suitO2 + found.rewardO2);
      audio.playScanPing(true);
      hud.showToast(`Site Scanned: ${found.name} (+${found.rewardSamples} Science, +${found.rewardO2}% O2)`);
      hud.addLog(found.name, `${found.summary} (+${found.rewardSamples} Science)`);
      world3D.setWaypoint(null);
    } else {
      audio.playScanPing(false);
      hud.showToast('Scanner pulse sent — move closer to a glowing cyan research beacon.');
    }
  }

  function handleWorldInteract() {
    if (paused || hud.isAnyModalOpen()) return;
    audio.unlock();

    if (phase === 'earth' && world3D.canInteractObjective()) {
      void audio.playEffect('ui_confirm');
      phase = 'cabin';
      world3D.enterStage('cabin');
      hud.setPhase('cabin', stats);
      hud.addLog('Boarded Starship', 'Proceed to the helm console to initiate launch sequence.');
      syncMusic();
      return;
    }

    if (phase === 'cabin' && world3D.canInteractObjective()) {
      void audio.playEffect('engine_whoosh');
      phase = 'launch';
      cinematicProgress = 0;
      world3D.enterStage('launch');
      hud.setPhase('launch', stats);
      hud.addLog('Main Engine Ignition', 'Starship lifting off from Starbase Valley.');
      syncMusic();
      return;
    }

    if (phase === 'airlock' && world3D.canInteractObjective()) {
      void audio.playEffect('ui_confirm');
      phase = 'mars';
      world3D.enterStage('mars');
      hud.setPhase('mars', stats);
      hud.addLog('EVA Stepping onto Mars', 'Report to OPT-7 or explore Jezero Outpost.');
      syncMusic();
      return;
    }

    if (phase === 'mars' || phase === 'explore') {
      const nearSite = world3D.nearestUnscannedSite();
      if (nearSite) {
        handleSurfaceScan();
        return;
      }
      const nearPlot = flagStore.nearestPlot(world3D.avatar.x, world3D.avatar.z);
      if (nearPlot) {
        hud.openFlagEditor(nearPlot);
        return;
      }
      if (world3D.canInteractObjective()) {
        if (!missionCompleted) {
          void audio.playEffect('opt7_notification');
          hud.openOpt7(true);
        } else {
          openSelfieStudio();
        }
      }
    }
  }

  // Click any 3D flag plot directly in Mars Colony
  worldCanvas.addEventListener('pointerup', (e) => {
    if ((phase !== 'mars' && phase !== 'explore') || paused || hud.isAnyModalOpen()) return;
    const hitCode = world3D.pickPlotAtClient(e.clientX, e.clientY);
    if (hitCode) {
      audio.unlock();
      void audio.playEffect('ui_confirm');
      hud.openFlagEditor(hitCode);
    }
  });

  // Pointer steering in Flight Arena
  flightArena.addEventListener('pointerdown', (e) => {
    if (phase !== 'flight' || paused) return;
    audio.unlock();
    activePointerId = e.pointerId;
    flightArena.setPointerCapture(e.pointerId);
    const rect = flightArena.getBoundingClientRect();
    pointerSteer = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  });
  flightArena.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId) return;
    const rect = flightArena.getBoundingClientRect();
    pointerSteer = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  });
  const endPointerSteer = (e) => {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    pointerSteer = undefined;
  };
  flightArena.addEventListener('pointerup', endPointerSteer);
  flightArena.addEventListener('pointercancel', endPointerSteer);

  // Keyboard Controls
  window.addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLElement && Boolean(e.target.closest('input,textarea,select'));
    if (typing) return;

    if (e.code === 'KeyM' && !e.repeat) {
      const enabled = audio.toggleMuted();
      hud.setAudioState(enabled);
      return;
    }

    if (e.code === 'Escape' && !e.repeat) {
      if (hud.isMapOpen()) {
        hud.closeMap();
      } else if (!document.getElementById('flag-modal').classList.contains('hidden')) {
        hud.closeFlagEditor();
      } else if (!document.getElementById('selfie-modal').classList.contains('hidden')) {
        closeSelfieStudio();
      } else if (phase !== 'briefing') {
        paused = !paused;
        if (run) run.paused = paused;
        audio.setPaused(paused);
        hud.openPause(paused);
      }
      return;
    }

    if (paused || hud.isAnyModalOpen()) return;

    if (MOVE_KEYS.has(e.code) || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
      if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat && phase === 'flight' && run?.fuel > 5) {
        audio.unlock();
        audio.playBoostSurge();
      }
      heldKeys.add(e.code);
      if (MOVE_KEYS.has(e.code)) pointerSteer = undefined;
      return;
    }

    if (e.code === 'KeyE' && !e.repeat) {
      e.preventDefault();
      handleWorldInteract();
    } else if (e.code === 'KeyF' && !e.repeat) {
      e.preventDefault();
      if (phase === 'flight') handleOrbitalScan();
      else handleSurfaceScan();
    } else if (e.code === 'KeyV' && !e.repeat && (phase === 'mars' || phase === 'explore')) {
      e.preventDefault();
      const driving = world3D.toggleRoverMode();
      audio.unlock();
      void audio.playEffect('ui_confirm');
      hud.showToast(driving ? 'Mars Rover Engaged' : 'Exited Mars Rover');
    } else if (e.code === 'Tab' && !e.repeat && (phase === 'mars' || phase === 'explore')) {
      e.preventDefault();
      hud.openMap(world3D.scannedSites);
    } else if (e.code === 'Space' && !e.repeat) {
      if (phase === 'mars' || phase === 'explore') {
        const nearPlot = flagStore.nearestPlot(world3D.avatar.x, world3D.avatar.z);
        if (nearPlot) {
          e.preventDefault();
          audio.unlock();
          hud.openFlagEditor(nearPlot);
        }
      } else if (phase === 'flight') {
        e.preventDefault();
        handleOrbitalScan();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code);
  });

  function resizeAll() {
    if (world3D) world3D.resize(window.innerWidth, window.innerHeight);
    if (flightArena.clientWidth > 0 && flightArena.clientHeight > 0) {
      flightViewport = flightRenderer.resize(flightArena.clientWidth, flightArena.clientHeight);
    }
  }
  window.addEventListener('resize', resizeAll);

  // Load offline 3D models & textures
  hud.setAudioState(!audio.isMuted());
  await assets.loadAll((ratio) => {
    hud.setLoadingProgress(ratio, `Loading 3D Mars Colony & Starship (${Math.round(ratio * 100)}%)…`);
  });

  world3D = new MarsWorld3D(worldCanvas, assets, flagStore);
  resizeAll();
  hud.hideLoading();

  // Check for deterministic screenshot preset query
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const shotApplied = applyShotPreset(shotName, {
    hud,
    world3D,
    flagStore,
    startFlightState,
    enterEarthState,
    enterMarsColonyState,
  });

  if (!shotApplied) {
    hud.setPhase('briefing', stats);
  }

  // Main animation frame loop
  let lastTime = performance.now();
  let lastHudSync = 0;

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (!paused && !hud.isAnyModalOpen() && !frozenForShot) {
      if (phase === 'earth' || phase === 'cabin' || phase === 'airlock' || phase === 'mars' || phase === 'explore') {
        if (run && !missionCompleted) run.elapsedRealTimeMs += dt * 1000;

        let ix = 0;
        let iz = 0;
        for (const code of heldKeys) {
          const vec = MOVE_KEYS.get(code);
          if (vec) {
            ix += vec[0];
            iz += vec[1];
          }
        }
        const moved = world3D.moveAvatar(ix, iz, dt);
        if ((phase === 'mars' || phase === 'explore') && moved) {
          suitO2 = Math.max(12, suitO2 - dt * (world3D.inRover ? 0.35 : 0.72));
        } else if (phase === 'mars' || phase === 'explore') {
          suitO2 = Math.min(100, suitO2 + dt * 0.45);
        }
      } else if (phase === 'launch') {
        if (run) run.elapsedRealTimeMs += dt * 1000;
        const dur = reducedMotion ? 1.4 : LAUNCH_CINEMATIC_SECONDS;
        cinematicProgress = Math.min(1, cinematicProgress + dt / dur);
        world3D.updateCinematic(cinematicProgress);
        if (cinematicProgress >= 1) {
          cinematicProgress = 0;
          startFlightState(run, false);
        }
      } else if (phase === 'flight' && run) {
        let fx = 0;
        let fy = 0;
        for (const code of heldKeys) {
          const vec = MOVE_KEYS.get(code);
          if (vec) {
            fx += vec[0];
            fy += vec[1];
          }
        }
        const boost = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight');
        stepFlightRun(
          run,
          dt,
          { x: fx, y: fy, target: pointerSteer, boost },
          flightViewport,
          {
            onImpact: () => void audio.playEffect('ship_impact'),
            onAnomalyFound: (b) => {
              audio.playScanPing(true);
              hud.showToast(`Anomaly Discovered: ${b.name} (+${b.fuelGain}% Fuel, +${b.scienceGain} Science)`);
              hud.addLog(b.name, `+${b.fuelGain}% Fuel · +${b.scienceGain} Science · ${b.summary}`);
            },
          },
        );
        if (run.arrived) {
          pointerSteer = undefined;
          phase = 'landing';
          cinematicProgress = 0;
          world3D.enterStage('landing');
          hud.setPhase('landing', stats);
          hud.addLog('Mars Orbit Insertion', 'Retro-burn engaged for Jezero Outpost touchdown.');
          syncMusic();
        }
      } else if (phase === 'landing') {
        if (run) run.elapsedRealTimeMs += dt * 1000;
        const dur = reducedMotion ? 1.4 : LANDING_CINEMATIC_SECONDS;
        cinematicProgress = Math.min(1, cinematicProgress + dt / dur);
        world3D.updateCinematic(cinematicProgress);
        if (cinematicProgress >= 1) {
          cinematicProgress = 0;
          phase = 'airlock';
          world3D.enterStage('airlock');
          hud.setPhase('airlock', stats);
          hud.addLog('Touchdown Confirmed', 'Starship landed safely at Jezero Outpost.');
          syncMusic();
        }
      }
    }

    // Render active view
    if (phase === 'flight' && run) {
      flightRenderer.render(run, now, reducedMotion);
      if (now - lastHudSync > 60) {
        lastHudSync = now;
        hud.updateFlightHud(run);
      }
    } else if (phase !== 'briefing') {
      world3D.updateAndRender(dt, now, reducedMotion);
      if (now - lastHudSync > 55) {
        lastHudSync = now;
        const isMars = phase === 'mars' || phase === 'explore';
        const zone = WALK_ZONES[phase === 'explore' ? 'mars' : phase];
        const countdown =
          phase === 'launch' && cinematicProgress < 0.28 && !reducedMotion
            ? Math.ceil((0.28 - cinematicProgress) * LAUNCH_CINEMATIC_SECONDS)
            : null;
        hud.updateWorldHud({
          timeMs: run?.elapsedRealTimeMs ?? 0,
          cinematicProgress,
          countdown,
          canInteract: world3D.canInteractObjective(),
          actionLabel: isMars && missionCompleted ? 'Open Selfie Studio' : zone?.action ?? 'Interact',
          nearPlotCode: isMars ? flagStore.nearestPlot(world3D.avatar.x, world3D.avatar.z) : null,
          nearbyFlagCode: isMars ? flagStore.nearbyFlaggedPlot(world3D.avatar.x, world3D.avatar.z) : null,
          nearbySite: isMars ? world3D.nearestUnscannedSite() : null,
          inRover: world3D.inRover,
          o2: suitO2,
          science: (run?.science ?? 0) + surfaceScience,
          scannedCount: world3D.scannedSites.size,
          phase,
        });
      }
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

void bootstrapMarsRush();
