// Factory projections and column heights are measured offline. Custom words still use the painter.
import { codeLengths, factoryData } from "./factory-data";
export const factory: Record<string, {look: string; prints: Record<string, string>; columns: string; levels: number[]}> = factoryData;

// Expand a prefix into its symbol and code length in one lookup.
function prefixTable() {
  const lengths = Array.from(atob(codeLengths), c => c.charCodeAt(0));
  const width = Math.max(...lengths);
  const lookup = new Uint16Array(1 << width);
  let start = 0;
  for (let length = 1; length <= width; length++) {
    const span = 1 << (width - length);
    for (let symbol = 0; symbol < lengths.length; symbol++) {
      if (lengths[symbol] !== length) continue;
      lookup.fill((length << 8) | symbol, start, start + span);
      start += span;
    }
  }
  return { lookup, width };
}
let table: ReturnType<typeof prefixTable> | undefined;
function compressedBytes(encoded: string) {
  const source = atob(encoded);
  const bytes = new Uint8Array(source.charCodeAt(0) + 256 * source.charCodeAt(1));
  const { lookup, width } = table ??= prefixTable();
  let bits = 0, count = 0, read = 2;
  for (let i = 0; i < bytes.length; i++) {
    while (count < width) {
      bits = (bits << 8) | source.charCodeAt(read++);
      count += 8;
    }
    const entry = lookup[(bits >>> (count - width)) & (lookup.length - 1)];
    bytes[i] = entry & 255;
    count -= entry >>> 8;
  }
  return bytes;
}

// Blocks contain literal bytes or a backwards copy. The first four bytes give the decoded length.
export function unpack(encoded: string) {
  const source = compressedBytes(encoded);
  const byte = (i: number) => source[i];
  const bytes = new Uint8Array(byte(0) + byte(1)*256 + byte(2)*65536 + byte(3)*16777216);
  for (let read = 4, write = 0; read < source.length;) {
    const tag = byte(read++);
    if (tag < 128) {
      for (let i = 0; i <= tag; i++) bytes[write++] = byte(read++);
    } else {
      const distance = byte(read++) + byte(read++)*256;
      let length = tag-128+4;
      if (tag === 255) {
        let extra;
        do { extra = byte(read++); length += extra; } while (extra === 255);
      }
      for (let i = 0; i < length; i++, write++) bytes[write] = bytes[write-distance];
    }
  }
  return bytes;
}

export function unpackGrid(encoded: string, width: number) {
  const delta = encoded[0] === "d";
  const packed = unpack(encoded.slice(1));
  const offset = 1 + 2 * packed[0];
  const data = new Uint16Array(packed.length-offset);
  const palette = new DataView(packed.buffer, 1, offset-1);

  for (let i = offset; i < packed.length; i++) {
    if (delta && i >= offset+width) packed[i] ^= packed[i-width];
    data[i-offset] = palette.getUint16(packed[i]*2);
  }
  return data;
}
