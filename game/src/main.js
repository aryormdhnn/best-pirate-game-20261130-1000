// Saltwind — A Pirate's Ledger. The loop, the rules and the ledger:
// helm and sails against the wind, broadsides, hunters, ports and trade.

import { FIELD, STEP, PLAYER, ECONOMY, GOODS, ENEMY_TYPES } from './config.js';
import { createRandom, clamp, range } from './random.js';
import { buildWorld, updateWind, portInReach, collideIslands, clampToWorld } from './world.js';
import { createPlayerShip, updatePlayerShip, damagePlayerShip, cargoRoom } from './playerShip.js';
import { createEnemyShip, spawnEnemyAtHorizon, updateEnemyShip, damageEnemyShip } from './enemyShips.js';
import { createCannonballs, fireBroadside, updateCannonballs, ballHitsShip } from './cannons.js';
import { createInput } from './input.js';
import { createSounds } from './sounds.js';
import { drawGame, tradeButtons } from './render.js';
import { createGameState, buildShotScene, updateCamera, addParticle, updateParticles, saveBest } from './screenshotScenes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const sounds = createSounds();

// ---- screenshot mode: one frozen frame, no loop, no input --------------
const shotName = params.get('shot');
if (shotName) {
  const seed = Number(params.get('seed') || 1);
  const state = buildShotScene(shotName, seed);
  drawGame(ctx, state);
  window.addEventListener('load', () => drawGame(ctx, state));
} else {
  runGame();
}

function runGame() {
  const input = createInput(canvas);
  let state = createGameState((Math.random() * 2147483647) | 0);
  let last = performance.now();
  let acc = 0;

  // A first gesture wakes the sounds; the game never waits on them.
  const wake = () => sounds.ensure();
  window.addEventListener('keydown', wake, { once: true });
  canvas.addEventListener('mousedown', wake, { once: true });

  function toast(text) {
    state.toasts.push({ text, life: 3.2 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function addScore(doubloons) {
    state.player.doubloons += doubloons;
    state.score.doubloons += doubloons;
  }

  function firePlayerBroadside(side) {
    const p = state.player;
    p.aimSide = side;
    p.aimTime = state.time;
    if (p.reload > 0) return;
    if (p.balls < PLAYER.ballsPerBroadside) {
      toast('Out of shot — buy cannonballs at a port (T to dock).');
      return;
    }
    p.balls -= PLAYER.ballsPerBroadside;
    p.reload = PLAYER.reloadSeconds * (1.25 - p.morale / 400);
    fireBroadside(state.balls, p, side, state.random);
    sounds.boom();
    for (let i = 0; i < 3; i++) {
      addParticle(state, 'smoke', p.x + Math.cos(p.heading + side * Math.PI * 0.5) * 30, p.y + Math.sin(p.heading + side * Math.PI * 0.5) * 30, 10, 1.1);
    }
  }

  function sinkEnemy(enemy) {
    state.score.sunk += 1;
    state.notoriety += 1;
    const reward = ENEMY_TYPES[enemy.type].reward;
    addScore(reward);
    toast(`☠ ${enemy.name} sunk! +${reward} doubloons, cargo adrift.`);
    sounds.coin();
    for (let i = 0; i < 5; i++) {
      addParticle(state, 'fire', enemy.x + range(state.random, -20, 20), enemy.y + range(state.random, -14, 14), 12, 1.2);
      addParticle(state, 'smoke', enemy.x + range(state.random, -24, 24), enemy.y + range(state.random, -16, 16), 14, 1.8);
    }
    // Loot adrift where she went down: doubloons and a good, if the hold
    // has room.
    state.loot.push({ x: enemy.x + 30, y: enemy.y + 20, doubloons: Math.round(reward / 2), good: null });
    const good = GOODS[Math.floor(state.random() * GOODS.length)];
    state.loot.push({ x: enemy.x - 34, y: enemy.y - 18, doubloons: 0, good: good.id, amount: 2 });
  }

  function spawnHunter() {
    const max = Math.min(4, 1 + Math.floor(state.notoriety / 3));
    if (state.enemies.filter((e) => !e.sunk).length >= max) return;
    const roll = state.random();
    const type = state.notoriety < 2 ? 'sloop' : state.notoriety < 5 ? (roll < 0.6 ? 'sloop' : 'brig') : (roll < 0.35 ? 'sloop' : roll < 0.75 ? 'brig' : 'galleon');
    const enemy = spawnEnemyAtHorizon(state.player, type, state.random, FIELD.width, FIELD.height);
    state.enemies.push(enemy);
    toast(`A ${ENEMY_TYPES[type].name} has sighted you — sail on the horizon!`);
  }

  function doTradeAction(action) {
    const p = state.player;
    const port = state.tradePort;
    if (!port) return;
    if (action.action === 'leave') {
      state.mode = 'play';
      state.tradePort = null;
      toast('Cast off! Fair winds.');
      return;
    }
    if (action.action === 'buy') {
      const price = action.price;
      if (p.doubloons < price) { toast('Not enough doubloons.'); return; }
      if (cargoRoom(p) < 1) { toast('The hold is full.'); return; }
      p.doubloons -= price;
      p.cargo[action.good] += 1;
      sounds.coin();
      return;
    }
    if (action.action === 'sell') {
      if (p.cargo[action.good] < 1) { toast(`No ${action.good} in the hold.`); return; }
      p.cargo[action.good] -= 1;
      p.doubloons += action.price;
      state.score.doubloons += action.price;
      sounds.coin();
      return;
    }
    if (action.action === 'hire') {
      if (p.crew >= 24) { toast('The crew is full.'); return; }
      if (p.doubloons < ECONOMY.crewHireCost) { toast('Not enough doubloons.'); return; }
      p.doubloons -= ECONOMY.crewHireCost;
      p.crew += 1;
      p.morale = Math.min(100, p.morale + 3);
      toast('A new hand signs on!');
      sounds.coin();
      return;
    }
    if (action.action === 'repair') {
      if (p.hull >= PLAYER.hullMax) { toast('The hull is sound.'); return; }
      const fix = Math.min(10, PLAYER.hullMax - p.hull);
      const cost = fix * ECONOMY.repairCostPerHull;
      if (p.doubloons < cost) { toast('Not enough doubloons.'); return; }
      p.doubloons -= cost;
      p.hull += fix;
      toast(`Shipwrights patch ${fix} hull.`);
      sounds.coin();
      return;
    }
    if (action.action === 'balls') {
      if (p.balls >= PLAYER.ballsMax) { toast('The magazine is full.'); return; }
      const n = Math.min(5, PLAYER.ballsMax - p.balls);
      const cost = n * ECONOMY.ballCost;
      if (p.doubloons < cost) { toast('Not enough doubloons.'); return; }
      p.doubloons -= cost;
      p.balls += n;
      sounds.coin();
    }
  }

  function update(dt) {
    state.time += dt;
    updateWind(state.world.wind, dt, state.random);
    for (const t of state.toasts) t.life -= dt;
    state.toasts = state.toasts.filter((t) => t.life > 0);

    if (input.mute) sounds.toggleMute();
    if (input.help) state.showHelp = !state.showHelp;

    if (state.mode === 'title') {
      // Attract mode: the ship sails a slow circle on the chart while a
      // sloop crosses behind her.
      const p = state.player;
      p.heading += 0.12 * dt;
      p.sail = 2;
      updatePlayerShip(p, { left: false, right: false, sailUp: false, sailDown: false }, state.world.wind, state.world, dt);
      clampToWorld(p, 200);
      if (state.enemies.length === 0) {
        const sloop = createEnemyShip('sloop', p.x + 500, p.y - 300, state.random);
        state.enemies.push(sloop);
      }
      for (const e of state.enemies) updateEnemyShip(e, p, state.world.wind, dt, state.random);
      updateParticles(state, dt);
      updateCamera(state);
      if (input.start || input.clicked) {
        state.mode = 'play';
        state.enemies = [];
        toast('Fair winds, captain. Mind the wind — and the hunters.');
      }
      return;
    }

    if (state.mode === 'trade') {
      updateParticles(state, dt);
      if (input.dock) {
        state.mode = 'play';
        state.tradePort = null;
      }
      if (input.clicked && state.tradePort) {
        for (const b of tradeButtons(state.tradePort, state.player)) {
          if (input.clickX >= b.x && input.clickX <= b.x + b.w && input.clickY >= b.y && input.clickY <= b.y + b.h) {
            doTradeAction(b);
            break;
          }
        }
      }
      return;
    }

    if (state.mode === 'over') {
      updateParticles(state, dt);
      if (input.restart) {
        state = createGameState((Math.random() * 2147483647) | 0);
        state.mode = 'play';
      }
      return;
    }

    // ---- play ----
    const p = state.player;
    updatePlayerShip(p, input, state.world.wind, state.world, dt);
    if (collideIslands(state.world, p, 30)) {
      p.speed *= 0.4;
      if (Math.abs(p.speed) > 60) {
        damagePlayerShip(p, 4);
        toast('You ran aground — the hull complains.');
        sounds.hit();
      }
    }
    clampToWorld(p, 30);

    // Docking: a port in reach offers trade.
    const port = portInReach(state.world, p.x, p.y, ECONOMY.dockRadius);
    if (port && state.time - state.dockToastAt > 8) {
      state.dockToastAt = state.time;
      toast(`⚓ ${port.name} ahead — press T to dock and trade.`);
    }
    if (input.dock && port) {
      state.mode = 'trade';
      state.tradePort = port.port; // the harbourmaster's desk: name + prices
      sounds.coin();
    }

    // Broadsides: Q port, E starboard, or click a side of the ship.
    if (input.firePort) firePlayerBroadside(-1);
    if (input.fireStarboard) firePlayerBroadside(1);
    if (input.clicked) {
      const dx = input.clickX - (p.x - state.cam.x);
      const dy = input.clickY - (p.y - state.cam.y);
      const cross = Math.cos(p.heading) * dy - Math.sin(p.heading) * dx;
      firePlayerBroadside(cross > 0 ? 1 : -1);
    }

    // Hunters.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnHunter();
      state.spawnTimer = Math.max(7, 16 - state.notoriety);
    }
    for (const enemy of state.enemies) {
      if (enemy.sunk) {
        enemy.sinkTime += dt;
        if (enemy.sinkTime > 2.2) {
          sinkEnemy(enemy);
          state.enemies.splice(state.enemies.indexOf(enemy), 1);
        }
        continue;
      }
      const fire = updateEnemyShip(enemy, p, state.world.wind, dt, state.random);
      if (fire) {
        fireBroadside(state.balls, enemy, fire === 'fire-port' ? -1 : 1, state.random);
        sounds.boom();
      }
      if (collideIslands(state.world, enemy, 26)) enemy.speed *= 0.4;
      clampToWorld(enemy, 26);
    }

    // Cannonballs: hits, splashes, and the sea taking the shot.
    updateCannonballs(state.balls, dt);
    for (let i = state.balls.length - 1; i >= 0; i--) {
      const b = state.balls[i];
      let spent = false;
      if (b.fromPlayer) {
        for (const enemy of state.enemies) {
          if (enemy.sunk) continue;
          if (ballHitsShip(b, enemy)) {
            damageEnemyShip(enemy, b.damage);
            addParticle(state, 'smoke', b.x, b.y, 10, 1);
            sounds.hit();
            spent = true;
            break;
          }
        }
      } else if (ballHitsShip(b, p)) {
        damagePlayerShip(p, b.damage);
        addParticle(state, 'smoke', b.x, b.y, 10, 1);
        sounds.hit();
        spent = true;
      }
      if (!spent) {
        for (const island of state.world.islands) {
          const d = Math.hypot(b.x - island.x, b.y - island.y);
          if (d < island.r) {
            addParticle(state, 'splash', b.x, b.y, 8, 0.7);
            spent = true;
            break;
          }
        }
      }
      if (spent) state.balls.splice(i, 1);
    }
    // A ball that spent itself at sea leaves a splash behind.
    for (const b of state.balls) {
      if (b.life <= 0.02 && !b.splashed) {
        b.splashed = true;
        addParticle(state, 'splash', b.x, b.y, 8, 0.8);
        sounds.splash();
      }
    }

    // Loot adrift: sail over it to take it aboard.
    for (let i = state.loot.length - 1; i >= 0; i--) {
      const loot = state.loot[i];
      if (Math.hypot(loot.x - p.x, loot.y - p.y) < 44) {
        if (loot.doubloons) {
          addScore(loot.doubloons);
          toast(`Recovered ${loot.doubloons} doubloons from the wreck.`);
        } else if (loot.good) {
          if (cargoRoom(p) >= loot.amount) {
            p.cargo[loot.good] += loot.amount;
            toast(`Hauled ${loot.amount} ${loot.good} aboard.`);
          } else {
            toast('The hold is full — the cargo drifts on.');
          }
        }
        sounds.coin();
        state.loot.splice(i, 1);
      }
    }

    updateParticles(state, dt);
    updateCamera(state);

    if (p.hull <= 0) {
      state.mode = 'over';
      const best = state.best;
      if (!best || state.score.doubloons > best.doubloons) {
        saveBest({ doubloons: state.score.doubloons, sunk: state.score.sunk });
        state.best = { doubloons: state.score.doubloons, sunk: state.score.sunk };
      }
      toast('The ship is lost.');
    }
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      update(STEP);
      acc -= STEP;
      steps++;
    }
    drawGame(ctx, state);
    input.endFrame();
    requestAnimationFrame(frame);
  }

  updateCamera(state);
  requestAnimationFrame(frame);
}
