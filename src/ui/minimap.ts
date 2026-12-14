import type { MinimapOutline } from '../seams/track';
import type { UiFrame, UiRacer, UiSkin } from '../seams/ui';
import { integers, pairs, words } from './strings';
import { css, data, el, label, visible } from './dom';
import { icon } from './icons';

export function mapPlacement(width: number, height: number, aspect: number, inset: number) {
  const a = Math.max(0.001, aspect);
  const w = Math.min(Math.max(0, width - 2 * inset), Math.max(0, height - 2 * inset) * a);
  const h = w / a;
  return { x: (width - w) / 2, y: (height - h) / 2, scale: Math.max(w, h) };
}

interface Pin { x: number; y: number; radius: number }

/** Spread a pack around the driver's arrow. Hairlines join displaced number plates to their track positions. */
function placePins(pins: Pin[], ctx: CanvasRenderingContext2D, racers: readonly UiRacer[], own: number,
  g: ReturnType<typeof mapPlacement>, size: number, pixel: number, plateWidth: number) {
  pins.length = racers.length;
  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i] ??= { x: 0, y: 0, radius: 0 };
    pin.radius = 0;
  }
  for (let j = -1; j < racers.length; j++) {
    if (j === own || (j < 0 && own < 0)) continue;
    const i = j < 0 ? own : j, racer = racers[i], pin = pins[i];
    const x = g.x + racer.u * g.scale, y = g.y + racer.v * g.scale;
    if (racer.out || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    const radius = racer.kind === 'cpu' ? plateWidth * .61 : size * (i === own ? .048 : .021);
    // Try the actual location first, then progressively wider rings around it.
    for (let step = 0; step <= 72; step++) {
      const distance = Math.ceil(step / 12) * Math.max(size * .043, plateWidth * .65);
      const angle = step * Math.PI / 6 + i * Math.PI / 4;
      const px = x + Math.cos(angle) * distance, py = y + Math.sin(angle) * distance;
      if (px < radius || py < radius || px > size - radius || py > size - radius) continue;
      let clear = true;
      for (let k = 0; k < pins.length; k++) {
        const other = pins[k];
        if (other.radius && (px - other.x) ** 2 + (py - other.y) ** 2 < (radius + other.radius) ** 2) {
          clear = false; break;
        }
      }
      if (!clear) continue;
      pin.x = px; pin.y = py; pin.radius = radius;
      if (step) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(px, py);
        ctx.strokeStyle = racer.color; ctx.lineWidth = 1.6 * pixel; ctx.stroke();
      }
      break;
    }
    if (!pin.radius) { pin.x = x; pin.y = y; pin.radius = radius; }
  }
}

export class Minimap {
  readonly canvas = document.createElement('canvas');
  private layer = document.createElement('canvas');
  private size = 0;
  private paintedSize = -1;
  private pixel = 1;
  private geometry = mapPlacement(0, 0, 1, 0);
  private outline?: MinimapOutline;
  private skin?: UiSkin;
  private dirty = true;
  private racers: readonly UiRacer[] = [];
  private seat = -1;
  private numbered = false;
  private markers: { x: number; y: number; heading: number; seat: number; number: number; color: string; kind: UiRacer['kind']; out: boolean }[] = [];
  private markerFont = '';
  private plateWidth = 0;
  private plateFont = '';
  private pins: Pin[] = [];
  private ctx = this.canvas.getContext('2d')!;
  private observer: ResizeObserver;

  constructor(parent: HTMLElement, private readonly expanded = false) {
    this.canvas.className = 'ru-map';
    this.canvas.setAttribute('aria-label', words.map);
    parent.append(this.canvas);
    this.observer = new ResizeObserver(([e]) => {
      this.pixel = Math.min(devicePixelRatio, 3);
      this.size = Math.round(e.contentRect.width * this.pixel);
      this.refreshLabels();
    });
    this.observer.observe(this.canvas);
  }
  private paintTrack(outline: MinimapOutline, skin: UiSkin) {
    const { size, pixel } = this;
    const c = skin.colors, arcade = skin.style === 'arcade', hover = skin.style === 'hover', motor = skin.style === 'motorsport';
    this.paintedSize = size;
    this.canvas.width = this.canvas.height = this.layer.width = this.layer.height = size;
    this.dirty = true;
    this.markerFont = (size * (this.expanded ? .018 : .039) * 1.48) + 'px "Lilita One"';
    this.plateWidth = Math.max(13 * pixel, Math.min(27 * pixel, size * .09));
    const family = arcade ? 'Lilita One' : motor ? 'Barlow Semi Condensed' : 'Oxanium';
    this.plateFont = 'bold ' + (this.plateWidth * .64) + 'px "' + family + '"';
    const ctx = this.layer.getContext('2d')!;
    const g = (this.geometry = mapPlacement(size, size, outline.aspect, size * 0.085));
    const path = new Path2D();
    for (let i = 0; i < outline.points.length; i += 2) {
      const x = g.x + outline.points[i] * g.scale,
        y = g.y + outline.points[i + 1] * g.scale;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = hover ? c.hudAccent : c.hudShade;
    ctx.globalAlpha = hover ? 0.32 : motor ? 0.9 : 0.96;
    const road = Math.max(size * 0.026, Math.min(size * 0.042, outline.roadWidth * g.scale));
    ctx.lineWidth = arcade ? road + size * 0.028 : hover ? size * 0.043 : 8 * pixel;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    if (hover) {
      ctx.strokeStyle = c.hudShade;
      ctx.lineWidth = size * 0.021;
      ctx.stroke(path);
      ctx.shadowColor = c.hudAccent;
      ctx.shadowBlur = size * 0.024;
    }
    ctx.strokeStyle = hover ? c.hudAccent : c.hudInk;
    ctx.lineWidth = arcade ? road : hover ? Math.max(pixel, size * 0.010) : 3 * pixel;
    ctx.stroke(path);
    ctx.shadowBlur = 0;
    const start = outline.start;
    ctx.translate(g.x + start.u * g.scale, g.y + start.v * g.scale);
    ctx.rotate(start.angle);
    const tile = motor ? 2 * pixel : size * 0.016;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = ((i % 2) + Math.floor(i / 2)) % 2 ? c.hudInk : c.hudShade;
      ctx.fillRect(((i % 2) - 1) * tile, (Math.floor(i / 2) - 2) * tile, tile, tile);
    }
  }

  draw(
    outline: MinimapOutline | undefined,
    skin: UiSkin,
    racers: readonly UiRacer[],
    seat: number,
    numbered: boolean,
  ) {
    this.dirty ||= this.seat !== seat || this.numbered !== numbered;
    this.racers = racers;
    this.seat = seat;
    this.numbered = numbered;
    const size = this.size;
    const rebuild = this.paintedSize !== size || this.outline !== outline || this.skin !== skin;
    this.outline = outline;
    this.skin = skin;
    if (!size || !outline) return;
    const c = skin.colors;
    const arcade = skin.style === 'arcade',
      hover = skin.style === 'hover';
    const motor = skin.style === 'motorsport';
    const pixel = this.pixel;
    if (rebuild) this.paintTrack(outline, skin);
    let changed = this.dirty || this.markers.length !== racers.length;
    this.markers.length = racers.length;
    let ownIndex = -1;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const m = this.markers[i] ??= { x: NaN, y: NaN, heading: 0, seat: -1, number: -1, color: '', kind: r.kind, out: false };
      const heading = r.seat === seat ? r.heading : 0;
      if (!r.out && r.seat === seat) ownIndex = i;
      if (Object.is(m.x, r.u) && Object.is(m.y, r.v) && m.heading === heading &&
          m.kind === r.kind && m.number === r.number && m.color === r.color && m.seat === r.seat && m.out === r.out) continue;
      m.kind = r.kind; m.out = r.out; m.x = r.u; m.y = r.v; m.heading = heading; m.number = r.number; m.color = r.color; m.seat = r.seat;
      changed = true;
    }
    if (!changed) return;
    this.dirty = false;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.layer, 0, 0);
    const g = this.geometry;
    placePins(this.pins, ctx, racers, ownIndex, g, size, pixel, this.plateWidth);
    // Draw the local car last so its nose remains visible in a group.
    for (let i = 0; i <= racers.length; i++) {
      if (i === ownIndex || (i === racers.length && ownIndex < 0)) continue;
      const r = racers[i === racers.length ? ownIndex : i];
      if (r.out || !Number.isFinite(r.u) || !Number.isFinite(r.v)) continue;
      const own = r.seat === seat;
      const radius = this.expanded ? size * (own ? .027 : .018) : motor
        ? (own ? 6 : 3.5) * pixel
        : size * (arcade ? (own ? 0.055 : 0.039) : (own ? 0.035 : 0.022));
      const pin = this.pins[i === racers.length ? ownIndex : i];
      ctx.save();
      ctx.translate(pin.x, pin.y);
      ctx.fillStyle = motor && own && !this.expanded ? c.hudAccent : r.color;
      ctx.strokeStyle = motor ? c.hudShade : c.hudInk;
      ctx.lineWidth = motor ? 1.5 * pixel : size * (arcade ? 0.009 : 0.006);
      if (r.kind === 'cpu') {
        const width = this.plateWidth, height = width * .76;
        ctx.beginPath();
        ctx.roundRect(-width / 2, -height / 2, width, height, height * (arcade ? .28 : .10));
        ctx.fillStyle = r.color; ctx.fill();
        ctx.strokeStyle = own ? c.hudInk : c.hudShade; ctx.lineWidth = pixel; ctx.stroke();
        ctx.font = this.plateFont; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'white'; ctx.lineWidth = .14 * height; ctx.strokeStyle = c.hudShade;
        ctx.strokeText(pairs[r.number], 0, pixel); ctx.fillText(pairs[r.number], 0, pixel);
        ctx.restore();
        continue;
      }
      if (own && this.expanded) {
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.65, 0, Math.PI * 2);
        ctx.strokeStyle = c.hudShade; ctx.lineWidth = 4 * pixel; ctx.stroke();
        ctx.strokeStyle = c.hudInk; ctx.lineWidth = 1.8 * pixel; ctx.stroke();
        ctx.strokeStyle = c.hudShade;
      }
      ctx.beginPath();
      if (own && (!hover || this.expanded)) {
        ctx.rotate(r.heading);
        ctx.moveTo(radius * 1.35, 0);
        ctx.lineTo(-radius, -radius * 0.9);
        if (arcade) ctx.lineTo(-radius * 0.6, 0);
        ctx.lineTo(-radius, radius * 0.9);
      } else if (hover) {
        ctx.moveTo(0, -radius);
        ctx.lineTo(radius, 0);
        ctx.lineTo(0, radius);
        ctx.lineTo(-radius, 0);
      } else ctx.arc(0, 0, radius, 0, 2 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!own && numbered && arcade && radius >= 5 * pixel) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = this.markerFont;
        ctx.fillStyle = c.hudShade;
        ctx.fillText(integers[r.number], 0, radius * 0.08);
      }
      ctx.restore();
    }
  }
  refreshLabels() {
    this.dirty = true;
    if (this.skin) this.draw(this.outline, this.skin, this.racers, this.seat, this.numbered);
  }
  dispose() {
    this.observer.disconnect();
    this.canvas.remove();
  }
}

/** All local players share one map at the divider or in the unused quarter. */
export function sharedMinimap(root: HTMLElement, cupEnabled: boolean) {
  const panel = el('aside', 'ru-shared-map', root);
  const legend = el('div', 'ru-map-legend', panel);
  const cup = cupEnabled && el('span', 'ru-plate', legend);
  const laps = el('span', 'ru-plate', legend);
  if (cup) cup.append(icon('trophy'));
  laps.append(icon('flag'));
  const race = cup && el('b', '', cup), length = el('b', '', laps);
  const map = new Minimap(panel);
  let lastRace = -1, lastRaces = -1, lastLaps = -1;
  return {
    update(f: UiFrame, skin: UiSkin, layout: 'side' | 'stack' | 'quarter' | 'centre', outline?: MinimapOutline) {
      const quarter = layout === 'quarter';
      data(panel, 'layout', layout);
      visible(legend, quarter);
      if (quarter) {
        // Collectively, four quarter rectangles have x and y origins summing to 1.
        let x = 1, y = 1;
        for (let i = 0; i < f.huds.length; i++) { x -= f.huds[i].rect.x; y -= f.huds[i].rect.y; }
        css(panel, '--map-x', x === 0 ? '0%' : '50%');
        css(panel, '--map-y', y === 0 ? '0%' : '50%');
        if (cup) visible(cup, !!f.cup);
        if (race && f.cup && (f.cup.race !== lastRace || f.cup.races !== lastRaces)) {
          lastRace = f.cup.race; lastRaces = f.cup.races;
          label(race, words.race + ' ' + lastRace + '/' + lastRaces);
        }
        const totalLaps = f.huds[0].laps;
        if (totalLaps !== lastLaps) {
          label(length, totalLaps + ' ' + (totalLaps === 1 ? words.lap : words.laps));
          lastLaps = totalLaps;
        }
      }
      map.draw(outline, skin, f.racers, -1, true);
    },
    refreshLabels: () => map.refreshLabels(),
    dispose() { map.dispose(); panel.remove(); },
  };
}
