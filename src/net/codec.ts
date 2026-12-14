// The city codec's independently decodable DEFLATE envelope. Only pages import
// this codec; the hosted relay buffers and forwards the original opaque strings.
import { deflateSync, inflateSync } from "fflate";
import { CAR_FIELDS, MOMENT_FIELDS, NET_BUDGET, type RaceFrame } from "./protocol";

const utf8 = new TextEncoder();
const reader = new TextDecoder();
const maxExpanded = 65535;
export const byteLength = (text: string) => utf8.encode(text).length;

export function encode(frame: RaceFrame): string {
  const body = JSON.stringify(frame);
  const raw = utf8.encode(body);
  if (raw.length > maxExpanded) throw Error("Expanded race frame exceeds budget");
  if (raw.length >= 220) {
    const packed = deflateSync(raw, { level: 3 });
    if (packed.length * 4 / 3 < raw.length && packed.length <= NET_BUDGET.frameBytes) {
      const wire = "~" + raw.length.toString(36) + "." + btoa(String.fromCharCode(...packed));
      if (wire.length < raw.length && wire.length <= NET_BUDGET.frameBytes) return wire;
    }
  }
  if (raw.length > NET_BUDGET.frameBytes) throw Error("Race frame exceeds budget");
  return body;
}

const vector = (value: unknown): value is number[] => Array.isArray(value) && value.every(Number.isFinite);
const moment = (value: unknown) => vector(value) && value.length >= MOMENT_FIELDS[0] && value.length <= MOMENT_FIELDS[1];
const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
export function decode(wire: string): RaceFrame {
  if (byteLength(wire) > NET_BUDGET.frameBytes) throw Error("Race frame exceeds budget");
  if (wire.startsWith("~")) {
    const header = /^~([0-9a-z]{1,4})\./.exec(wire);
    const size = header && parseInt(header[1], 36);
    if (!size || size > maxExpanded) throw Error("Invalid expanded size");
    const packed = Uint8Array.from(atob(wire.slice(header[0].length)), c => c.charCodeAt(0));
    const raw = inflateSync(packed, { out: new Uint8Array(size + 1) });
    if (raw.length !== size) throw Error("Invalid expanded size");
    wire = reader.decode(raw);
  }
  const frame = JSON.parse(wire);
  if (!frame || !Number.isFinite(frame.t) || !Number.isSafeInteger(frame.round) ||
      !Number.isSafeInteger(frame.epoch) || !(frame.car === null || (vector(frame.car) && frame.car.length === CAR_FIELDS)) ||
      (frame.stream !== undefined && (typeof frame.stream !== "string" || !/^[0-9a-f-]{36}$/i.test(frame.stream))) ||
      !Array.isArray(frame.moments) || frame.moments.length > 24 || !frame.moments.every(moment) ||
      // The authority's shared state is checked against the race by the link (race-link's readShared).
      (frame.shared !== undefined && !plain(frame.shared)) ||
      (frame.acks !== undefined && (!plain(frame.acks) || Object.keys(frame.acks).length > 32 ||
        !Object.values(frame.acks).every(n => Number.isSafeInteger(n) && Number(n) >= 0)))) throw Error("Invalid race frame");
  return frame;
}
