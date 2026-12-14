import type { Design } from "./design";
import { garageDesign, factoryCarWheel } from "./garage";
import { type Values } from "./modeling";
import type { PixelLook } from "./pixel/car-config";

export function lookDefaults(d: Design, v: Values, touched: ReadonlySet<string>) {
  const p = d.pixel;
  const stock = {
    paint: touched.has("paintColor") ? v.paintColor : d.paints[0],
    secondary: touched.has("trimColor") ? v.trimColor : d.trim,
    pattern: p.pattern ?? (d.livery.stripes ? "twinStripes" : "none"),
    spoiler: d.addOns.includes("spoiler") ? p.spoiler ?? "wing" : "none",
    wheels:
      touched.has("wheelStyle") && v.wheelStyle !== "factory"
        ? v.wheelStyle
        : factoryCarWheel(d),
    rims: p.rims ?? "#dee4e3",
    number: p.number ?? "none",
    tint: p.tint ?? "smoke",
    roof:
      v.lightBar ? "lightBar" : d.addOns.includes("roofSign") ? "sign" : v.roofRack ? "rack" : "none",
    glow: p.glow ?? "none"
  };
  for (const [key, value] of Object.entries(stock)) if (!touched.has(key)) v[key] = value;
}

export function carLook(record: Design, v: Values, touched: ReadonlySet<string>): Design {
  const d = garageDesign(record, v);
  const addOns = d.addOns.filter((a) => !["spoiler", "roofRack", "roofSign", "lightBar"].includes(a));
  if (v.spoiler !== "none") addOns.push("spoiler");
  if (v.roof === "rack" || (touched.has("roofRack") && v.roofRack === true)) addOns.push("roofRack");
  if (v.roof === "sign") addOns.push("roofSign");
  if (v.roof === "lightBar") addOns.push("lightBar");
  const pixel: PixelLook = {
    ...record.pixel,
    pattern: v.pattern === "none" ? undefined : (v.pattern as PixelLook["pattern"]),
    number: v.number === "none" ? undefined : String(v.number),
    spoiler: v.spoiler as PixelLook["spoiler"],
    roof: v.roof as PixelLook["roof"],
    wheels: String(v.wheels),
    rims: String(v.rims),
    tint: v.tint as PixelLook["tint"],
    glow: String(v.glow)
  };
  return { ...d, pixel, addOns, livery: { ...d.livery, stripes: false } };
}
