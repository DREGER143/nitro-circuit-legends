import type { UiFrame, UiPlace, UiSkin } from '../seams/ui';
import type { MinimapOutline } from '../seams/track';
import descriptors from '../world/descriptors.json';
import { lookOf, type Look } from '../world/looks';
import { css, el, gameImage, label, visible } from './dom';
import { glyph, icon } from './icons';
import { words } from './strings';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function skyColor(color: Look['sky']['top']) {
  if (typeof color === 'string') return color;
  return typeof color === 'number' ? hex(color) : '#' + color.getHexString();
}
const svgNS = 'http://www.w3.org/2000/svg';
function route(parent: HTMLElement, outline: MinimapOutline) {
  const drawing = document.createElementNS(svgNS, 'svg');
  const w = 1000 * Math.min(1, outline.aspect), h = 1000 * Math.min(1, 1 / outline.aspect);
  drawing.setAttribute('viewBox', [-66, -66, w + 132, h + 132].join(' '));
  drawing.setAttribute('aria-label', words.map);
  drawing.setAttribute('role', 'img');
  const points = outline.points;
  let d = '';
  for (let i = 0; i < points.length; i += 2)
    d += (i ? 'L' : 'M') + (points[i] * 1000).toFixed(1) + ' ' + (points[i + 1] * 1000).toFixed(1);
  d += 'Z';
  for (const stroke of ['edge', 'kerb', 'stripe', 'road', 'line']) {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('class', 'ru-route-' + stroke);
    path.setAttribute('d', d);
    drawing.append(path);
  }
  const start = document.createElementNS(svgNS, 'g');
  start.setAttribute('transform', 'translate(' + outline.start.u * 1000 + ' ' + outline.start.v * 1000 + ') rotate(' + outline.start.angle * 180 / Math.PI + ')');
  for (let i = 0; i < 8; i++) {
    const tile = document.createElementNS(svgNS, 'rect');
    tile.setAttribute('x', String((i % 2 - 1) * 9));
    tile.setAttribute('y', String((Math.floor(i / 2) - 2) * 9));
    tile.setAttribute('width', '9'); tile.setAttribute('height', '9');
    tile.setAttribute('fill', (i + Math.floor(i / 2)) % 2 ? 'var(--hud-ink)' : 'var(--hud-shade)');
    start.append(tile);
  }
  const flag = icon('checker');
  flag.setAttribute('class', 'ru-start-flag');
  flag.setAttribute('width', '64');
  flag.setAttribute('height', '64');
  flag.setAttribute('x', String(outline.start.u * 1000 - 6));
  flag.setAttribute('y', String(outline.start.v * 1000 - 64));
  drawing.append(start, flag);
  parent.replaceChildren(drawing);
}

export function loadingScreen(parent: HTMLElement, title: string | null, switches?: UiFrame['switches']) {
  const node = el('section', 'ru-loading', parent);
  node.setAttribute('role', 'status');
  const plate = el('div', 'ru-loading-plate', node);
  const intro = el('div', 'ru-destination', plate);
  const brand = el('div', 'ru-loading-brand', intro);
  const emblem = el('i', '', brand);
  const name = el('span', '', brand);
  label(name, title ?? '');
  visible(name, !!title);
  const logo = gameImage(brand, '', name, loaded => {
    visible(emblem, !loaded);
    visible(name, !loaded && !!title);
  });
  const heading = el('h1', '', intro);
  const facts = el('div', 'ru-course-facts', intro);
  function fact(title: string, symbol: 'trophy' | 'flag') {
    const chip = el('span', '', facts);
    chip.setAttribute('aria-label', title);
    chip.append(icon(symbol));
    return el('b', '', chip);
  }
  const race = switches?.cup && fact(words.race, 'trophy'), laps = fact(words.laps, 'flag');
  const chart = switches?.minimap && el('div', 'ru-course-plot', plate);
  el('i', 'ru-load-motion', node);
  let previous: MinimapOutline | undefined;
  let fade: Animation | undefined;
  function theme(skin: UiSkin) {
    logo(skin.images?.logo);
    glyph(emblem, skin.style === 'hover' ? 'wing' : skin.style === 'motorsport' ? 'checker' : 'trophy');
  }
  return {
    node, theme,
    show(place: UiPlace, skin: UiSkin) {
      fade?.cancel();
      fade = undefined;
      theme(skin);
      const look = lookOf(place.environment, place.time);
      css(node, '--ground', hex(look.ground)); css(node, '--road', hex(look.asphalt));
      css(node, '--kerb', hex(look.kerb[0])); css(node, '--kerb-alt', hex(look.kerb[1]));
      css(node, '--paint', hex(look.paint));
      css(node, '--sky', skyColor(look.sky.top)); css(node, '--horizon', skyColor(look.sky.horizon));
      const destination = descriptors.environments.find(e => e.id === place.environment)!.label;
      label(heading, destination);
      css(heading, '--letters', String(destination.length));
      if (race) label(race, place.race + '/' + place.races);
      label(laps, place.laps);
      if (chart && previous !== place.outline) route(chart, place.outline);
      previous = place.outline;
    },
    hide(done: () => void) {
      if (fade) return;
      fade = node.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 320,
        easing: 'ease-out', fill: 'forwards',
      });
      const exiting = fade;
      exiting.onfinish = () => { if (fade === exiting) done(); };
    },
    dispose() { fade?.cancel(); node.remove(); },
  };
}
