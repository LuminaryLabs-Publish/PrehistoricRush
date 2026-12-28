import {project} from '../shared/project.js';
import {defineRacerProfile} from './racer-profile.js';
export const DEFAULT_RACER_ID=project.menu.defaultRacer;
const profiles=Object.freeze(project.roster.profiles.map(p=>defineRacerProfile(p)));
const byId = new Map(profiles.map((profile) => [profile.id, profile]));

export function listRacerProfiles({ playableOnly = false } = {}) {
  return playableOnly ? profiles.filter((profile) => profile.availability === "playable") : [...profiles];
}

export function getRacerProfile(id = DEFAULT_RACER_ID, { playableOnly = false } = {}) {
  const profile = byId.get(String(id));
  if (!profile) throw new RangeError(`Unknown racer profile: ${id}.`);
  if (playableOnly && profile.availability !== "playable") throw new RangeError(`Racer profile is not playable yet: ${id}.`);
  return profile;
}

export function resolvePlayableRacerProfile(id = DEFAULT_RACER_ID) {
  try {
    return getRacerProfile(id, { playableOnly: true });
  } catch {
    return getRacerProfile(DEFAULT_RACER_ID, { playableOnly: true });
  }
}
