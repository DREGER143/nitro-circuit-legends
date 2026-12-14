// Listing plates for the race director. The track is generated data.
import { getPageAudio } from './kit/audio-lifecycle.mjs';
import { createCaptureAudioHooks } from '../capture-audio.mjs';

type Facts = {
  title: string;
  link: string | null;
  carClass: string;
  environment: string;
  style: string;
  colors: Record<string, string>;
  track: { fingerprint: string; centre: { x: number[]; z: number[] } };
};

export function listingCards(facts: Facts) {
  document.getElementById('race-film-cards')?.remove();
  const card = document.createElement('aside');
  card.id = 'race-film-cards';
  const style = facts.style;
  Object.assign(card.style, {
    position: 'fixed',
    zIndex: '999',
    left: '5%',
    bottom: '9%',
    maxWidth: '88%',
    pointerEvents: 'none',
    padding: '1.3vh 2.2vh',
    fontFamily: 'inherit',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    color: facts.colors.hudInk,
    backgroundColor: facts.colors.hudPlate,
    borderLeft: '0.65vh solid ' + facts.colors.hudAccent,
    borderRadius: style === 'arcade' ? '1.8vh' : '0',
    fontStyle: style === 'motorsport' ? 'italic' : 'normal',
  });
  const title = document.createElement('strong'),
    caption = document.createElement('div');
  title.style.fontSize = 'clamp(18px,5vmin,64px)';
  title.textContent = facts.title;
  caption.style.fontSize = 'clamp(12px,2.8vmin,36px)';
  const map = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const { x, z } = facts.track.centre;
  const minX = Math.min(...x),
    minZ = Math.min(...z);
  map.setAttribute('viewBox', [minX - 8, minZ - 8, Math.max(...x) - minX + 16, Math.max(...z) - minZ + 16].join(' '));
  map.style.cssText = 'width:9vmin;height:7vmin;vertical-align:middle;margin-right:1.4vmin';
  const line = document.createElementNS(map.namespaceURI, 'polygon');
  line.setAttribute('points', x.map((v, i) => v + ',' + z[i]).join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', facts.colors.hudAccent);
  line.setAttribute('stroke-width', '2.2');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  map.append(line);
  card.append(map, title, caption);
  document.body.append(card);
  let showing: string | undefined;
  return (mode: 'opening' | 'native' | 'closing' | 'hidden') => {
    if (mode === showing) return;
    showing = mode;
    card.hidden = mode === 'hidden' || mode === 'native';
    map.style.display = mode === 'opening' ? 'inline-block' : 'none';
    caption.textContent = mode === 'closing' ? facts.link ?? '' : facts.carClass + '  ·  ' + facts.environment;
    card.dataset.card = mode === 'native' ? 'opening' : mode;
  };
}

// The recorder taps the same pre-mute mix as the game's engines, impacts and crowd.
export function listingSound() {
  return { hooks: createCaptureAudioHooks(() => getPageAudio().getCaptureMix()) };
}
