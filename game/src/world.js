// The charted sea: islands, ports and the wind. Everything is placed from
// the seed, so the same seed always charts the same sea.

import { WORLD, WIND } from './config.js';
import { createRandom, range, wrapAngle } from './random.js';

/** Island names are invented for this game, never borrowed. */
const ISLAND_NAMES = [
  'Gullhaven', 'Crab Cay', 'Saltmarket', 'Skull Rock', 'Rum Barrel Isle',
  'Tidewater', 'Parrot Point',
];

export function buildWorld(seed) {
  const random = createRandom(seed);
  const islands = [];
  const spots = [
    { x: 560, y: 480 }, { x: 2650, y: 420 }, { x: 1600, y: 1150 },
    { x: 700, y: 1950 }, { x: 2600, y: 1900 }, { x: 1500, y: 2050 },
    { x: 2350, y: 1250 },
  ];
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const r = range(random, 120, 210);
    const palms = [];
    const palmCount = 3 + Math.floor(random() * 4);
    for (let p = 0; p < palmCount; p++) {
      const a = random() * Math.PI * 2;
      const d = r * range(random, 0.25, 0.8);
      palms.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, lean: range(random, -0.4, 0.4) });
    }
    islands.push({
      x: s.x + range(random, -60, 60),
      y: s.y + range(random, -60, 60),
      r,
      name: ISLAND_NAMES[i],
      palms,
      // A port sits on the first three islands; the rest are wild.
      port: i < 3 ? { name: ISLAND_NAMES[i], priceMod: {} } : null,
    });
  }
  // Each port pays best for one good and worst for another: sail between
  // ports and the cargo earns its keep.
  const goods = ['rum', 'spice', 'silk'];
  const ports = islands.filter((is) => is.port);
  ports.forEach((island, i) => {
    island.port.priceMod[goods[i % 3]] = 1.35;
    island.port.priceMod[goods[(i + 1) % 3]] = 0.8;
    island.port.priceMod[goods[(i + 2) % 3]] = 1.0;
  });
  return { seed, islands, ports, wind: createWind(seed ^ 0x9e3779b9) };
}

export function createWind(seed) {
  const random = createRandom(seed);
  const wind = {
    dir: range(random, 0, Math.PI * 2),
    targetDir: 0,
    strength: range(random, 0.55, 0.85),
    targetStrength: 0.7,
    timer: WIND.shiftSeconds,
    squall: 0, // seconds of squall left; a squall doubles the wind
    squallTimer: range(random, 70, 110),
  };
  wind.targetDir = wind.dir;
  wind.targetStrength = wind.strength;
  return wind;
}

export function updateWind(wind, dt, random) {
  wind.timer -= dt;
  if (wind.timer <= 0) {
    wind.timer = WIND.shiftSeconds;
    wind.targetDir = wind.dir + range(random, -1.1, 1.1);
    wind.targetStrength = range(random, WIND.minStrength, WIND.maxStrength);
  }
  wind.dir = wrapAngle(wind.dir + wrapAngle(wind.targetDir - wind.dir) * Math.min(1, dt * 0.25));
  wind.strength += (wind.targetStrength - wind.strength) * Math.min(1, dt * 0.25);
  wind.squallTimer -= dt;
  if (wind.squallTimer <= 0) {
    wind.squall = 18;
    wind.squallTimer = range(random, 80, 130);
  }
  if (wind.squall > 0) wind.squall -= dt;
}

/** How fast a ship sails: full speed running with the wind, a crawl dead
 * into it. Returns 0.25 (in irons) to 1.0 (running free). */
export function windFactor(heading, wind) {
  const off = Math.abs(wrapAngle(heading - wind.dir));
  // cos: 1 with the wind, 0 abeam, -1 dead into it.
  const c = Math.cos(off);
  const gust = wind.squall > 0 ? 1.25 : 1;
  return Math.max(0.22, 0.35 + 0.65 * c) * wind.strength * gust;
}

/** The nearest port within docking distance of a point, or null. */
export function portInReach(world, x, y, radius) {
  for (const island of world.ports) {
    const dx = x - island.x;
    const dy = y - island.y;
    if (Math.hypot(dx, dy) < island.r + radius) return island;
  }
  return null;
}

/** Push a circle out of every island it overlaps; returns true on a bump. */
export function collideIslands(world, body, radius) {
  let bumped = false;
  for (const island of world.islands) {
    const dx = body.x - island.x;
    const dy = body.y - island.y;
    const d = Math.hypot(dx, dy);
    const min = island.r + radius;
    if (d < min && d > 0.01) {
      body.x = island.x + (dx / d) * min;
      body.y = island.y + (dy / d) * min;
      bumped = true;
    }
  }
  return bumped;
}

export function clampToWorld(body, margin) {
  body.x = Math.max(margin, Math.min(WORLD.width - margin, body.x));
  body.y = Math.max(margin, Math.min(WORLD.height - margin, body.y));
}
