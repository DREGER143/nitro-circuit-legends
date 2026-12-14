// The resolved `config.skin` (style, paletteId, effectivePalette, images bound to `assets/skin/<slot>.<ext>`) as the
// `UiSkin` the interface draws with. Unknown ids fall back to the declared defaults; missing slots to their defaults.
import declared from './skin.json';
import { UI_STYLES, type UiSkin, type UiStyle } from '../seams/ui';

export interface SkinConfig {
  style?: string;
  paletteId?: string;
  palette?: Record<string, string>;
  effectivePalette?: Record<string, string>;
  images?: Record<string, string | null | undefined>;
}

const HEX = /^#[0-9a-f]{6}$/i;

export function uiSkin(config: SkinConfig = {}): UiSkin {
  const style = (UI_STYLES as readonly string[]).includes(config.style ?? '') ? (config.style as UiStyle) : (declared.styles.default as UiStyle);
  const palette = declared.palettes.items.find(p => p.id === config.paletteId) ?? declared.palettes.items.find(p => p.id === declared.palettes.default)!;
  const colors: Record<string, string> = {};
  for (const slot of declared.palette) {
    const choices = [config.effectivePalette?.[slot.id], config.palette?.[slot.id], (palette.colors as Record<string, string>)[slot.id]];
    colors[slot.id] = choices.find((c): c is string => typeof c === 'string' && HEX.test(c)) ?? slot.default;
  }
  const images: { logo?: string; hero?: string; billboard?: string } = {};
  for (const id of ['logo', 'hero', 'billboard'] as const) {
    const path = config.images?.[id];
    if (typeof path === 'string' && path) images[id] = path;
  }
  return { style, colors, images };
}
