// Every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. The world is a 3200x2400 charted sea.

export const FIELD = { width: 1280, height: 720 };

export const WORLD = { width: 3200, height: 2400 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Seconds a screenshot scene simulates before its frame is frozen. */
export const SHOT_SIM_SECONDS = 9;

export const PALETTE = {
  seaDeep: '#0b3342',
  sea: '#0f4a5e',
  seaShallow: '#17707f',
  seaFoam: '#bfe8dd',
  sand: '#d9b77c',
  palm: '#2e6b3a',
  rock: '#5d5a52',
  woodDark: '#4a3220',
  wood: '#6b4a2f',
  parchment: '#f2e3c0',
  parchmentDark: '#d9c69a',
  ink: '#1d2b33',
  sail: '#f7f2e2',
  sailShade: '#d8cdb2',
  flagRed: '#c0392b',
  flagBlack: '#22201e',
  gold: '#e8b64c',
  hullPlayer: '#7a4a26',
  hullEnemy: '#3d3a35',
  cannonIron: '#2c2f33',
  danger: '#d64541',
  ok: '#4caf7d',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Goods traded at ports. price is the base doubloon price per unit. */
export const GOODS = [
  { id: 'rum', name: 'Rum', price: 12, icon: '◉' },
  { id: 'spice', name: 'Spice', price: 28, icon: '✦' },
  { id: 'silk', name: 'Silk', price: 45, icon: '❖' },
];

export const PLAYER = {
  hullMax: 100,
  crewMax: 24,
  crewStart: 12,
  ballsMax: 40,
  ballsStart: 20,
  doubloonsStart: 120,
  turnRate: 1.5, // radians per second at full speed
  maxSpeed: 170, // px per second, full sail running with the wind
  accel: 90,
  sailLevels: 3, // 0 furled, 1 half, 2 full
  reloadSeconds: 2.4,
  ballsPerBroadside: 5,
  ballSpeed: 520,
  ballRange: 460,
  ballDamage: 9,
  ramDamage: 12,
};

/** Enemy ship types, weakest to strongest. */
export const ENEMY_TYPES = {
  sloop: { name: 'Sloop', hull: 30, speed: 150, turnRate: 1.9, reload: 3.4, balls: 3, damage: 5, reward: 40, crew: 6 },
  brig: { name: 'Brig', hull: 55, speed: 125, turnRate: 1.5, reload: 3.0, balls: 4, damage: 7, reward: 80, crew: 10 },
  galleon: { name: 'Galleon', hull: 95, speed: 95, turnRate: 1.1, reload: 2.6, balls: 6, damage: 10, reward: 160, crew: 16 },
};

export const ECONOMY = {
  crewHireCost: 15,
  repairCostPerHull: 2,
  ballCost: 3,
  cargoCapacity: 24, // units of cargo, shared across goods
  dockRadius: 170,
};

export const WIND = {
  minStrength: 0.35,
  maxStrength: 1.0,
  shiftSeconds: 26, // wind veers toward a new heading this often
};

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'saltwind.best';
