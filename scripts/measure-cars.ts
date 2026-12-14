// node --import tsx scripts/measure-cars.ts [--check] [--race-bodies]
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { Box3, Vector3, type Mesh, type Object3D } from "three";
import { HANDLING } from "../src/sim/handling";
import type { CarClass } from "../src/seams/ids";
import { raceSpoiler } from "../src/cars/fittings";
import * as kart from "../src/packs/racers-kit/racer-kart";
import * as craft from "../src/packs/racers-kit/racer-craft";
import * as car from "../src/packs/vehicles-kit/vehicle-car";
import { vehicleParameters } from "../src/packs/vehicles-kit/_shared/catalogue";

const file = new URL("../src/cars/classes.json", import.meta.url);
const source = readFileSync(file, "utf8");
const data = JSON.parse(source) as { classes: Record<string, { variants: Record<string, {label: string; vehicle?: string}> }> };
const mm = (v: number) => Math.round(v * 1000) / 1000;
const position = (node: Object3D) => node.getWorldPosition(new Vector3());
// Preserve the compact, one-row-per-variant layout of the creator manifest.
const compact = (value: unknown) => typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value).replaceAll('":', '": ').replaceAll(",", ", ");
const lines = ["{", '  "$comment": ' + JSON.stringify(JSON.parse(source).$comment) + ",", '  "classes": {'];
for (const [kind, group] of Object.entries(data.classes)) {
  lines.push('    "' + kind + '": {');
  for (const [key, value] of Object.entries(group)) {
    if (key !== "variants") lines.push('      "' + key + '": ' + compact(value) + ',');
  }
  lines.push('      "variants": {');
  for (const [variant, row] of Object.entries(group.variants)) {
    const regular = !!row.vehicle;
    const instance = row.vehicle
      ? car.create({ parameters: vehicleParameters(row.vehicle, "near", "intact", { spoiler: raceSpoiler(variant), number: 1 }) })
      : (kind === "kart" ? kart : craft).create({ parameters: { variant, detail: "near", number: 1, glow: "#ffb15c" } });
    const box = new Box3().setFromObject(instance.object, true);
    const { x, y, z } = box.getSize(new Vector3());
    const { parts, sockets } = instance.capabilities!.selection!;
    if (process.argv.includes("--race-bodies")) {
      const body = HANDLING[kind as CarClass];
      const r = body.cornerRadius;
      const check = (name: string, x: number, z: number) => {
        const dx = Math.max(0, Math.abs(x) - (body.halfWidth - r));
        const dz = Math.max(0, Math.abs(z) - (body.halfLength - r));
        const beyond = Math.hypot(dx, dz) - r;
        assert.ok(beyond <= 1e-6, `${kind}/${variant} ${name} outside rounded footprint by ${mm(beyond)} m`);
      };
      // Fixed pods and fins can be baked into the hull. Check every transformed vertex,
      // including tyre geometry, in the same car space as the physical mounts.
      const point = new Vector3();
      instance.object.traverse(node => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        const vertices = mesh.geometry.getAttribute("position");
        for (let i = 0; i < vertices.count; i++) {
          mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
          check(mesh.name || "mesh", point.x, point.z);
        }
      });
      const inset = Math.max(body.halfWidth + box.min.x, body.halfWidth - box.max.x);
      assert.ok(inset <= 0.30 + 1e-6, `${kind}/${variant} mesh inset ${mm(inset)} m exceeds 0.30 m`);
      for (const [name, node] of Object.entries({ ...parts, ...sockets })) {
        // Entry waypoints stand on the pavement beside a road car.
        if (/^entry\d+$/.test(name)) continue;
        const { x, z } = position(node);
        check(name, x, z);
      }
    }
    const socket = (name: string) => position(sockets![name]);
    const wheel = (name: string) => position(parts![name]);
    const seat = socket(regular ? "seat0" : "seat");
    const hand = socket(regular ? "steerLeft" : "handL");
    const right = socket(regular ? "steerRight" : "handR");
    assert.ok(Math.abs(hand.x + right.x - 2 * seat.x) < 0.001 && Math.abs(hand.y - right.y) < 0.001 && Math.abs(hand.z - right.z) < 0.001);
    for (const name of regular ? ["pedalLeft", "pedalRight"] : ["footL", "footR"]) {
      const foot = socket(name);
      assert.ok(foot.y >= box.min.y && foot.z > seat.z, variant + " " + name);
    }
    const exhaust = socket(regular ? "exhaust" : "exhaustL");
    let suspension, spark;
    if (kind === "scifi") {
      suspension = { hoverHeight: mm(box.min.y) };
      spark = socket("sparkL");
    } else {
      const front = wheel("wheelFL"), rear = wheel("wheelRL");
      // The pixel tyre has a flat contact patch, so its measured radius differs from the axle height.
      const tyre = new Box3().setFromObject(parts!.wheelRL, true);
      suspension = { wheelbase: mm(front.z - rear.z), track: mm(front.x - wheel("wheelFR").x), wheelRadius: mm((tyre.max.y - tyre.min.y) / 2) };
      spark = regular ? new Vector3(rear.x, 0.014, rear.z) : socket("sparkL");
    }
    if (!regular) {
      for (const [left, name] of [[exhaust, "exhaustR"], [spark, "sparkR"]] as const) {
        const right = socket(name);
        assert.ok(Math.hypot(left.x + right.x, left.y - right.y, left.z - right.z) < 0.001, variant + " " + name);
      }
    }
    const record = { label: row.label, ...(row.vehicle && { vehicle: row.vehicle }),
      length: mm(z), width: mm(x), height: mm(y), ...suspension,
      seat: seat.toArray().map(mm), hands: [hand.x - seat.x, hand.y, hand.z].map(mm),
      exhaust: exhaust.toArray().map(mm), spark: spark.toArray().map(mm) };
    lines.push('        "' + variant + '": ' + compact(record) + ',');
    instance.dispose?.();
  }
  lines[lines.length - 1] = lines.at(-1)!.slice(0, -1);
  lines.push("      }", "    },");
}
lines[lines.length - 1] = lines.at(-1)!.slice(0, -1);
const measured = [...lines, "  }", "}", ""].join("\n");
if (process.argv.includes("--check")) assert.equal(source, measured, "Run scripts/measure-cars.ts to refresh the measured specs");
else writeFileSync(file, measured);
