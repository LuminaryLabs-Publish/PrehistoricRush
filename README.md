# Prehistoric Rush

**Nexus (Monarch) Engine branch 0.0.9 · .nexus project**

The safest line through each encounter is the middle of the road. Follow the blue lane for a short burst if nobody is blocking it. Green restores stamina. Read the gold marker before taking a shortcut. A jump clears an obstacle, sand rewards a sprint, and a quiet vent or retreating tide creates a brief opening. The same ten checkpoints count on every line.

[Play Prehistoric Rush](https://luminarylabs-publish.github.io/PrehistoricRush/)

Choose **Race**, pick one of 12 dinosaurs and use **Customize** to save that racer's colors, markings and head shape. **Choose circuit** lifts the camera above the five routes. Pick a pin or a course name, then **Go to grid**. The same racer and landscape stay on screen. For a five-event championship, choose **Valley Cup** on the racer screen. The browser saves standings between events. Finish the cup to unlock amber trim.

## Play locally

Run `python3 play.py` from this folder. On Windows, use `py play.py`. Follow the printed address in a WebGL2 browser. The server defaults to port 8773. Use the same browser profile and address to keep your progress. Opening the HTML file directly will block module loading.

| Control | Action |
| --- | --- |
| A and D or left and right | Steer |
| W or up | Sprint while you have stamina |
| Space | Jump |
| E | Use your racer's skill |
| Escape | Pause a solo race |
| Enter | Restart, advance the cup or request a rematch |

Touch players can use the onscreen controls. Guide & settings includes sound, camera motion, graphics and trim preferences. Audio starts after interacting with the race.

The center lane is safer. Look for a side marker before the next gate. A clean crossing gives you speed. A miss costs time. All ten checkpoints still count.

## Play with others

Install Node.js before starting the launcher for local rooms. Open the same address in separate tabs or browser profiles. Choose **Multiplayer**, select your racers, pick the same course and press **Find a room**. The game looks for an open room in order. Wait for your group before pressing **Ready**. AI fills vacancies when all connected players are ready.

The coordinator orders inputs. Only the original human seats count toward a majority. In a 12-person race, seven matching votes confirm a checkpoint. A tie keeps the last confirmed state and triggers replay. Losing the coordinator still requires seven votes. A single remaining client cannot settle a full room.

Local mode stays on one machine. The optional `--public-rooms` mode uses public PeerJS signaling. Other people could join. No relay is bundled. Cross-router operation remains unverified.

## Editing the game

Open [the project sequence](scenes/project.nexus). Monarch loads the menu, creator, roster, effects, room, race, pause, cup, results and win documents alongside five world recipes. Edit the named inputs in those files. Native sequence operations are registered in `src/shared/project.js`. Seven shared Monarch sequences define the race rules for all five courses. Edit `flow` for countdown and finish, `drivers` for overtaking and tactics, `contacts` for ability hits and resistance, `hazards` for obstacle windows and pacing, `lens` for the chase camera, `rewards` for cup ranking and unlocks, and `authority` for quorum and checkpoint decisions.

Each `policy` step supplies settings and ordered rules. Every condition in a row must match. The first matching row wins, with `otherwise` as the fallback. The loader compiles these tables once. JavaScript handles the fixed simulation tick, movement math, rendering, controls, storage and WebRTC. A room checks the simulation rules before accepting peers. Camera changes do not affect compatibility. The browser loads the project over HTTP. Keep `scenes/` next to `vendor/` when packaging.

Run `node tools/tour/build.mjs --write` after a world change to regenerate `scenes/stages.nexus` using `tools/tour/series.nexus` and the model checks in `tools/tour/creature.nexus`. Run again without `--write` to verify. The source revision on branch 0.0.9 is `c4820cd95900292ed1a704b8fbbc41e8580e0e51`. Its package declares 0.0.8. Branch and commit identify the development build. The browser bundle uses that exact revision, with the two existing adapter implementations linked against its exports. For rebuilding set `MONARCH_DIR` to a clean checkout of the pinned commit.

## Landscape and menus

Start in [.agent/PrehistoricRush-Kit](.agent/PrehistoricRush-Kit/README.md). Under `factories/`, edit `world.nexus` for region positions, links and camera timings, `terrain.nexus` for persistent ground, `models.nexus` for species and dyes, and `composition.nexus` for the ten landmarks per circuit. The `lod`, `streaming` and `rendering` sequences set detail, lookahead and pixel budgets. The overview connects all five routes. Each race keeps its own timing, checkpoints and collision surface.

Every course uses one set of placements for the distant silhouettes and nearby scenery. The skyline comes from surveyed terrain. Each gate anchors a ridge shared by the overhead and ground views. Adjust summit heights in `composition.nexus`, rock profiles in `terrain.nexus` and haze in `rendering.nexus`. Run `npm run kit:build` after edits. Set weather, contact effects and particle limits in `scenes/effects.nexus`. Wind moves weather through fixed route cells. Footfalls, boosts, collisions and landings keep their original world positions as the racer moves away.

Run `node tests/visual-continuity.mjs` to check surface indices, peak alignment, distance transitions, particle movement, reduced motion and reset. Add `jurassic-valley` to exercise the first circuit separately.

Select a numbered region to fly from the square world map to its route. Each diamond shows a shortcut, the distance from the grid and which side to take. Choose **Whole world** to pull back. **Go to grid** takes the selected racer into that course. The altitude contours and boundary lines disappear in the race.

After changing the regional paths, run `npm run kit:geography`. It builds the kit, verifies the stages, prepares Foundation cells and 63 pickup heights per route, then bakes the rendered strips. Commit the regenerated world, stages, heights and survey documents together. A changed route invalidates the old geography and room fingerprint. Run `node tests/regional-atlas.mjs` to compare the map against the active trajectories. The height document preserves the engine’s field order and blend modes for exact moving contacts. Positions outside the prepared area use the live resolver. Coastal Jungle keeps its analytic surface.

The solo simulation runs at 60 fixed steps per second with bounded catch-up. When a draw stalls, a timer advances the same clock. Pause, restart and hidden tabs reset the time budget. Rooms retain their own 20 Hz clock and strict majority. Presentation interpolates the racers independently on each display refresh.

Run `node tests/race-pacing.mjs` to compare terrain samples, motion intents and clock rates. Run `node tests/living-world.mjs` to check route alignment, mesh indices, checkpoints and the streamed section limit. The camera, scenery and local paint settings remain outside multiplayer consensus.

## Development

Run `npm ci` and `npm test` with Node.js 24. Run `node tools/tour/build.mjs` to verify the five course recipes and assets. Run `node tests/room-matrix.mjs` to check multiplayer reconciliation. Browser tests require Python, Playwright and Chromium.

Run `python3 tests/living-browser.py` to select all 12 racers, exercise the portrait controls and finish a five-circuit Cup in one browser session. Pass a staged Pages directory as the first argument to test the release loader. Set `CHROMIUM` for a custom executable or `RUSH_EVIDENCE` to save screenshots. This test advances gameplay ticks between captures. Measure frame rates separately during normal play.

GitHub Pages serves the static files from `main` through `.github/workflows/deploy.yml`. Keep `vendor/` alongside `src/`. The browser imports Nexus (Monarch) Engine branch 0.0.9, Three.js 0.179.1 and PeerJS 1.5.5 directly from that folder. Online rooms also need a signaling service. See [PLAY.txt](PLAY.txt) for credits and licensing.
