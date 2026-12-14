import { lookOptions } from '../packs/vehicles-kit/_shared/look';
import type { CarClass } from '../seams/ids';
import { carVariants } from './variant-ids';

export const finishes = {
  '#dee4e3': 'Silver', '#26292e': 'Graphite', '#e8402f': 'Red', '#ffb15c': 'Amber',
  '#f2c230': 'Gold', '#2fb85a': 'Green', '#28c9d8': 'Cyan', '#9a52e0': 'Violet',
} as const;
export type GarageChoice = Readonly<{
  variant?: string;
  pattern?: typeof lookOptions.pattern[number];
  wheels?: typeof lookOptions.wheels[number];
  rims?: keyof typeof finishes;
  glow?: keyof typeof finishes;
}>;
export type GarageField = keyof GarageChoice;
const colours = Object.keys(finishes) as (keyof typeof finishes)[];
export function garageOptions(kind: CarClass, playerVehicle?: string) {
  const variants = carVariants(kind);
  const variant = playerVehicle && variants.includes(playerVehicle) ? [playerVehicle] : variants;
  return { variant, pattern: lookOptions.pattern, wheels: lookOptions.wheels, rims: colours, glow: colours };
}

export function garageFields(kind: CarClass): readonly GarageField[] {
  return kind === 'scifi' ? ['variant', 'glow'] : ['variant', 'pattern', 'wheels', 'rims'];
}

/** Accept only this class's fields. An empty or unusable record leaves the creator's grid in charge. */
export function validateGarageChoice(kind: CarClass, raw: unknown): GarageChoice | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const options = garageOptions(kind);
  const valid: Partial<Record<GarageField, string>> = {};
  for (const field of garageFields(kind)) {
    if (!Object.hasOwn(raw, field)) continue;
    const value = (raw as Record<string, unknown>)[field];
    if (typeof value === 'string' && (options[field] as readonly string[]).includes(value)) valid[field] = value;
  }
  if (Object.keys(valid).length) return valid as GarageChoice;
}

/** A peer sends its class too: the kart and hovercraft both have a body named "heavy". */
export function peerGarageChoice(kind: CarClass, payload: unknown, playerVehicle?: string): GarageChoice | undefined {
  if (!Array.isArray(payload) || payload.length !== 2 || payload[0] !== kind) return;
  const record = payload[1];
  const choice = validateGarageChoice(kind, record);
  if (choice?.variant && !garageOptions(kind, playerVehicle).variant.includes(choice.variant)) return;
  return choice;
}
