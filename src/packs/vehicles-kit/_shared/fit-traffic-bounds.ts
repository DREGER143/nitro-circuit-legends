// Faceted tyres and simplified panels sample a bend at fewer points. Match the
// articulated silhouette in metres before the shell is used by a handle or a fleet.
import { Box3, Matrix4, Mesh, Vector3, type Group } from "three";
import type { Assembly, Values } from "./modeling";
import { damageBounds } from "./damage-bounds";

const stock = new Set(["class","style","variant","lod","damage","paint","paintColor","secondary","trimColor","rims","tint"]);
const fitted = new Map<string, {key:string; box:Box3}>();

export function fitTrafficBounds(root: Group, values: Values, touched: ReadonlySet<string>, buildNear: () => Assembly) {
  const id = [values.class,values.style,values.variant,values.damage].join("/");
  let target: Box3;
  if (values.words === undefined && Array.from(touched).every(key => stock.has(key))) {
    const measured = damageBounds[id];
    if (!measured) return;
    target = new Box3(new Vector3().fromArray(measured), new Vector3().fromArray(measured, 3));
  } else {
    // Keep only six coordinates for the last custom fit per body and damage state.
    const keys = Array.from(touched).filter(key => !stock.has(key)).sort();
    const key = JSON.stringify([values.words, ...keys.map(name => [name,values[name]])]);
    let previous = fitted.get(id);
    if (previous?.key !== key) {
      const near = buildNear();
      try { previous = {key, box:new Box3().setFromObject(near.root, true)}; }
      finally { near.dispose(); }
      fitted.set(id, previous);
    }
    target = previous.box;
  }
  const actual = new Box3().setFromObject(root, true);
  const scale = new Vector3(1,1,1), offset = new Vector3();
  let changed = false;
  for (const axis of ["x","y","z"] as const) {
    if (Math.max(Math.abs(actual.min[axis]-target.min[axis]), Math.abs(actual.max[axis]-target.max[axis])) <= .008) continue;
    scale[axis] = (target.max[axis]-target.min[axis]) / (actual.max[axis]-actual.min[axis]);
    offset[axis] = target.min[axis]-actual.min[axis]*scale[axis];
    changed = true;
  }
  if (changed) {
    const transform = new Matrix4().makeScale(scale.x,scale.y,scale.z).setPosition(offset);
    // Traffic meshes are authored in a common vehicle frame; all draws, including lamps, move together.
    for (const child of root.children) if (child instanceof Mesh) child.geometry.applyMatrix4(transform);
  }
}
