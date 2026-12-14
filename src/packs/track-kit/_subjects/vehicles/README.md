# PlayDrop Vehicles

Current version 0.2.1

**129 selectable models** for Three.js 0.183.2. Each selection creates a local, independently disposable 3D object. Coordinates are metres, +Y up, +Z forward. The fleet includes 19 new independent designs, 85 adapted selections and 25 retained selections. The adapted count includes rebuilt details on existing bodies.

![Twelve vehicles and fittings from the catalogue](previews/representative.jpg)

| Category | Models | Examples |
| --- | ---: | --- |
| Road | 74 | 56 measured four-wheelers, eight adjustable City bodies, four karts, apron tractor and baggage dolly, highway tractor, two semitrailers and sport quad |
| Two-wheel | 18 | 12 measured bikes, three City frames, station single-speed, front-loading delivery cycle and motocross bike |
| Water | 10 | Coastal container ship, trawler, day sailer, pedalo, harbour tug, rescue RIB, catamaran |
| Aircraft | 10 | Five re-sectioned Sky airframes, bush floatplane, balloon, rescue helicopter, tandem lifter, autogyro |
| Rail and cable | 7 | Commuter car, diesel switcher, saddle tank, streetcar, ballast hopper, gondola, open chair |
| Hover | 5 | Four racing hulls and a survey hovercraft with a segmented skirt and ducted fans |
| Race fittings | 5 | Two enamel number-plate forms, rear wing, splitter and roof fin |

## Use in a game

Import the TypeScript entry from a source checkout, or build the ESM entry with Three.js as a peer. The runtime uses local vertex-coloured geometry and materials. It loads no fonts, images or models at play time.

```ts
import { items, createItem, vehicleCatalogue } from './src/index';

const id = vehicleCatalogue.resolve({ class: 'bus', style: 'american' }).id;
const bus = createItem(id, { words: 'NORTH QUAY' });
scene.add(bus.object);
if ('info' in bus) {
  bus.setDoor('doorBusFront', 1);
  bus.setWheels(0.9, 0.15);
  const entry = bus.sockets.entry0;
  const seat = bus.info.seatPlacements[0];
}
bus.dispose();

const kart = createItem('kart/classic', { paint: '#c56242', pattern: 'twinStripes' });
const board = createItem('fitting/board', { number: 4, size: 0.3 });
kart.sockets.numberFront.add(board.object);
scene.add(kart.object);
// Separate items retain their own resource ownership when mounted.
board.dispose();
kart.dispose();
```

Every handle exposes `.object`, `.parts`, `.sockets` and `.dispose()`. The identity comes from `id`. The item-level inventory lists the actual parts, sockets, measured dimensions, triangle counts and default control values for each selection. It also identifies the source pack, module, selector and any named donor chassis. [Measured inventory](provenance/items.json) · [Reconciliation and exclusions](provenance/reconciliation.json)

- **Measured fleet** — All 68 original record IDs resolve directly. Most measured road selections keep the donor silhouette. The classic roadster retains stretched texels across its bonnet. Use `configure(lod, damage)`, `setDoor(name, fraction)`, `setWheels(roll, steer)`, `setDetached(names)`, `setPaint(hex)`, `setLamps(state)` and `tick(seconds)`. Bicycles also support `setCrank(radians)`. The handle retains its measured axles, seat and entry points, driver side and handling record. Near bodywork now uses windscreen-fitted blades and profile-fitted bonnet stampings where applicable. The related commuter frames carry a tool roll or triangular frame bag. The regional wagons and coupes use distinct rooflines, noses, roof loads or lamps. [Coachwork comparison](previews/coachwork-comparison.jpg)
- **Appearance** — `capabilities.controls.configure(parameters)` applies changes to inherited constructions. Road paint, secondary trim, rims, wheels, words, numbers, roof fittings, tint, patterns and damage follow donor support for each chassis. City car and bike dimensions, die-cast/voxel style, City taxi/police trim, and aircraft colour controls remain available. A procedural rebuild keeps the live parts and sockets dictionaries current. Reattach independently owned accessories after a rebuild replaces a donor socket.
- **Water and aircraft** — The Sky cruising sloop and Track day sailer use different hulls, cambered sail cuts and boom fittings. The patrol ship has a stepped bridge and a P41 pennant. The freighter carries ribbed containers in the harbour palette. Sky boats retain their donor hulls. Pass `wake: true` for the underway foam. Fixed-wing controls expose named ailerons, elevators, gear, rudders and propellers as applicable. All six fixed-wing choices have eight-sided fuselage plating, wing registrations and embedded navigation lamps. The bush floatplane exchanges wheeled gear for stepped pontoons and water rudders. The Petrel has two sliding side doors, a main rotor and a tail rotor.
- **New mechanical parts** — Use `setPhase(radians)` for rotors, fans or radar, or `update(deltaSeconds)` for a running demonstration. Use `setWheels(roll, steer)` on rolling stock, bicycles and the tractor. The steam coupling rods follow the wheel crankpins. The streetcar exposes four sliding leaves, `doorFrontL`, `doorFrontR`, `doorRearL` and `doorRearR`. Boarding sockets `entry0` through `entry3` follow that order. The drawbar, coupling eye and front axle on the baggage dolly steer together. The RIB turns its outboard with the steering argument. New constructions accept six-digit hex `paint` and `trim` at spawn where the builder uses those surfaces.
- **Road bodies** — The patrol notchback has raised rear haunches and a low deck. The taxi has a tall passenger compartment. The short hatch, stepside pickup, forward-control parcel truck and split-level transit bus have independent body sections at each detail level. The six cabins carry a patrol terminal, fare meter and partition, compact tachometer, strip speedometer, parcel manifest and transit operator’s console respectively. Use `cabView` for the driver’s eye, and `cargoDeck` for the pickup bed or parcel floor. Seat and wheel placements, door names and driving hulls keep their original frame.
- **Road freight** — Select `road/highway-tractor`, `road/box-trailer` or `road/flatbed-trailer`. Match the tractor’s `fifthWheel` to the trailer’s `kingpin` at 1.15 m. Both trailer origins sit under the pin. The pack exports `couplingPoint(tractorPose, fifthWheelZ)` and `followFifthWheel(trailerPose, hitch, axleZ, tractorYaw)` for steering in a +Z-forward world. The fifth wheel is 2.72 m behind the tractor origin and the tandem centre is 5.65 m behind the kingpin. Attach loads at `cargo0`, `cargo1` and `cargo2`. The tractor exposes `seat0` and `cabView`. The box trailer exposes two opening rear doors. Read the tractor’s mass, hulls, driver access, steering axle and two driven axles with `vehicleCatalogue.info("road/highway-tractor")`. Both trailers have seatless records. The kit and subject expose the same equipment through `vehicleCatalogue.records`, and explicit selections use the regular module loader.
- **Towing** — Set the tractor and dolly headings and call the dolly’s `setWheels(roll, steer)`. Translate its root until its `towFront` socket meets the tractor’s `towRear` socket. Both centres are at 0.42 m on level ground. The pin runs through the eye between two jaws below the tractor’s rear ballast. The steering wheel in the open cab follows the front axle input. Attach baggage at `cargoDeck`. The host updates the coupled transforms as the tractor moves.
- **Rail coupling** — The switcher, saddle tank, streetcar, hopper and adjustable Silverline carriage have `couplerFront` and `couplerRear` sockets. Each sits on the contact face at 0.78 m above the railhead, with local +Z pointing out of the vehicle. To build a straight consist, give both cars the same heading and bring the two opposing sockets together. The host updates car headings and positions along curves. Changing the Silverline’s length rebuilds its sockets. Its paired boarding doors accept `configure({ doors: 1 })` to open or `configure({ doors: 0 })` to close.
- **Workshop motion profiles** — All 20 vehicles with motion profiles have `item.motion.handlingClass`, `cruiseMps` and `propulsion`. These are suggested game tuning values in metres per second. The ballast hopper, baggage dolly and two semitrailers specify a hauled speed. The other 16 specify a self-propelled cruising speed.
- **Placement** — Use each row's `origin` when placing it. Fleet wheels stand on the road. The Sky fixed-wing origins are in the fuselage, the balloon origin is in its envelope, and both cable carriers hang from their grips. Waterline models include the submerged hull. Game movement, floatation, collision shapes and rider animation are host responsibilities.

## Off-road fleet

| ID | Factory dimensions (W × H × L) | Skid plate height | Wheels |
| --- | --- | --- | ---: |
| `offroad/motocross` · Ridge 27 | 0.81 × 1.20 × 2.15 m | 0.30 m, adjustable 0.25–0.37 m | 2 |
| `offroad/quad` · Mesa 61 | 1.22 × 1.03 × 1.91 m | 0.25 m, adjustable 0.20–0.32 m | 4 |

The motocross bike has a tall raked fork, a narrow saddle and open spoked wheels. The quad has a pressed dish on each balloon tyre, wishbones and footboards. Both stand on the ground with +Z forward. `item.motion.wheels` gives the wheel count. Read the rider contact points from `seat0`, `steerLeft`, `steerRight`, `footLeft` and `footRight`. The side-mount point is `entry0`. Both handles retain socket identity, mounted accessories, wheel roll and steering angle when refitted.

```ts
const bike = createItem("offroad/motocross", { paint: "#377880" });
scene.add(bike.object);
if ("controls" in bike.capabilities) {
  bike.capabilities.controls?.configure({ tread: "mud", rideHeight: 0.37, mudguards: "short" });
}
if ("setWheels" in bike) bike.setWheels?.(1.3, 0.18); // wheel roll and steering in radians
bike.dispose();
```

Choose `hardpack`, `trail` (factory) or `mud` tread. The channels between the blocks get deeper on soft-ground tyres. Use `none`, `short` or `full` (factory) mudguards. `paint`, `trim` and `rims` take six-digit hex colours. **Trim** colours the motocross side panels, fork shrouds and number plate, and the quad’s centre spine and nose plate. The motocross fork turns about its raked steering axis, which passes through the front axle, so steering turns the front wheel in place. The quad steers both front stub axles and the bar. Height moves the body and its contact points while the tyres stay at grade. Host games supply riding physics. A source checkout can import `buildOffroad` directly from `src/models/offroad.ts` to bundle just this pair with Three.js as a peer. Pass the item ID and a settings object.

All 68 measured road selections and the four articulated karts accept `{ pattern: "peaks" }` at spawn or via `capabilities.controls.configure`. Set `secondary` to colour the twin peaks. Turbine wheels fit car and sport bodies only: the 33 measured coupes, open coupes, saloons and hatches, and all four karts, for example `createItem("sports/american/1", { pattern: "peaks", wheels: "turbine" })`. Buses, trucks, pickups, vans, box and utility bodies, and every two-wheeler do not offer them. Their `vehicleCatalogue.garageOptions(id).wheels` and `wheelStyles` lists and their item `wheels` and `wheelStyle` parameters omit turbine. A turbine request at spawn, on `configure`, in creator JSON or carried across a class change returns that body to its factory wheel. Set `rims` to colour the rim. The turbine face has 15 facets with a swept web. Distant wheels follow each donor’s simplified detail model.

![Factory and alternate motocross and quad setups at four angles, with road finish examples](previews/offroad-comparison.jpg)

## Local build and inspection

From this folder with Node.js 22 or later, install the pinned local dependencies and run the following commands. A source copy can build and test outside the templates repository.

```sh
npm ci
npm run typecheck
npm test
npm run inspect
```

The inspector prints a loopback URL. Append `?item=offroad/motocross` or `?item=offroad/quad` to start on that chassis. Open **Setup** to fit tyres, adjust clearance, change guards or recolour the body. **Factory setup** restores the selection’s defaults. In **Drive**, hold W/S or the touch Go/Rev controls and steer with A/D or Left/Right. The bike banks in turns and comes upright on release. Hold Space or **Lift** while accelerating to inspect it on its rear contact patch.

Select an item, drag to orbit and scroll to zoom. Open a door or run the moving parts. For any measured fleet vehicle, **Drive** switches to a chase camera. W/S accelerate and reverse, A/D steer, and **Park** returns to inspection. Detail and damage are available on the measured fleet. For the switcher or saddle tank, **Couple hopper** places the wagon on the rear socket. **Drive** and W/S move the consist along the inspection track. The streetcar also runs on the track. Use **Open door** on the Silverline to look across the vestibule. The yard is a visual control harness. [Rail controls in use](previews/rail-yard.jpg)

`npm run build` writes `dist/index.js`. `npm run inventory` regenerates the measured inventory. `npm run measure` refreshes the 68 compatibility records and damage bounds after geometry changes. Run it before refreshing the inventory when a measured chassis changes. Tests instantiate every selectable ID, check distinct assembled position/transform hashes and exercise all **612 fleet detail/damage combinations**. They also exercise door and wheel state across rebuilds, steering, lamps, boarding sockets, independent materials, race plate mounting and resource ownership.

## Renders

`npm run render` writes the representative board, a complete set of labelled category sheets, state comparisons and both assembled scenes. The renderer uses local Chrome or Chromium with Playwright Core and the real Three.js WebGL renderer. Set `CHROME_PATH` to select a particular installed browser. Use `npm run render -- representative scene` or pass `details` for close-ups of the D12, B 03 and P41 castings and the tractor pintle. Pass `offroad` for the dedicated default, alternate setup and chase-distance sheet. You can also pass a category such as `water`, a sheet such as `road-06`, or `yard` for a smaller capture.

`npm run render -- comparison` pairs road-sheet crops against the first pass at `d842e1b`. After relocation, set `VEHICLES_BASELINE` to an extracted first-pass pack to supply its inventory and JPEGs.

`npm run render -- round2` pairs eight review-two examples with their previous pixels at `81936e7`. Run the affected category and state renders first if geometry changed. After relocation, supply that baseline pack with `VEHICLES_ROUND2_BASELINE`. [Before and after](previews/round-2-comparison.jpg)

`npm run render -- traffic` photographs the rally car, four police vehicles and four taxis at near and far detail. The far rally shell keeps the sweep, lamp pod and rim colour. Its small door number belongs to the near and mid prints. [Nine traffic pairs](previews/traffic-liveries.jpg)

`npm run render -- round3` assembles eight pairs from the current sheets and the round-three review baseline at `187b453`. After relocation, set `VEHICLES_ROUND3_BASELINE` to an extracted copy of that pack. [Third-pass comparison](previews/round-3-comparison.jpg)

The scene and paddock photographs include an unmodified official City worker at native scale, loaded from the template's vendored avatar archive and existing worker definition. The scripts locate the walk-and-drive City template relative to this folder. After relocation, set `PLAYDROP_CITY_TEMPLATE` to that template directory to reproduce the same photographs. If it is absent, scene rendering omits the scale figures. Avatar sources and skins are external to the pack.

![Tug, rescue helicopter and rail freight at North Quay](previews/scene.jpg)

![Assembled number plates and an open rally-car door at player eye height](previews/paddock.jpg)

[Review 3 corrections](reviews/round-3-fixes.md) · [Review 2 corrections](reviews/round-2-fixes.md) · [Review 1 corrections](reviews/round-1-fixes.md) · [Door, steering and damage comparison](previews/states.jpg) · [Complete review sheets](previews/) · [Sources and licensing](PROVENANCE.md)
