// Garage validation and car specs use the same class order from the manifest.
import type { CarClass } from '../seams/ids';
import data from './classes.json';

const ids = Object.fromEntries(Object.entries(data.classes).map(([kind, record]) => [kind, Object.keys(record.variants)]));

export function carVariants(kind: CarClass): readonly string[] {
  return ids[kind];
}
