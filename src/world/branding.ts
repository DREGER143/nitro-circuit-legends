// The start straight's banner: two posts and a panel across the road a little after the line, in the place's own
// colours. `set({ title, logo })` paints the game's title (and its logo, if any) on the panel's face toward the cars,
// once, on a canvas texture. Without it the panel keeps its painted bands.
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Matrix4, Mesh, PlaneGeometry, SRGBColorSpace, Texture, Vector3, type Material } from 'three';
import type { Track, TrackQuery, WorldKit } from '../seams/track';
import type { Look } from './looks';
import { MeshBuilder, rgb } from './mesh';
import { clearView } from './sponsors';
import { pageMaterial } from './page-materials';

export interface Branding { title?: string; logo?: CanvasImageSource; billboard?: CanvasImageSource }

export interface BrandingView {
  readonly root: Group;
  readonly triangles: number;
  readonly drawCalls: number;
  set(branding: Branding): void;
  dispose(): void;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** How many trackside boards show the creator's billboard image, at most, spread round the lap. */
const BILLBOARD_BOARDS = 4;

export function createBranding(track: Track, query: TrackQuery, look: Look, kit: WorldKit, scale: number, drawnBoards: readonly { row: readonly number[]; matrix: Matrix4 }[] = []): BrandingView {
  const root = new Group();
  root.name = 'branding';
  const s = Math.sqrt(scale), d = 70 * scale;
  const f = query.pointAt(d, 0);
  const k = Math.round(d / track.step) % track.count;
  const left = track.wallLeft[k] + 0.8, right = track.wallRight[k] + 0.8, span = left + right, centre = (right - left) / 2;
  const top = 6.6 * s, low = 4.7 * s;
  const m = new MeshBuilder();
  const [base, band, light] = look.pitWall;
  for (const o of [-left, right]) {
    const p = query.pointAt(d, o);
    m.box(p.x, p.y - 0.3, p.z, f.forwardX, f.forwardZ, 0.5, 0.5, top + 0.6, rgb(base, 0.9), rgb(base));
  }
  // The panel: a slab across the road with a band of the place's accent along its foot.
  const c = query.pointAt(d, centre);
  // The panel runs along the frame's right vector, which on a bend is not quite square to the heading: everything on
  // its face (the band, the title) is set out along the panel's own normal toward the oncoming cars, so no end of the
  // panel pokes through the artwork.
  const rl = Math.hypot(f.rightX, f.rightZ) || 1;
  let nx = -f.rightZ / rl, nz = f.rightX / rl;
  if (nx * f.forwardX + nz * f.forwardZ > 0) { nx = -nx; nz = -nz; }
  m.box(c.x, c.y + low, c.z, f.rightX, f.rightZ, span, 0.35, top - low, rgb(light), rgb(base));
  m.box(c.x + nx * 0.2, c.y + low - 0.05, c.z + nz * 0.2, f.rightX, f.rightZ, span, 0.08, 0.35 * s, rgb(band));
  const geometry = m.build();
  const owned: BufferGeometry[] = [];
  // The picture materials are clones of the kit's image material (the same shader), made once for the page and
  // re-used by every world (page-materials.ts: no course change compiles a shader). A world lends them its texture
  // and, when it goes, gives them back the kit's plain white map, so no old image or canvas stays reachable.
  const materials: (Material & { map: Texture | null; color: { setScalar(v: number): unknown } })[] = [];
  const picture = (key: string, map: Texture) => {
    const material = pageMaterial(kit.materials, key, () => kit.materials.image.clone());
    material.map = map;
    material.color.setScalar(1);
    materials.push(material);
    return material;
  };
  // The title's face (one quad) counts from the start: it appears once setBranding gives a title.
  let drawCalls = 2, triangles = 2 + 2 * BILLBOARD_BOARDS;
  if (geometry) {
    const mesh = new Mesh(geometry, kit.materials.lit);
    mesh.name = 'title panel';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    owned.push(geometry);
    drawCalls++;
    triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  }
  let face: Mesh | null = null, texture: CanvasTexture | null = null;

  // The creator's billboard image on a few trackside boards (track-billboard scenery), on the face toward the road.
  // With no image the boards keep their painted panels.
  let boardTexture: Texture | null = null, screens: Mesh | null = null;
  const showBillboard = (image: CanvasImageSource) => {
    if (!boardTexture) {
      boardTexture = new Texture(image as TexImageSource as never);
      boardTexture.colorSpace = SRGBColorSpace;
    } else boardTexture.image = image as never;
    boardTexture.needsUpdate = true;
    if (screens) return;
    const kinds = track.data.scenery.kinds;
    if (!drawnBoards.length) return;
    // Only boards the chase camera reads clearly: nothing (a prop, a post, a fence) between the board and the road over
    // the 60 m before it, and away from jumps (their cables), tight corners (catch fences, countdown boards) and hazard
    // zones (warning diamonds). Spread round the lap: the board nearest each of a few evenly spaced distances.
    const lap = track.lap, gap = (a: number, b: number) => { const d0 = Math.abs(a - b) % lap; return Math.min(d0, lap - d0); };
    // Fences (road.ts), countdown boards (road.ts) and warning diamonds (hazards.ts) keep clear of sponsor boards on their
    // own; here only props the generator placed are checked.
    const blocked = (row: readonly number[]) => !clearView(track, track.data.scenery, row, scale);
    const all = drawnBoards.map(b => { const p = query.locate(b.row[1], b.row[2]); return { it: b.row, m: b.matrix, d: p.distance, o: Math.abs(p.offset) }; });
    const clear = all.filter(b => !blocked(b.it));
    const located = clear.length ? clear : all.slice(0, 1);
    const chosen: typeof located = [];
    const want = Math.min(BILLBOARD_BOARDS, located.length);
    for (let q = 0; q < want; q++) {
      const target = (track.lap * (q + 0.35)) / want;
      const free = located.filter(b => !chosen.includes(b));
      free.sort((a, b) => Math.min(Math.abs(a.d - target), track.lap - Math.abs(a.d - target)) - Math.min(Math.abs(b.d - target), track.lap - Math.abs(b.d - target)) || a.o - b.o);
      if (free[0]) chosen.push(free[0]);
    }
    // One geometry for all the chosen faces, laid out like the city's shop prints (position, uv, index; no normals),
    // with the kit's picture material: the text a city print already submits.
    const positions: number[] = [], uvs: number[] = [], index: number[] = [];
    const local = new Matrix4(), scaleM = new Matrix4(), turnM = new Matrix4(), v = new Vector3();
    chosen.forEach(({ it, m }) => {
      const [kind, x, z, yaw] = it;
      const params = kinds[kind].params as { width?: number; height?: number };
      const w = Number(params.width ?? 12), h = Number(params.height ?? 3.3);
      // The face toward the road: local +Z or -Z, whichever points at the nearest road point.
      const p = query.locate(x, z), road = query.pointAt(p.distance, 0);
      const towards = Math.sin(yaw) * (road.x - x) + Math.cos(yaw) * (road.z - z) >= 0 ? 1 : -1;
      local.makeTranslation(0, 1.65 + h / 2, 0.2 * towards).multiply(turnM.makeRotationY(towards > 0 ? 0 : Math.PI)).multiply(scaleM.makeScale(w - 0.16, h - 0.16, 1));
      const world = m.clone().multiply(local), base = positions.length / 3;
      for (const [u, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        v.set(u - 0.5, t - 0.5, 0).applyMatrix4(world);
        positions.push(v.x, v.y, v.z);
        uvs.push(u, t);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const plane = new BufferGeometry();
    plane.setAttribute('position', new Float32BufferAttribute(positions, 3));
    plane.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    plane.setIndex(index);
    plane.computeBoundingSphere();
    owned.push(plane);
    const material = picture('billboard-picture', boardTexture);
    // Unlit like a lit hoarding; a touch dimmer at night so it does not glare.
    if (look.relief === 'city' || look.lava || track.data.time === 'night') material.color.setScalar(0.85);
    screens = new Mesh(plane, material);
    screens.name = 'creator billboards';
    root.add(screens);
  };
  return {
    root, drawCalls, triangles,
    set(branding) {
      if (branding.billboard) showBillboard(branding.billboard);
      if (typeof document === 'undefined' || (!branding.title && !branding.logo)) return;
      const canvas = document.createElement('canvas');
      canvas.width = 1024; canvas.height = 128;
      const g = canvas.getContext('2d');
      if (!g) return;
      g.fillStyle = hex(band);
      g.fillRect(0, 0, canvas.width, canvas.height);
      let x = 24;
      if (branding.logo) {
        const w0 = (branding.logo as { width?: number }).width ?? 256, h0 = (branding.logo as { height?: number }).height ?? 128;
        const h = 104, w = Math.min(420, (w0 / Math.max(1, h0)) * h);
        g.drawImage(branding.logo, x, 12, w, h);
        x += w + 24;
      }
      if (branding.title) {
        g.fillStyle = hex(light);
        g.textBaseline = 'middle';
        let size = 88;
        g.font = `900 ${size}px system-ui, sans-serif`;
        while (size > 36 && g.measureText(branding.title).width > canvas.width - x - 24) { size -= 6; g.font = `900 ${size}px system-ui, sans-serif`; }
        const width = g.measureText(branding.title).width;
        g.fillText(branding.title, branding.logo ? x : (canvas.width - width) / 2, 66);
      }
      if (!texture) { texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; }
      else { (texture.image as HTMLCanvasElement).getContext('2d')?.drawImage(canvas, 0, 0); texture.needsUpdate = true; }
      if (!face) {
        // The kit's own picture material (unlit, textured, two-sided), so the banner adds no shader of its own.
        // Like the city's shop prints: a plane without normals and a mipmapped, linearly filtered map.
        const material = picture('banner-picture', texture);
        // The artwork covers the panel above its accent band, 0.32 m in front of the panel's middle: clear of the
        // panel's face (0.175 m) and the band (0.24 m) by enough that depth precision keeps it whole from far and from
        // either side of the approach.
        const faceLow = low + 0.34 * s, faceTop = top - 0.08 * s, out = 0.32;
        const plane = new PlaneGeometry(span * 0.94, faceTop - faceLow);
        plane.deleteAttribute('normal');
        owned.push(plane);
        face = new Mesh(plane, material);
        face.name = 'title face';
        // On the face toward the oncoming cars (-forward), turned to face them.
        face.position.set(c.x + nx * out, c.y + (faceTop + faceLow) / 2, c.z + nz * out);
        face.rotation.y = Math.atan2(nx, nz);
        root.add(face);
      }
      (face.material as Material & { map: CanvasTexture | null }).map = texture;
    },
    dispose() {
      root.removeFromParent();
      for (const g of owned) g.dispose();
      for (const material of materials) material.map = kit.materials.image.map;
      boardTexture?.dispose();
      texture?.dispose();
      // Let go of the creator's images and the title canvas.
      for (const t of [boardTexture, texture]) if (t) (t as { image: unknown }).image = null;
      boardTexture = texture = null;
      screens = face = null;
      materials.length = owned.length = 0;
    },
  };
}
