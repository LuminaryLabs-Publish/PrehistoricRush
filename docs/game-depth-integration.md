# Prehistoric Rush — Game Depth Kit integration
2026-12-28 · Guide 200 · Monarch 0.0.8 (207eec2916367207deb38b81a57a57004c8d5275)
Upstream Game Depth Kit: LuminaryLabs-Dev/LuminaryLabs at 6c0f7dce35dfac3cdcb68cf05a427288804bbe20.

## Passes
1. Baseline: inspected production spine, current main 9ef7396a70e872b82b4832c820345b409b45655, race settlement, menu, cup and cached runtime pins.
2. Composition: copied unchanged generic kit reducers and ten domain factories; added an editable Monarch profile and browser loader.
3. Integration: finalized race receipt, isolated local journal storage, optional cosmetics, training goals, field notes, rank and narrative chapters; safe/risky route marks; original scoring untouched.
4. Expansion: matrix of every racer and habitat; three-race mastery, five-habitat exploration, career and cup goals.
5. Hardening: invalid/duplicate receipts, atomic spend, corrupt storage, quota failures, serialized writes, optimistic storage check; syntax checks.

## Audits
- Domain coverage: all ten configured by actual Monarch Sequence; matrix and reward assertions passed. The living-systems domain observes existing route events and skill use; it does not replace environment simulation.
- Regression: existing cup-rules, system-policies and race-field tests passed (five worlds, 12 racers, 144 finishes, deterministic repeat). No race simulation, balance, authority, renderer, asset, vendor or workflow changes.
- Release integrity: files only under src/depth, two page hooks, one test, and this report. Existing Pages staging copies src recursively; pinned engine URLs unchanged. Full rendered browser race, touch ergonomics and real multiplayer were not proven in this environment. A local headless browser smoke attempt produced no usable DOM output. Node reported existing Monarch AbortSignal listener warnings; tests completed normally.

Run: node tests/game-depth-journal.mjs; node tests/cup-rules.mjs; node tests/system-policies.mjs; node tests/race-field.mjs.
Journal storage is per browser and not retroactive; no competitive benefits or cloud sync. A browser without Web Locks uses in-tab serialization and optimistic conflict checking. Receipt deduplication is bounded to the most recent 512 receipts.
