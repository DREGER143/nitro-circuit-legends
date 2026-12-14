// Seat zero takes the same CPU inputs, contacts, checkpoints and finishes as the rest of the field.
import { neutral, speedOf } from './sim/car';
import { createCpu, driveCpu } from './sim/cpu';
import { mulberry, type Race } from './sim/race';
import type { RaceMoment } from './seams/race';

export function listingPilot(race: Race, seed: number, afterStep?: (visible: boolean) => void) {
  const car = race.car(0);
  const driver = createCpu(0, race.setup.cpuSkill, mulberry(seed));
  const controls = neutral();
  const inputs = new Map([[0, controls]]);
  let events: RaceMoment[] = [];
  return {
    race,
    step(dt: number, visible = true) {
      driveCpu(driver, car, race.cars, race.setup.track, dt, race.rules.drift, controls, race.rules.pads);
      race.step(dt, inputs);
      events = race.events.filter((event) => event.seat === 0);
      if (afterStep) afterStep(visible);
      else race.drain();
    },
    get events() {
      return events;
    },
    get phase() {
      return race.phase;
    },
    get speed() {
      return speedOf(car);
    },
    get throttle() {
      return car.throttle;
    },
    get yawRate() {
      return car.yawRate;
    },
    get finished() {
      return car.finishTime !== null;
    },
  };
}
export type ListingPilot = ReturnType<typeof listingPilot>;
