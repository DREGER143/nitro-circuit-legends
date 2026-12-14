// Frame is metres, +Z front and +X left. Cabin stations run from rear to front.
import { STYLES } from "./pixel/profile";
import { familyWheel } from "./face-families";
import type { Vec3 } from "./modeling";
export const lods = ["near", "mid", "far"] as const,
  damages = ["intact", "dented", "wrecked"] as const;
export type Lod = (typeof lods)[number];
export type Damage = (typeof damages)[number];
import { bodyPrograms, carRecords, type BodyDimensions, type CarRecord } from "./body-programs";
export interface Design extends CarRecord, BodyDimensions { words?: string; garage?: boolean; batchStockTrim?: boolean }
export const designs: Design[] = carRecords.map((record) => {
  const body = bodyPrograms[record.body](record.parameters);
  if (!record.pixel.fittedDoors) {
    const style = STYLES[record.pixel.style];
    const half = body.length / 2;
    const rearEdge = body.rearDoorEdge ?? body.cab[0] + 0.1;
    body.cab = [style.cabR * half, style.roofR * half, style.roofF * half, style.cabF * half];
    body.rearDoorEdge = Math.max(rearEdge, body.cab[0] + 0.06);
  }
  const addOns = [...record.addOns];
  if (record.pixel.roof === "rack" && !addOns.includes("roofRack")) addOns.push("roofRack");
  return { ...record, ...body, addOns, wheel: familyWheel(record, body.wheel) };
});
// The lifted body can have a different greenhouse while retaining its original hinges and sockets.
export function shellCab(design: Design) {
  if (!design.pixel.fittedDoors || "recordCab" in STYLES[design.pixel.style]) return design.cab;
  const style = STYLES[design.pixel.style];
  return [style.cabR, style.roofR, style.roofF, style.cabF].map(u => u * design.length / 2);
}
export const names = [...new Set(designs.map((design) => design.class))];
export const styles = [...new Set(designs.map((design) => design.style))];

// The asset editor may switch one selector at a time; an exact record always wins.
export function selectRecord<T extends { id: string; class: string; style: string }>(
  records: readonly T[],
  cls: string,
  style: string,
  number: number,
  preferStyle = false
): T {
  const id = [cls, style, number].join("/");
  return (
    records.find((row) => row.id === id) ??
    records.find((row) => row.style === style && row.class === cls) ??
    records.find((row) => (preferStyle ? row.style === style : row.class === cls)) ??
    records[0]
  );
}
export const selectDesign = (cls: string, style: string, number: number, preferStyle = false) =>
  selectRecord(designs, cls, style, number, preferStyle);
export const lens = {
  head: { intensity: 3.3, off: "#455b68", on: "#fffbe3" },
  brake: { intensity: 1.25, off: "#501320", on: "#ff0612" },
  reverse: { intensity: 2.5, off: "#3b4a50", on: "#f9ffff" },
  indicatorLeft: { intensity: 1.32, off: "#583319", on: "#ff8706" },
  indicatorRight: { intensity: 1.32, off: "#583319", on: "#ff8706" },
  roof: { intensity: 2.6, off: "#74684f", on: "#ffed9f" },
  beaconA: { intensity: 1.68, off: "#55152c", on: "#ff0715" },
  beaconB: { intensity: 1.9, off: "#153555", on: "#0f61ff" }
} as const;
export type Lamp = keyof typeof lens;
// List the switchable circuits fitted to this class.
export function lampNames(design: Design): Lamp[] {
  const groups: Lamp[] = ["head", "brake", "reverse", "indicatorLeft", "indicatorRight"];
  if (design.addOns.includes("roofSign") || design.addOns.includes("destinationBoard"))
    groups.push("roof");
  if (design.addOns.includes("lightBar")) groups.push("beaconA", "beaconB");
  return groups;
}
// Return the distance between the wheel centre lines.
export const track = (design: Design) => design.width - design.tyre + design.trackOffset;
// Return the lateral offset of each front seat.
export const seatX = (design: Design) => design.seatOffset ?? design.width * 0.235;
// Return the longitudinal steering wheel position.
export const steerZ = (design: Design) => design.seatZ[0] + 0.48;
// Return the wheel centre height above ground.
export const steerY = (design: Design) => design.seatY + 0.391;
// Return the floor height at a side door.
export const sill = (design: Design) => design.clearance + 0.108;
export interface Door {
  name: "doorFL" | "doorFR" | "doorRL" | "doorRR" | "tailgate" | "doorBusFront" | "doorBusMiddle";
  kind: "swing" | "lift" | "slide";
  hinge: Vec3;
  open: number;
  seats: number[];
  front: number;
  rear: number;
  side: number;
}
export const hasHatch = (design: Design) => design.body === "hatch" || design.body === "box";
export const hasBenches = (design: Design) => design.role === "bus-line" || design.role === "fire";

export function seatPositions(design: Design): Vec3[] {
  const driver = design.driverSide === "right" ? -1 : 1;
  if (design.body === "bus") {
    const seats: Vec3[] = [[driver * seatX(design), design.seatY, design.seatZ[0]]];
    // Keep the boarding wells and the centre aisle clear.
    const rows = (design.seats - 1) / 2;
    const front = Math.min(design.length * 0.32, design.seatZ[0] - 0.86);
    const pitch = (front - design.seatZ[1]) / Math.max(1, rows - 1);
    for (let row = 0; row < rows; row++) {
      const z = front - row * pitch;
      for (const side of [driver, -driver]) {
        const aisleSeat = side === -driver && Math.abs(z + design.length * 0.06) < 0.92;
        seats.push([side * design.width * (aisleSeat ? 0.1 : 0.25), design.seatY, z]);
      }
    }
    return seats;
  }
  const rows = [...design.seatZ, ...(design.passengerRows ?? [])];
  return Array.from({ length: design.seats }, (_, i) => [
    (i % 2 ? -driver : driver) * seatX(design),
    design.seatY,
    rows[i >> 1]
  ]);
}
// Revision 3 names the sliding hinges separately from their kerb-side crash panels.
export function doorPanel(design: Design, door: Door): string {
  if (door.kind !== "slide") return door.name;
  return (door.name === "doorBusFront" ? "doorF" : "doorR") + (design.driverSide === "left" ? "R" : "L");
}
export function panelNames(design: Design): string[] {
  const panels = ["bonnet", "bumperFront", "bumperRear"];
  for (const door of doorLayout(design)) {
    panels.push(doorPanel(design, door));
  }
  if (!panels.includes("tailgate")) panels.push("bootLid");
  if (
    design.addOns.some((name) =>
      ["roofCone", "roofSign", "lightBar", "rollBar", "roofRack", "destinationBoard"].includes(name)
    )
  )
    panels.push("roofGear");
  return panels;
}
// Locate hinges, opening axes and seat access for this vehicle.
export function doorLayout(design: Design): Door[] {
  const [back, , , front] = design.cab;
  if (design.body === "bus") {
    const side = design.driverSide === "left" ? -1 : 1;
    const seats = Array.from({ length: design.seats }, (_, index) => index);
    return [design.length * 0.419, -design.length * 0.064].map((z, i) => ({
      name: i === 0 ? "doorBusFront" : "doorBusMiddle",
      kind: "slide",
      seats,
      hinge: [(side * design.width) / 2, sill(design), z],
      open: -1.13,
      side,
      front: z + 0.53,
      rear: z - 0.53
    }));
  }
  const doors: Door[] = [];
  for (const side of [1, -1]) {
    const driver = side === (design.driverSide === "right" ? -1 : 1),
      first = driver ? 0 : 1;
    const split = design.split;
    const long = design.sideDoors === 2;
    for (const row of long ? [0] : [0, 1]) {
      const frontEdge = row ? split : front - 0.06,
        rearEdge = row ? (design.rearDoorEdge ?? back + 0.1) : split;
      if (row && design.addOns.includes("slidingDoor")) {
        if (!driver)
          doors.push({
            name: "doorBusMiddle",
            kind: "slide",
            side,
            front: frontEdge,
            rear: rearEdge,
            hinge: [side * (design.width / 2 + 0.002), sill(design), frontEdge],
            open: -(frontEdge - rearEdge + 0.07),
            seats: Array.from({ length: design.seats - 2 }, (_, i) => i + 2)
          });
        continue;
      }
      doors.push({
        name: row ? (side === 1 ? "doorRL" : "doorRR") : side === 1 ? "doorFL" : "doorFR",
        kind: "swing",
        hinge: [side * (design.width / 2 + 0.002), sill(design), frontEdge],
        open: -side * 1.1,
        seats: long ? (design.seats > 2 && !design.addOns.includes("barnDoors") ? [first, first + 2] : [first]) : [first + row * 2],
        front: frontEdge,
        rear: rearEdge,
        side
      });
    }
  }
  if (design.sideDoors === 2 && design.addOns.includes("slidingDoor")) {
    const side = design.driverSide === "left" ? -1 : 1;
    doors.push({name:"doorBusMiddle", kind:"slide", side, front:design.split, rear:design.split-1.28,
      hinge:[side*(design.width/2+0.002),sill(design),design.split], open:-1.13, seats:[]});
  }
  rearAccessDoors(design, doors);
  return doors;
}
function rearAccessDoors(design: Design, doors: Door[]) {
  if (design.addOns.includes("barnDoors")) {
    for (const side of [1, -1])
      doors.push({
        name: side > 0 ? "doorRL" : "doorRR",
        kind: "swing",
        side: 0,
        front: 0,
        rear: 0,
        seats: design.seats > 2 ? [side > 0 ? 2 : 3] : [],
        hinge: [side * design.width * 0.4, design.tail, -design.length / 2 - 0.035],
        open: -side * 1.76
      });
  }
  if (hasHatch(design) || design.addOns.includes("bed")) {
    const hatch = hasHatch(design);
    const sideHinged = design.addOns.includes("spareWheel");
    doors.push({
      name: "tailgate",
      kind: sideHinged ? "swing" : "lift",
      hinge: sideHinged
        ? [design.width * 0.39, design.tail, -design.length / 2 - 0.033]
        : hatch
          ? [0, design.height - 0.035, design.cab[1]]
          : [0, design.belt - 0.42, -design.length * 0.5 + 0.026],
      open: sideHinged ? -1.72 : hatch ? 1.72 : -1.53,
      seats: [],
      front: 0,
      rear: 0,
      side: 0
    });
  }
}

// Locate seats and interaction sockets in vehicle-local metres.
export function cabinFloor(design: Design) {
  if (hasBenches(design)) return Math.max(design.clearance + 0.17, design.seatY - 0.45);
  // A low bucket seat needs a recessed footwell beneath the thigh, clear of the road.
  return Math.min(design.clearance + 0.1175, design.seatY - 0.105);
}

export function pedalPoint(design: Design, side: number): Vec3 {
  const driver = design.driverSide === "right" ? -1 : 1;
  return [driver * seatX(design) + side * 0.13, cabinFloor(design) + 0.0275, design.seatZ[0] + 0.54];
}

export function socketLayout(design: Design): Record<string, Vec3> {
  const out: Record<string, Vec3> = {},
    driver = design.driverSide === "right" ? -1 : 1,
    leg = seatX(design);
  const doors = doorLayout(design);
  for (const [i, hips] of seatPositions(design).slice(0, 4).entries()) {
    const door = entryDoor(design, doors, i);
    out["seat" + i] = hips;
    out["entry" + i] = entryPoint(design, door);
  }
  return {
    ...out,
    pedalLeft: pedalPoint(design, 1),
    pedalRight: pedalPoint(design, -1),
    steerLeft: [driver * leg + 0.145, steerY(design), steerZ(design)],
    steerRight: [driver * leg - 0.145, steerY(design), steerZ(design)],
    exhaust: [-design.width * 0.3, design.clearance + 0.035, -design.length * 0.5],
    engine: [0, design.nose + 0.04, design.length * 0.34],
    roofTop: [
      0,
      design.height +
        (design.addOns.includes("rollBar")
          ? 0.331
          : design.addOns.includes("roofSign")
            ? design.roofSignLength
              ? 0.502
              : 0.438
            : design.addOns.includes("lightBar")
              ? 0.294
              : 0),
      design.addOns.includes("bed") ? design.cab[0] - 0.15 : (design.cab[1] + design.cab[2]) / 2
    ],
    towFront: [0, design.clearance + 0.13, design.length * 0.5],
    towRear: [0, design.clearance + 0.13, -design.length * 0.5]
  };
}

export function entryPoint(design: Design, door: Door): Vec3 {
  if (door.side === 0) return [door.hinge[0] * 0.5, 0, -design.length / 2 - 0.55];
  return [door.side * (design.width / 2 + 0.47), 0, door.rear * 0.47 + door.front * 0.53];
}

export function entryDoor(design: Design, doors: Door[], i: number): Door {
  if (design.body === "bus") return i < 5 ? doors[0] : doors[1];
  return doors.find((door) => door.seats.includes(i))!;
}
