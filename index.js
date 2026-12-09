/**
 * dsh-one-more-line — Host half.
 *
 * Serves one read-only report per workspace over an exact Fetch route on the
 * Connection channel. Connection authenticates the owner browser and rejects
 * other Peers before this handler runs, so the handler only has to keep its own
 * inputs honest: an absolute path that really is a repository directory.
 *
 * What it measures: raw line counts per commit, split by extension into
 * language / docs / configuration / unknown. The split comes from GitHub
 * Linguist's data (via linguist-js, offline), never from our own path guesses:
 * path heuristics cannot know whether a directory is generated, and every
 * configuration knob we would add is one nobody maintains. Unrecognised
 * extensions are counted, not dropped — `other` keeps the total honest.
 *
 * Raw lines, not cloc's effective lines — a trend only has to be internally
 * consistent, and swapping the measure breaks comparability for no gain.
 * See docs/DETAIL.md.
 *
 * Cost control: every git blob is read at most once per repository; its line
 * count and its language are cached on disk, so a refresh only pays for blobs
 * it has not seen. A language depends on the content *and* the basename
 * (`.md` is prose, `Dockerfile` is a language), so the class cache is keyed by
 * blob sha plus basename and a rename is classified again.
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import linguist from 'linguist-js';

/** Exact route the Client half calls. Mounted under the Connection fetch channel. */
export const ROUTE_PATH = '/api/one-more-line/report';
/** Payload version shared with the Client; a mismatch is refused, not guessed. */
export const PAYLOAD_VERSION = 3;
/** Cache format version; bumping it invalidates every cached repository. */
const CACHE_VERSION = 6;
/** Upper bound on history rows returned, newest last. */
const MAX_DAYS = 180;
const MAX_COMMITS = 400;
/** Commits analysed per batch: bounds peak memory on `--mode commits` scans. */
const COMMIT_CHUNK = 40;
/**
 * Files classified per Linguist call. linguist-js computes synchronously, so a
 * smaller batch bounds how long the Host event loop is blocked at a time.
 */
const CLASSIFY_BATCH = 256;
/** Default first-scan budget: a slower cold scan returns partial results. */
const MAX_SCAN_MS = 5000;
/** Head files whose share defines concentration. */
const TOP_FILES = 10;
/** Decline intervals expanded into the counter-trend list. */
const COUNTER_INTERVALS = 3;
/** Total bytes kept under `$DSH_HOME/one-more-line` before the oldest caches go. */
const CACHE_MAX_BYTES = 20 * 1024 * 1024;

/** The four buckets the Client draws, in stack order. */
export const BUCKETS = [
  { key: 'lang', label: '语言', color: '#2f6f8f' },
  { key: 'docs', label: '文档', color: '#6f8f3f' },
  { key: 'config', label: '配置', color: '#8a6f4a' },
  { key: 'other', label: '未识别', color: '#9a9a9a' },
];

/** Linguist language type -> bucket. Markup counts as language, data as configuration. */
const BUCKET_OF_TYPE = {
  programming: 'lang',
  markup: 'lang',
  prose: 'docs',
  data: 'config',
};

/** Map a Linguist type to one of {@link BUCKETS}. Unknown types stay visible. */
export function bucketOf(type) {
  return BUCKET_OF_TYPE[type] || 'other';
}

/**
 * linguist-js options. Offline: the package ships languages.yml and
 * heuristics.yml, so no network call and no release-to-release drift mid-run.
 * keepVendored: vendored code is counted, because this plugin never hides lines.
 * calculateLines:false: we count raw lines from bytes, that is our only measure.
 */
const LINGUIST_OPTS = {
  offline: true,
  keepVendored: true,
  calculateLines: false,
  checkAttributes: false,
  checkIgnored: false,
};

/** Run git in a repository and resolve stdout. Rejects with stderr. */
function git(repo, args, input) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('git', ['-C', repo, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const out = [];
    const err = [];
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => err.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolvePromise(Buffer.concat(out).toString('utf8'));
      else reject(new Error(`git ${args[0]} failed (${code}): ${Buffer.concat(err).toString('utf8').trim()}`));
    });
    if (input !== undefined) child.stdin.end(input);
    else child.stdin.end();
  });
}

/** Same as {@link git} but resolves raw bytes, for binary-safe parsing. */
function gitBytes(repo, args, input) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('git', ['-C', repo, ...args], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const out = [];
    const err = [];
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => err.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolvePromise(Buffer.concat(out));
      else reject(new Error(`git ${args[0]} failed (${code}): ${Buffer.concat(err).toString('utf8').trim()}`));
    });
    if (input !== undefined) child.stdin.end(input);
    else child.stdin.end();
  });
}

/**
 * Read a batch of blobs once: raw line count plus text for classification.
 * A binary (NUL inside the probe window) or empty blob maps to `{ lines: null }`
 * and is never counted; its language is irrelevant because it has no lines.
 */
async function readBlobs(repo, shas) {
  const result = new Map();
  if (shas.length === 0) return result;
  for (let start = 0; start < shas.length; start += 400) {
    const slice = shas.slice(start, start + 400);
    // Work on bytes: `cat-file --batch` sizes are byte counts, so slicing a
    // decoded string would drift on any non-ASCII content and desynchronise the
    // whole batch.
    const buffer = await gitBytes(repo, ['cat-file', '--batch'], `${slice.join('\n')}\n`);
    let at = 0;
    for (const sha of slice) {
      const headerEnd = buffer.indexOf(0x0a, at);
      if (headerEnd < 0) { result.set(sha, { lines: null }); break; }
      const header = buffer.toString('utf8', at, headerEnd).split(' ');
      const size = Number(header[2]);
      if (!Number.isFinite(size) || size < 0) { result.set(sha, { lines: null }); at = headerEnd + 1; continue; }
      const bodyStart = headerEnd + 1;
      const bodyEnd = bodyStart + size;
      at = bodyEnd + 1;
      if (size === 0) { result.set(sha, { lines: null }); continue; }
      const probe = buffer.subarray(bodyStart, Math.min(bodyEnd, bodyStart + 8000));
      if (probe.includes(0)) { result.set(sha, { lines: null }); continue; }
      let lines = 0;
      for (let i = bodyStart; i < bodyEnd; i += 1) if (buffer[i] === 0x0a) lines += 1;
      if (buffer[bodyEnd - 1] !== 0x0a) lines += 1;
      result.set(sha, { lines, text: buffer.toString('utf8', bodyStart, bodyEnd) });
    }
  }
  return result;
}

/**
 * Parse `ls-tree -r -z` output into [path, blob] entries, skipping gitlinks.
 * `-z` keeps paths raw: the default output C-quotes non-ASCII paths, which
 * would hide the extension of any file whose name is not ASCII.
 */
function parseTree(tree) {
  const entries = [];
  for (const record of tree.split('\u0000')) {
    if (!record) continue;
    const tab = record.indexOf('\t');
    if (tab < 0) continue;
    const meta = record.slice(0, tab).split(' ');
    if (meta[1] !== 'blob') continue; // gitlinks are submodules, counted separately
    entries.push([record.slice(tab + 1), meta[2]]);
  }
  return entries;
}

/**
 * Classify pending (blob, basename) pairs with GitHub Linguist's data.
 *
 * The language depends on the content (its heuristics read ambiguous extensions
 * such as `.md`, `.txt`, `.yaml`, `.rs` or `.h`) and on the basename (extension
 * or `Dockerfile`/`Makefile`-style filename), which is exactly the cache key.
 * Classifying in bounded batches keeps the synchronous part of linguist-js from
 * blocking the Host event loop for long on a cold scan.
 */
async function classifyPending(pending, texts, cache) {
  const items = [...pending.entries()];
  for (let start = 0; start < items.length; start += CLASSIFY_BATCH) {
    const paths = [];
    const fileContent = [];
    const refs = [];
    for (const [key, { sha, base }] of items.slice(start, start + CLASSIFY_BATCH)) {
      const text = texts.get(sha);
      if (text === undefined) continue; // binary or unreadable: nothing to classify
      if (cache.classes[key]) continue;
      const ref = `b${refs.length}/${base}`;
      paths.push(ref);
      fileContent.push(text);
      refs.push([key, ref]);
    }
    if (!refs.length) continue;
    const analysis = await linguist(paths, { ...LINGUIST_OPTS, fileContent });
    const fileResults = (analysis && analysis.files && analysis.files.results) || {};
    const langResults = (analysis && analysis.languages && analysis.languages.results) || {};
    for (const [key, ref] of refs) {
      const lang = fileResults[ref] || null;
      const meta = lang ? langResults[lang] : null;
      // Only the language name is cached per file; type and colour live once in
      // `cache.langs`, which keeps thousands of entries small.
      cache.classes[key] = lang;
      if (lang && !cache.langs[lang]) {
        cache.langs[lang] = {
          type: meta && meta.type ? meta.type : null,
          color: meta && meta.color ? meta.color : null,
        };
      }
    }
  }
}

/** Cache key for one classification: content (blob sha) plus basename. */
const classKey = (blob, base) => `${blob}|${base}`;

/**
 * Aggregate one commit's tree into what the trend needs: bucket totals,
 * per-language lines and the share held by the largest files. Directory
 * breakdowns are deliberately NOT stored: they are only needed for the two
 * endpoints of the selected range, and computing those from two trees keeps
 * the on-disk cache a few dozen bytes per commit instead of hundreds.
 */
function aggregate(entries, blobs, classes, langsMeta) {
  const buckets = { lang: 0, docs: 0, config: 0, other: 0 };
  const langs = {};
  const lineCounts = [];
  let files = 0;
  let total = 0;
  for (const [path, blob] of entries) {
    const lines = blobs[blob];
    if (lines === null || lines === undefined) continue;
    const lang = classes[classKey(blob, baseName(path))] || null;
    const type = lang && langsMeta[lang] ? langsMeta[lang].type : null;
    files += 1;
    total += lines;
    lineCounts.push(lines);
    const bucket = bucketOf(type);
    buckets[bucket] += lines;
    if (bucket === 'lang' && lang) langs[lang] = (langs[lang] || 0) + lines;
  }
  lineCounts.sort((a, b) => b - a);
  const topLines = lineCounts.slice(0, TOP_FILES).reduce((sum, value) => sum + value, 0);
  return {
    files,
    total,
    buckets,
    langs,
    topShare: total > 0 ? topLines / total : 0,
  };
}

/** Per-directory line totals for one tree, at depth 1 and 2. */
function treeDirectories(entries, blobs) {
  const maps = { 1: new Map(), 2: new Map() };
  for (const [path, blob] of entries) {
    const lines = blobs[blob];
    if (lines === null || lines === undefined) continue;
    for (const depth of [1, 2]) {
      const key = dirKey(path, depth);
      maps[depth].set(key, (maps[depth].get(key) || 0) + lines);
    }
  }
  return maps;
}

/** Directory key for one file at a given depth; root-level files share `(root)`. */
function dirKey(path, depth) {
  const dirs = path.split('/').slice(0, -1);
  if (dirs.length === 0) return '(root)';
  return dirs.slice(0, depth).join('/');
}

/** File extension for the unrecognised-extension report, `(none)` when absent. */
function extensionOf(path) {
  const base = path.split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '(none)';
}

/**
 * Per-directory breakdown for one tree, at depth 1 and 2: what the composition
 * table draws. Computed from the cached blob records, so it costs one ls-tree.
 */
function directoryDetail(entries, blobs, classes, langsMeta) {
  const depthMaps = { 1: new Map(), 2: new Map() };
  const otherExt = {};
  const newRow = (path) => ({
    path, total: 0, buckets: { lang: 0, docs: 0, config: 0, other: 0 }, langs: {},
  });
  for (const [path, blob] of entries) {
    const lines = blobs[blob];
    if (lines === null || lines === undefined) continue;
    const lang = classes[classKey(blob, baseName(path))] || null;
    const meta = lang && langsMeta[lang] ? langsMeta[lang] : null;
    const bucket = bucketOf(meta ? meta.type : null);
    if (!lang) otherExt[extensionOf(path)] = (otherExt[extensionOf(path)] || 0) + lines;
    for (const depth of [1, 2]) {
      const map = depthMaps[depth];
      const key = dirKey(path, depth);
      const row = map.get(key) || newRow(key);
      row.total += lines;
      row.buckets[bucket] += lines;
      if (bucket === 'lang' && lang) row.langs[lang] = (row.langs[lang] || 0) + lines;
      map.set(key, row);
    }
  }
  const finish = (map) => [...map.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 14)
    .map((row) => ({
      path: row.path,
      total: row.total,
      buckets: row.buckets,
      langs: Object.entries(row.langs)
        .map(([name, lines]) => ({ name, lines, color: (langsMeta[name] && langsMeta[name].color) || null }))
        .sort((a, b) => b.lines - a.lines),
    }));
  return {
    depths: { 1: finish(depthMaps[1]), 2: finish(depthMaps[2]) },
    otherExtensions: Object.entries(otherExt)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([ext, lines]) => ({ ext, lines })),
  };
}

/** Resolve a workspace path to a repository, with its submodules and worktrees. */
export async function discover(rootPath) {
  const root = resolve(rootPath);
  const repos = [];
  let top;
  try {
    top = (await git(root, ['rev-parse', '--show-toplevel'])).trim();
  } catch {
    return repos;
  }
  const common = (await git(top, ['rev-parse', '--git-common-dir'])).trim();
  const branch = await currentRef(top);
  repos.push({ id: 'root', path: top, name: baseName(top), kind: 'root', branch, commonDir: resolve(top, common) });

  // Submodules: separate object stores, so they count on their own.
  try {
    const out = await git(top, ['submodule', 'status', '--recursive']);
    const uninitialised = [];
    for (const line of out.split('\n')) {
      const match = /^[ +\-U]?([0-9a-f]{7,40})\s+(\S+)(?:\s|$)/.exec(line);
      if (!match) continue;
      if (line.startsWith('-')) uninitialised.push(match[2]);
      const sub = resolve(top, match[2]);
      try {
        const subTop = (await git(sub, ['rev-parse', '--show-toplevel'])).trim();
        repos.push({
          id: `submodule:${match[2]}`,
          path: subTop,
          name: baseName(subTop),
          kind: 'submodule',
          branch: await currentRef(subTop),
          parent: baseName(top),
        });
      } catch { /* uninitialised submodule: skip, not an error */ }
    }
    if (uninitialised.length) repos[0].submodulesUninitialised = uninitialised;
  } catch { /* no submodules */ }

  // Worktrees share one object store: fold them into their repository and keep
  // them only as branch views, never as extra weight.
  try {
    const out = await git(top, ['worktree', 'list', '--porcelain']);
    const views = [];
    let current = null;
    for (const line of out.split('\n')) {
      if (line.startsWith('worktree ')) current = { path: line.slice(9).trim() };
      else if (line.startsWith('branch ') && current) current.branch = line.slice(7).trim();
      else if (current && line === '') {
        views.push(current);
        current = null;
      }
    }
    if (current) views.push(current);
    repos[0].worktrees = views.map((view) => ({
      path: view.path,
      branch: (view.branch || '').replace('refs/heads/', ''),
      current: view.path === top,
    }));
  } catch { /* not a worktree host */ }

  return repos;
}

async function currentRef(repo) {
  try {
    return (await git(repo, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
  } catch {
    return 'HEAD';
  }
}

const baseName = (path) => path.split(/[\\/]/).filter(Boolean).pop() || path;

/** On-disk cache keyed by repository path, so a refresh pays only for new commits. */
function cachePath(repoPath) {
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh');
  const digest = createHash('sha1').update(repoPath).digest('hex').slice(0, 16);
  return join(home, 'one-more-line', `repo-${digest}.json`);
}

async function loadCache(repoPath) {
  const file = cachePath(repoPath);
  try {
    const raw = JSON.parse(await fs.readFile(file, 'utf8'));
    if (raw && raw.v === CACHE_VERSION && raw.repo === repoPath) return raw;
  } catch { /* cold cache */ }
  return { v: CACHE_VERSION, repo: repoPath, blobs: {}, classes: {}, langs: {}, commits: {}, head: null };
}

async function saveCache(repoPath, cache) {
  const file = cachePath(repoPath);
  await fs.mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cache), 'utf8');
  await fs.rename(tmp, file);
}

/**
 * Keep `$DSH_HOME/one-more-line` under {@link CACHE_MAX_BYTES} by dropping the
 * least recently written repositories. A dropped cache only costs a rescan, so
 * this never needs to be exact.
 */
async function pruneCache(dir) {
  try {
    const names = (await fs.readdir(dir)).filter((name) => name.startsWith('repo-') && name.endsWith('.json'));
    if (names.length === 0) return;
    const files = await Promise.all(names.map(async (name) => ({ name, ...(await fs.stat(join(dir, name))) })));
    let bytes = files.reduce((sum, file) => sum + file.size, 0);
    if (bytes <= CACHE_MAX_BYTES) return;
    files.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const file of files) {
      if (bytes <= CACHE_MAX_BYTES) break;
      await fs.unlink(join(dir, file.name));
      bytes -= file.size;
    }
  } catch { /* cache housekeeping must never fail a report */ }
}

/** Run `fn` over items with a bounded number of concurrent promises. */
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Analyse the given commits, reusing cached per-commit results.
 *
 * Two phases per chunk: read every unseen tree, then count and classify every
 * unseen blob in one batched `cat-file` and one Linguist call, then aggregate.
 * Chunking keeps peak memory bounded (a 400-commit walk would otherwise hold
 * every tree at once), while `ls-tree` still runs concurrently because it
 * dominates the cold path: a serial walk of 848 commits took ~24 s.
 */
async function analyseCommits(repoPath, cache, shas, deadline) {
  const missing = shas.filter((sha) => !cache.commits[sha]);
  // Newest first: if the budget stops the walk, what survives is the recent
  // history the panel shows, and the newest tree (the composition detail) is
  // always analysed.
  const order = [...missing].reverse();
  let done = 0;
  for (let start = 0; start < order.length; start += COMMIT_CHUNK) {
    if (deadline && Date.now() > deadline) break;
    const chunk = order.slice(start, start + COMMIT_CHUNK);
    const trees = new Map();
    await mapLimit(chunk, 6, async (sha) => {
      trees.set(sha, parseTree(await git(repoPath, ['ls-tree', '-r', '-z', sha])));
    });

    // A blob needs a line count once; a (blob, basename) pair needs a language
    // once. Renaming a file therefore re-classifies it instead of keeping the
    // language it had under the old name.
    const needBlob = new Set();
    const pending = new Map();
    for (const entries of trees.values()) {
      for (const [path, blob] of entries) {
        const known = blob in cache.blobs;
        if (!known) needBlob.add(blob);
        else if (cache.blobs[blob] === null) continue; // binary: no lines, no language
        const base = baseName(path);
        const key = classKey(blob, base);
        if (!cache.classes[key] && !pending.has(key)) pending.set(key, { sha: blob, base });
      }
    }
    const readShas = [...new Set([...needBlob, ...[...pending.values()].map((item) => item.sha)])];
    const texts = new Map();
    if (readShas.length) {
      const read = await readBlobs(repoPath, readShas);
      for (const [sha, info] of read) {
        cache.blobs[sha] = info.lines;
        if (info.text !== undefined) texts.set(sha, info.text);
      }
    }
    if (pending.size) await classifyPending(pending, texts, cache);

    for (const [sha, entries] of trees) cache.commits[sha] = aggregate(entries, cache.blobs, cache.classes, cache.langs);
    done += chunk.length;
  }
  return { analysed: done, requested: missing.length, partial: done < missing.length };
}

/**
 * Directory change over the selected range: the period-end tree minus the
 * period-start tree. Only those two trees are read; nothing in between is
 * stored or needed, so the on-disk cache stays a per-commit summary instead of
 * an archive of history.
 */
async function directoryChangeReport(repoPath, records, cache, labelOf) {
  const from = records[0];
  const to = records[records.length - 1];
  const result = {
    from: from ? { key: labelOf(from), at: from.at } : null,
    to: to ? { key: labelOf(to), at: to.at } : null,
    depths: { 1: [], 2: [] },
  };
  if (!from || !to || from.sha === to.sha) return result;
  let trees;
  try {
    trees = await Promise.all([
      git(repoPath, ['ls-tree', '-r', '-z', from.sha]).then(parseTree),
      git(repoPath, ['ls-tree', '-r', '-z', to.sha]).then(parseTree),
    ]);
  } catch {
    return result; // an unreadable endpoint is an empty view, not a failed report
  }
  const fromDirs = treeDirectories(trees[0], cache.blobs);
  const toDirs = treeDirectories(trees[1], cache.blobs);
  for (const depth of [1, 2]) {
    const paths = new Set([...fromDirs[depth].keys(), ...toDirs[depth].keys()]);
    const rows = [];
    for (const path of paths) {
      const before = fromDirs[depth].get(path) || 0;
      const after = toDirs[depth].get(path) || 0;
      const share = to.total > 0 ? after / to.total : 0;
      const baseShare = from.total > 0 ? before / from.total : 0;
      rows.push({
        path,
        from: before,
        to: after,
        delta: after - before,
        share,
        baseShare,
        shareDelta: share - baseShare,
      });
    }
    rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    result.depths[depth] = rows.slice(0, 12);
  }
  return result;
}

/** Share of the largest files at the end of the range, with the start as reference. */
function concentrationReport(records) {
  if (records.length === 0) return { topN: TOP_FILES, now: 0, base: 0 };
  return {
    topN: TOP_FILES,
    now: records[records.length - 1].topShare || 0,
    base: records[0].topShare || 0,
  };
}

/**
 * Files touched most often across the selected range, ranked by the number of
 * commits that changed them. No threshold and no judgement: a file that shows
 * up in a third of the commits is where the work — or the churn — actually is.
 */
async function hotFilesReport(repoPath, from, to) {
  if (!from || !to || from.sha === to.sha) return { commits: 0, files: [] };
  const base = ['-c', 'core.quotePath=false'];
  let log;
  try {
    log = await git(repoPath, [...base, 'log', '--format=%H', '--name-only', `${from.sha}..${to.sha}`]);
  } catch {
    return { commits: 0, files: [] };
  }
  const counts = new Map();
  const bump = (path) => counts.set(path, (counts.get(path) || 0) + 1);
  // The range starts at the first snapshot's own commit, which `from..to`
  // excludes; count it explicitly so the denominator matches what was ranked.
  let commits = 1;
  try {
    const firstPaths = await git(repoPath, [...base, 'show', '--name-only', '--format=', from.sha]);
    for (const raw of firstPaths.split('\n')) {
      const line = raw.trim();
      if (line !== '') bump(line);
    }
  } catch { /* a missing first commit still leaves the ranking usable */ }
  for (const raw of log.split('\n')) {
    const line = raw.trim();
    if (line === '') continue;
    if (/^[0-9a-f]{40}$/.test(line)) {
      commits += 1;
      continue;
    }
    bump(line);
  }
  const files = [...counts.entries()]
    .map(([path, touches]) => ({ path, touches, share: commits > 0 ? touches / commits : 0 }))
    .sort((a, b) => b.touches - a.touches || a.path.localeCompare(b.path))
    .slice(0, 12);
  return { commits, files };
}

/** Build the report the Client renders. */
export async function report(rootPath, options = {}) {
  const repos = await discover(rootPath);
  if (repos.length === 0) return { ok: false, error: 'not-a-repository' };
  const mode = options.mode === 'commits' ? 'commits' : 'days';
  const dayLimit = Math.max(2, Math.min(Number(options.days) || 60, MAX_DAYS));
  const commitLimit = Math.max(10, Math.min(Number(options.commits) || 150, MAX_COMMITS));
  const rawBudget = options.budget;
  const budget = rawBudget === undefined || rawBudget === null || rawBudget === ''
    ? MAX_SCAN_MS
    : Number(rawBudget);
  // A non-positive budget means "do not spend time on unseen commits"; the
  // cache is still served so a partially warmed repository stays useful.
  const effectiveBudget = Number.isFinite(budget) ? budget : MAX_SCAN_MS;
  const deadline = effectiveBudget > 0 ? Date.now() + effectiveBudget : Date.now() - 1;
  const out = [];
  let anyPartial = false;

  for (const repo of repos) {
    try {
      const cache = await loadCache(repo.path);
      const log = await git(repo.path, ['log', '--reverse', '--format=%H%x09%at%x09%s', 'HEAD']);
      const rows = [];
      const days = new Set();
      for (const line of log.split('\n')) {
        if (!line) continue;
        const parts = line.split('\t');
        const row = { sha: parts[0], at: Number(parts[1]), subject: parts.slice(2).join('\t') };
        rows.push(row);
        days.add(dayKey(row.at));
      }

      // Days mode analyses only each day's last commit; the commit mode is a
      // separate request so the panel's first paint never pays for a full walk.
      const wanted = [];
      if (mode === 'commits') {
        for (const row of rows.slice(-commitLimit)) wanted.push(row.sha);
      } else {
        const lastOfDay = new Map();
        for (const row of rows) {
          const day = dayKey(row.at);
          const previous = lastOfDay.get(day);
          if (!previous || row.at >= previous.at) lastOfDay.set(day, row);
        }
        const recent = [...lastOfDay.entries()].sort((a, b) => a[1].at - b[1].at).slice(-dayLimit);
        for (const [, row] of recent) wanted.push(row.sha);
      }
      const scan = await analyseCommits(repo.path, cache, wanted, deadline);
      const partial = scan.partial
        ? { analysed: wanted.filter((sha) => cache.commits[sha]).length, requested: wanted.length, budgetHit: true }
        : null;
      if (partial) anyPartial = true;

      const subjectOf = new Map(rows.map((row) => [row.sha, row.subject]));
      const atOf = new Map(rows.map((row) => [row.sha, row.at]));
      const records = wanted
        .filter((sha) => cache.commits[sha])
        .map((sha) => ({
          sha,
          key: sha.slice(0, 7),
          subject: subjectOf.get(sha) || '',
          at: atOf.get(sha) || 0,
          ...cache.commits[sha],
        }));

      const latest = records[records.length - 1];
      const previous = records[records.length - 2];
      const headSha = latest ? latest.sha : null;

      // Composition detail for the newest tree only: one ls-tree, all blobs
      // already cached. Kept in the cache so a warm report does not repeat it.
      let detail = cache.head && cache.head.sha === headSha ? cache.head.detail : null;
      if (!detail && headSha) {
        detail = directoryDetail(parseTree(await git(repo.path, ['ls-tree', '-r', '-z', headSha])), cache.blobs, cache.classes, cache.langs);
        cache.head = { sha: headSha, detail };
      }
      if (!detail) detail = { depths: { 1: [], 2: [] }, otherExtensions: [] };

      const headRecord = latest || { total: 0, buckets: { lang: 0, docs: 0, config: 0, other: 0 }, langs: {} };
      const languages = Object.entries(headRecord.langs || {})
        .map(([name, lines]) => ({ name, lines, color: (cache.langs[name] && cache.langs[name].color) || null }))
        .sort((a, b) => b.lines - a.lines);

      const seriesRows = records.map((record) => ({
        key: record.key,
        at: record.at,
        subject: record.subject,
        total: record.total,
        buckets: record.buckets,
        langs: record.langs,
        topShare: record.topShare,
      }));
      const dayRows = mode === 'days'
        ? records.map((record) => ({
          key: dayKey(record.at),
          at: record.at,
          total: record.total,
          buckets: record.buckets,
          langs: record.langs,
          topShare: record.topShare,
        }))
        : [];

      const labelOf = mode === 'days' ? (record) => dayKey(record.at) : (record) => record.key;

      out.push({
        id: repo.id,
        name: repo.name,
        kind: repo.kind,
        path: repo.path,
        parent: repo.parent || undefined,
        branch: repo.branch,
        worktrees: repo.worktrees,
        mode,
        commitCount: rows.length,
        total: headRecord.total,
        buckets: headRecord.buckets,
        languages,
        dirs: detail.depths,
        otherExtensions: detail.otherExtensions,
        submodulesUninitialised: repo.submodulesUninitialised || [],
        truncated: {
          days: { shown: mode === 'days' ? records.length : 0, total: days.size },
          commits: { shown: mode === 'commits' ? records.length : 0, total: rows.length },
        },
        partial,
        dayDelta: previous ? headRecord.total - previous.total : 0,
        days: dayRows,
        commits: mode === 'commits' ? seriesRows : [],
        drift: await directoryChangeReport(repo.path, records, cache, labelOf),
        hotFiles: await hotFilesReport(repo.path, records[0], records[records.length - 1]),
        concentration: concentrationReport(records),
      });

      await saveCache(repo.path, cache);
      await pruneCache(dirname(cachePath(repo.path)));
    } catch (error) {
      out.push({ id: repo.id, name: repo.name, kind: repo.kind, path: repo.path, error: String(error.message || error) });
    }
  }

  return {
    ok: true,
    v: PAYLOAD_VERSION,
    generatedAt: Date.now(),
    buckets: BUCKETS,
    mode,
    budget: { ms: effectiveBudget, hit: anyPartial },
    repos: out,
  };
}

function dayKey(seconds) {
  const date = new Date(seconds * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Reject anything that is not an existing directory holding a `.git` entry. */
async function validatePath(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const path = resolve(raw.trim());
  try {
    const stat = await fs.stat(path);
    if (!stat.isDirectory()) return null;
    await fs.stat(join(path, '.git'));
  } catch {
    return null;
  }
  return path;
}

/** Route handler. Connection has already authenticated the owner browser. */
export function createHandler() {
  return async function handle(request) {
    const url = new URL(request.url, 'http://localhost');
    const path = await validatePath(url.searchParams.get('path'));
    if (!path) {
      return json({ ok: false, error: 'invalid-path' }, 400);
    }
    try {
      const body = await report(path, {
        mode: url.searchParams.get('mode'),
        days: url.searchParams.get('days'),
        commits: url.searchParams.get('commits'),
        budget: url.searchParams.get('budget'),
      });
      return json(body, body.ok ? 200 : 400);
    } catch (error) {
      console.warn('[dsh-one-more-line] report failed: ' + (error && error.message ? error.message : error));
      return json({ ok: false, error: 'internal' }, 500);
    }
  };
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** Host plugin entry. */
export function apply(ctx) {
  ctx.inject(['connection'], (scoped) => {
    scoped.connection.fetch.register({
      path: ROUTE_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: createHandler(),
    });
  });
}
