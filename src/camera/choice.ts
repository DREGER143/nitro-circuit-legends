import { readDevice, writeDevice } from '../device-storage';

// Each local view keeps its own choice across restarts and visits. Fixed cameras never open storage.
export class CameraChoices {
  private choices: boolean[] = [];

  cockpit(view: number): boolean {
    return this.choices[view] ??= readDevice('track-racing-camera:' + view) === 'cockpit';
  }

  toggle(view: number): void {
    const cockpit = !this.cockpit(view);
    this.choices[view] = cockpit;
    writeDevice('track-racing-camera:' + view, cockpit ? 'cockpit' : 'chase');
  }
}
