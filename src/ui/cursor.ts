import type { UiSkin } from '../seams/ui';

export function cursors({ style, colors }: UiSkin) {
  const { hudAccent, hudInk, hudShade } = colors;
  function draw(button: boolean) {
    const face = button ? hudInk : hudAccent;
    let shape: string;
    if (style === 'arcade') {
      shape = `<path d="M4 3Q2 2 2.5 5L6 27Q6.5 29 8 27L12 20L17 28Q18 30 20 28L23 26L17 17L26 15Q29 14 26 12Z"
        fill="${face}" stroke="${hudShade}" stroke-width="3" stroke-linejoin="round"/>`;
    } else if (style === 'motorsport') {
      shape = `<path d="M2 2L30 12L16 15L9 29Z" fill="${face}" stroke="${hudShade}" stroke-width="2"/>
        <path d="M6 6L21 12L13 13Z" fill="${hudShade}"/>`;
    } else {
      const path = 'M3 3L27 14L15 16L9 27Z';
      shape = `<path d="${path}" fill="${hudShade}" fill-opacity=".7" stroke="${hudAccent}" stroke-width="5" stroke-opacity=".36"/>
        <path d="${path}" fill="none" stroke="${face}" stroke-width="1.5"/>`;
    }
    if (button)
      shape += `<circle cx="26" cy="25" r="3" fill="${hudAccent}" stroke="${hudShade}" stroke-width="1.5"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${shape}</svg>`;
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") 3 3, ' + (button ? 'pointer' : 'auto');
  }
  return { normal: draw(false), button: draw(true) };
}
