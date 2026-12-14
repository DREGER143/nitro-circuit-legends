export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: Element) {
  const node = document.createElement(tag);
  node.className = cls;
  parent?.append(node);
  return node;
}
// A stable Text node retains sibling artwork and lets changing digits update character data in place.
const texts = new WeakMap<Element, { node: Text; value: string | number }>();
export function label(node: Element, value: string | number) {
  const state = texts.get(node);
  if (state?.value === value) return;
  if (state) {
    state.node.data = String(value);
    state.value = value;
  } else {
    const text = document.createTextNode(String(value));
    node.append(text);
    texts.set(node, { node: text, value });
  }
}
const shown = new WeakMap<HTMLElement, boolean>();
export function visible(node: HTMLElement, show: boolean) {
  if (shown.get(node) === show) return;
  shown.set(node, show);
  if (node.hidden === show) node.hidden = !show;
}
// CSSOM serializes transforms and colours into different strings. Remember the authored value.
const lastStyles = new WeakMap<HTMLElement, Map<string, string>>();
export function css(node: HTMLElement, key: string, value: string) {
  let styles = lastStyles.get(node);
  if (!styles) {
    styles = new Map();
    lastStyles.set(node, styles);
  }
  if (styles.get(key) === value) return;
  node.style.setProperty(key, value);
  styles.set(key, value);
}
const lastData = new WeakMap<HTMLElement, Map<string, string>>();
export function data(node: HTMLElement, key: string, value: string) {
  let attrs = lastData.get(node);
  if (!attrs) lastData.set(node, attrs = new Map());
  if (attrs.get(key) === value) return;
  attrs.set(key, value);
  node.dataset[key] = value;
}
export function cycleFocus(index: number, step: number, count: number) {
  return count ? (((index + step) % count) + count) % count : -1;
}

// Keep the drawn emblem visible until a creator image has decoded. Failed assets never paint alt text.
let nextImageLabel = 0;
export function gameImage(parent: HTMLElement, cls: string, name: HTMLElement | null, show: (loaded: boolean) => void) {
  const image = el('img', cls, parent);
  image.alt = '';
  if (name?.textContent) {
    // Keep the creator's title in its original text node, including while the logo covers the lettering.
    name.id ||= 'ru-image-label-' + ++nextImageLabel;
    image.setAttribute('aria-labelledby', name.id);
  }
  image.draggable = false;
  image.hidden = true;
  let previous: string | null = null;
  const display = (loaded: boolean) => { image.hidden = !loaded; show(loaded); };
  image.onload = () => display(image.naturalWidth > 0);
  image.onerror = () => display(false);
  return (url?: string | null) => {
    if ((url ?? null) === previous) return;
    previous = url ?? null;
    display(false);
    if (url) image.src = url;
    else image.removeAttribute('src');
  };
}
