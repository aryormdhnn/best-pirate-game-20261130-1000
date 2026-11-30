// Cannon fire: broadsides, balls in flight, splashes and the arc drawn on
// the water that shows where the next broadside will fall.

import { PLAYER } from './config.js';
import { range } from './random.js';

/** A broadside fires across the beam: perpendicular to the ship's heading,
 * fanned over a spread so the shot lands as an arc on the water. */
export function broadsideArc(ship, side) {
  const base = ship.heading + side * Math.PI * 0.5;
  return {
    x: ship.x,
    y: ship.y,
    angle: base,
    spread: 0.42, // radians either side of the beam
    range: PLAYER.ballRange,
  };
}

export function createCannonballs() {
  return [];
}

export function fireBroadside(balls, ship, side, random) {
  const arc = broadsideArc(ship, side);
  const count = ship.kind === 'player' ? PLAYER.ballsPerBroadside : 3;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // -1..1 along the deck
    const a = arc.angle + t * arc.spread * 0.55 + range(random, -0.03, 0.03);
    const along = t * 16; // balls leave from along the ship's side
    balls.push({
      x: ship.x + Math.cos(ship.heading) * along + Math.cos(arc.angle) * 26,
      y: ship.y + Math.sin(ship.heading) * along + Math.sin(arc.angle) * 26,
      vx: Math.cos(a) * PLAYER.ballSpeed,
      vy: Math.sin(a) * PLAYER.ballSpeed,
      life: PLAYER.ballRange / PLAYER.ballSpeed,
      fromPlayer: ship.kind === 'player',
      damage: ship.kind === 'player' ? PLAYER.ballDamage : 6,
      splash: false,
    });
  }
}

export function updateCannonballs(balls, dt) {
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) {
      b.splash = true;
      balls.splice(i, 1);
    }
  }
}

/** A ball hits a ship when it comes within the ship's beam. Returns the
 * ball's index, or -1. Ships are long: hit distance scales with the angle
 * between the ball's path and the ship's heading. */
export function ballHitsShip(ball, ship) {
  const dx = ball.x - ship.x;
  const dy = ball.y - ship.y;
  const along = Math.abs(dx * Math.cos(ship.heading) + dy * Math.sin(ship.heading));
  const across = Math.abs(-dx * Math.sin(ship.heading) + dy * Math.cos(ship.heading));
  return along < 34 && across < 15;
}
