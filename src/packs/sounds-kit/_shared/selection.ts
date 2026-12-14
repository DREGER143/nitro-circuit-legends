// Rank by estimated ear level after distance and bus trim. Equal levels prefer the near or higher-priority bus.
import { distanceGain } from "./engine";
import { SOUND_BUSES, type SoundBus } from "./types";
export interface Candidate {
  bus: SoundBus;
  strength: number;
  distance: number;
  selected: boolean;
  end: number;
}

export function score(v: Candidate, levels: Readonly<Record<SoundBus, number>>, at: number) {
  if (v.end <= at) return 0;
  const tail = Math.min(1, (v.end - at) / 0.13);
  return v.strength * distanceGain(v.distance) * levels[v.bus] * tail;
}

export function weaker(a: Candidate, b: Candidate, levels: Readonly<Record<SoundBus, number>>, at: number) {
  const difference = score(a, levels, at) - score(b, levels, at);
  if (difference !== 0) return difference < 0;
  if (a.distance !== b.distance) return a.distance > b.distance;
  return SOUND_BUSES.indexOf(a.bus) > SOUND_BUSES.indexOf(b.bus);
}

export function selectVoices(voices: readonly (Candidate | null)[], ceiling: number,
  levels: Readonly<Record<SoundBus, number>>, at: number, first = 0) {
  let count = 0;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    if (v === null) continue;
    v.selected = i >= first && score(v, levels, at) > 0.0001;
    if (v.selected) count++;
  }
  while (count > ceiling) {
    let quietest: Candidate | null = null;
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      if (v?.selected && (!quietest || weaker(v, quietest, levels, at))) quietest = v;
    }
    if (quietest) quietest.selected = false;
    count--;
  }
}
