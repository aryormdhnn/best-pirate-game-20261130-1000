// The player's ship: helm, sails, crew, cargo and hull. Speed answers the
// wind: trim the sails and mind your point of sail.

import { PLAYER, ECONOMY } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { windFactor } from './world.js';

export function createPlayerShip(x, y) {
  return {
    kind: 'player',
    x, y,
    heading: -Math.PI / 2, // north, up the chart
    speed: 0,
    sail: 2, // 0 furled, 1 half, 2 full
    hull: PLAYER.hullMax,
    crew: PLAYER.crewStart,
    morale: 80, // 0..100; low morale slows reloads and turning
    balls: PLAYER.ballsStart,
    doubloons: PLAYER.doubloonsStart,
    cargo: { rum: 4, spice: 0, silk: 0 },
    reload: 0,
    aimSide: 0, // -1 port, 1 starboard, 0 none: which arc is drawn
    hitFlash: 0,
    wake: 0,
  };
}

export function cargoUsed(ship) {
  return ship.cargo.rum + ship.cargo.spice + ship.cargo.silk;
}

export function cargoRoom(ship) {
  return ECONOMY.cargoCapacity - cargoUsed(ship);
}

export function cargoValue(ship) {
  return ship.cargo.rum * 12 + ship.cargo.spice * 28 + ship.cargo.silk * 45;
}

export function updatePlayerShip(ship, input, wind, world, dt) {
  const moraleFactor = 0.75 + (ship.morale / 100) * 0.25;
  let turn = 0;
  if (input.left) turn -= 1;
  if (input.right) turn += 1;
  // The helm only bites while the ship has way on.
  const way = clamp(Math.abs(ship.speed) / 60, 0.15, 1);
  ship.heading = wrapAngle(ship.heading + turn * PLAYER.turnRate * moraleFactor * way * dt);

  if (input.sailUp) ship.sail = Math.min(2, ship.sail + 1);
  if (input.sailDown) ship.sail = Math.max(0, ship.sail - 1);
  input.sailUp = false;
  input.sailDown = false;

  const sailFraction = ship.sail / 2;
  const target = sailFraction * PLAYER.maxSpeed * windFactor(ship.heading, wind);
  const rate = target > ship.speed ? PLAYER.accel : PLAYER.accel * 1.6;
  ship.speed += clamp(target - ship.speed, -rate * dt, rate * dt);
  ship.x += Math.cos(ship.heading) * ship.speed * dt;
  ship.y += Math.sin(ship.heading) * ship.speed * dt;
  ship.wake += dt * Math.abs(ship.speed);
  if (ship.reload > 0) ship.reload -= dt;
  if (ship.hitFlash > 0) ship.hitFlash -= dt;
}

export function damagePlayerShip(ship, amount) {
  ship.hull = Math.max(0, ship.hull - amount);
  ship.morale = Math.max(20, ship.morale - amount * 0.4);
  ship.hitFlash = 0.35;
  if (ship.crew > 2 && amount >= 8) ship.crew -= 1; // a cannonball takes a hand
}

export function healPlayerShip(ship, amount) {
  ship.hull = Math.min(PLAYER.hullMax, ship.hull + amount);
}
