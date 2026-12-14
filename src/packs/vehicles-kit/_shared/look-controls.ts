import { doorNumbers, lookOptions } from "./look";
import { col, sel } from "./modeling";

export const lookControls = {
  paint: col("Paint", "#ffffff"),
  secondary: col("Secondary", "#222222"),
  pattern: sel("Pattern", "none", lookOptions.pattern),
  wheels: sel("Wheels", "star", lookOptions.wheels),
  rims: col("Rims", "#dee4e3"),
  spoiler: sel("Spoiler", "none", lookOptions.spoiler),
  roof: sel("Roof", "none", lookOptions.roof),
  tint: sel("Glass tint", "smoke", lookOptions.tint),
  number: sel("Door number", "none", doorNumbers.map(String)),
  glow: sel("Underglow", "none", ["none", "#22ddee", "#ff4488"])
};
