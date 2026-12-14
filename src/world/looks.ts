// The look of each environment at each time of day: road, paint, kerbs, verges, barriers, ground, sky and light.
// Colours are hex; everything else in the world is drawn from these numbers.
import type { Environment } from '../seams/ids';
import type { TrackTime } from '../seams/track';
import type { SkyColors } from '../kit3d/sky';
import type { LightColors } from '../kit3d/lights';

/** `neon`: a dark wall with a glowing top strip and light bars (drawn unlit). */
export type BarrierStyle = 'armco' | 'jersey' | 'tyres' | 'concrete' | 'neon';

export interface Look {
  asphalt: number;
  asphaltDark: number;
  paint: number;
  kerb: [number, number];
  verge: number;
  vergeAlt: number;
  gravel: number;
  ground: number;
  groundAlt: number;
  /** Bands of the far relief from low to high. */
  strata: number[];
  barrier: BarrierStyle;
  barrierColors: [number, number];
  tyreBand: [number, number];
  /** Concrete wall along the start straight: base and its painted band colours. */
  pitWall: [number, number, number];
  pad: { base: number; glow: number };
  /** Far relief: `hills` roll, `cliffs` rise to a banded rim, `coast` falls to a beach and the sea on the +Z side
   *  (src/world/coast.ts), `city` stays low and flat (night circuits ringed by towers). */
  relief: 'hills' | 'cliffs' | 'coast' | 'city' | 'mountains' | 'crater';
  /** Sea colours (coast only): shallow near the shore, deep further out, and the foam line. */
  sea?: { shallow: number; deep: number; foam: number; sand: number };
  /** Neon only: the glow colours of barriers and kerb edges. */
  glow?: [number, number];
  /** Alpine: the frozen lake's ice. Volcano: the lava's glow (rivers in the ground, drawn unlit). */
  ice?: { light: number; dark: number };
  lava?: { hot: number; crust: number };
  /** Snow on high ground from this height above the track's mean (alpine), metres. */
  snowLine?: number;
  reliefHeight: number;
  sky: SkyColors;
  clouds: number;
  light: LightColors;
  sun: [number, number, number];
  fogDensity: number;
  exposure: number;
}

const circuitDay: Look = {
  asphalt: 0x4a4d55, asphaltDark: 0x34363d, paint: 0xf4f4ef, kerb: [0xd7262e, 0xf5f5f0],
  verge: 0x5e9a3e, vergeAlt: 0x4f8a35, gravel: 0xcdbb94, ground: 0x6aa646, groundAlt: 0x58933b,
  strata: [0x5f9b3f, 0x6f9f45, 0x7f9a52, 0x8c9a6a],
  barrier: 'armco', barrierColors: [0xc9d0d6, 0x8d969e], tyreBand: [0xd7262e, 0xf2f2ee], pitWall: [0xe9e9e4, 0x2b62c9, 0xf2f2ee],
  pad: { base: 0x1d3f7a, glow: 0x5ff6ff },
  relief: 'hills', reliefHeight: 34,
  sky: { top: '#2a78d8', mid: '#86c2f2', horizon: '#dceefa', glow: '#fff6dc', cloudLight: '#ffffff', cloudShade: '#b8c4dc', cloudFlank: '#eef2fa' },
  clouds: 24,
  light: { sky: 0xbfdcff, ground: 0x7a8f5a, ambient: 0xffffff, sun: 0xfff1d8, fog: 0xd6e6f2 },
  sun: [60, 90, 30], fogDensity: 0.0016, exposure: 1,
};

const canyonDusk: Look = {
  asphalt: 0x5a6680, asphaltDark: 0x465066, paint: 0xf6efe2, kerb: [0xe0601c, 0xf6efe2],
  verge: 0xc98a52, vergeAlt: 0xb97a45, gravel: 0xa65a35, ground: 0xd09058, groundAlt: 0xbf7c48,
  strata: [0xc8743f, 0xa9512f, 0xd99a5c, 0x8e3f2a, 0xe0b47a, 0xb4603a],
  barrier: 'jersey', barrierColors: [0xf0e6d6, 0xe0601c], tyreBand: [0xe0601c, 0xf0e6d6], pitWall: [0xe8dccb, 0x2f4d73, 0xf0e6d6],
  pad: { base: 0x6a2a12, glow: 0xffd23a },
  relief: 'cliffs', reliefHeight: 70,
  sky: { top: '#3a5fa8', mid: '#e7a77a', horizon: '#ffcf96', glow: '#ffe2a8', cloudLight: '#ffd7a6', cloudShade: '#9a6f86', cloudFlank: '#f2a77e' },
  clouds: 14,
  light: { sky: 0xffd2a8, ground: 0x9a5a3a, ambient: 0xffe6cc, sun: 0xffb877, fog: 0xf0c49a },
  sun: [-80, 38, 55], fogDensity: 0.0013, exposure: 1,
};

const coastDay: Look = {
  asphalt: 0x646872, asphaltDark: 0x4c535e, paint: 0xfffaf0, kerb: [0x1788be, 0xfff8df],
  verge: 0xeed5a0, vergeAlt: 0xf1dab0, gravel: 0xddbc86, ground: 0xf2d9a8, groundAlt: 0xd8c18c,
  strata: [0xb9b584, 0xb4ae75, 0xd0c08c], barrier: 'jersey', barrierColors: [0xf6ead3, 0x69aaaa],
  tyreBand: [0x177aa5, 0xffefd6], pitWall: [0xfff3dc, 0x1886af, 0xfffbeb],
  pad: { base: 0x155566, glow: 0xffd365 }, relief: 'coast', reliefHeight: 21,
  sea: { shallow: 0x00e2c7, deep: 0x008fba, foam: 0xf4fff7, sand: 0xffe9bd },
  sky: { top: '#258bd1', mid: '#75c9ea', horizon: '#dbf1ed', glow: '#fff2ce', cloudLight: '#fff9e8', cloudShade: '#bbd5dd', cloudFlank: '#f3faf5' },
  clouds: 9, light: { sky: 0xd8f1ff, ground: 0xcfbd87, ambient: 0xfff3df, sun: 0xffedc9, fog: 0xd1eceb },
  sun: [-36, 104, 24], fogDensity: 0.00094, exposure: 1,
};

const neonNight: Look = {
  asphalt: 0x626a83, asphaltDark: 0x475268, paint: 0xcadff2, kerb: [0x429fb8, 0xbfbbdc],
  verge: 0x363e55, vergeAlt: 0x32394d, gravel: 0x55526a, ground: 0x34394c, groundAlt: 0x293449,
  strata: [0x202a41, 0x30334a, 0x37384f], barrier: 'neon', barrierColors: [0x35445b, 0x56647a],
  glow: [0x46d8e4, 0xff659e], tyreBand: [0x758ca6, 0x545571], pitWall: [0x454a60, 0x175369, 0xe5fbff],
  pad: { base: 0x302854, glow: 0xffb251 }, relief: 'city', reliefHeight: 8,
  sky: { top: '#080d23', mid: '#1a2343', horizon: '#434363', glow: '#767499', cloudLight: '#363d59', cloudShade: '#1d243d', cloudFlank: '#2c344f' },
  clouds: 4, light: { sky: 0x94a5d2, ground: 0x4c567c, ambient: 0x9da9cc, sun: 0xc3d7ff, fog: 0x353950 },
  sun: [-42, 78, -56], fogDensity: 0.0017, exposure: 1,
};

const alpineDay: Look = {
  asphalt: 0x4c5260, asphaltDark: 0x383c48, paint: 0xf6f8fb, kerb: [0xd23a3a, 0xf4f6f8],
  verge: 0xb3c3d2, vergeAlt: 0x91a6bd, gravel: 0x81919f, ground: 0xe3ecf3, groundAlt: 0xa1b6cd,
  strata: [0x495765, 0x7d92a8, 0xb8c8d6, 0xf2f6fa], barrier: 'armco', barrierColors: [0xd5dbe0, 0x9aa3ab],
  tyreBand: [0xd23a3a, 0xf4f6f8], pitWall: [0xf0f2f4, 0xc8323a, 0xffffff],
  pad: { base: 0x1d3f7a, glow: 0x7af0ff }, relief: 'mountains', reliefHeight: 95,
  ice: { light: 0x82cee2, dark: 0x448ea8 }, snowLine: 42,
  sky: { top: '#1f66c9', mid: '#7fb9ec', horizon: '#e4f1fb', glow: '#fffbe8', cloudLight: '#ffffff', cloudShade: '#b5c6dc', cloudFlank: '#f1f5fb' },
  clouds: 18, light: { sky: 0xc3d9fc, ground: 0x849bb9, ambient: 0xe0eafa, sun: 0xffe8c9, fog: 0xd4e2ef },
  sun: [80, 56, -25], fogDensity: 0.0011, exposure: 0.95,
};

const volcanoNight: Look = {
  asphalt: 0x747480, asphaltDark: 0x5d5b69, paint: 0xf0e2d0, kerb: [0xd77548, 0x94847f],
  verge: 0x615053, vergeAlt: 0x58494e, gravel: 0x75645d, ground: 0x594e58, groundAlt: 0x4d454f,
  strata: [0x4a3d48, 0x574454, 0x383641, 0x6a4945], barrier: 'concrete', barrierColors: [0x55494a, 0xff7a2a],
  tyreBand: [0xff6a1a, 0x2a2426], pitWall: [0x4a4042, 0xff7a2a, 0x2f2a2b],
  pad: { base: 0x3a140c, glow: 0xffc23a }, relief: 'crater', reliefHeight: 80,
  lava: { hot: 0xff7a1a, crust: 0x5a1c10 },
  sky: { top: '#17182c', mid: '#362538', horizon: '#895044', glow: '#ff8a3a', cloudLight: '#69484e', cloudShade: '#30212e', cloudFlank: '#50323b' },
  clouds: 7, light: { sky: 0xd3def7, ground: 0xa58277, ambient: 0xdad0d5, sun: 0xffc5a4, fog: 0x4d3542 },
  sun: [-30, 40, -60], fogDensity: 0.00145, exposure: 1.05,
};

/** Day, dusk and night variants are derived from each environment's own time by light and sky only. */
function retime(look: Look, time: TrackTime): Look {
  if (time === 'day') {
    return { ...look, sky: circuitDay.sky, light: { ...circuitDay.light, ground: look.light.ground }, sun: [60, 90, 30], clouds: 22 };
  }
  if (time === 'dusk') {
    return { ...look, sky: canyonDusk.sky, light: { ...canyonDusk.light, ground: look.light.ground }, sun: [-80, 38, 55], clouds: 14 };
  }
  return {
    ...look,
    sky: { top: '#060a1c', mid: '#121a3a', horizon: '#2a2a52', glow: '#3c3a6a', cloudLight: '#2c3058', cloudShade: '#0c1028', cloudFlank: '#1c2044' },
    light: { sky: 0x3a4a8a, ground: 0x1a1c2a, ambient: 0x6070b0, sun: 0x9fb4ff, fog: 0x1a1e38 },
    sun: [40, 70, -50], clouds: 8, fogDensity: look.fogDensity * 1.2,
  };
}

const OWN: Readonly<Record<Environment, { look: Look; time: TrackTime }>> = {
  circuit: { look: circuitDay, time: 'day' },
  canyon: { look: canyonDusk, time: 'dusk' },
  coast: { look: coastDay, time: 'day' },
  neon: { look: neonNight, time: 'night' },
  alpine: { look: alpineDay, time: 'day' },
  volcano: { look: volcanoNight, time: 'night' },
};

export function lookOf(environment: Environment, time: TrackTime): Look {
  const own = OWN[environment];
  return time === own.time ? own.look : retime(own.look, time);
}
