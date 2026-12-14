// Replay the same door openings, wheel angles and detachable panels when a handle changes detail or damage.
import type { Object3D } from "three";
import type { vehicleInfo } from "./lookup";
import type { Damage } from "./design";

type VehicleInfo = ReturnType<typeof vehicleInfo>;
export class VehicleJoints {
  private readonly closedDoorZ: Float64Array;
  private readonly doorValues: Float32Array;
  private readonly panels: string[];
  private readonly detached: Uint8Array;
  private readonly tires: Array<Object3D | undefined> = [];
  private spin = 0;
  private steer = 0;
  private crank = 0;
  private damage: Damage = "intact";

  constructor(
    private info: VehicleInfo,
    private parts: Record<string, Object3D>,
    extraGear: boolean
  ) {
    this.closedDoorZ = new Float64Array(info.doors.length);
    this.doorValues = new Float32Array(info.doors.length);
    this.panels = [...info.panels];
    if (extraGear && !this.panels.includes("roofGear")) this.panels.push("roofGear");
    this.detached = new Uint8Array(this.panels.length);
  }

  get doorOpen() {
    return this.doorValues.some((value) => value > 0.001);
  }

  setDoor = (name: string, openness: number) => {
    const i = this.info.doors.findIndex((door) => door.name === name);
    if (i < 0) return;
    const door = this.info.doors[i];
    const value = (this.doorValues[i] = Math.max(0, Math.min(1, openness)));
    const part = this.parts[name];
    if (!part) return;
    if (door.kind === "slide") part.position.z = this.closedDoorZ[i] + value * door.open;
    else part.rotation[door.kind === "swing" ? "y" : "x"] = value * door.open;
  };

  setCrank = (angle: number) => {
    this.crank = angle;
    if (!this.parts.crank) return;
    this.parts.crank.rotation.x = angle;
    this.parts.pedalLeft.rotation.x = -angle;
    this.parts.pedalRight.rotation.x = -angle;
  };

  setWheels = (spin: number, steer: number) => {
    this.spin = spin;
    this.steer = steer;
    if (this.parts.fork) this.parts.fork.rotation.y = steer;
    this.setCrank(spin * 0.36);
    for (const [i, wheel] of this.info.wheels.entries()) {
      const part = this.parts[wheel.name],
        tire = this.tires[i];
      if (!part || !tire) continue;
      part.rotation.y = wheel.steers && !this.parts.fork ? steer : 0;
      tire.rotation.x = this.damage === "wrecked" ? 0 : spin;
    }
  };

  private applyPanels() {
    for (const [i, name] of this.panels.entries()) {
      const part = this.parts[name];
      if (!part) continue;
      part.visible = this.detached[i] === 0;
      // Rigid surface batches follow the joints below this pivot.
      part.scale.setScalar(part.visible ? 1 : 0);
    }
  }

  setDetached = (names: readonly string[]) => {
    for (const [i, name] of this.panels.entries()) this.detached[i] = names.includes(name) ? 1 : 0;
    this.applyPanels();
  };

  bind(damage: Damage) {
    this.damage = damage;
    this.tires.length = 0;
    for (const wheel of this.info.wheels) this.tires.push(this.parts[wheel.name]?.getObjectByName("tire") ?? this.parts[wheel.name+"Tyre"]);
    const savedCrank = this.crank;
    this.setWheels(this.spin, this.steer);
    this.setCrank(savedCrank);
    for (const [i, door] of this.info.doors.entries()) {
      this.closedDoorZ[i] = this.parts[door.name]?.position.z ?? 0;
      this.setDoor(door.name, this.doorValues[i]);
    }
    this.applyPanels();
  }

  clear() {
    this.tires.length = 0;
  }
}
