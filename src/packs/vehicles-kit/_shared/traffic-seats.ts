import {hasStreetCasting} from "./street-castings";
// Keep the visible seat backs behind the partially covered panes of traffic vehicles.
import { benchBack } from "./body-surfaces";
import { hasBenches, seatPositions, type Design } from "./design";
import type { Shape } from "./modeling";

export function trafficSeats(design: Design, fixed: Shape) {
  const bus = hasBenches(design);
  const cloth = bus ? benchBack : design.addOns.includes("roofSign") ? "#70695a" : "#535b5c";
  if(hasStreetCasting(design.id)){
    // A transverse seat crossmember supports the backs in the reduced traffic cabin.
    for(const z of new Set(seatPositions(design).map(p=>p[2])))
      fixed.panel(0,design.seatY+.018,z-.19,"+y",design.width*.96,.15,"#38474c");
  }
  for (const [x, y, z] of seatPositions(design)) {
    const width = bus ? 0.245 : 0.18;
    const lift = 0.21;
    const base = z - 0.19;
    const top = z - 0.27;
    for (const side of [-1, 1]) {
      const offset = side * 0.025;
      fixed.quad(
        [x - width, y, base + offset], [x + width, y, base + offset],
        [x + width, y + 0.4 + lift, top + offset], [x - width, y + 0.4 + lift, top + offset],
        [x, y, base - side], cloth
      );
    }
    if (!bus) fixed.panel(x, y + 0.47 + lift, top + 0.012, "+z", 0.22, 0.15, cloth);
  }
}
