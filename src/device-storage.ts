// Device preferences and best laps still work in memory when the browser blocks storage.
export function readDevice(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function writeDevice(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Keep this visit's value. */ }
}
