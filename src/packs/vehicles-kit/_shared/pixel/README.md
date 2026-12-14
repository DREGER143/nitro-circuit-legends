# Pixel surfaces

## Paint any mesh

These four files work in local surface coordinates. The caller supplies the colours, the meaning of each part and the output buffers.

| File | API |
| --- | --- |
| `canvas.ts` | `new TexelCanvas(w, h, fill)` allocates part, shade and effect arrays. `set(x, y, part, shade, fx)` paints one cell. `rect(x0, x1, y0, y1, …)` fills up to the exclusive upper bounds. `shadeAt` changes the shade. `at` reads the part and returns −1 outside the canvas. |
| `livery-font.ts` | `textWidth(text)` measures a word including spaces between glyphs. `eachTextTexel(text, put)` calls `put(x, y)` on each filled cell. The baseline is zero and Y increases upward. Letters and digits are five cells tall. W is five cells wide. Pass `true` as the third argument for lettering viewed across a deck. |
| `livery-pattern.ts` | `patternBits(point)` samples seven masks. Give it the projection name, local coordinates in metres, length, width and the bounds of the pattern band. Bits can overlap. `FLAME_CORE_BIT` marks the inner flame. |
| `baker.ts` | `bakeFace(points, uv, outward, grid, resolve, solid?)` takes one convex face. Supply one 3D point and one pair of texel coordinates per corner. The grid stores a row-major `Uint16Array` of colour keys. The resolver returns a buffer and a linear RGB triplet, or `undefined` to omit the patch. |

The two-wheeler builder in `../bike-finish.ts` uses these four files for panel colours, frame badges and rear number plates. Its local coordinates follow the tank, shield or frame tube.

The baker merges adjacent cells with the same key into rectangles. It clips them to the face and appends triangle positions, flat normals and vertex colours. Pass a solid key for a plain face. Use `bakePanel` to clip a small print to its own grid on a larger face.

## Build a car

1. **Record.** `PixelLook` in `car-config.ts` names a style, recipe and look. It can also set stock wheels, paint pattern, hardware finishes, door number, glass and fittings. `VehicleClass` adds dimensions in metres, cabin stations, axles, seats and door openings. The adapter in `../pixel-car.ts` fills this record. It rotates the finished points and normals from −Z forward to the pack's +Z forward.
2. **Profile.** `STYLES` in `profile.ts` defines the roof, deck, belt, wheel arches and width along the body. Stations run from −1 at the rear to +1 at the front. A style with `recordCab` uses the car's four cabin measurements.
3. **Fittings and loft.** `RECIPES` in `recipes.ts` places mirrors, signs, spoilers and other fittings on the grid in `model.ts`. `loft` in `boxy.ts` emits faces with their moving mounts and window types. `work-bodies.ts` shapes beds and tanks. `service-body.ts` builds and paints service boxes and their rear closures. `kei-bed.ts` adds hinged rails and a strapped load. `kei-van.ts` paints the sliding door, rear windows and latch. `round-lamps.ts` and `tailpipe.ts` shape projecting lamps and exhaust outlets.
4. **Face and paint.** `LOOKS` in `livery-paint.ts` sets the lamps, grille, bumpers and sills. `buildLivery` in `livery.ts` lays out left, right, front, rear and top grids at 16 texels per metre. `livery-kit.ts` maps cells into body coordinates. The detail, class and variety painters add door seams, letters, plates and equipment marks. `stock-finish.ts` samples the generic masks and lays the chosen pattern and number on the car. Factory grids and occupied column heights come from `scripts/measure.mjs`.
5. **Surface and damage.** `parts.ts` names the painted and fixed parts. `paint-grid.ts` reduces the paint to a few shade levels and keeps a separate bright lamp core. `collisionPaint` in `damage.ts` replaces damaged texels with exposed metal, soot and cracked lenses. The same file folds the nose and builds loose bumpers. The adapter breaks the glass and routes surviving lamps to their circuits. `pane-bays.ts` measures the glazed openings between pillars.
6. **Traffic.** `trafficPaint` in `traffic-paint.ts` paints the mid and far grids. Mid keeps large colour blocks, the window line and recognizable lamps. The builder retains selected fine marks where the triangle budget allows. Far uses a simple hull with dark glass and lamp blocks.
7. **Wheels.** `wheelFaces` in `wheel.ts` emits tyre, shoulder, rim and hub faces from the tyre radius, width, side and chosen finish. Near wheels have distinct face patterns. Mid and far wheels use fewer sides. The adapter fits the wheel to the existing steer and roll pivots.
