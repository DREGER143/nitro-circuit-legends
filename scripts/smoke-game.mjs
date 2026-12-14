// Smoke the installed game through the same opening grid and accelerator a player uses.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { launchBrowser, serveDirectory, templateDir } from './v2-browser-support.mjs';

const browser = await launchBrowser();
try {
  const server = await serveDirectory(join(templateDir, 'dist'));
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('requestfailed', request => errors.push(request.url()));
    page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
    await page.goto(server.url);
    await page.getByRole('button', { name: 'Play', exact: true }).tap();
    await page.locator('.ru-count:visible').waitFor();
    await page.waitForFunction(() => parseInt(document.querySelector('.ru-readout')?.textContent) > 0);
    assert.deepEqual(errors, []);
    console.log('One tap started the countdown and the car accelerated.');
  } finally { await server.close(); }
} finally { await browser.close(); }
