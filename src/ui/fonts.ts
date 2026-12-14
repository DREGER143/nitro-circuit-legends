import type { UiStyle } from '../seams/ui';
import face0 from './fonts/LilitaOne-Regular.woff2';
import face1 from './fonts/Nunito-ExtraBold.woff2';
import face2 from './fonts/BarlowCondensed-BlackItalic.woff2';
import face3 from './fonts/BarlowSemiCondensed-Bold.woff2';
import face4 from './fonts/BarlowSemiCondensed-SemiBold.woff2';
import face5 from './fonts/Oxanium-Bold.woff2';
import face6 from './fonts/Oxanium-SemiBold.woff2';
import face7 from './fonts/ChakraPetch-SemiBold.woff2';
import face8 from './fonts/ChakraPetch-Bold.woff2';

const faces = [
  ['Lilita One', 400, 'normal', face0],
  ['Nunito', 800, 'normal', face1],
  ['Barlow Condensed', 900, 'italic', face2],
  ['Barlow Semi Condensed', 700, 'normal', face3],
  ['Barlow Semi Condensed', 600, 'normal', face4],
  ['Oxanium', 700, 'normal', face5],
  ['Oxanium', 600, 'normal', face6],
  ['Chakra Petch', 600, 'normal', face7],
  ['Chakra Petch', 700, 'normal', face8],
] as const;
export const fontCss = faces
  .map(
    ([family, weight, style, url]) =>
      `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};font-display:block;src:url("${url}") format("woff2")}`,
  )
  .join('\n');

export function fontsReady(style: UiStyle) {
  const used = { arcade: faces.slice(0, 2), motorsport: faces.slice(2, 5), hover: faces.slice(5) };
  return Promise.all(
    used[style].map(([family, weight, slant]) => document.fonts.load(`${slant} ${weight} 24px "${family}"`)),
  );
}
