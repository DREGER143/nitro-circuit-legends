// Plain generic or fictional lettering for a vehicle word panel.
export function readPanelText(value: unknown) {
  if (typeof value !== "string") return;
  const words = value.trim().toUpperCase().replace(/ +/g, " ");
  return /^[A-Z ]{0,10}$/.test(words) ? words : undefined;
}

export function panelText(value: string) {
  const words = readPanelText(value);
  if (words === undefined) throw new RangeError("Vehicle words must fit ten letters and spaces");
  return words;
}
