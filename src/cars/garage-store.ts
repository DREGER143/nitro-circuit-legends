import { readDevice, writeDevice } from '../device-storage';
import type { CarClass } from '../seams/ids';
import { garageOptions, peerGarageChoice, validateGarageChoice, type GarageChoice } from './garage-choice';

export class GarageStore {
  private readonly key: string;
  choice?: GarageChoice;

  readonly lockedVariant?: string;

  constructor(readonly kind: CarClass, playerVehicle?: string) {
    const variants = garageOptions(kind, playerVehicle).variant;
    if (variants.length === 1) this.lockedVariant = variants[0];
    this.key = 'track-racing-garage:' + kind;
    const raw = readDevice(this.key);
    if (raw) {
      try { this.choice = this.deviceChoice(JSON.parse(raw)); } catch { /* Ignore damaged saves. */ }
    }
  }

  private deviceChoice(raw: unknown) {
    const choice = validateGarageChoice(this.kind, raw);
    return choice && this.lockedVariant ? { ...choice, variant: this.lockedVariant } : choice;
  }

  peerChoice(payload: unknown) {
    return peerGarageChoice(this.kind, payload, this.lockedVariant);
  }

  save(value: GarageChoice) {
    const choice = this.deviceChoice(value);
    if (!choice) return;
    this.choice = choice;
    writeDevice(this.key, JSON.stringify(choice));
  }
}
