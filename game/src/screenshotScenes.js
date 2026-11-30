// The game's state and its deterministic screenshot scenes. A scene is a
// fixed world, sailed forward a fixed number of steps and frozen, so the
// screenshots are byte-identical renders of the game's own code every time.

import { BEST_KEY, ECONOMY, PLAYER, SHOT_SIM_SECONDS, STEP } from './config.js';
import { createRandom, clamp } from './random.js';
import { buildWorld, updateWind, collideIslands, clampToWorld } from './world.js';
import { createPlayerShip, updatePlayerShip } from './playerShip.js';
import { createEnemyShip, updateEnemyShip } from './enemyShips.js';
import { createCannonballs, fireBroadside, updateCannonballs } from './cannons.js';

export function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // No storage in this browser: the voyage is still worth sailing.
  }
}

export function createGameState(seed) {
  return {
    seed,
    mode: 'title',
    world: buildWorld(seed),
    player: createPlayerShip(1600, 1200),
    enemies: [],
    balls: createCannonballs(),
    particles: [],
    loot: [],
    time: 0,
    score: { doubloons: 0, sunk: 0 },
    notoriety: 0,
    spawnTimer: 8,
    toasts: [],
    tradePort: null,
    showHelp: false,
    dockToastAt: -10,
    best: loadBest(),
    cam: { x: 0, y: 0 },
    random: createRandom(seed ^ 0x51ed),
  };
}

export function updateCamera(state) {
  const { player } = state;
  state.cam.x = clamp(player.x - 640, 0, 3200 - 1280);
  state.cam.y = clamp(player.y - 360, 0, 2400 - 720);
}

export function addParticle(state, kind, x, y, r, life) {
  state.particles.push({ kind, x, y, r, life, maxLife: life });
}

export function updateParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

function stepWorld(state, input, dt) {
  const { world, player } = state;
  updateWind(world.wind, dt, state.random);
  updatePlayerShip(player, input, world.wind, world, dt);
  if (collideIslands(world, player, 30)) {
    player.speed *= 0.4;
  }
  clampToWorld(player, 30);
  for (const enemy of state.enemies) {
    if (enemy.sunk) continue;
    const fire = updateEnemyShip(enemy, player, world.wind, dt, state.random);
    if (fire) fireBroadside(state.balls, enemy, fire === 'fire-port' ? -1 : 1, state.random);
    if (collideIslands(world, enemy, 26)) enemy.speed *= 0.4;
    clampToWorld(enemy, 26);
  }
  updateCannonballs(state.balls, dt);
  updateParticles(state, dt);
  updateCamera(state);
}

/** Sail the player forward with no input and no hunters about: the sea
 * does the sailing. Enemies are placed afterwards, at fixed offsets from
 * where the player ends up, so the composition is exact. */
function driftPlayer(state, seconds, heading) {
  const idle = { left: false, right: false, sailUp: false, sailDown: false };
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (heading !== undefined) state.player.heading = heading;
    stepWorld(state, idle, STEP);
    state.time += STEP;
  }
}

/** Let cannonballs fly for a fraction of a second without moving the
 * ships, so a broadside is caught mid-flight exactly where placed. */
function flyBalls(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    updateCannonballs(state.balls, STEP);
    state.time += STEP;
  }
}

/**
 * One frozen frame for a screenshot. name is one of:
 * voyage — the cover: ship under sail, crew & cargo panel, an enemy sail on
 *   the horizon and the cannon arc on the water, all in one frame.
 * broadside — a broadside mid-flight: balls, splash, smoke, a brig reeling.
 * trade — docked at Gullhaven, the harbourmaster's panel open.
 * storm — a squall, a galleon looming out of the rain.
 */
export function buildShotScene(name, seed = 1) {
  const state = createGameState(seed);
  state.mode = 'play';
  const { world, player } = state;
  const random = createRandom(seed * 7919 + 13);
  // A steady easterly so every scene sails well down the open north band.
  world.wind.dir = 0.15;
  world.wind.targetDir = 0.15;
  world.wind.strength = 0.8;
  world.wind.targetStrength = 0.8;

  if (name === 'trade') {
    const island = world.islands[0]; // Gullhaven
    player.x = island.x + island.r + 64;
    player.y = island.y - 30;
    player.heading = Math.PI * 0.85;
    player.sail = 0;
    player.speed = 0;
    player.cargo = { rum: 6, spice: 3, silk: 1 };
    player.doubloons = 214;
    state.tradePort = island.port; // the harbourmaster's desk: name + prices
    state.mode = 'trade';
    state.time = 4;
    // Frame the ship left of the trade panel, the island behind her.
    state.cam.x = player.x - 300;
    state.cam.y = player.y - 200;
    return state;
  }

  if (name === 'storm') {
    player.x = 800;
    player.y = 1100;
    player.heading = 0.7;
    world.wind.dir = 0.7;
    world.wind.targetDir = 0.7;
    world.wind.strength = 1.0;
    world.wind.squall = 18;
    driftPlayer(state, 6, 0.7);
    const galleon = createEnemyShip('galleon', player.x + 330, player.y - 240, random);
    galleon.heading = Math.PI * 0.8;
    state.enemies.push(galleon);
    player.aimSide = 1;
    player.aimTime = state.time;
    for (let i = 0; i < 26; i++) {
      addParticle(state, 'rain', player.x + (random() - 0.5) * 900, player.y + (random() - 0.5) * 600, 1, 0.5);
    }
    updateCamera(state);
    return state;
  }

  if (name === 'broadside') {
    player.x = 500;
    player.y = 1250;
    player.heading = 0.15;
    driftPlayer(state, 6, 0.15);
    // The brig rides abeam to starboard, inside the arc: the broadside
    // flies south across open water, straight at her.
    const brig = createEnemyShip('brig', player.x + 53, player.y + 280, random);
    brig.heading = 3.0;
    brig.hull = 34;
    state.enemies.push(brig);
    player.aimSide = 1;
    player.aimTime = state.time;
    player.reload = 1.8;
    fireBroadside(state.balls, player, 1, random);
    flyBalls(state, 0.35);
    brig.hitFlash = 0.3;
    addParticle(state, 'smoke', brig.x - 20, brig.y - 10, 14, 1.4);
    addParticle(state, 'smoke', brig.x + 10, brig.y + 6, 10, 1.2);
    // Splashes where the shot is falling, along the arc.
    const arcDir = { x: Math.cos(player.heading + Math.PI / 2), y: Math.sin(player.heading + Math.PI / 2) };
    addParticle(state, 'splash', player.x + arcDir.x * 200, player.y + arcDir.y * 200, 8, 0.9);
    addParticle(state, 'splash', player.x + arcDir.x * 300, player.y + arcDir.y * 300, 8, 0.9);
    updateCamera(state);
    return state;
  }

  // voyage: the cover. Down the open north band, a sloop crossing ahead
  // and a brig astern, the starboard arc drawn on the water.
  player.x = 300;
  player.y = 1050;
  player.heading = 0.15;
  driftPlayer(state, 6, 0.15);
  const sloop = createEnemyShip('sloop', player.x + 293, player.y - 222, random);
  sloop.heading = 2.6;
  state.enemies.push(sloop);
  const brigFar = createEnemyShip('brig', player.x - 300, player.y + 300, random);
  brigFar.heading = -0.4;
  state.enemies.push(brigFar);
  player.aimSide = 1;
  player.aimTime = state.time;
  updateCamera(state);
  return state;
}
