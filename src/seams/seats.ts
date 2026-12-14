// Seat colours and car numbers: plain data with no import, so the interface, the minimap and tests can read them
// without loading the cars. The cars stream owns the values (ruling 8); the lead keeps this file.

/**
 * Eight seat colours, chosen to stay apart at play distance, on every environment and in each other's company.
 * Seat 0 is the first person. The car's paint, its number board and the interface's dots and rows use them.
 */
export const SEAT_COLORS = [
  "#e8402f", // red
  "#2f7de8", // blue
  "#f2c230", // yellow
  "#2fb85a", // green
  "#f07a1f", // orange
  "#9a52e0", // purple
  "#28c9d8", // cyan
  "#ec5fa8", // pink
] as const;
/** Number painted on the car (1 to 8). */
export const seatNumber = (seat: number): number => (seat % SEAT_COLORS.length) + 1;
export const seatColor = (seat: number): string => SEAT_COLORS[seat % SEAT_COLORS.length];
