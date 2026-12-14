import { col, defineAsset, str } from "./_shared/modeling";
import { gondola } from "./_shared/gondola";

export const { info, create } = defineAsset({
  id: "track-cable-cabin", title: "Alpine Cable Cabin", summary: "A panoramic four-seat gondola suspended from a steel rope grip.",
  tags: ["alpine", "transport"], parameters: { color: col("Enamel", "#db3739") },
  build(a, v) { a.lit(a.part("cabin"), gondola(str(v, "color"))); },
});
