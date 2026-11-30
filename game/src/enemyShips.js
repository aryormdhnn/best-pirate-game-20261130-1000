// Enemy sails: sloops, brigs and galleons that hunt the player, keep a
// broadside bearing and fire when their guns bear.

import { ENEMY_TYPES } from './config.js';
import { angleDiff, clamp, range, wrapAngle } from './random.js';
import { windFactor } from './world.js';

let nextId = 1;

export function createEnemyShip(typeId, x, y, random) {
  const type = ENEMY_TYPES[typeId];
  return {
    id: nextId++,
    kind: 'enemy',
    type: typeId,
    name: type.name,
    x, y,
    heading: random() * Math.PI * 2,
    speed: 0,
    hull: type.hull,
    hullMax: type.hull,
    crew: type.crew,
    reload: range(random, 1, type.reload),
    reloadMax: type.reload,
    fireSide: 0,
    hitFlash: 0,
    wake: 0,
    sunk: false,
    sinkTime: 0,
  };
}

/** Spawn a ship just off the player's view, on the horizon. */
export function spawnEnemyAtHorizon(player, typeId, random, fieldW, fieldH) {
  const a = random() * Math.PI * 2;
  const dist = Math.hypot(fieldW, fieldH) / 2 + range(random, 120, 260);
  return createEnemyShip(typeId, player.x + Math.cos(a) * dist, player.y + Math.sin(a) * dist, random);
}

/**
 * Steer toward the player until gun range, then turn to a broadside bearing
 * and fire. Returns 'fire-port' | 'fire-starboard' | null when a broadside
 * is ready on that side.
 */
export function updateEnemyShip(enemy, player, wind, dt, random) {
  const type = ENEMY_TYPES[enemy.type];
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  const bearing = Math.atan2(dy, dx);
  const gunRange = 430;

  let desired;
  if (dist > gunRange) {
    desired = bearing; // close the distance, bow on
  } else {
    // Hold a broadside: sail across the player's bow, guns to bear.
    const side = Math.sin(wrapAngle(bearing - enemy.heading)) >= 0 ? 1 : -1;
    desired = wrapAngle(bearing + side * Math.PI * 0.55);
  }
  const turn = clamp(angleDiff(enemy.heading, desired), -1, 1);
  const way = clamp(Math.abs(enemy.speed) / 50, 0.2, 1);
  enemy.heading = wrapAngle(enemy.heading + turn * type.turnRate * way * dt);
  const target = type.speed * windFactor(enemy.heading, wind) * 0.9;
  enemy.speed += clamp(target - enemy.speed, -70 * dt, 70 * dt);
  enemy.x += Math.cos(enemy.heading) * enemy.speed * dt;
  enemy.y += Math.sin(enemy.heading) * enemy.speed * dt;
  enemy.wake += dt * Math.abs(enemy.speed);
  if (enemy.reload > 0) enemy.reload -= dt;
  if (enemy.hitFlash > 0) enemy.hitFlash -= dt;

  if (enemy.reload <= 0 && dist < gunRange + 40) {
    // A gun bears when the player sits abeam of the enemy.
    const rel = Math.abs(wrapAngle(bearing - enemy.heading));
    if (rel > Math.PI * 0.32 && rel < Math.PI * 0.68) {
      const side = wrapAngle(bearing - enemy.heading) > 0 ? 1 : -1;
      enemy.reload = type.reload * (0.9 + random() * 0.3);
      return side > 0 ? 'fire-starboard' : 'fire-port';
    }
  }
  return null;
}

export function damageEnemyShip(enemy, amount) {
  enemy.hull = Math.max(0, enemy.hull - amount);
  enemy.hitFlash = 0.3;
  if (enemy.hull <= 0 && !enemy.sunk) {
    enemy.sunk = true;
    enemy.sinkTime = 0;
  }
}
