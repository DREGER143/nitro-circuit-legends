import { Shape, col, defineAsset, str } from "./_shared/modeling";

export const { info, create } = defineAsset({
  id: "track-sky-traffic",
  title: "Track Sky Traffic",
  summary: "A lane of distant running lights, each with a bright nose and a coloured trail.",
  tags: ["racing", "neon", "traffic"],
  parameters: { color: col("Trail", "#62dded") },
  build(a, v) {
    const dashes = new Shape();
    for (let j = -3; j <= 3; j++) {
      const x = j * 9;
      dashes.box(x, 0, 0, 3.45, 0.43, 0.48, str(v, "color"));
      dashes.box(x + 1.96, 0.04, 0, 0.58, 0.56, 0.6, "#fff4de");
    }
    a.unlit(a.part("stream"), dashes);
  },
});
