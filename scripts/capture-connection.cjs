// Used only in our kit preflight and project capture subprocesses. The CLI still owns
// its capture context, recording, permissions and validation. The round owns the browser.
const { realpathSync } = require('node:fs');
const { createRequire } = require('node:module');
const { basename } = require('node:path');
const preflight = basename(process.argv[1] || '') === 'capture-preflight.mjs';
const recording = process.argv[2] === 'project' && process.argv[3] === 'capture';
if (preflight || recording) {
  const endpoint = process.env.RACING_CAPTURE_ENDPOINT;
  const pid = Number(process.env.RACING_CAPTURE_PID);
  delete process.env.RACING_CAPTURE_ENDPOINT;
  delete process.env.RACING_CAPTURE_PID;
  if (!endpoint || !pid) throw Error('Capture browser connection missing');
  const { chromium } = createRequire(realpathSync(preflight ? process.argv[2] : process.argv[1]))('playwright-core');
  chromium.launch = () => chromium.connect(endpoint);
  chromium.launchServer = async () => ({
    wsEndpoint: () => endpoint, process: () => ({ pid }), close: async () => {},
  });
}
