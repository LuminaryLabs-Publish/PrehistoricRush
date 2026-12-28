# Prehistoric Rush

**Nexus (Monarch) Engine 0.0.7 · Pass 9**

The safest line through each encounter is the middle of the road. Follow the blue lane for a short burst if nobody is blocking it. Green restores stamina. Read the gold marker before taking a shortcut. A jump clears an obstacle, sand rewards a sprint, and a quiet vent or retreating tide creates a brief opening. The same ten checkpoints count on every line.

[Play Prehistoric Rush](https://luminarylabs-publish.github.io/PrehistoricRush/)

Pick a dinosaur and a course for a single race, or start the five-event Valley Cup. In a cup, each finish earns points. Your browser saves the standings between events. Finish the cup to unlock amber trim. All 12 racers are available from the start.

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

Install Node.js before starting the launcher for local rooms. Open the same address in separate tabs or browser profiles. Pick the same course, then choose **Join multiplayer**. The game looks for an open room in order. Wait for your group before pressing **Ready**. AI fills vacancies when all connected players are ready.

The coordinator orders inputs. Only the original human seats count toward a majority. In a 12-person race, seven matching votes confirm a checkpoint. A tie keeps the last confirmed state and triggers replay. Losing the coordinator still requires seven votes. A single remaining client cannot settle a full room.

Local mode stays on one machine. The optional `--public-rooms` mode uses public PeerJS signaling. Other people could join. No relay is bundled. Cross-router operation remains unverified.

## Development

Run `npm ci` and `npm test` with Node.js 24. Run `node tools/tour/build.mjs` to verify the five course recipes and assets. Run `node tests/room-matrix.mjs` to check multiplayer reconciliation. Browser tests require Python, Playwright and Chromium.

GitHub Pages serves the static files from `main` through `.github/workflows/deploy.yml`. Keep `vendor/` alongside `src/`. The browser imports Nexus (Monarch) Engine 0.0.7, Three.js 0.179.1 and PeerJS 1.5.5 directly from that folder. Online rooms also need a signaling service. See [PLAY.txt](PLAY.txt) for credits and licensing.
