// HUD, Discovery Log, Colony Map, and Free Colony Flag Designer controller for Mars Rush 3D.

import {
  CENTRAL_PLOT_CODE,
  FLAG_COLORS,
  FLAG_EMBLEMS,
  MARS_SURVEY_SITES,
  STAGE_COPY,
} from './config.js';
import { renderFlagBannerCanvas } from './garden.js';
import {
  NOMINAL_SPEED_KM_S,
  flightProgress,
  flightRegion,
  formatMissionTime,
} from './simulation.js';

const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const decFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export class MarsHudController {
  constructor(flagStore, callbacks) {
    this.flagStore = flagStore;
    this.cb = callbacks;
    this.logEntries = [];
    this.activePlotCode = null;
    this.draftColor = FLAG_COLORS[0].hex;
    this.draftEmblem = FLAG_EMBLEMS[0].id;
    this.draftCustomImage = null;
    this.draftCustomImgEl = null;
    this.toastTimer = 0;

    this.el = {
      app: document.getElementById('app'),
      loading: document.getElementById('loading-overlay'),
      loadingFill: document.getElementById('loading-fill'),
      loadingLabel: document.getElementById('loading-label'),
      briefing: document.getElementById('briefing-screen'),
      briefingBest: document.getElementById('briefing-best'),
      flight: document.getElementById('flight-screen'),
      worldHud: document.getElementById('world-hud'),
      hudLocation: document.getElementById('hud-location'),
      hudTimer: document.getElementById('hud-timer'),
      hudResources: document.getElementById('hud-mars-resources'),
      hudO2: document.getElementById('hud-o2'),
      hudScience: document.getElementById('hud-science'),
      hudSites: document.getElementById('hud-sites'),
      hudFlags: document.getElementById('hud-flags'),
      hudCountdown: document.getElementById('hud-countdown'),
      hudObjTitle: document.getElementById('hud-obj-title'),
      hudObjDetail: document.getElementById('hud-obj-detail'),
      hudCinematicWrap: document.getElementById('hud-cinematic-wrap'),
      hudCinematicFill: document.getElementById('hud-cinematic-fill'),
      hudActionLabel: document.getElementById('hud-action-label'),
      hudPlantLabel: document.getElementById('hud-plant-label'),
      hudKeyHelp: document.getElementById('hud-key-help'),
      btnInteract: document.getElementById('btn-world-interact'),
      btnPlant: document.getElementById('btn-world-plant'),
      btnRover: document.getElementById('btn-world-rover'),
      btnScan: document.getElementById('btn-world-scan'),
      btnMap: document.getElementById('btn-world-map'),
      btnSelfie: document.getElementById('btn-world-selfie'),
      btnWorldSound: document.getElementById('btn-world-sound'),
      btnFlightSound: document.getElementById('btn-flight-sound'),
      btnBriefingSound: document.getElementById('btn-briefing-sound'),
      worldLogList: document.getElementById('world-log-list'),
      fltLogList: document.getElementById('flt-log-list'),
      flagHover: document.getElementById('flag-hover-card'),
      flagHoverCanvas: document.getElementById('flag-hover-canvas'),
      flagHoverCode: document.getElementById('flag-hover-code'),
      flagHoverName: document.getElementById('flag-hover-name'),
      flagHoverTagline: document.getElementById('flag-hover-tagline'),
      flagHoverSite: document.getElementById('flag-hover-site'),
      toast: document.getElementById('toast-banner'),
      pauseModal: document.getElementById('pause-modal'),
      opt7Modal: document.getElementById('opt7-modal'),
      resultsModal: document.getElementById('results-modal'),
      mapModal: document.getElementById('map-modal'),
      mapGrid: document.getElementById('map-plot-grid'),
      mapSitesList: document.getElementById('map-sites-list'),
      flagModal: document.getElementById('flag-modal'),
      flagModalCode: document.getElementById('flag-modal-code'),
      flagModalTitle: document.getElementById('flag-modal-title'),
      flagModalStatus: document.getElementById('flag-modal-status'),
      flagPreviewCanvas: document.getElementById('flag-preview-canvas'),
      flagForm: document.getElementById('flag-form'),
      flagName: document.getElementById('flag-input-name'),
      flagSite: document.getElementById('flag-input-site'),
      flagTagline: document.getElementById('flag-input-tagline'),
      flagImageInput: document.getElementById('flag-input-image'),
      flagClearImgBtn: document.getElementById('btn-flag-clear-img'),
      flagRemoveBtn: document.getElementById('btn-flag-remove'),
      flagSwatches: document.getElementById('flag-color-swatches'),
      flagEmblems: document.getElementById('flag-emblem-buttons'),
      selfieModal: document.getElementById('selfie-modal'),
      fltDistance: document.getElementById('flt-distance'),
      fltSpeed: document.getElementById('flt-speed'),
      fltFuel: document.getElementById('flt-fuel'),
      fltFuelBar: document.getElementById('flt-fuel-bar'),
      fltScience: document.getElementById('flt-science'),
      fltBeacons: document.getElementById('flt-beacons'),
      fltImpacts: document.getElementById('flt-impacts'),
      fltRegion: document.getElementById('flt-region'),
      fltStatus: document.getElementById('flt-status'),
      fltStatusDot: document.getElementById('flt-status-dot'),
      fltRecovery: document.getElementById('flt-recovery'),
      fltRecoveryBar: document.getElementById('flt-recovery-bar'),
      fltProgressPct: document.getElementById('flt-progress-pct'),
      fltDays: document.getElementById('flt-days'),
      fltRouteFill: document.getElementById('flt-route-fill'),
      fltRouteShip: document.getElementById('flt-route-ship'),
      fltTimer: document.getElementById('flt-timer'),
    };

    this.#bindStaticControls();
    this.#buildFlagPickers();
  }

  #bindStaticControls() {
    document.getElementById('btn-start-mission').addEventListener('click', () => this.cb.onStartMission());
    document.getElementById('btn-visit-colony').addEventListener('click', () => this.cb.onVisitColony());
    document.getElementById('btn-briefing-selfie').addEventListener('click', () => this.cb.onOpenSelfie());
    this.el.btnBriefingSound.addEventListener('click', () => this.cb.onToggleSound());
    this.el.btnFlightSound.addEventListener('click', () => this.cb.onToggleSound());
    this.el.btnWorldSound.addEventListener('click', () => this.cb.onToggleSound());

    document.getElementById('btn-flight-scan').addEventListener('click', () => this.cb.onOrbitalScan());
    document.getElementById('btn-flight-pause').addEventListener('click', () => this.cb.onTogglePause());
    document.getElementById('btn-world-pause').addEventListener('click', () => this.cb.onTogglePause());
    this.el.btnInteract.addEventListener('click', () => this.cb.onWorldInteract());
    this.el.btnPlant.addEventListener('click', () => this.cb.onWorldPlantNearest());
    this.el.btnRover.addEventListener('click', () => this.cb.onToggleRover());
    this.el.btnScan.addEventListener('click', () => this.cb.onSurfaceScan());
    this.el.btnMap.addEventListener('click', () => this.cb.onToggleMap());
    this.el.btnSelfie.addEventListener('click', () => this.cb.onOpenSelfie());

    // Pause modal
    document.getElementById('btn-resume').addEventListener('click', () => this.cb.onTogglePause());
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.cb.onStartMission());
    document.getElementById('btn-pause-colony').addEventListener('click', () => this.cb.onVisitColony());
    document.getElementById('btn-pause-briefing').addEventListener('click', () => this.cb.onReturnBriefing());
    document.getElementById('chk-reduced').addEventListener('change', (e) => this.cb.onSetReduced(e.target.checked));
    document.getElementById('chk-audio').addEventListener('change', (e) => this.cb.onSetAudioEnabled(e.target.checked));

    // OPT-7 & Results modals
    document.getElementById('btn-opt7-complete').addEventListener('click', () => this.cb.onCompleteMission(false));
    document.getElementById('btn-opt7-explore').addEventListener('click', () => this.cb.onCompleteMission(true));
    document.getElementById('btn-res-explore').addEventListener('click', () => this.cb.onExploreColony());
    document.getElementById('btn-res-selfie').addEventListener('click', () => this.cb.onOpenSelfie());
    document.getElementById('btn-res-replay').addEventListener('click', () => this.cb.onStartMission());

    // Colony Map modal
    document.getElementById('btn-map-close').addEventListener('click', () => this.closeMap());
    document.getElementById('btn-map-core').addEventListener('click', () => {
      this.closeMap();
      this.openFlagEditor(CENTRAL_PLOT_CODE);
    });
    document.getElementById('btn-map-rover').addEventListener('click', () => {
      this.closeMap();
      this.cb.onTeleportGarden();
    });

    // Free Flag Designer modal
    document.getElementById('btn-flag-close').addEventListener('click', () => this.closeFlagEditor());
    document.getElementById('btn-flag-teleport').addEventListener('click', () => {
      if (this.activePlotCode) {
        const code = this.activePlotCode;
        this.closeFlagEditor();
        this.cb.onWalkToPlot(code);
      }
    });
    this.el.flagRemoveBtn.addEventListener('click', () => {
      if (!this.activePlotCode) return;
      this.cb.onClearFlag(this.activePlotCode);
      this.closeFlagEditor();
    });
    this.el.flagName.addEventListener('input', () => this.#refreshFlagPreview());
    this.el.flagSite.addEventListener('input', () => this.#refreshFlagPreview());
    this.el.flagTagline.addEventListener('input', () => this.#refreshFlagPreview());
    this.el.flagImageInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          this.draftCustomImage = reader.result;
          this.draftCustomImgEl = img;
          this.el.flagClearImgBtn.classList.remove('hidden');
          this.#refreshFlagPreview();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
    this.el.flagClearImgBtn.addEventListener('click', () => {
      this.draftCustomImage = null;
      this.draftCustomImgEl = null;
      this.el.flagClearImgBtn.classList.add('hidden');
      this.#refreshFlagPreview();
    });
    this.el.flagForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.activePlotCode) return;
      this.cb.onSaveFlag(this.activePlotCode, {
        name: this.el.flagName.value,
        tagline: this.el.flagTagline.value,
        website: this.el.flagSite.value,
        color: this.draftColor,
        emblem: this.draftEmblem,
        customImage: this.draftCustomImage,
      });
      this.closeFlagEditor();
    });

    // Selfie close
    document.getElementById('btn-selfie-close').addEventListener('click', () => this.cb.onCloseSelfie());
  }

  #buildFlagPickers() {
    this.el.flagSwatches.innerHTML = '';
    for (const c of FLAG_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mr-swatch';
      btn.style.background = c.hex;
      btn.title = c.label;
      btn.dataset.hex = c.hex;
      btn.addEventListener('click', () => {
        this.draftColor = c.hex;
        this.#syncFlagPickerClasses();
        this.#refreshFlagPreview();
      });
      this.el.flagSwatches.appendChild(btn);
    }

    this.el.flagEmblems.innerHTML = '';
    for (const em of FLAG_EMBLEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mr-emblem-pill';
      btn.textContent = em.label;
      btn.dataset.emblem = em.id;
      btn.addEventListener('click', () => {
        this.draftEmblem = em.id;
        this.draftCustomImage = null;
        this.draftCustomImgEl = null;
        this.el.flagClearImgBtn.classList.add('hidden');
        this.#syncFlagPickerClasses();
        this.#refreshFlagPreview();
      });
      this.el.flagEmblems.appendChild(btn);
    }
  }

  #syncFlagPickerClasses() {
    for (const btn of this.el.flagSwatches.children) {
      btn.classList.toggle('is-active', btn.dataset.hex === this.draftColor);
    }
    for (const btn of this.el.flagEmblems.children) {
      btn.classList.toggle('is-active', btn.dataset.emblem === this.draftEmblem);
    }
  }

  #refreshFlagPreview() {
    const draft = {
      name: this.el.flagName.value || 'MARS EXPLORER',
      tagline: this.el.flagTagline.value || 'Leaving our mark on Jezero Colony',
      website: this.el.flagSite.value || 'mars://jezero-commons',
      color: this.draftColor,
      emblem: this.draftEmblem,
    };
    const painted = renderFlagBannerCanvas(draft, this.draftCustomImgEl);
    const ctx = this.el.flagPreviewCanvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);
    ctx.drawImage(painted, 0, 0);
  }

  setLoadingProgress(ratio, label) {
    this.el.loadingFill.style.width = `${Math.round(ratio * 100)}%`;
    if (label) this.el.loadingLabel.textContent = label;
  }

  hideLoading() {
    this.el.loading.classList.add('hidden');
  }

  setPhase(phase, stats) {
    this.el.app.dataset.phase = phase;
    this.el.briefing.classList.toggle('hidden', phase !== 'briefing');
    this.el.flight.classList.toggle('hidden', phase !== 'flight');
    const isWorld = ['earth', 'cabin', 'launch', 'landing', 'airlock', 'mars', 'explore'].includes(phase);
    this.el.worldHud.classList.toggle('hidden', !isWorld);

    if (phase === 'briefing' && stats) {
      this.el.briefingBest.textContent = stats.bestTimeMs
        ? `Personal Best: ${formatMissionTime(stats.bestTimeMs)} · Runs Completed: ${stats.runs} · Total Science: ${stats.totalScience} PTS`
        : 'Open Colony Edition · Free Flag Planting & Mars Rover Exploration';
    }

    const isMars = phase === 'mars' || phase === 'explore';
    const isCinematic = phase === 'launch' || phase === 'landing';
    this.el.hudResources.classList.toggle('hidden', !isMars);
    this.el.btnRover.classList.toggle('hidden', !isMars);
    this.el.btnScan.classList.toggle('hidden', !isMars);
    this.el.btnMap.classList.toggle('hidden', !isMars);
    this.el.btnSelfie.classList.toggle('hidden', !isMars);
    this.el.hudCinematicWrap.classList.toggle('hidden', !isCinematic);
    this.el.btnInteract.classList.toggle('hidden', isCinematic);
    if (!isMars) {
      this.el.btnPlant.classList.add('hidden');
      this.el.flagHover.classList.add('hidden');
    }

    const copy = STAGE_COPY[phase];
    if (copy) {
      this.el.hudLocation.textContent = copy.location;
      this.el.hudObjTitle.textContent = copy.title;
      this.el.hudObjDetail.textContent = copy.detail;
    }

    this.el.hudKeyHelp.textContent = isMars
      ? 'WASD / Arrows Move · V Mars Rover · F Scan Site · E Interact · Space Plant/Replace Flag · Tab Map · Click Any Flag'
      : 'WASD / Arrows Move · E Interact · M Mute · Esc Pause';
  }

  setAudioState(enabled) {
    const label = enabled ? 'Audio: On' : 'Audio: Off';
    this.el.btnBriefingSound.textContent = `${label} (M)`;
    this.el.btnFlightSound.textContent = label;
    this.el.btnWorldSound.textContent = label;
    document.getElementById('chk-audio').checked = enabled;
  }

  addLog(title, detail) {
    this.logEntries.unshift({ title, detail });
    if (this.logEntries.length > 8) this.logEntries.pop();
    const html = this.logEntries
      .slice(0, 5)
      .map((entry) => `<li><b>${entry.title}</b> — ${entry.detail}</li>`)
      .join('');
    this.el.worldLogList.innerHTML = html;
    this.el.fltLogList.innerHTML = html;
  }

  clearLogs() {
    this.logEntries = [];
    this.el.worldLogList.innerHTML = '';
    this.el.fltLogList.innerHTML = '';
  }

  showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 3200);
  }

  updateFlightHud(run) {
    const p = flightProgress(run);
    const speedFactor = run.effectiveSpeedKmS / NOMINAL_SPEED_KM_S;
    const integrity = Math.min(100, Math.round(Math.min(1, speedFactor) * 100));

    this.el.fltDistance.textContent = intFmt.format(run.remainingDistanceKm);
    this.el.fltSpeed.textContent = decFmt.format(run.effectiveSpeedKmS);
    this.el.fltFuel.textContent = `${Math.round(run.fuel)}%`;
    this.el.fltFuelBar.style.width = `${Math.round(run.fuel)}%`;
    this.el.fltScience.textContent = `${run.science} PTS`;
    this.el.fltBeacons.textContent = `${run.scannedBeacons} / ${run.beacons.length} scanned`;
    this.el.fltImpacts.textContent = String(run.collisionCount).padStart(2, '0');
    this.el.fltProgressPct.textContent = `${(p * 100).toFixed(1)}%`;
    this.el.fltDays.textContent = decFmt.format(run.simulatedMissionDays);
    this.el.fltRouteFill.style.width = `${p * 100}%`;
    this.el.fltRouteShip.style.left = `${p * 100}%`;
    this.el.fltTimer.textContent = formatMissionTime(run.elapsedRealTimeMs);

    const sector = flightRegion(run);
    this.el.fltRegion.textContent =
      sector === 'earth' ? 'EARTH DEPARTURE' : sector === 'mars' ? 'MARS APPROACH' : 'DEEP SPACE TRANSFER';

    const recovering = integrity < 99;
    this.el.fltStatusDot.className = `mr-dot ${recovering ? 'mr-dot-warn' : 'mr-dot-ok'}`;
    this.el.fltStatus.textContent = run.ship.boosting
      ? 'AFTERBURNER BOOST ENGAGED · Burning Fuel'
      : recovering
        ? 'Impact detected · Restoring cruise velocity'
        : 'Cruise velocity nominal · Hold Shift to Boost · F to Scan';
    this.el.fltRecovery.textContent = `${integrity}%`;
    this.el.fltRecoveryBar.style.width = `${integrity}%`;
  }

  updateWorldHud({
    timeMs,
    cinematicProgress = 0,
    countdown = null,
    canInteract = false,
    actionLabel = 'Interact',
    nearPlotCode = null,
    nearbyFlagCode = null,
    nearbySite = null,
    inRover = false,
    o2 = 100,
    science = 0,
    scannedCount = 0,
    phase = 'earth',
  }) {
    this.el.hudTimer.textContent = formatMissionTime(timeMs);

    if (countdown !== null) {
      this.el.hudCountdown.textContent = String(countdown);
      this.el.hudCountdown.classList.remove('hidden');
    } else {
      this.el.hudCountdown.classList.add('hidden');
    }
    this.el.hudCinematicFill.style.width = `${Math.round(cinematicProgress * 100)}%`;

    this.el.btnInteract.disabled = !canInteract && !nearPlotCode && !nearbySite;
    if (nearbySite) {
      this.el.hudActionLabel.textContent = `Scan ${nearbySite.name}`;
    } else if (nearPlotCode) {
      this.el.hudActionLabel.textContent = `Inspect ${nearPlotCode}`;
    } else {
      this.el.hudActionLabel.textContent = actionLabel;
    }

    const isMars = phase === 'mars' || phase === 'explore';
    if (isMars) {
      this.el.hudO2.textContent = `${Math.round(o2)}%`;
      this.el.hudScience.textContent = `${science} PTS`;
      this.el.hudSites.textContent = `${scannedCount} / ${MARS_SURVEY_SITES.length}`;
      this.el.hudFlags.textContent = `${this.flagStore.claimedCount()} / 100`;
      this.el.btnRover.textContent = inRover ? 'Exit Rover (V)' : 'Drive Rover (V)';

      if (nearPlotCode) {
        const existing = this.flagStore.getFlag(nearPlotCode);
        const title = nearPlotCode === CENTRAL_PLOT_CODE ? 'Mars Base Flag' : nearPlotCode;
        this.el.hudObjTitle.textContent = existing ? `${title} · ${existing.name}` : `${title} · Open Plot`;
        this.el.hudObjDetail.textContent = existing
          ? 'Press Space or E to replace this flag with your own colony emblem for free.'
          : 'Open colony plot! Press Space or E to plant your flag for free.';
        this.el.btnPlant.classList.remove('hidden');
        this.el.hudPlantLabel.textContent = existing ? `Replace ${title}` : `Plant Flag (${title})`;
      } else if (nearbySite) {
        this.el.hudObjTitle.textContent = `Anomaly Signal: ${nearbySite.name}`;
        this.el.hudObjDetail.textContent = 'Press F or E to run spectrometer scan (+Science & +O2).';
        this.el.btnPlant.classList.add('hidden');
      } else {
        const copy = STAGE_COPY[phase];
        if (copy) {
          this.el.hudObjTitle.textContent = copy.title;
          this.el.hudObjDetail.textContent = copy.detail;
        }
        this.el.btnPlant.classList.add('hidden');
      }

      // Nearby flag banner preview card
      const flag = nearbyFlagCode ? this.flagStore.getFlag(nearbyFlagCode) : null;
      if (flag) {
        this.el.flagHover.classList.remove('hidden');
        this.el.flagHoverCode.textContent =
          nearbyFlagCode === CENTRAL_PLOT_CODE ? 'MARS-CORE · BASE FLAG (OPEN REPLACE)' : `${nearbyFlagCode} · COLONY FLAG`;
        this.el.flagHoverName.textContent = flag.name;
        this.el.flagHoverTagline.textContent = flag.tagline || 'Explorer marker on Jezero Colony';
        this.el.flagHoverSite.textContent = flag.website || 'Press Space to replace freely';
        const mini = renderFlagBannerCanvas(flag);
        const hCtx = this.el.flagHoverCanvas.getContext('2d');
        hCtx.clearRect(0, 0, 128, 64);
        hCtx.drawImage(mini, 0, 0, 128, 64);
      } else {
        this.el.flagHover.classList.add('hidden');
      }
    }
  }

  openPause(show) {
    this.el.pauseModal.classList.toggle('hidden', !show);
  }

  openOpt7(show) {
    this.el.opt7Modal.classList.toggle('hidden', !show);
  }

  openResults(summary) {
    if (!summary) {
      this.el.resultsModal.classList.add('hidden');
      return;
    }
    const { result, isBest } = summary;
    const clean = result.collisionCount === 0;
    document.getElementById('res-headline').textContent = 'Mission Complete — Welcome to Mars';
    document.getElementById('res-badge').textContent = clean
      ? 'Clean Flight · Zero Impacts'
      : `Completed · ${result.collisionCount} Impact${result.collisionCount === 1 ? '' : 's'}`;
    document.getElementById('res-time').textContent = formatMissionTime(result.timeMs);
    document.getElementById('res-new-best').classList.toggle('hidden', !isBest);
    document.getElementById('res-distance').textContent = `${intFmt.format(result.distanceKm)} km`;
    document.getElementById('res-impacts').textContent = String(result.collisionCount);
    document.getElementById('res-speed').textContent = `${decFmt.format(result.averageSpeedKmS)} km/s`;
    document.getElementById('res-science').textContent = `${result.science} PTS`;
    this.el.resultsModal.classList.remove('hidden');
  }

  openMap(scannedSites) {
    this.el.mapGrid.innerHTML = '';
    for (const p of this.flagStore.plots) {
      if (p.isCentral) continue;
      const flag = this.flagStore.getFlag(p.code);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `mr-plot-cell ${flag ? 'is-claimed' : ''}`;
      cell.textContent = p.code.slice(5);
      cell.title = flag ? `${p.code}: ${flag.name} (Click to inspect or replace)` : `${p.code}: Open plot (Click to plant flag)`;
      cell.addEventListener('click', () => {
        this.closeMap();
        this.openFlagEditor(p.code);
      });
      this.el.mapGrid.appendChild(cell);
    }

    this.el.mapSitesList.innerHTML = '';
    for (const site of MARS_SURVEY_SITES) {
      const done = scannedSites.has(site.id);
      const li = document.createElement('li');
      li.innerHTML = `
        <div>
          <strong>${site.name}</strong>
          <small>${site.sector} · +${site.rewardSamples} Science / +${site.rewardO2}% O2</small>
        </div>
        ${done ? '<span class="mr-site-done">SCANNED ✓</span>' : '<button type="button" class="mr-btn mr-btn-sm mr-btn-cyan">Set Pin</button>'}
      `;
      const btn = li.querySelector('button');
      if (btn) {
        btn.addEventListener('click', () => {
          this.closeMap();
          this.cb.onSetWaypoint(site);
        });
      }
      this.el.mapSitesList.appendChild(li);
    }
    this.el.mapModal.classList.remove('hidden');
  }

  closeMap() {
    this.el.mapModal.classList.add('hidden');
  }

  isMapOpen() {
    return !this.el.mapModal.classList.contains('hidden');
  }

  openFlagEditor(code) {
    this.activePlotCode = code;
    const existing = this.flagStore.getFlag(code);
    const isCore = code === CENTRAL_PLOT_CODE;

    this.el.flagModalCode.textContent = isCore
      ? 'MARS-CORE · CENTRAL MARS BASE FLAG'
      : `${code} · VISITOR GARDEN PLOT`;
    this.el.flagModalTitle.textContent = existing
      ? `Replace Flag on ${isCore ? 'Mars Base Core' : code}`
      : `Plant Your Flag on ${code}`;
    this.el.flagModalStatus.textContent = existing
      ? `Currently flying "${existing.name}" — Open Colony mode lets any explorer customize or replace it freely.`
      : 'Open plot — claim it immediately with zero payment, custom banner colors, crests, or logo!';

    this.el.flagName.value = existing?.name || '';
    this.el.flagTagline.value = existing?.tagline || '';
    this.el.flagSite.value = existing?.website || '';
    this.draftColor = existing?.color || FLAG_COLORS[0].hex;
    this.draftEmblem = existing?.emblem || FLAG_EMBLEMS[0].id;
    this.draftCustomImage = existing?.customImage || null;
    this.draftCustomImgEl = null;

    if (this.draftCustomImage) {
      const img = new Image();
      img.onload = () => {
        this.draftCustomImgEl = img;
        this.#refreshFlagPreview();
      };
      img.src = this.draftCustomImage;
      this.el.flagClearImgBtn.classList.remove('hidden');
    } else {
      this.el.flagClearImgBtn.classList.add('hidden');
    }

    this.el.flagRemoveBtn.classList.toggle('hidden', !existing || isCore);
    this.#syncFlagPickerClasses();
    this.#refreshFlagPreview();
    this.el.flagModal.classList.remove('hidden');
  }

  closeFlagEditor() {
    this.activePlotCode = null;
    this.el.flagModal.classList.add('hidden');
  }

  isAnyModalOpen() {
    return (
      !this.el.pauseModal.classList.contains('hidden') ||
      !this.el.opt7Modal.classList.contains('hidden') ||
      !this.el.resultsModal.classList.contains('hidden') ||
      !this.el.mapModal.classList.contains('hidden') ||
      !this.el.flagModal.classList.contains('hidden') ||
      !this.el.selfieModal.classList.contains('hidden')
    );
  }
}
