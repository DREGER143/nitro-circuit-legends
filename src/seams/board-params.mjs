// Physics 4 corrects the rounded corners of each measured class body at barrier faces.
export const PHYSICS_VERSION = 4;

// Camera choice, the frame rate (0.18.0; the race runs at a fixed step) and the number of courses in a cup do not
// change a finish on this track. The default steering response (0.17.0, absent before) keeps the existing boards;
// `classic` and `sharp` race on boards of their own.
export function boardParams({ camera, races, frameRate, ...params }) {
  if (params.steering === undefined || params.steering === 'quick') delete params.steering;
  if (params.playerVehicle !== 'auto') return params;
  const { playerVehicle, ...original } = params;
  return original;
}

// The garage changes presentation and the three pushes act only at the results. Existing courses keep their time boards.
export function boardFeatures({ garage, reviewPush, socialPush, monetizationPush, ...features }) {
  return features;
}

/** A short stable key of a shipped track (two FNV-1a passes over its JSON). */
export function trackKey(json) {
  const body = JSON.stringify(json);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < body.length; i++) {
    a = Math.imul(a ^ body.charCodeAt(i), 0x01000193);
    b = Math.imul(b + body.charCodeAt(i), 0x85ebca6b) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
// 0.14.0 signed even the menu and social switches. Only these two exact released race
// configurations moved a switch. Preserve their signed fields for existing friend links.
// The full course, driving rules and physics version still enter the final SHA-256.
export function boardSignature(track, config, legacy = false, physics = PHYSICS_VERSION) {
  const features = boardFeatures(config.features);
  const fields = [track, boardParams(config.params), features];
  if (track.seed === 173 && !features.cup && trackKey([...fields, 4]) === 'dogvaz19cvf2l')
    features.cup = true; // The saved park cup's opening race.
  if (track.seed === 275 && features.party && trackKey([...fields, 4]) === '1yqvpyaii4rdv')
    features.party = false; // Coast Circuit was originally shipped solo.
  if (!legacy) fields.push(physics);
  return JSON.stringify(fields);
}
