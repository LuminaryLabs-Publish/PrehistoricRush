import { DEFAULT_RACER_ID, getRacerProfile } from "./racer-catalog.js";

export const RACER_SELECTION_STORAGE_KEY = "prehistoric-rush:racer:v1";

function storage() {
  try { return globalThis.localStorage ?? null; }
  catch { return null; }
}
export function loadSelectedRacerId(location = globalThis.location, fallback = DEFAULT_RACER_ID) {
  const requested = new URLSearchParams(location?.search ?? "").get("racer");
  let saved;
  try { saved = storage()?.getItem(RACER_SELECTION_STORAGE_KEY); } catch { /* private browsing */ }
  for (const candidate of [requested, saved, fallback]) {
    if (!candidate) continue;
    try { return getRacerProfile(candidate, { playableOnly: true }).id; }
    catch { /* continue to the canonical default */ }
  }
  return DEFAULT_RACER_ID;
}

export function saveSelectedRacerId(id) {
  const racerId = getRacerProfile(id, { playableOnly: true }).id;
  try { storage()?.setItem(RACER_SELECTION_STORAGE_KEY, racerId); } catch { /* the race URL still carries the choice */ }
  return racerId;
}
