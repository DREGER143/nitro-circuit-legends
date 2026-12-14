export function driverName(name?: string | null) {
  return name?.trim().slice(0, 128) ?? "";
}

export function seatName(seat: number, name?: string | null) {
  return driverName(name) || "Player " + (seat + 1);
}
