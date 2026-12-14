// From the template: node --import tsx server/run.ts
// RACE_PORT_RANGE defaults to 26100-26199. PORT and PARTY_RELAY_PORT override its +1 and +10 ports.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { localPort, portRange } from "../src/net/local-ports";
import { localIds } from "../src/net/protocol";
import { localRelay } from "./local";

const range = portRange(process.env.RACE_PORT_RANGE);
const port = localPort(process.env.PORT ?? range[0] + 1, range);
const relayPort = localPort(process.env.PARTY_RELAY_PORT ?? range[0] + 10, range);
if (port === relayPort) throw Error("Choose distinct web and relay ports");
const root = fileURLToPath(new URL("../dist", import.meta.url));
const { outputFiles } = await build({
  stdin: {
    contents: `export {Client} from "@colyseus/sdk"; export const range=${JSON.stringify(range)},relayPort=${relayPort};`,
    resolveDir: resolve(root, ".."),
  },
  bundle: true, format: "esm", write: false,
});
const types: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2",
};
const web = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
    if (!file.startsWith(root + sep)) throw Error("Outside build");
    const bytes = path === "/local-client.js" ? outputFiles[0].contents : await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(bytes);
  } catch {
    res.writeHead(404).end("File missing from dist/");
  }
});
const relay = localRelay();
await relay.listen(relayPort, "127.0.0.1");
try {
  await new Promise<void>((done, fail) => web.once("error", fail).listen(port, "127.0.0.1", done));
} catch (error) {
  await relay.gracefullyShutdown(false);
  throw error;
}
const launch = "local:" + Math.floor(Date.now() / 1000);
for (const id of localIds)
  console.log(`http://127.0.0.1:${port}/?localSeat=${id}&relayPort=${relayPort}&launch=${launch}`);

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  web.close();
  web.closeAllConnections();
  await relay.gracefullyShutdown(false);
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
