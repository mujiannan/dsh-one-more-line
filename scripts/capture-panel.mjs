#!/usr/bin/env node
/**
 * Regenerate the README screenshots from the real panel.
 *
 * The pictures in docs/images are not mock-ups: this script boots a throwaway
 * DeepSeek Harness instance, links this repository into it as a plugin, points
 * it at a public example repository, drives headless Chrome over the DevTools
 * protocol, and photographs the panel the host actually renders.
 *
 *   node scripts/capture-panel.mjs [--repo <url>] [--depth <n>] [--width <px>]
 *                                  [--out <dir>] [--chrome <path>] [--dsh <path>] [--keep]
 *
 * Needs `dsh` (with pnpm), `git`, Node >= 22 (global WebSocket) and a Chrome
 * or Chromium binary (`--chrome`, or CHROME_PATH, or `google-chrome` on PATH).
 * Everything else lives in one temporary directory that is removed at the end:
 * the script never touches the caller's own DSH home, profiles or sessions.
 *
 * Output (device pixel ratio 2):
 *   panel.png         header, KPI tiles and the trend chart with a tooltip open
 *   panel-tables.png  directories, hot files, share trend, concentration, footer
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = 'shot';
const TITLE = 'One More Line';
/** The frame opens the right panel at this share of its width on first use. */
const RIGHTBAR_RATIO = 0.45;
const SCALE = 2;

function parseArgs(argv) {
  const options = {
    repo: 'https://github.com/vitejs/vite.git',
    depth: 200,
    width: 600,
    out: join(repoRoot, 'docs', 'images'),
    chrome: process.env.CHROME_PATH || 'google-chrome',
    dsh: process.env.DSH_BIN || 'dsh',
    keep: false,
    dark: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--keep') { options.keep = true; continue; }
    if (flag === '--dark') { options.dark = true; continue; }
    if (flag === '--help' || flag === '-h') { options.help = true; continue; }
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`missing value for ${flag}`);
    i += 1;
    if (flag === '--repo') options.repo = value;
    else if (flag === '--depth') options.depth = Number(value);
    else if (flag === '--width') options.width = Number(value);
    else if (flag === '--out') options.out = resolve(value);
    else if (flag === '--chrome') options.chrome = value;
    else if (flag === '--dsh') options.dsh = value;
    else throw new Error(`unknown option ${flag}`);
  }
  if (!Number.isInteger(options.depth) || options.depth < 2) throw new Error('--depth must be an integer >= 2');
  if (!Number.isFinite(options.width) || options.width < 320) throw new Error('--width must be a number >= 320');
  return options;
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const log = (message) => process.stdout.write(`${message}\n`);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.error) throw new Error(`${command} failed to start: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited ${result.status}\n${(result.stderr || result.stdout || '').trim()}`);
  }
  return result;
}

/** Boot the profile's web app and resolve once it prints its URL. */
function startServer(options, env) {
  const child = spawn(options.dsh, ['--profile', PROFILE, '--no-open', '--port', '0', '--host', '127.0.0.1'], {
    env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output = { text: '' };
  child.stdout.on('data', (chunk) => { output.text += chunk; });
  child.stderr.on('data', (chunk) => { output.text += chunk; });
  const url = new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`dsh did not print its URL within 90s:\n${output.text.replace(/token=[^\s]+/g, 'token=***')}`)), 90_000);
    child.stdout.on('data', () => {
      const match = /http:\/\/127\.0\.0\.1:\d+\/\?token=\S+/.exec(output.text);
      if (match) { clearTimeout(timer); done(match[0]); }
    });
    child.once('exit', (code) => { clearTimeout(timer); fail(new Error(`dsh exited with ${code}:\n${output.text.replace(/token=[^\s]+/g, 'token=***')}`)); });
  });
  return { child, url, output };
}

/** One Typert Remote call against the instance's HTTP gateway. */
async function rpc(base, cookie, method, request) {
  const response = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: 'capture', method, payload: { args: { request } } }),
  });
  const body = await response.json();
  if (!body.result || body.result.ok !== true) {
    throw new Error(`${method} failed: ${JSON.stringify(body.result ? body.result.error : body)}`);
  }
  return body.result.value;
}

/** Headless Chrome with a minimal DevTools client: no npm dependency. */
async function launchChrome(binary, workDir) {
  const child = spawn(binary, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
    '--disable-dev-shm-usage', '--remote-debugging-port=0', `--user-data-dir=${join(workDir, 'chrome')}`,
    '--window-size=1440,1000', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((done, fail) => {
    let text = '';
    const timer = setTimeout(() => fail(new Error(`Chrome did not start within 30s:\n${text}`)), 30_000);
    child.stderr.on('data', (chunk) => {
      text += chunk;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(text);
      if (match) { clearTimeout(timer); done(match[1]); }
    });
    child.once('exit', (code) => { clearTimeout(timer); fail(new Error(`Chrome exited with ${code}:\n${text}`)); });
  });
  const socket = new WebSocket(wsUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('DevTools socket failed')); });

  let nextId = 1;
  const pending = new Map();
  const waiters = new Set();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { done, fail } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) fail(new Error(`${message.error.message} ${message.error.data || ''}`)); else done(message.result);
    } else if (message.method) {
      for (const waiter of [...waiters]) waiter(message);
    }
  };
  const raw = (method, params = {}, sessionId) => new Promise((done, fail) => {
    const id = nextId++;
    pending.set(id, { done, fail });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => raw(method, params, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  // Page errors and warnings, kept for the failure report: a panel that crashes
  // on render otherwise shows up only as a timeout.
  const problems = [];
  waiters.add((message) => {
    if (message.sessionId !== sessionId) return;
    if (message.method === 'Runtime.exceptionThrown') {
      problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
      problems.push(`[${message.params.type}] ${message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ')}`);
    }
  });

  const page = {
    problems,
    async viewport(width, height) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: SCALE, mobile: false });
    },
    async goto(url) {
      const loaded = new Promise((done) => {
        const waiter = (message) => {
          if (message.sessionId === sessionId && message.method === 'Page.loadEventFired') { waiters.delete(waiter); done(); }
        };
        waiters.add(waiter);
      });
      const result = await send('Page.navigate', { url });
      if (result.errorText) throw new Error(`navigation failed: ${result.errorText}`);
      let timer;
      try {
        await Promise.race([loaded, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('page load timed out')), 60_000);
        })]);
      } finally { clearTimeout(timer); }
    },
    async evaluate(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(`evaluate failed: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
      return result.value;
    },
    async waitFor(expression, timeout = 60_000) {
      const deadline = Date.now() + timeout;
      for (;;) {
        if (await page.evaluate(`Boolean(${expression})`)) return;
        if (Date.now() > deadline) throw new Error(`timed out waiting for ${expression}`);
        await sleep(250);
      }
    },
    async tap(x, y) {
      await send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    async moveMouse(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    },
    async screenshot(clip) {
      const { data } = await send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: Math.round(clip.x), y: Math.round(clip.y), width: Math.ceil(clip.width), height: Math.ceil(clip.height), scale: 1 },
      });
      return Buffer.from(data, 'base64');
    },
    async close() {
      try { await raw('Browser.close'); } catch { /* already gone */ }
      await Promise.race([new Promise((done) => child.once('exit', done)), sleep(3000)]);
      if (child.exitCode === null) child.kill('SIGKILL');
    },
  };
  return page;
}

/** Click a button by its accessible name, wherever it sits (it may be off-screen). */
const clickButton = (page, name) => page.evaluate(`(() => {
  const wanted = ${JSON.stringify(name)};
  const button = [...document.querySelectorAll('button,[role=button]')].find((el) => {
    const label = el.getAttribute('aria-label') || el.textContent.trim();
    return label === wanted || label.startsWith(wanted);
  });
  if (!button) return false;
  button.click();
  return true;
})()`);

/**
 * Close whatever first-run dialogs the host opens over the page (preview
 * notice, the sign-in prompt). Their mask would otherwise dim the panel and
 * swallow the hover the tooltip needs.
 */
async function dismissDialogs(page) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const outcome = await page.evaluate(`(() => {
      const dialog = document.querySelector('[role=dialog],[aria-modal=true],[class*="_dialog_"]');
      if (!dialog) return 'none';
      const button = [...dialog.querySelectorAll('button')].find((el) => /^(Close|Continue|OK|Got it)$/.test((el.getAttribute('aria-label') || el.textContent).trim()));
      if (!button) return 'stuck';
      button.click();
      return 'closed';
    })()`);
    if (outcome === 'none') return;
    if (outcome === 'stuck') throw new Error('an open dialog has no Close button');
    await sleep(1200);
  }
  throw new Error('dialogs kept reopening');
}

const rootMetrics = (page) => page.evaluate(`(() => {
  const root = document.querySelector('.oml-root');
  const box = root.getBoundingClientRect();
  const cards = [...root.querySelectorAll('.oml-card')].map((card) => card.getBoundingClientRect());
  return {
    x: box.x, y: box.y, width: box.width, height: box.height,
    scrollHeight: root.scrollHeight, clientHeight: root.clientHeight,
    firstCardBottom: cards[0].bottom, secondCardTop: cards[1].top,
    partial: [...root.querySelectorAll('.oml-notice')].some((notice) => /time budget|时间预算/.test(notice.textContent)),
    truncated: [...root.querySelectorAll('.oml-notice')].some((notice) => /Showing the last|最近/.test(notice.textContent)),
  };
})()`);

function pngSize(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    log('usage: node scripts/capture-panel.mjs [--repo <url>] [--depth <n>] [--width <px>] [--out <dir>] [--chrome <path>] [--dsh <path>] [--dark] [--keep]');
    return;
  }
  const workDir = mkdtempSync(join(tmpdir(), 'oml-shot-'));
  const env = { ...process.env, DSH_HOME: join(workDir, 'home') };
  // The panel titles itself after the directory, so the clone keeps the repo's name.
  const fixture = join(workDir, basename(options.repo).replace(/\.git$/, '') || 'repo');
  let server = null;
  let page = null;
  try {
    log(`work dir  ${workDir}`);
    log('profile   creating a throwaway web profile');
    run(options.dsh, ['--profile', PROFILE, '--from-default-profile', 'web', '--dump-config'], { env, cwd: workDir, stdio: ['ignore', 'ignore', 'pipe'] });
    log('plugin    linking this repository into it');
    run(options.dsh, ['plugin', '--profile', PROFILE, 'add', repoRoot], { env, cwd: workDir, stdio: ['ignore', 'ignore', 'pipe'] });

    log(`fixture   cloning ${options.repo} (depth ${options.depth})`);
    run('git', ['clone', '--quiet', '--depth', String(options.depth), options.repo, fixture], { stdio: ['ignore', 'ignore', 'pipe'] });

    log('server    booting');
    server = startServer(options, env);
    const url = await server.url;
    const base = url.split('/?')[0];
    const index = await fetch(url, { redirect: 'manual' });
    const cookie = index.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
    if (!cookie) throw new Error('the instance did not hand out a session cookie');
    const { workspace } = await rpc(base, cookie, 'workspace/create', { path: fixture });
    log(`server    ${base} (workspace ${workspace.title})`);

    log('browser   opening the panel');
    page = await launchChrome(options.chrome, workDir);
    await page.viewport(Math.round(options.width / RIGHTBAR_RATIO), 1000);
    await page.goto(url);
    await page.waitFor(`document.querySelector('button')`, 30_000);
    await sleep(2500);
    await dismissDialogs(page);
    if (!await clickButton(page, 'New tab')) throw new Error('the right sidebar has no "New tab" button');
    await sleep(1000);
    if (!await clickButton(page, TITLE)) throw new Error(`the tab guide has no "${TITLE}" entry`);
    await page.waitFor(`document.querySelector('.oml-root .oml-bar')`, 90_000);
    await dismissDialogs(page);
    // --dark photographs the panel in the host's dark theme (for checking it).
    if (options.dark) await page.evaluate(`document.body.setAttribute('data-ds-dark-theme', '')`);

    // Settle the data: a cold scan can stop at its time budget (refreshing
    // continues it), and a history longer than the default range shows a
    // truncation notice (widening the range removes it). The picture should
    // show the panel at rest, not mid-scan.
    const widened = [];
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const state = await rootMetrics(page);
      if (state.partial) {
        log('scan      partial history, refreshing');
        await page.evaluate(`document.querySelector('.oml-iconbtn').click()`);
      } else if (state.truncated && widened.length < 2) {
        const days = [90, 180][widened.length];
        widened.push(days);
        log(`range     widening to ${days} days`);
        const clicked = await page.evaluate(`(() => {
          const button = [...document.querySelectorAll('.oml-seg button')].find((el) => new RegExp('^' + ${days} + '(d|天)$').test(el.textContent.trim()));
          if (!button) return false;
          button.click();
          return true;
        })()`);
        if (!clicked) break;
      } else break;
      await sleep(5000);
      await page.waitFor(`document.querySelector('.oml-root .oml-bar')`, 90_000);
    }
    await sleep(1500);

    // The panel opens at a share of the frame width: size the frame to fit.
    let viewportWidth = Math.round(options.width / RIGHTBAR_RATIO);
    let metrics = await rootMetrics(page);
    for (let attempt = 0; attempt < 4 && Math.abs(metrics.width - options.width) > 2; attempt += 1) {
      viewportWidth = Math.round(viewportWidth * (options.width / metrics.width));
      await page.viewport(viewportWidth, 1000);
      await sleep(1500);
      metrics = await rootMetrics(page);
    }
    // Then make the frame tall enough to show the whole panel without scrolling.
    for (let attempt = 0; attempt < 4 && metrics.scrollHeight > metrics.clientHeight; attempt += 1) {
      await page.viewport(viewportWidth, Math.ceil(metrics.y + metrics.scrollHeight + 8));
      await sleep(2000);
      metrics = await rootMetrics(page);
    }
    await sleep(1200);
    metrics = await rootMetrics(page);
    log(`panel     ${Math.round(metrics.width)} x ${Math.round(metrics.height)} px`);

    if (metrics.partial || metrics.scrollHeight > metrics.clientHeight + 1) throw new Error('incomplete scan or clipped panel');
    const overflow = await page.evaluate(`[...document.querySelectorAll('.oml-kpi,.oml-num,.oml-table,.oml-count,.oml-card')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)`);
    if (overflow.length) throw new Error('horizontal overflow: ' + overflow.join(', '));

    // Hover one bar so the first picture carries the tooltip.
    const plot = await page.evaluate(`(() => { const r = document.querySelector('.oml-card .oml-hit').getBoundingClientRect(); return { x: r.left + r.width * 0.4, y: r.top + r.height * 0.5 }; })()`);
    await page.moveMouse(plot.x - 14, plot.y);
    await page.moveMouse(plot.x, plot.y);
    await page.waitFor(`document.querySelector('.oml-tip')`, 10_000);
    await sleep(500);
    metrics = await rootMetrics(page);

    mkdirSync(options.out, { recursive: true });
    // --dark photographs the panel in the host's dark theme (for checking it).
    const suffix = options.dark ? '-dark' : '';
    const shots = [
      [`panel${suffix}.png`, { x: metrics.x, y: metrics.y, width: metrics.width, height: metrics.firstCardBottom - metrics.y }],
      [`panel-tables${suffix}.png`, { x: metrics.x, y: metrics.secondCardTop, width: metrics.width, height: metrics.y + metrics.height - metrics.secondCardTop }],
    ];
    for (const [name, clip] of shots) {
      const png = await page.screenshot(clip);
      const size = pngSize(png);
      writeFileSync(join(options.out, name), png);
      log(`wrote     ${join(options.out, name)} (${size.width} x ${size.height}, ${Math.round(png.length / 1024)} kB)`);
    }
    // Verify actual taps after capture so touch emulation does not affect hover.
    await page.moveMouse(1, 1);
    for (const target of ['.oml-hit', '.oml-mix', '.oml-drift .oml-hit']) {
      const point = await page.evaluate(`(() => {
        const rect = document.querySelector('${target}')?.getBoundingClientRect();
        return rect && [rect.left + rect.width / 2, rect.top + rect.height / 2];
      })()`);
      if (!point) continue;
      await page.waitFor("!document.querySelector('.oml-tip')", 3000);
      await page.tap(...point);
      await page.waitFor("document.querySelector('.oml-tip')", 3000);
      await page.tap(...point);
      await page.waitFor("!document.querySelector('.oml-tip')", 3000);
    }
  } catch (error) {
    if (page && page.problems.length) {
      process.stderr.write(`browser console (last ${Math.min(8, page.problems.length)}):\n${page.problems.slice(-8).map((line) => `  ${line}`).join('\n')}\n`);
    }
    throw error;
  } finally {
    if (page) await page.close();
    if (server) {
      const exited = new Promise((done) => server.child.once('exit', done));
      server.child.kill('SIGTERM');
      await Promise.race([exited, sleep(3000)]);
      if (server.child.exitCode === null) server.child.kill('SIGKILL');
    }
    if (options.keep) log(`kept      ${workDir}`);
    else rmSync(workDir, { recursive: true, force: true });
  }
}

await main().catch((error) => {
  process.stderr.write(`capture-panel: ${error.message}\n`);
  process.exitCode = 1;
});
