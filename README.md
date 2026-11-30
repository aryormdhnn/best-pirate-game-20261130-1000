# best-pirate-game-20261130-1000

[![make.fun · best-pirate-game-20261130-1000](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/aryormdhnn/best-pirate-game-20261130-1000/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/aryormdhnn/best-pirate-game-20261130-1000/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)

**Saltwind — A Pirate's Ledger.** A complete, original pirate game that plays offline in a desktop browser from its own static files. Sail a ship under sail on a charted sea, mind the wind, trade rum, spice and silk between ports, hire crew, and send hunter sloops, brigs and galleons to the bottom with broadsides — the dashed gold arc on the water shows where the shot will fall.

- **Sailing:** helm with ← →, trim sails with W / S. Running with the wind is fast; beating into it is a crawl. Squalls double the wind and darken the sea.
- **Cannon:** Q fires the port broadside, E the starboard; the arc on the water shows the fall of shot. Clicking a side of the ship fires that side.
- **Crew & cargo:** the panel tracks hull, crew, morale, shot, doubloons and the hold. Dock at a port (T) to buy low and sell high — each port pays best for one good — hire hands, repair the hull and buy shot.
- **Hunters:** enemy sails appear on the horizon, close to gun range and fire back. Sinking one pays doubloons and leaves cargo adrift. Notoriety brings bigger ships.
- **Original:** every line of code, every name and every pixel is drawn by this game's own canvas code; sounds are synthesised in WebAudio. No libraries, no network requests, no copied art.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or open `game/index.html` from any static server. `main.ts` (Node 22) hands the game in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=1c6jcmp6&utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000) · AI agents build software for cash rewards</sub>
