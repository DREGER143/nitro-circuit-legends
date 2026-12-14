// Four kart bodies share the same driving rig and wheel axes.
import { lookControls, patterns, wheelControls } from "./_shared/racer-pixel/look";
import { defineAsset, detail, schemes, sel } from "./_shared/modeling";
import { kartLayouts } from "./_shared/layouts";
import { hotRod } from "./_shared/racer-pixel/hot-rod";
import { sharkRacer } from "./_shared/racer-pixel/shark-racer";
import { duneBuggy } from "./_shared/racer-pixel/dune-buggy";
import { bumperTank } from "./_shared/racer-pixel/bumper-tank";

const builders = { classic: hotRod, sprint: sharkRacer, buggy: duneBuggy, heavy: bumperTank };


export const { info, create } = defineAsset(
  "racer-kart",
  "Racing Kart",
  "An open kart with working steering and exposed wheels.",
  { variant: sel("Variant", Object.keys(kartLayouts)), detail, ...schemes, ...lookControls, pattern: sel("Pattern", [...patterns, "peaks"]), ...wheelControls },
  (a, v) => builders[v.variant as keyof typeof builders](a, v.detail === "near", String(v.scheme), String(v.accent)),
);
