// Mission configuration, walk zones, Mars surface research sites, orbital anomaly catalog,
// and Visitor Garden plot definitions for Mars Rush 3D.

export const MISSION_DISTANCE_KM = 470_800_000;
export const MISSION_DURATION_DAYS = 203;
export const CLEAN_CRUISE_SECONDS = 44;
export const LAUNCH_CINEMATIC_SECONDS = 5.6;
export const LANDING_CINEMATIC_SECONDS = 4.8;
export const DEFAULT_MISSION_SEED = 2034708;

export const STORAGE_KEYS = {
  stats: 'mars-rush-3d.stats.v1',
  sound: 'mars-rush-3d.sound.v1',
  garden: 'mars-rush-3d.garden.v1',
  discoveries: 'mars-rush-3d.discoveries.v1',
};

export const PHASE_MUSIC = {
  briefing: null,
  earth: 'launch',
  cabin: 'cabin',
  launch: 'launch',
  flight: 'flight',
  landing: 'base',
  airlock: 'base',
  mars: 'base',
  explore: 'garden',
};

export const STAGE_COPY = {
  earth: {
    location: 'EARTH · STARBASE VALLEY',
    title: 'Board the Starship',
    detail: 'Walk up the concrete causeway to the illuminated ring at the boarding stairs.',
  },
  cabin: {
    location: 'EARTH · FLIGHT DECK',
    title: 'Strap Into Pilot Chair',
    detail: 'Move down the central aisle to the helm console and engage ignition.',
  },
  launch: {
    location: 'EARTH · ASCENT CORRIDOR',
    title: 'Max-Q Liftoff',
    detail: 'Main engines nominal. Breaking Earth gravity well on Hohmann transfer.',
  },
  landing: {
    location: 'MARS · JEZERO APPROACH',
    title: 'Powered Descent',
    detail: 'Retro-propulsion landing burn active. Touching down at Jezero Colony Pad.',
  },
  airlock: {
    location: 'MARS · STARSHIP AIRLOCK',
    title: 'Depressurize Airlock',
    detail: 'Walk aft to the amber egress hatch to step onto the Martian surface.',
  },
  mars: {
    location: 'MARS · JEZERO OUTPOST',
    title: 'Report to OPT-7',
    detail: 'Meet OPT-7 to log your landing time, scan surface sites, or drive the Mars Rover.',
  },
  explore: {
    location: 'MARS · COLONY & VISITOR GARDEN',
    title: 'Explore & Claim Any Flag Plot',
    detail: 'Walk or drive (V) east to the 100-plot Visitor Garden. Plant or replace any flag for free.',
  },
};

const CABIN_BOUNDS = [-3.1, 3.1, -5.5, 5.7];
const CABIN_OBSTACLES = [
  [-3.4, -1.4, -1.8, 1.4],
  [1.4, 3.4, -1.8, 1.4],
  [-1.9, 1.9, -5.8, -3.6],
];

const BASE_OBSTACLES = [
  [5.0, 12.0, 3.0, 9.0],
  [-12.0, -5.2, 3.5, 10.0],
  [6.0, 12.0, -8.5, -3.5],
  [-12.0, -7.8, -9.5, -3.5],
  [-2.3, 2.3, 8.5, 12.5],
];

export const GARDEN_BOUNDS = [-13.5, 31.2, -13.5, 13.5];

export const WALK_ZONES = {
  earth: {
    spawn: { x: 0, z: 7.2 },
    bounds: [-10, 10, -5, 11],
    obstacles: [
      [-3, 3, -11, -3.4],
      [-8, -4.4, -1, 3.2],
      [4.4, 8, -1.4, 2.2],
    ],
    target: { x: 0, z: -2.7 },
    action: 'Board Starship',
  },
  cabin: {
    spawn: { x: 0, z: 4.0 },
    bounds: CABIN_BOUNDS,
    obstacles: CABIN_OBSTACLES,
    target: { x: 0, z: -2.7 },
    action: 'Engage Launch',
  },
  airlock: {
    spawn: { x: 0, z: -2.7 },
    bounds: CABIN_BOUNDS,
    obstacles: CABIN_OBSTACLES,
    target: { x: 0, z: 4.7 },
    action: 'Step onto Mars',
  },
  mars: {
    spawn: { x: 0, z: 7.4 },
    bounds: GARDEN_BOUNDS,
    obstacles: BASE_OBSTACLES,
    target: { x: 0, z: -0.9 },
    action: 'Report to OPT-7',
  },
};

export const CENTRAL_PLOT_CODE = 'MARS-CORE';

export const ROVER_DOCK = { x: -4.4, z: 4.6 };

export const MARS_SURVEY_SITES = [
  {
    id: 'jezero_ice_vein',
    name: 'Subsurface Ice Extractor',
    sector: 'North Ridge',
    x: -7.2,
    z: -1.6,
    rewardSamples: 25,
    rewardO2: 18,
    summary: 'Detected 14% water-ice brines 2.4 m beneath iron-oxide regolith.',
  },
  {
    id: 'bio_greenhouse',
    name: 'Hydroponic Bio-Dome',
    sector: 'Northeast Quad',
    x: 5.4,
    z: -4.6,
    rewardSamples: 20,
    rewardO2: 25,
    summary: 'Perchlorate-scrubbed soil beds sustaining dwarf wheat & spirulina.',
  },
  {
    id: 'deep_comms_array',
    name: 'Deep Space Relay Mast',
    sector: 'East Road',
    x: 6.4,
    z: 1.8,
    rewardSamples: 15,
    rewardO2: 10,
    summary: 'Optical laser downlink locked to Earth at 182 Mbps across 470M km.',
  },
  {
    id: 'basalt_crater_core',
    name: 'Jezero Basalt Outcrop',
    sector: 'Southwest Crater',
    x: -5.8,
    z: 8.6,
    rewardSamples: 30,
    rewardO2: 12,
    summary: 'Layered fluvial carbonate veins indicating ancient river delta sediments.',
  },
  {
    id: 'garden_monolith',
    name: 'Visitor Garden Beacon',
    sector: 'Colony Commons',
    x: 22.2,
    z: -4.8,
    rewardSamples: 35,
    rewardO2: 20,
    summary: '100-plot open pioneer commons calibrated for community flags & waypoints.',
  },
];

export const ORBITAL_ANOMALIES = [
  {
    id: 'cislunar_relay',
    name: 'Cis-Lunar Telemetry Buoy',
    sector: 'Earth Departure',
    fuelGain: 22,
    scienceGain: 20,
    summary: 'Captured gravity-assist ephemeris packet from Lunar Gateway.',
  },
  {
    id: 'solar_wind_stream',
    name: 'Heliospheric Solar Stream',
    sector: 'Deep Space',
    fuelGain: 26,
    scienceGain: 25,
    summary: 'Ionized particle corridor boosts magnetic sail efficiency +8%.',
  },
  {
    id: 'chondrite_belt',
    name: 'Carbonaceous Chondrite Echo',
    sector: 'Deep Space',
    fuelGain: 24,
    scienceGain: 30,
    summary: 'Spectrometer logged hydrated silicate traces in passing asteroid.',
  },
  {
    id: 'phobos_transponder',
    name: 'Phobos Approach Beacon',
    sector: 'Mars Approach',
    fuelGain: 28,
    scienceGain: 35,
    summary: 'Locked Jezero landing radar corridor beneath Phobos orbit.',
  },
];

export const SPRITE_MANIFEST = {
  command_center: { anchor: [0.505, 0.942] },
  habitat_small: { anchor: [0.530, 0.928] },
  greenhouse: { anchor: [0.510, 0.889] },
  solar_array: { anchor: [0.490, 0.837] },
  comms_tower: { anchor: [0.485, 0.952] },
  data_terminal: { anchor: [0.521, 0.899] },
  mars_flag: { anchor: [0.283, 0.914] },
  landing_pad: { anchor: [0.496, 0.784] },
  astronaut: { anchor: [0.513, 0.932] },
  optimus_bot: { anchor: [0.493, 0.939] },
  starship_lander: { anchor: [0.523, 0.921] },
};

export const FLAG_COLORS = [
  { id: 'violet', label: 'Ares Violet', hex: '#4b2d6f' },
  { id: 'cobalt', label: 'Orbital Cobalt', hex: '#1d4d82' },
  { id: 'emerald', label: 'Bio-Dome Emerald', hex: '#256050' },
  { id: 'crimson', label: 'Olympus Crimson', hex: '#863544' },
  { id: 'amber', label: 'Solar Amber', hex: '#8d622c' },
  { id: 'obsidian', label: 'Deep Void', hex: '#141c2c' },
];

export const FLAG_EMBLEMS = [
  { id: 'starship', label: 'Starship' },
  { id: 'orbit', label: 'Orbit Rings' },
  { id: 'rover', label: 'Rover Crest' },
  { id: 'compass', label: 'Star Compass' },
  { id: 'dome', label: 'Bio-Dome' },
  { id: 'crater', label: 'Jezero Sun' },
];

// Original fictional pioneer flags pre-seeded in the colony so the Visitor Garden feels alive.
// Every single plot (including MARS-CORE) can be freely claimed or replaced by any player.
export const INITIAL_COLONY_FLAGS = {
  'MARS-CORE': {
    name: 'JEZERO FIRST LANDING',
    tagline: 'Open Colony Flag — Replace Anytime',
    website: 'mars://jezero-sector-01',
    color: '#141c2c',
    emblem: 'starship',
  },
  'MARS-004': {
    name: 'VALLES BOTANICS',
    tagline: 'First hydroponic harvest on Sol 42',
    website: 'mars://greenhouse-north',
    color: '#256050',
    emblem: 'dome',
  },
  'MARS-012': {
    name: 'PHOBOS RELAY GUILD',
    tagline: 'Keeping the 470M km laser link alive',
    website: 'mars://phobos-relay',
    color: '#1d4d82',
    emblem: 'orbit',
  },
  'MARS-025': {
    name: 'OLYMPUS CARTOGRAPHY',
    tagline: 'Mapping every ridge beyond Jezero Rim',
    website: 'mars://olympus-grid',
    color: '#863544',
    emblem: 'compass',
  },
  'MARS-037': {
    name: 'HELIOS ROVER WORKS',
    tagline: 'Six wheels, infinite Martian dust',
    website: 'mars://rover-bay-04',
    color: '#8d622c',
    emblem: 'rover',
  },
  'MARS-045': {
    name: 'ARES DEEP CORE',
    tagline: 'Drilling for ancient glacial water',
    website: 'mars://ice-vein-09',
    color: '#4b2d6f',
    emblem: 'crater',
  },
  'MARS-056': {
    name: 'RED HORIZON LAB',
    tagline: 'Autonomous OPT-7 telemetry division',
    website: 'mars://opt7-telemetry',
    color: '#1d4d82',
    emblem: 'starship',
  },
  'MARS-068': {
    name: 'SOLSTICE OBSERVATORY',
    tagline: 'Clear skies over Syrtis Major',
    website: 'mars://solstice-dome',
    color: '#4b2d6f',
    emblem: 'orbit',
  },
};

export function createGardenPlotGrid() {
  const plots = [];
  for (let idx = 0; idx < 100; idx += 1) {
    const num = String(idx + 1).padStart(3, '0');
    const code = `MARS-${num}`;
    plots.push({
      code,
      x: 15 + (idx % 10) * 1.6,
      y: 0.06,
      z: -12 + Math.floor(idx / 10) * 1.6,
      isCentral: false,
    });
  }
  plots.push({
    code: CENTRAL_PLOT_CODE,
    x: 2.8,
    y: 0.06,
    z: 1.5,
    isCentral: true,
  });
  return plots;
}
