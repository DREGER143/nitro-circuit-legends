import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const playwright = await import(
  playwrightModule
    ? pathToFileURL(
        require.resolve(
          playwrightModule.startsWith(".")
            ? resolve(playwrightModule)
            : playwrightModule,
        ),
      ).href
    : "playwright"
);
const chromium = playwright.chromium ?? playwright.default?.chromium;
if (!chromium) throw new Error("PLAYWRIGHT_MODULE must export chromium");
export const templateDir = fileURLToPath(new URL("../", import.meta.url));
/** Own a fresh browser; callers close it. No shared desktop browser is modified. */
export async function launchBrowser() {
  const executablePath =
    process.env.CHROME_EXECUTABLE ||
    process.env.TRACK_BROWSER ||
    process.env.STREET_BROWSER ||
    [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
    ].find(existsSync);
  return chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: (process.env.TRACK_HEADED ?? process.env.STREET_HEADED) !== "1",
    args: [
      "--enable-unsafe-webgpu",
      "--enable-blink-features=ForceEagerMeasureMemory",
      "--disable-gpu-shader-disk-cache",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
    ],
  });
}
/** Serve the actual generated asset tree on a task-owned ephemeral loopback port. */
export async function serveDirectory(directory, port = 0, { isolated = false } = {}) {
  const root = resolve(directory);
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".css": "text/css",
  };
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      const path = resolve(
        root,
        "." + (pathname === "/" ? "/index.html" : pathname),
      );
      if (path !== root && !path.startsWith(root + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const body = await readFile(path);
      res.writeHead(200, {
        "Content-Type": types[extname(path)] || "application/octet-stream",
        "Cache-Control": "no-store",
        ...(isolated && { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" }),
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(port, "127.0.0.1", done);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    server,
    close: () =>
      new Promise((done, fail) => server.close((e) => (e ? fail(e) : done()))),
  };
}
