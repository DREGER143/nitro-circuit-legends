// Thrown and worn items as `race-item` models: a rocket that spins in flight, a mine whose spikes extend as it arms,
// the shockwave's puck where it went off, a shield emitter spinning over a car's roof, and the speed-burst canister
// that pops behind a car. Effects around them (flames, blinking lamps, rings, explosions) stay in the fx batches.
import { Group, Object3D, Vector3 } from "three";
import type { CarsEvent, CarsFrame, CarView, Tier } from "../seams/cars";
import type { PackLoader, PackObject } from "../kit3d/packs";
import { carSpec } from "../cars/specs";

type Kind = "rocket" | "mine" | "burst" | "shockwave" | "shield";

interface Held {
  obj: PackObject;
  kind: Kind;
  seen: boolean;
}

/** Seconds a mine takes to arm (spikes out), a canister to pop, a shockwave's puck to stay. */
export const MINE_ARM = 0.6;
const CANISTER = 0.45;
const PUCK = 1.2;

export interface ItemView {
  readonly object: Object3D;
  update(frame: CarsFrame, dt: number): void;
  /** Mines still arming (0..1) by projectile id, for the fx's blinking lamp. */
  arming(id: number): number;
  dispose(): void;
}

export function createItemView(deps: { parent: Object3D; loader: PackLoader; tier: Tier; cars: Pick<CarView, "root"> }): ItemView {
  const object = new Group();
  object.name = "race-items";
  deps.parent.add(object);
  const detail = deps.tier === "mobile" ? "far" : "near";
  const has = deps.loader.has("race-item");
  const pool: Record<Kind, PackObject[]> = { rocket: [], mine: [], burst: [], shockwave: [], shield: [] };
  const live = new Map<number, Held>();
  const shields = new Map<number, PackObject>();
  const canisters: { obj: PackObject; age: number; from: Vector3; dir: Vector3 }[] = [];
  const pucks: { obj: PackObject; age: number }[] = [];
  const ages = new Map<number, number>();
  let time = 0;

  function take(kind: Kind): PackObject {
    const obj = pool[kind].pop() ?? deps.loader.spawn("race-item", { kind, detail });
    obj.object.visible = true;
    object.add(obj.object);
    return obj;
  }
  function give(kind: Kind, obj: PackObject): void {
    obj.object.visible = false;
    obj.object.removeFromParent();
    obj.object.scale.setScalar(1);
    pool[kind].push(obj);
  }

  function onEvent(e: CarsEvent): void {
    if (e.type !== "itemUse") return;
    const root = deps.cars.root(e.seat);
    if (!root) return;
    if (e.item === "burst") {
      // The canister is tossed back over the car and pops.
      const obj = take("burst");
      const from = root.localToWorld(new Vector3(0, 1.1, -0.4));
      const dir = new Vector3(0, 0, -1).applyQuaternion(root.quaternion);
      canisters.push({ obj, age: 0, from, dir });
    }
  }

  return {
    object,
    update(frame, dt) {
      if (!has || frame.paused) return;
      time += dt;
      for (const e of frame.events) onEvent(e);
      // Projectiles: rockets and mines follow the frame; a shockwave leaves its puck where it went off.
      for (const h of live.values()) h.seen = false;
      for (const p of frame.projectiles) {
        let h = live.get(p.id);
        if (!h) {
          h = { obj: take(p.kind), kind: p.kind, seen: true };
          live.set(p.id, h);
        }
        h.seen = true;
        const o = h.obj.object;
        o.position.set(p.position[0], p.position[1], p.position[2]);
        o.rotation.set(0, p.heading, 0);
        ages.set(p.id, p.age);
        if (p.kind === "rocket") {
          // Nose a little up as it leaves, then level; the body spins about its axis.
          o.rotation.x = -Math.max(0, 0.25 - p.age) * 0.6;
          const body = h.obj.parts.body;
          if (body) body.rotation.z = p.age * 14;
        } else if (p.kind === "mine") {
          const spikes = h.obj.parts.spikes;
          const armed = Math.min(1, p.age / MINE_ARM);
          if (spikes) spikes.scale.set(1, 0.2 + armed * 0.8, 1);
          // It drops in with a little bounce.
          o.position.y += Math.max(0, 0.35 - p.age) * Math.abs(Math.sin(p.age * 18)) * 0.6;
        } else {
          o.scale.setScalar(Math.min(1, p.age * 6));
        }
      }
      for (const [id, h] of live) {
        if (h.seen) continue;
        if (h.kind === "shockwave") pucks.push({ obj: h.obj, age: 0 });
        else give(h.kind, h.obj);
        live.delete(id);
        ages.delete(id);
      }
      for (let i = pucks.length - 1; i >= 0; i--) {
        const p = pucks[i];
        p.age += dt;
        p.obj.object.scale.setScalar(Math.max(0, 1 - Math.max(0, p.age - PUCK + 0.3) / 0.3));
        if (p.age > PUCK) { give("shockwave", p.obj); pucks.splice(i, 1); }
      }
      for (let i = canisters.length - 1; i >= 0; i--) {
        const c = canisters[i];
        c.age += dt;
        const u = c.age / CANISTER;
        const o = c.obj.object;
        o.position.copy(c.from).addScaledVector(c.dir, u * 1.6);
        o.position.y += Math.sin(u * Math.PI) * 0.6;
        o.rotation.set(u * 9, 0, u * 5);
        o.scale.setScalar(u > 0.8 ? Math.max(0, (1 - u) / 0.2) : 1);
        if (u >= 1) { give("burst", c.obj); canisters.splice(i, 1); }
      }
      // Shield emitters over the shielded cars' roofs.
      for (const r of frame.racers) {
        const root = deps.cars.root(r.seat);
        let s = shields.get(r.seat);
        if (r.shield && root) {
          if (!s) { s = take("shield"); shields.set(r.seat, s); }
          const spec = carSpec(r.class, r.variant);
          root.localToWorld(s.object.position.set(0, spec.height + spec.hoverHeight + 0.35 + Math.sin(time * 3) * 0.05, 0));
          s.object.quaternion.copy(root.quaternion);
          const ring = s.parts.ring;
          if (ring) ring.rotation.y = time * 4;
        } else if (s) {
          give("shield", s);
          shields.delete(r.seat);
        }
      }
    },
    arming(id) {
      const age = ages.get(id);
      return age === undefined ? 1 : Math.min(1, age / MINE_ARM);
    },
    dispose() {
      for (const h of live.values()) h.obj.dispose();
      for (const s of shields.values()) s.dispose();
      for (const c of canisters) c.obj.dispose();
      for (const p of pucks) p.obj.dispose();
      for (const list of Object.values(pool)) for (const o of list) o.dispose();
      live.clear();
      object.removeFromParent();
    },
  };
}
