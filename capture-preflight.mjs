// Listing capture launches the full Chromium bundled with the CLI's playwright-core.
import { constants } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access, cp, mkdtemp, readdir, readlink, realpath, rename, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

function unavailable(reason) {
  return Object.assign(new Error(reason), { trailerState: 'skipped' });
}

async function executable(path) {
  try { await access(path, constants.X_OK); return (await stat(path)).isFile(); }
  catch { return false; }
}

function playwrightAt(cli) {
  try { return createRequire(cli).resolve('playwright-core'); }
  catch { return null; }
}

async function checkChromium(cli) {
  const module = playwrightAt(cli);
  if (!module) throw unavailable('chromium_missing: the capture CLI cannot resolve playwright-core');
  const { chromium } = createRequire(cli)(module);
  const browser = chromium.executablePath();
  if (!await executable(browser)) throw unavailable('chromium_missing: the capture CLI’s Chromium executable is missing or not executable');
  // --version can succeed even when browser startup fails (for example due
  // to a loader or sandbox error). Playwright uses a fresh temporary profile.
  const worker = process.env.PLAYDROP_WORKER_CONTEXT === '1' || !!process.env.PLAYDROP_TASK_DIR;
  let instance;
  try {
    instance = await chromium.launch({ channel: 'chromium', headless: true, timeout: worker ? 5000 : 450,
      args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] });
    if (worker) {
      // Secure, intercepted origin. No network request or platform session is needed.
      const page = await instance.newPage();
      await page.route('https://capture-preflight.invalid/', route => route.fulfill({ contentType: 'text/html', body: '<title>Capture preflight</title>' }));
      await page.goto('https://capture-preflight.invalid/', { timeout:5000 });
      const usable = await page.evaluate(() => Promise.race([
        (async () => {
          const adapter = await navigator.gpu?.requestAdapter({ powerPreference:'high-performance' });
          if (!adapter || adapter.info?.isFallbackAdapter || /swiftshader|llvmpipe|software/i.test(
            [adapter.info?.vendor,adapter.info?.architecture,adapter.info?.description].join(' '))) return false;
          const device = await adapter.requestDevice();
          device.destroy();
          return true;
        })().catch(() => false),
        new Promise(resolve => setTimeout(() => resolve(false), 5000)),
      ]));
      if (!usable) throw unavailable('webgpu_unavailable: Chromium could not open a hardware WebGPU device');
    }
  } catch (error) {
    if (error.trailerState) throw error;
    // A slow local launch is inconclusive. The actual recorder has a longer timeout.
    if (worker || error.name !== 'TimeoutError' && !/Timeout \d+ms exceeded/.test(error.message))
      throw unavailable('chromium_missing: the capture CLI’s Chromium executable cannot launch');
  } finally { await instance?.close(); }
}

function preload(env) {
  const option = '--import=' + import.meta.url;
  const options = env.NODE_OPTIONS ?? '';
  return { ...env, PLAYDROP_TRAILER_BROWSER_CHECK: '1', PLAYDROP_TRAILER_DEPENDENCIES: '', PLAYDROP_TRAILER_SNAPSHOT: '',
    NODE_OPTIONS: options.split(/\s+/).includes(option) ? options : [options, option].filter(Boolean).join(' ') };
}

export function withSnapshotDependencies(env, source, staging) {
  return { ...preload(env), PLAYDROP_TRAILER_DEPENDENCIES: source, PLAYDROP_TRAILER_SNAPSHOT: staging };
}

const runFile = promisify(execFile);
async function copyDependencies(source, root, signal) {
  const destination = join(root,'node_modules');
  if (await stat(destination).then(s => s.isDirectory(), () => false)) return;
  const temporary = await mkdtemp(join(root,'.trailer-dependencies-'));
  const staged = join(temporary, 'node_modules');
  try {
    const original = await realpath(source);
    const copyOptions = { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE,
      filter: () => { signal?.throwIfAborted(); return true; } };
    if (process.platform === 'darwin') {
      // APFS can clone the entire tree into an independent directory in one
      // syscall. Use macOS's system JavaScript bridge without a native addon.
      const clone = `ObjC.bindFunction('clonefile', ['int', ['char *', 'char *', 'uint32_t']]);
        function run(paths) {
          if ($.clonefile(paths[0], paths[1], 0) !== 0) throw Error('APFS clone unavailable');
        }`;
      try { await runFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', clone, original, staged], { signal }); }
      catch {
        signal?.throwIfAborted();
        // Volumes other than APFS may not support copy-on-write.
        await rm(staged,{recursive:true,force:true});
        await cp(original, staged, copyOptions);
      }
    } else await cp(original, staged, copyOptions);
    // Package managers can link local workspaces outside node_modules. Never
    // give a snapshot installation a writable path back into the creator's tree.
    for (const entry of await readdir(staged, { recursive: true, withFileTypes: true })) {
      signal?.throwIfAborted();
      if (!entry.isSymbolicLink()) continue;
      const path = join(entry.parentPath, entry.name), link = await readlink(path);
      const rel = relative(staged, resolve(entry.parentPath, link));
      if (isAbsolute(link) || rel === '..' || rel.startsWith('..' + sep)) await rm(path);
    }
    await rename(staged, destination);
  } catch {
    // The CLI installs and verifies its active SDK on a cold snapshot.
    signal?.throwIfAborted();
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

// A staged take can warm the independent dependency copy while scouting.
// The CLI preload also calls this for callers that do no advance preparation.
export async function warmSnapshotDependencies(env, root, signal) {
  const source = env.PLAYDROP_TRAILER_DEPENDENCIES, staging = env.PLAYDROP_TRAILER_SNAPSHOT;
  if (source && staging && await realpath(root) === await realpath(staging)) await copyDependencies(source,root,signal);
}

// A shell launcher can select a different PlayDrop installation on every invocation.
// In that case check the actual Node entry before the CLI loads or contacts the platform.
if (process.env.PLAYDROP_TRAILER_BROWSER_CHECK === '1' && process.argv[2] === 'project' && process.argv[3] === 'capture') {
  const dependencies = process.env.PLAYDROP_TRAILER_DEPENDENCIES;
  const staging = process.env.PLAYDROP_TRAILER_SNAPSHOT;
  delete process.env.PLAYDROP_TRAILER_BROWSER_CHECK;
  delete process.env.PLAYDROP_TRAILER_DEPENDENCIES;
  delete process.env.PLAYDROP_TRAILER_SNAPSHOT;
  try {
    await checkChromium(await realpath(process.argv[1]));
    if (dependencies && staging && await realpath(process.cwd()) === await realpath(staging)) await copyDependencies(dependencies,process.cwd());
  }
  catch (error) { process.stderr.write(error.message + '\n'); process.exit(1); }
}

export async function captureEnvironment(projectDir, stagingRoot, app, { env, platform, execute }) {
  if (platform !== 'darwin') throw unavailable('unsupported_platform');
  if (app.previewable !== true) throw unavailable('listing_preview_support_missing');
  const task = env.PLAYDROP_TASK_DIR?.trim();
  if (!task && env.PLAYDROP_WORKER_CONTEXT === '1')
    throw unavailable('worker_task_context_missing: PLAYDROP_TASK_DIR is required in worker context');
  if (task) {
    const taskFile = join(resolve(task), 'task.json');
    try {
      await access(taskFile, constants.R_OK);
      if (!(await stat(taskFile)).isFile()) throw new Error();
    } catch { throw unavailable('agent_task_context_missing: ' + taskFile); }
    const workspace = await realpath(task);
    for (const dir of [projectDir, stagingRoot]) {
      const inside = relative(workspace, await realpath(dir));
      if (inside === '..' || inside.startsWith('..' + sep) || isAbsolute(inside))
        throw unavailable('agent_task_context_outside_workspace: ' + dir);
    }
  }
  const paths = (env.PATH ?? '').split(':');
  let cli;
  for (const command of ['playdrop', 'ffmpeg', 'ffprobe']) {
    let found;
    for (const dir of paths) {
      const candidate = resolve(dir, command);
      if (await executable(candidate)) { found = candidate; break; }
    }
    if (!found) throw unavailable(command + '_missing: ' + command + ' is required on PATH');
    if (command === 'playdrop') cli = await realpath(found);
  }
  let version;
  try { version = (await execute('/usr/bin/sw_vers', ['-productVersion'], { env, quiet: true })).stdout.trim(); }
  catch { throw unavailable('macos_version_probe_failed'); }
  const [major, minor = 0] = version.split('.').map(Number);
  if (!Number.isInteger(major) || !Number.isInteger(minor) || major < 26 || major === 26 && minor < 4)
    throw unavailable('unsupported_macos_version:' + version);

  if (playwrightAt(cli)) {
    // Use the launch environment (including PLAYWRIGHT_BROWSERS_PATH) in a fresh
    // Node process, since Playwright fixes its registry when first imported.
    try { await execute(process.execPath, [fileURLToPath(import.meta.url), cli], { env, quiet: true }); }
    catch (error) { throw unavailable(error.message.match(/(?:chromium_missing|webgpu_unavailable):[^\n]+/)?.[0] ?? 'chromium_missing: could not locate the capture CLI’s browser'); }
    return env;
  }
  return preload(env);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url && process.argv[2]) {
  try { await checkChromium(process.argv[2]); }
  catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
}
