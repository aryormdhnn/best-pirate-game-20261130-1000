// Every pixel the game draws: the charted sea, the ships under sail, the
// cannon arc on the water, the crew and cargo panel, the chart, and the
// overlays. All drawing is vector canvas work — no image files.

import { FIELD, PALETTE, FONT, FONT_UI, GOODS, PLAYER, ECONOMY } from './config.js';
import { createRandom, clamp, wrapAngle } from './random.js';
import { broadsideArc } from './cannons.js';
import { cargoUsed, cargoRoom } from './playerShip.js';

// Wavelets are placed once from a fixed seed so the sea never jumps.
const WAVE_SEED = createRandom(7);
const WAVELETS = [];
for (let i = 0; i < 260; i++) {
  WAVELETS.push({
    x: WAVE_SEED() * 3200,
    y: WAVE_SEED() * 2400,
    len: 26 + WAVE_SEED() * 46,
    phase: WAVE_SEED() * Math.PI * 2,
    speed: 0.4 + WAVE_SEED() * 0.7,
  });
}

function screenPos(cam, x, y) {
  return { x: x - cam.x, y: y - cam.y };
}

function inView(cam, x, y, margin) {
  return x > cam.x - margin && x < cam.x + FIELD.width + margin
    && y > cam.y - margin && y < cam.y + FIELD.height + margin;
}

/** The whole frame: sea, world, ships, shot, then the screen-space HUD. */
export function drawGame(ctx, state) {
  const { cam, time, world } = state;
  drawSea(ctx, state);
  drawChartMarkings(ctx, state);
  for (const island of world.islands) drawIsland(ctx, state, island);
  for (const loot of state.loot) drawLoot(ctx, state, loot);
  for (const enemy of state.enemies) {
    if (!enemy.sunk) drawShip(ctx, state, enemy, enemyScale(enemy));
  }
  drawShip(ctx, state, state.player, 1);
  drawCannonballs(ctx, state);
  drawParticles(ctx, state);
  drawCannonArcIfAiming(ctx, state);
  drawOffscreenEnemyMarkers(ctx, state);
  drawWindCompass(ctx, state);
  drawCrewCargoPanel(ctx, state);
  drawMinimap(ctx, state);
  drawToasts(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'trade') drawTradePanel(ctx, state);
  if (state.mode === 'over') drawGameOver(ctx, state);
  if (state.showHelp) drawHelp(ctx, state);
  drawSquall(ctx, state);
}

function drawSea(ctx, state) {
  const { time, world } = state;
  const storm = world.wind.squall > 0;
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  grad.addColorStop(0, storm ? '#0a2c3a' : '#11506a');
  grad.addColorStop(0.55, storm ? '#0b3342' : PALETTE.sea);
  grad.addColorStop(1, storm ? '#082230' : '#0d3f52');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Swell: slow bands rolling across the water.
  ctx.save();
  ctx.globalAlpha = storm ? 0.22 : 0.12;
  ctx.strokeStyle = PALETTE.seaFoam;
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = ((i * 137 + time * 26) % (FIELD.height + 160)) - 80;
    ctx.beginPath();
    for (let x = 0; x <= FIELD.width; x += 32) {
      const yy = y + Math.sin(x * 0.012 + time * 0.9 + i * 1.7) * 9;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();
  // Wavelets, placed in world space so they stay put as the camera moves.
  ctx.save();
  ctx.strokeStyle = 'rgba(191, 232, 221, 0.28)';
  ctx.lineWidth = 1.5;
  for (const w of WAVELETS) {
    if (!inView(state.cam, w.x, w.y, 60)) continue;
    const p = screenPos(state.cam, w.x, w.y);
    const wob = Math.sin(time * w.speed + w.phase) * 4;
    ctx.beginPath();
    ctx.moveTo(p.x - w.len / 2, p.y + wob);
    ctx.quadraticCurveTo(p.x, p.y + wob - 5, p.x + w.len / 2, p.y + wob);
    ctx.stroke();
  }
  ctx.restore();
}

function drawChartMarkings(ctx, state) {
  const { cam, time } = state;
  ctx.save();
  // Dotted chart grid, one line every 400 charted yards.
  ctx.strokeStyle = 'rgba(242, 227, 192, 0.10)';
  ctx.setLineDash([2, 14]);
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= 3200; gx += 400) {
    const sx = gx - cam.x;
    if (sx < -10 || sx > FIELD.width + 10) continue;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, FIELD.height);
    ctx.stroke();
  }
  for (let gy = 0; gy <= 2400; gy += 400) {
    const sy = gy - cam.y;
    if (sy < -10 || sy > FIELD.height + 10) continue;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(FIELD.width, sy);
    ctx.stroke();
  }
  // A compass rose fixed on the chart, where the sea is open.
  const rose = screenPos(cam, 1600, 1180);
  if (rose.x > -120 && rose.x < FIELD.width + 120 && rose.y > -120 && rose.y < FIELD.height + 120) {
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = PALETTE.parchment;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + time * 0.02;
      const len = i % 2 === 0 ? 74 : 44;
      ctx.beginPath();
      ctx.moveTo(rose.x, rose.y);
      ctx.lineTo(rose.x + Math.cos(a) * len, rose.y + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(rose.x, rose.y, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rose.x, rose.y, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawIsland(ctx, state, island) {
  const p = screenPos(state.cam, island.x, island.y);
  if (!inView(state.cam, island.x, island.y, island.r + 40)) return;
  const t = state.time;
  // Surf foam, breathing with the swell.
  ctx.save();
  ctx.strokeStyle = 'rgba(191, 232, 221, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, island.r + 6 + Math.sin(t * 0.8) * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.arc(p.x, p.y, island.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fae6b';
  ctx.beginPath();
  ctx.arc(p.x, p.y, island.r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.arc(p.x - island.r * 0.2, p.y - island.r * 0.15, island.r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  // Palms, leaning in the wind.
  for (const palm of island.palms) {
    const px = p.x + palm.x;
    const py = p.y + palm.y;
    ctx.strokeStyle = '#5d4126';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + palm.lean * 10, py - 14);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.palm;
    ctx.lineWidth = 2.5;
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2 + palm.lean;
      ctx.beginPath();
      ctx.moveTo(px + palm.lean * 10, py - 14);
      ctx.quadraticCurveTo(
        px + palm.lean * 10 + Math.cos(a) * 9, py - 14 + Math.sin(a) * 9 - 3,
        px + palm.lean * 10 + Math.cos(a) * 15, py - 14 + Math.sin(a) * 15 + 4,
      );
      ctx.stroke();
    }
  }
  if (island.port) {
    // A jetty and moored boats mark a trading port.
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(p.x - 4, p.y + island.r * 0.55, 8, 34);
    ctx.fillRect(p.x - 26, p.y + island.r * 0.55 + 26, 52, 8);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(island.name.toUpperCase(), p.x, p.y - island.r - 12);
    ctx.font = `12px ${FONT_UI}`;
    ctx.fillStyle = 'rgba(242, 227, 192, 0.85)';
    ctx.fillText('⚓ PORT — press T to dock', p.x, p.y - island.r + 6);
  } else {
    ctx.fillStyle = 'rgba(29, 43, 51, 0.75)';
    ctx.font = `italic 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(island.name, p.x, p.y + 4);
  }
  ctx.restore();
}

function enemyScale(enemy) {
  return enemy.type === 'galleon' ? 1.28 : enemy.type === 'brig' ? 1.05 : 0.85;
}

/** Draw a ship top-down, bow along its heading. opts: hull colour, scale,
 * sail fullness, flag colour, hit flash, name and hull bar. */
export function drawShip(ctx, state, ship, scale) {
  const p = screenPos(state.cam, ship.x, ship.y);
  const L = 64 * scale;
  const B = 22 * scale;
  const isPlayer = ship.kind === 'player';
  ctx.save();
  ctx.translate(p.x, p.y);
  // Wake: foam trailing the stern, fading with distance.
  const wakeLen = clamp(Math.abs(ship.speed) / 4, 0, 46);
  if (wakeLen > 4) {
    ctx.save();
    ctx.rotate(ship.heading);
    ctx.fillStyle = 'rgba(191, 232, 221, 0.35)';
    for (let i = 0; i < 4; i++) {
      const d = -L * 0.55 - i * 12;
      const w = (B * 0.5 + i * 5) * (1 - i * 0.18);
      ctx.beginPath();
      ctx.ellipse(d, 0, 12, w * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.rotate(ship.heading);
  // Soft shadow on the water.
  ctx.fillStyle = 'rgba(4, 24, 34, 0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 4, L * 0.55, B * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Hull: pointed bow, rounded stern.
  ctx.fillStyle = isPlayer ? PALETTE.hullPlayer : PALETTE.hullEnemy;
  ctx.beginPath();
  ctx.moveTo(L * 0.55, 0);
  ctx.quadraticCurveTo(L * 0.28, -B * 0.62, -L * 0.28, -B * 0.5);
  ctx.quadraticCurveTo(-L * 0.55, -B * 0.42, -L * 0.55, 0);
  ctx.quadraticCurveTo(-L * 0.55, B * 0.42, -L * 0.28, B * 0.5);
  ctx.quadraticCurveTo(L * 0.28, B * 0.62, L * 0.55, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2e1d0e';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Deck planks and rails.
  ctx.strokeStyle = 'rgba(242, 227, 192, 0.35)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-L * 0.4, i * B * 0.18);
    ctx.lineTo(L * 0.32, i * B * 0.18);
    ctx.stroke();
  }
  // Gun ports along both sides.
  ctx.fillStyle = PALETTE.cannonIron;
  for (let i = 0; i < 4; i++) {
    const gx = -L * 0.28 + i * L * 0.17;
    ctx.beginPath();
    ctx.arc(gx, -B * 0.52, 2.2, 0, Math.PI * 2);
    ctx.arc(gx, B * 0.52, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sails: two masts, cloth billowing with the wind and the sail setting.
  const sailFull = isPlayer ? ship.sail / 2 : 0.85;
  const billow = 1 + Math.sin(state.time * 1.4 + ship.x * 0.01) * 0.06;
  const masts = [-L * 0.2, L * 0.18];
  for (const mx of masts) {
    ctx.strokeStyle = '#3a2812';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx, -B * 0.1);
    ctx.lineTo(mx, B * 0.1);
    ctx.stroke();
    if (sailFull > 0) {
      const w = B * 1.5 * sailFull * billow;
      const h = L * 0.34 * sailFull;
      ctx.fillStyle = PALETTE.sail;
      ctx.beginPath();
      ctx.moveTo(mx - h * 0.5, -w * 0.5);
      ctx.quadraticCurveTo(mx, -w * 0.62, mx + h * 0.5, -w * 0.5);
      ctx.lineTo(mx + h * 0.42, w * 0.5);
      ctx.quadraticCurveTo(mx, w * 0.62, mx - h * 0.42, w * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.sailShade;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mx, -w * 0.5);
      ctx.lineTo(mx, w * 0.5);
      ctx.stroke();
    }
  }
  // Stern flag: red for the player, black for the hunt.
  ctx.fillStyle = isPlayer ? PALETTE.flagRed : PALETTE.flagBlack;
  ctx.beginPath();
  ctx.moveTo(-L * 0.5, 0);
  ctx.lineTo(-L * 0.68, -6);
  ctx.lineTo(-L * 0.68, 6);
  ctx.closePath();
  ctx.fill();
  if (ship.hitFlash > 0) {
    ctx.fillStyle = `rgba(214, 69, 65, ${clamp(ship.hitFlash * 2, 0, 0.55)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.55, B * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Enemy name and hull bar, so the hunter reads at a glance.
  if (!isPlayer) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `bold 12px ${FONT_UI}`;
    ctx.fillStyle = '#f2e3c0';
    ctx.fillText(`${ship.name}  ☠`, p.x, p.y - L * 0.62 - 8);
    ctx.fillStyle = 'rgba(10, 25, 32, 0.7)';
    ctx.fillRect(p.x - 26, p.y - L * 0.62 - 4, 52, 5);
    ctx.fillStyle = ship.hull / ship.hullMax > 0.5 ? PALETTE.ok : PALETTE.danger;
    ctx.fillRect(p.x - 26, p.y - L * 0.62 - 4, 52 * clamp(ship.hull / ship.hullMax, 0, 1), 5);
    ctx.restore();
  }
}

function drawLoot(ctx, state, loot) {
  const p = screenPos(state.cam, loot.x, loot.y);
  if (!inView(state.cam, loot.x, loot.y, 30)) return;
  const bob = Math.sin(state.time * 2 + loot.x) * 2;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-9, -7, 18, 14);
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 2;
  ctx.strokeRect(-9, -7, 18, 14);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('◉', 0, 4);
  ctx.restore();
}

function drawCannonballs(ctx, state) {
  ctx.save();
  for (const b of state.balls) {
    const p = screenPos(state.cam, b.x, b.y);
    if (!inView(state.cam, b.x, b.y, 20)) continue;
    ctx.fillStyle = '#101214';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 227, 192, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  ctx.save();
  for (const pt of state.particles) {
    const p = screenPos(state.cam, pt.x, pt.y);
    if (!inView(state.cam, pt.x, pt.y, 40)) continue;
    const t = 1 - pt.life / pt.maxLife;
    if (pt.kind === 'splash') {
      ctx.strokeStyle = `rgba(191, 232, 221, ${0.8 * (1 - t)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 + t * 18, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'smoke') {
      ctx.fillStyle = `rgba(220, 220, 210, ${0.45 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pt.r * (1 + t * 1.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'fire') {
      ctx.fillStyle = `rgba(232, 140, 60, ${0.9 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pt.r * (1 - t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'rain') {
      ctx.strokeStyle = 'rgba(191, 232, 221, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 3, p.y + 12);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The cannon arc: a dashed fan on the water showing where the broadside
 * will fall, drawn while the guns are loaded or just fired. */
function drawCannonArcIfAiming(ctx, state) {
  const ship = state.player;
  if (ship.aimSide === 0) return;
  if (ship.reload <= 0 && state.time - ship.aimTime > 1.2) return;
  const arc = broadsideArc(ship, ship.aimSide);
  const p = screenPos(state.cam, arc.x, arc.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(arc.angle);
  ctx.fillStyle = 'rgba(232, 182, 76, 0.10)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, arc.range, -arc.spread, arc.spread);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 182, 76, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, arc.range, -arc.spread, arc.spread);
  ctx.closePath();
  ctx.stroke();
  // Range ticks along the arc's edge.
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(0, 0, arc.range * 0.5, -arc.spread, arc.spread);
  ctx.strokeStyle = 'rgba(232, 182, 76, 0.4)';
  ctx.stroke();
  ctx.rotate(-arc.angle);
  ctx.fillStyle = '#e8b64c';
  ctx.font = `bold 12px ${FONT_UI}`;
  ctx.textAlign = 'center';
  const label = ship.aimSide < 0 ? 'PORT BROADSIDE' : 'STARBOARD BROADSIDE';
  ctx.fillText(label, p.x + Math.cos(arc.angle) * arc.range * 0.62 - p.x, p.y + Math.sin(arc.angle) * arc.range * 0.62 - p.y + 4);
  ctx.restore();
}

/** A red sail marker at the screen edge for enemies beyond the view:
 * the sail on the horizon, never out of mind. */
function drawOffscreenEnemyMarkers(ctx, state) {
  const { cam, player } = state;
  ctx.save();
  ctx.textAlign = 'center';
  for (const enemy of state.enemies) {
    if (enemy.sunk) continue;
    const p = screenPos(cam, enemy.x, enemy.y);
    if (p.x > -20 && p.x < FIELD.width + 20 && p.y > -20 && p.y < FIELD.height + 20) continue;
    const cx = clamp(p.x, 30, FIELD.width - 30);
    const cy = clamp(p.y, 30, FIELD.height - 30);
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const compass = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
    ctx.fillStyle = 'rgba(214, 69, 65, 0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('!', cx, cy + 4);
    ctx.fillStyle = 'rgba(242, 227, 192, 0.9)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`Enemy sail ${compass}`, cx, cy + 26);
  }
  ctx.restore();
}

function compassPoint(angle) {
  // Headings are atan2 angles: 0 is east, -PI/2 is north. Shift so the
  // compass reads true: north is -PI/2.
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const i = Math.round((angle + Math.PI / 2) / (Math.PI / 4));
  return points[((i % 8) + 8) % 8];
}

function drawWindCompass(ctx, state) {
  const { wind } = state.world;
  const cx = 66;
  const cy = 66;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 25, 32, 0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.parchment;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `bold 11px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - 34);
  ctx.fillText('S', cx, cy + 40);
  ctx.fillText('E', cx + 38, cy + 4);
  ctx.fillText('W', cx - 38, cy + 4);
  // Wind arrow: points where the wind blows TO.
  ctx.strokeStyle = PALETTE.gold;
  ctx.fillStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(wind.dir) * 30, cy + Math.sin(wind.dir) * 30);
  ctx.stroke();
  ctx.beginPath();
  const tip = { x: cx + Math.cos(wind.dir) * 36, y: cy + Math.sin(wind.dir) * 36 };
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x - Math.cos(wind.dir - 0.4) * 10, tip.y - Math.sin(wind.dir - 0.4) * 10);
  ctx.lineTo(tip.x - Math.cos(wind.dir + 0.4) * 10, tip.y - Math.sin(wind.dir + 0.4) * 10);
  ctx.closePath();
  ctx.fill();
  const strength = wind.squall > 0 ? 'SQUALL!' : wind.strength > 0.75 ? 'fresh' : wind.strength > 0.5 ? 'steady' : 'light';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `12px ${FONT_UI}`;
  ctx.fillText(`Wind ${compassPoint(wind.dir)} · ${strength}`, cx + 44, cy + 62);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(16, 34, 44, 0.82)';
  ctx.strokeStyle = PALETTE.wood;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(242, 227, 192, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 6);
  ctx.stroke();
  ctx.restore();
}

function bar(ctx, x, y, w, h, fraction, colour) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * clamp(fraction, 0, 1), h);
  ctx.strokeStyle = 'rgba(242, 227, 192, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

/** The crew and cargo panel: hull, crew and morale, shot, doubloons and
 * the hold — the whole ledger at a glance. */
function drawCrewCargoPanel(ctx, state) {
  const p = state.player;
  const x = FIELD.width - 238;
  const y = 14;
  const w = 224;
  const h = 296;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.fillStyle = PALETTE.parchment;
  ctx.textAlign = 'left';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('⚓  CREW & CARGO', x + 14, y + 26);
  ctx.strokeStyle = 'rgba(232, 182, 76, 0.6)';
  ctx.beginPath();
  ctx.moveTo(x + 14, y + 34);
  ctx.lineTo(x + w - 14, y + 34);
  ctx.stroke();
  ctx.font = `13px ${FONT_UI}`;
  let row = y + 56;
  const line = 22;
  ctx.fillStyle = '#f2e3c0';
  ctx.fillText(`Hull`, x + 14, row);
  bar(ctx, x + 70, row - 11, 110, 12, p.hull / PLAYER.hullMax, p.hull > 50 ? PALETTE.ok : p.hull > 25 ? PALETTE.gold : PALETTE.danger);
  ctx.fillText(`${Math.ceil(p.hull)}`, x + 186, row);
  row += line;
  ctx.fillText(`Crew`, x + 14, row);
  bar(ctx, x + 70, row - 11, 110, 12, p.crew / 24, '#7fb3d5');
  ctx.fillText(`${p.crew}`, x + 186, row);
  row += line;
  ctx.fillText(`Morale`, x + 14, row);
  bar(ctx, x + 70, row - 11, 110, 12, p.morale / 100, p.morale > 50 ? PALETTE.ok : PALETTE.gold);
  ctx.fillText(`${Math.round(p.morale)}`, x + 186, row);
  row += line;
  ctx.fillText(`Shot`, x + 14, row);
  ctx.fillText(`${p.balls} balls`, x + 70, row);
  ctx.fillText(`Sail ${['Furled', 'Half', 'Full'][p.sail]}`, x + 130, row);
  row += line;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 15px ${FONT_UI}`;
  ctx.fillText(`◉ ${p.doubloons} doubloons`, x + 14, row + 4);
  row += line + 4;
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `bold 12px ${FONT_UI}`;
  ctx.fillText(`HOLD  ${cargoUsed(p)} / ${ECONOMY.cargoCapacity}`, x + 14, row);
  row += 18;
  ctx.font = `13px ${FONT_UI}`;
  for (const g of GOODS) {
    const n = p.cargo[g.id];
    ctx.fillStyle = '#f2e3c0';
    ctx.fillText(`${g.icon} ${g.name}`, x + 14, row);
    ctx.fillText(`${n}`, x + 130, row);
    ctx.fillStyle = 'rgba(242, 227, 192, 0.6)';
    ctx.fillText(`× ${g.price} dbl`, x + 155, row);
    row += 19;
  }
  row += 6;
  ctx.fillStyle = 'rgba(242, 227, 192, 0.75)';
  ctx.font = `12px ${FONT_UI}`;
  ctx.fillText(`Notoriety ${'★'.repeat(Math.min(5, 1 + Math.floor(state.notoriety / 3)))}`, x + 14, row);
  ctx.fillText(`Sunk ${state.score.sunk}`, x + 130, row);
  row += 18;
  ctx.fillText(`Speed ${Math.round(Math.abs(p.speed) * 0.045)} kn`, x + 14, row);
  ctx.fillText(`Q / E — fire broadside`, x + 100, row);
  ctx.restore();
}

/** The chart: a little map of the whole sea, with the wind rose. */
function drawMinimap(ctx, state) {
  const { world, player } = state;
  const x = 14;
  const y = FIELD.height - 184;
  const w = 230;
  const h = 170;
  panel(ctx, x, y, w, h);
  const sx = w / 3200;
  const sy = h / 2400;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.clip();
  ctx.fillStyle = '#0f4a5e';
  ctx.fillRect(x, y, w, h);
  for (const island of world.islands) {
    ctx.fillStyle = island.port ? '#e8c987' : '#8fae6b';
    ctx.beginPath();
    ctx.arc(x + island.x * sx, y + island.y * sy, Math.max(3, island.r * sx), 0, Math.PI * 2);
    ctx.fill();
    if (island.port) {
      ctx.fillStyle = '#1d2b33';
      ctx.font = 'bold 8px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('⚓', x + island.x * sx - 3, y + island.y * sy + 3);
    }
  }
  for (const enemy of state.enemies) {
    if (enemy.sunk) continue;
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.arc(x + enemy.x * sx, y + enemy.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // The player's ship, a white arrow on the chart.
  const px = x + player.x * sx;
  const py = y + player.y * sy;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(player.heading);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -4.5);
  ctx.lineTo(-5, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Wind arrow on the chart.
  const wx = x + w - 26;
  const wy = y + 24;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wx, wy);
  ctx.lineTo(wx + Math.cos(world.wind.dir) * 12, wy + Math.sin(world.wind.dir) * 12);
  ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CHART', x + 8, y + 14);
  ctx.restore();
}

function drawToasts(ctx, state) {
  ctx.save();
  ctx.textAlign = 'center';
  let y = 24;
  for (const toast of state.toasts) {
    const alpha = clamp(toast.life / 1.2, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10, 25, 32, 0.75)';
    const w = ctx.measureText(toast.text).width + 28;
    ctx.beginPath();
    ctx.roundRect(FIELD.width / 2 - w / 2, y, w, 26, 6);
    ctx.fill();
    ctx.fillStyle = '#f2e3c0';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(toast.text, FIELD.width / 2, y + 18);
    y += 32;
  }
  ctx.restore();
}

function drawTitle(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 20, 28, 0.45)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = 'bold 84px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillText('SALTWIND', FIELD.width / 2, 240);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('— A Pirate’s Ledger —', FIELD.width / 2, 282);
  ctx.fillStyle = '#f2e3c0';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Sail the charted sea. Mind the wind. Trade low, sell high,', FIELD.width / 2, 340);
  ctx.fillText('and send every hunter’s sail to the bottom.', FIELD.width / 2, 366);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  const blink = 0.6 + Math.sin(state.time * 3) * 0.4;
  ctx.globalAlpha = blink;
  ctx.fillText('Press ENTER to set sail', FIELD.width / 2, 420);
  ctx.globalAlpha = 1;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242, 227, 192, 0.9)';
  ctx.fillText('← → helm · W / S sails · Q / E broadside · T dock & trade · H help · M mute', FIELD.width / 2, 470);
  if (state.best) {
    ctx.fillText(`Best voyage: ${state.best.doubloons} doubloons · ${state.best.sunk} ships sunk`, FIELD.width / 2, 500);
  }
  ctx.restore();
}

/** The trade panel: buy low at one port, sell high at the next. Buttons are
 * hit-tested by main.js through tradeButtons(). */
export function tradeButtons(port, player) {
  const buttons = [];
  const x = FIELD.width / 2 - 300;
  const y = 130;
  let row = y + 118;
  for (const g of GOODS) {
    const price = Math.round(g.price * (port.priceMod[g.id] ?? 1));
    buttons.push({ id: `buy-${g.id}`, label: `Buy ${price}◉`, x: x + 390, y: row - 16, w: 96, h: 26, action: 'buy', good: g.id, price });
    buttons.push({ id: `sell-${g.id}`, label: `Sell ${price}◉`, x: x + 494, y: row - 16, w: 96, h: 26, action: 'sell', good: g.id, price });
    row += 34;
  }
  buttons.push({ id: 'hire', label: 'Hire 15◉', x: x + 390, y: row - 16, w: 96, h: 26, action: 'hire', price: ECONOMY.crewHireCost });
  row += 34;
  buttons.push({ id: 'repair', label: 'Repair +10 · 20◉', x: x + 390, y: row - 16, w: 96, h: 26, action: 'repair', price: ECONOMY.repairCostPerHull });
  row += 34;
  buttons.push({ id: 'balls', label: 'Buy 5 · 15◉', x: x + 390, y: row - 16, w: 96, h: 26, action: 'balls', price: ECONOMY.ballCost });
  buttons.push({ id: 'leave', label: 'Set sail', x: x + (600 - 110) / 2, y: y + 396, w: 110, h: 32, action: 'leave' });
  return buttons;
}

function drawTradePanel(ctx, state) {
  const port = state.tradePort;
  const player = state.player;
  const x = FIELD.width / 2 - 300;
  const y = 130;
  const w = 600;
  const h = 440;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 20, 28, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.parchment;
  ctx.textAlign = 'left';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText(`⚓ ${port.name}`, x + 24, y + 42);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242, 227, 192, 0.85)';
  ctx.fillText('The harbourmaster deals in rum, spice and silk. Prices move port to port.', x + 24, y + 66);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`Your purse: ◉ ${player.doubloons}    Hold: ${cargoUsed(player)} / ${ECONOMY.cargoCapacity}    Crew: ${player.crew}    Hull: ${Math.ceil(player.hull)}`, x + 24, y + 92);
  ctx.strokeStyle = 'rgba(232, 182, 76, 0.6)';
  ctx.beginPath();
  ctx.moveTo(x + 24, y + 102);
  ctx.lineTo(x + w - 24, y + 102);
  ctx.stroke();
  let row = y + 118;
  ctx.font = '15px system-ui, sans-serif';
  for (const g of GOODS) {
    const price = Math.round(g.price * (port.priceMod[g.id] ?? 1));
    ctx.fillStyle = '#f2e3c0';
    ctx.fillText(`${g.icon} ${g.name}`, x + 24, row);
    ctx.fillText(`own ${player.cargo[g.id]}`, x + 140, row);
    ctx.fillStyle = price > g.price ? '#e8b64c' : price < g.price ? '#7fd6a4' : '#f2e3c0';
    ctx.fillText(`${price} ◉`, x + 230, row);
    ctx.fillStyle = 'rgba(242, 227, 192, 0.6)';
    ctx.fillText(price > g.price ? 'dear here' : price < g.price ? 'cheap here' : 'fair', x + 300, row);
    row += 34;
  }
  ctx.fillStyle = '#f2e3c0';
  ctx.fillText(`👥 Hire a hand`, x + 24, row);
  ctx.fillText(`${player.crew} / 24`, x + 200, row);
  row += 34;
  ctx.fillText(`🔧 Repair the hull`, x + 24, row);
  ctx.fillText(`${Math.ceil(player.hull)} / 100`, x + 200, row);
  row += 34;
  ctx.fillText(`💣 Cannonballs`, x + 24, row);
  ctx.fillText(`${player.balls} / 40`, x + 200, row);
  for (const b of tradeButtons(port, player)) {
    ctx.fillStyle = b.action === 'leave' ? PALETTE.gold : 'rgba(242, 227, 192, 0.16)';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 227, 192, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = b.action === 'leave' ? '#1d2b33' : '#f2e3c0';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 17);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(242, 227, 192, 0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Click a button, or press T to cast off.', x + 24, y + h - 16);
  ctx.restore();
}

function drawGameOver(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 8, 8, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2e3c0';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('THE SHIP IS LOST', FIELD.width / 2, 280);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('The sea keeps the ledger now.', FIELD.width / 2, 322);
  ctx.fillStyle = '#f2e3c0';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`Doubloons earned: ${state.score.doubloons}   ·   Ships sunk: ${state.score.sunk}   ·   Cargo lost: ${cargoValue(state.player)} ◉`, FIELD.width / 2, 380);
  const blink = 0.6 + Math.sin(state.time * 3) * 0.4;
  ctx.globalAlpha = blink;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Press R to sail again', FIELD.width / 2, 430);
  ctx.restore();
}

function drawHelp(ctx, state) {
  const x = FIELD.width / 2 - 260;
  const y = 150;
  const w = 520;
  const h = 400;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 20, 28, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.parchment;
  ctx.textAlign = 'left';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('How to sail', x + 24, y + 40);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#f2e3c0';
  const lines = [
    '← → or A / D — helm: turn the ship',
    'W / S — raise or lower the sails',
    'Q — fire the port broadside · E — starboard',
    'The dashed gold arc shows where the shot falls.',
    'Sail WITH the wind to run fast; into it you crawl.',
    'T — dock at a port and trade cargo, crew and shot.',
    'Sink hunters to take their doubloons and cargo.',
    'Mind the hull: at 0 the sea keeps your ledger.',
    'M — mute · H — close this help',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 24, y + 76 + i * 30));
  ctx.restore();
}

function drawSquall(ctx, state) {
  if (state.world.wind.squall <= 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(191, 232, 221, 0.35)';
  ctx.lineWidth = 1;
  const random = createRandom(Math.floor(state.time * 12));
  for (let i = 0; i < 40; i++) {
    const x = random() * FIELD.width;
    const y = (random() * FIELD.height + state.time * 500) % FIELD.height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 14);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10, 25, 32, 0.18)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.restore();
}
