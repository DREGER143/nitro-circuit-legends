import { GarageStore } from './cars/garage-store';
import { garageStand } from './cars/garage-stand';
import type { Frame } from './frame/frame';
import type { CarViewDeps } from './seams/cars';
import type { CarClass } from './seams/ids';
import type { UiSkin } from './seams/ui';
import { garageScreen } from './ui/garage';

/** Loaded only by a game with the switch on. The preview exists only while its menu is mounted. */
export function createGarage(kind: CarClass, playerVehicle: string, frame: Frame, deps: () => Omit<CarViewDeps, 'parent'>, nextVariant: () => string) {
  const store = new GarageStore(kind, playerVehicle);
  let stand: ReturnType<typeof garageStand> | undefined;
  return {
    kind, store,
    get stand() { return stand; },
    screen(parent: HTMLElement, skin: UiSkin, back: () => void) {
      return garageScreen(parent, store, nextVariant(), back, area => {
        const preview = garageStand(frame, deps(), area, kind, skin);
        stand = preview;
        return { show: preview.show, turn: preview.turn, dispose() { stand = undefined; preview.dispose(); } };
      });
    },
  };
}
