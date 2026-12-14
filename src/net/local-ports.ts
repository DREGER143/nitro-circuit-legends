// Local development only. The relay publishes these limits with its loopback SDK bundle.
export const defaultRange = [26100, 26199] as const;
export type PortRange = readonly [number, number];

export function portRange(value?: string): PortRange {
  if (value === undefined) return defaultRange;
  const match = /^(\d+)-(\d+)$/.exec(value);
  const low = Number(match?.[1]), high = Number(match?.[2]);
  if (!match || low < 1 || high > 65535 || high < low) throw Error("RACE_PORT_RANGE must be LOW-HIGH within 1-65535");
  return [low, high];
}

export function localPort(value: string | number, range: PortRange) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < range[0] || port > range[1]) throw Error(`Invalid race port ${value} (allowed ${range.join("-")})`);
  return port;
}
