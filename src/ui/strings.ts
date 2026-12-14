export const words = {
  play: 'Play',
  classes: { kart: 'Kart', regular: 'Regular', scifi: 'Sci-fi' },
  races: 'Races',
  join: 'Join',
  party: 'Party',
  localParty: 'Local party',
  invite: 'Invite',
  quit: 'Quit',
  menu: 'Menu',
  resume: 'Resume',
  restart: 'Restart',
  raceAgain: 'Race again',
  playAgain: 'Play again',
  next: 'Next',
  nextRace: 'Next race',
  podium: 'Podium',
  results: 'Race results',
  cup: 'Cup standings',
  ready: 'Ready',
  starting: 'Starting',
  joining: 'Joining',
  retry: 'Try again',
  grid: 'Starting grid',
  pause: 'Pause',
  paused: 'Paused',
  lap: 'Lap',
  laps: 'Laps',
  time: 'Time',
  bestLap: 'Best lap',
  yourPlace: 'Your place',
  raceTime: 'Race time',
  points: 'PTS',
  challenge: 'Challenge',
  you: 'You',
  go: 'GO!',
  finalLap: 'Final lap',
  wrongWay: 'Wrong way',
  finish: 'Finish!',
  photoFinish: 'Photo finish',
  cupLeader: 'Cup leader',
  seconds: ' s',
  spectating: 'Watching',
  knockedOut: 'Knocked out',
  outLap: 'Out lap',
  newBest: 'New best',
  ghostSplit: 'Ghost split',
  raceNext: 'You race next',
  speedUnit: 'km/h',
  kph: 'KPH',
  steer: 'Steer',
  throttle: 'Accelerate',
  brake: 'Brake',
  drift: 'Drift',
  item: 'Use item',
  shieldActive: 'Shield active',
  nitro: 'Nitro',
  position: 'Position',
  map: 'Track map',
  race: 'Race',
  automatic: 'Auto',
  seat: 'Driver',
};
// Digits are shared by clocks, gauges and the quantized instrument transforms.
export const integers = Array.from({ length: 1001 }, (_, i) => String(i));
export const pairs = Array.from({ length: 100 }, (_, i) => integers[i].padStart(2, '0'));
export function resultTimeLabel(seconds: number | null, estimated: boolean) {
  if (!estimated || seconds === null || !Number.isFinite(seconds)) return timeLabel(seconds);
  const rounded = Math.max(0, Math.round(seconds));
  return '≈' + Math.floor(rounded / 60) + ':' + pairs[rounded % 60];
}

export function timeLabel(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) return '—';
  const ticks = Math.floor(Math.max(0, seconds) * 100 + 1e-8);
  return (
    Math.floor(ticks / 6000) +
    ':' +
    String(Math.floor(ticks / 100) % 60).padStart(2, '0') +
    '.' +
    String(ticks % 100).padStart(2, '0')
  );
}
const suffixes = ['th', 'st', 'nd', 'rd'];
export function ordinal(n: number) {
  if (n % 100 >= 11 && n % 100 <= 13) return 'th';
  return suffixes[n % 10] ?? 'th';
}

export function driverCode(name: string) {
  const trimmed = name.trim();
  const numbered = /^Player (\d{1,2})$/i.exec(trimmed);
  return numbered ? 'P' + numbered[1].padStart(2, '0') : Array.from(trimmed).slice(0, 3).join('').toUpperCase();
}
export function timingGap(time: number | null, leader: number | null) {
  return time === null || leader === null ? '—' : '+' + Math.max(0, time - leader).toFixed(2);
}
