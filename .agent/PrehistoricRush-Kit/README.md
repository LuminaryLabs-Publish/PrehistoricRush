# PrehistoricRush-Kit

This local tool builds the dinosaur collection and five habitats for Prehistoric Rush. The field survey is a second playable example. Both use Nexus (Monarch) Engine branch 0.0.9, pinned to c4820cd95900292ed1a704b8fbbc41e8580e0e51. The upstream package still labels itself 0.0.8.

## Open the studio

From the repository root, run `npm run kit:studio` and open [Field studio](http://127.0.0.1:8081/.agent/PrehistoricRush-Kit/). The server binds to loopback. This authoring tool stays outside the Pages release.

Select a dinosaur, drag to orbit, change the motion, open **Shape & stride** and adjust the model. Change the habitat light, canopy or preview detail. Export the recipe and place it in this folder’s `sources/` under its original filename. Each export includes all edits to that file. The browser keeps unsaved changes only for this session. **Restore** discards edits for the current entry. Detail level and motion are preview controls.

## Build and verify

Run the commands below at the repository root. The ordinary build uses the checked-in runtime and Node with ES modules. Browser tests use Python, Playwright and Chromium.

| Task | Command |
| --- | --- |
| Generate the reserve and world sequences | `npm run kit:build` |
| Check generated files against the source | `npm run kit:check` |
| Check Jurassic Valley first | `node tests/visual-continuity.mjs jurassic-valley` |
| Inspect the game | `python3 play.py` |
| Check linked courses | `node tests/living-world.mjs` |
| Check every view distance | `node tests/visual-continuity.mjs` |
| Play the full Cup in Chromium | `python3 tests/living-browser.py` |
| Check race and vote consistency | `node tests/room-matrix.mjs` |
| Export a clean standalone game | `npm run kit:export -- ../field-survey` |
| Play the export and test recipe editing | `python3 tests/kit-browser.py ../field-survey` |

The build compiles Jurassic Valley alone and then the complete set. It reproduces recorded Sequence runs, tries a bad tree reference, checks that one local light edit leaves the other regions alone, inspects all six plant detail levels, and exercises idle, run, ability, landing and flight on the GLB rigs. A stale generated scene fails the check. Keep edits in inputs and regenerate.

## Choose the owner of each edit

| Input | Effect |
| --- | --- |
| `catalog.json` and `kit.nexus` | Source IDs, ordered subgraphs and published collection |
| `sources/look.nexus` | Shared ink, paper, lane signals, bark, surface roughness and scale relief |
| `sources/fauna.nexus` | Geometry profile and stride length in metres by animal ID |
| `sources/motion.nexus` | Family mass, lean, foot phases, wing pose and camera framing |
| `sources/flora.nexus` | Seed, species silhouettes and six geometry budgets |
| `sources/response.nexus` | Camera, landing, impact and notification timing |
| `sources/<habitat>.json` | Ground, planting patterns, light, material sound, location and action labels |
| `factories/world.nexus` | Region frames, links and menu shots |
| `factories/terrain.nexus` | Ground, ridges and horizon |
| `factories/models.nexus` | Livery, shapes, ground clearance and distant paint |
| `factories/composition.nexus` | Gate location, bank, height and silhouette at each summit |
| `factories/lod.nexus` | Switching thresholds and crossfades |
| `factories/streaming.nexus` | Predictive preload and bounded resident sections |
| `factories/rendering.nexus` | Lighting distance, shadow cadence, quality floor and frame targets |

The browser race loads `scenes/reserve.nexus` and the seven generated world documents. The local editor and exported field survey instead run the collection graph from its source. The shared modules in `src/field/` build the same geometry, animation and materials for all three. Racers still use the original GLBs in `assets/models/racers/`. The racing project owns the route, hit tests, rewards, collision bounds and majority votes. Cosmetic proportions never set hit boxes. After changing race geography follow the root README to regenerate survey, height and stage data and verify the physical route against the authored gates.

## Verify reuse

Export into a new directory. From that directory run `python3 -m http.server 8082 --bind 127.0.0.1` and open [Field survey](http://127.0.0.1:8082/). Identify five animals across five habitats. The export contains the editable kit, animal models, shared rendering modules, font license and the required local engine modules. It uses no race page, room service, score state or hosted assets.
