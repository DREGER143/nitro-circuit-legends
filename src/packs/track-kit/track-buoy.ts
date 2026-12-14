import { Shape, defineAsset } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-buoy",
  title: "Track Buoy",
  summary: "Banded harbour marker with a tapered float and a beacon.",
  tags: ["racing", "coast", "harbour"],
  parameters: {},
  build(a) {
    const s = new Shape();
    s.tube([0, -0.6, 0], [0, 0.75, 0], 0.62, 1.02, 7, "#eb5841", false);
    s.tube([0, 0.75, 0], [0, 1.18, 0], 1.02, 0.8, 7, "#fff2cb", false);
    s.tube([0, 1.18, 0], [0, 1.74, 0], 0.8, 0.27, 7, "#eb5841", false);
    s.tube([0, 1.74, 0], [0, 2.54, 0], 0.27, 0.14, 5, "#ffbe43");
    finish(a, s);
  },
});
