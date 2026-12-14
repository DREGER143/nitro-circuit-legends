import type { MinimapOutline } from '../seams/track';
import type { UiFrame, UiSkin } from '../seams/ui';
import { css, el, label, visible } from './dom';
import { icon, type Glyph } from './icons';
import { Minimap } from './minimap';
import { integers, ordinal, timeLabel, words } from './strings';

/** The shared sheet follows the primary local view. The marked dot matches its seat key. */
export function pauseSheet(body: HTMLElement, minimap: boolean) {
  const header = el('header', 'ru-pause-head', body);
  header.append(icon('pause'));
  label(el('h1', '', header), words.paused);
  const plot = minimap && el('div', 'ru-pause-plot', body);
  const map = plot ? new Minimap(plot, true) : undefined;
  const legend = plot && el('div', 'ru-pause-key', plot);
  if (legend) legend.append(icon('controller'));
  const driver = legend && el('b', '', legend);
  const strip = el('div', 'ru-pause-timing', body);
  function stat(name: string, symbol: Glyph) {
    const item = el('span', '', strip);
    item.setAttribute('aria-label', name);
    item.append(icon(symbol));
    return el('b', '', item);
  }
  const place = stat(words.position, 'trophy'), lap = stat(words.lap, 'flag'), time = stat(words.time, 'clock');
  let lastTime = NaN, lastLap = -1, lastLaps = -1, lastPlace = -1;
  return {
    update(f: UiFrame, skin: UiSkin, outline?: MinimapOutline) {
      const h = f.huds[0];
      map?.draw(outline, skin, f.racers, h?.seat ?? -1, true);
      visible(strip, !!h);
      if (legend) visible(legend, !!h);
      if (!h) return;
      if (legend && driver) for (let i = 0; i < f.racers.length; i++) {
        const r = f.racers[i];
        if (r.seat !== h.seat) continue;
        css(legend, '--seat', r.color);
        label(driver, r.name);
        break;
      }
      if (h.position !== lastPlace) { label(place, integers[h.position] + ordinal(h.position)); lastPlace = h.position; }
      if (h.lap !== lastLap || h.laps !== lastLaps) {
        label(lap, h.lap + '/' + h.laps); lastLap = h.lap; lastLaps = h.laps;
      }
      if (h.time !== lastTime) { label(time, timeLabel(h.time)); lastTime = h.time; }
    },
    refreshLabels() { map?.refreshLabels(); },
    dispose() { map?.dispose(); },
  };
}
