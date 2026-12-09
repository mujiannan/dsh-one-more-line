import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

import { BUCKETS, bucketOf, report } from '../index.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

// Keep the plugin's on-disk cache out of the real $DSH_HOME.
const scratch = await mkdtemp(join(tmpdir(), 'one-more-line-test-'));
process.env.DSH_HOME = scratch;

after(async () => { await rm(scratch, { recursive: true, force: true }); });

const git = (cwd, args, env) => execFileSync('git', args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
const commit = (cwd, message, date) => {
  const env = { ...process.env };
  if (date) {
    env.GIT_AUTHOR_DATE = date;
    env.GIT_COMMITTER_DATE = date;
  }
  git(cwd, ['-c', 'user.name=test', '-c', 'user.email=test@example.com', 'commit', '-qm', message], env);
};

/** Create a throwaway repository whose file set is known exactly. */
async function makeRepo(files) {
  const dir = await mkdtemp(join(tmpdir(), 'one-more-line-repo-'));
  git(dir, ['init', '-q']);
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
  }
  git(dir, ['add', '-A']);
  commit(dir, 'init');
  return dir;
}

test('bucketOf maps Linguist types to the four buckets', () => {
  assert.equal(bucketOf('programming'), 'lang');
  assert.equal(bucketOf('markup'), 'lang');
  assert.equal(bucketOf('prose'), 'docs');
  assert.equal(bucketOf('data'), 'config');
  assert.equal(bucketOf(undefined), 'other');
  assert.equal(bucketOf('something-new'), 'other');
  assert.deepEqual(BUCKETS.map((bucket) => bucket.key), ['lang', 'docs', 'config', 'other']);
});

test('report counts every text file and skips binary and empty blobs', async () => {
  const repo = await makeRepo({
    'src/app.py': 'print(1)\nprint(2)\nprint(3)\nprint(4)\n',
    'src/impl.h': 'int f(void);\n#endif\n',
    'docs/README.md': '# title\n\ntext\n',
    'conf.yaml': 'a: 1\nb: 2\n',
    'notes.txt': 'plain prose\nsecond line\n',
    'notes.zzz': 'one\ntwo\nthree\nfour\nfive\n',
    // A generic .lock is not in Linguist's table; uv.lock/Cargo.lock are.
    'f.lock': 'one\ntwo\nthree\n',
    'logo.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]),
    'blank.txt': '',
  });
  try {
    const result = await report(repo, { mode: 'days' });
    assert.equal(result.ok, true);
    assert.equal(result.v, 3);
    const target = result.repos[0];
    assert.equal(target.error, undefined);

    // 4 python + 2 C + 3 markdown + 2 yaml + 2 text + 5 unknown + 3 .lock;
    // the binary and the empty file are absent.
    assert.equal(target.total, 21);
    assert.deepEqual(target.buckets, { lang: 6, docs: 5, config: 2, other: 8 });
    assert.deepEqual(target.languages.map((item) => item.name), ['Python', 'C']);
    assert.deepEqual(target.languages.map((item) => item.lines), [4, 2]);
    assert.deepEqual(target.otherExtensions.map((item) => item.ext), ['.zzz', '.lock']);

    // Directory perspective: depth 1 and depth 2 both resolve real prefixes.
    const depth1 = Object.fromEntries(target.dirs[1].map((row) => [row.path, row.total]));
    assert.equal(depth1.src, 6);
    assert.equal(depth1.docs, 3);
    assert.equal(depth1['(root)'], 12);
    const depth2 = Object.fromEntries(target.dirs[2].map((row) => [row.path, row.total]));
    assert.deepEqual(depth2, depth1);
    const src = target.dirs[1].find((row) => row.path === 'src');
    assert.deepEqual(src.buckets, { lang: 6, docs: 0, config: 0, other: 0 });

    // The extra views keep their contract even when history is a single commit.
    assert.equal(typeof target.drift.from.key, 'string');
    assert.deepEqual(target.drift.depths, { 1: [], 2: [] });
    assert.equal(target.concentration.topN, 10);
    assert.equal(target.concentration.now > 0, true);
    assert.deepEqual(target.truncated.days, { shown: 1, total: 1 });
    assert.deepEqual(target.truncated.commits, { shown: 0, total: 1 });
    assert.equal(target.partial, null);
    assert.deepEqual(result.budget, { ms: 5000, hit: false });
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('a renamed file is re-classified instead of keeping its old language', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'one-more-line-rename-'));
  try {
    git(repo, ['init', '-q']);
    await writeFile(join(repo, 'a.py'), 'x = 1\ny = 2\nz = 3\n');
    git(repo, ['add', '-A']);
    commit(repo, 'add python', '2026-11-01T10:00:00');
    git(repo, ['mv', 'a.py', 'a.zzz']);
    commit(repo, 'rename to an unknown extension', '2026-11-02T10:00:00');

    const result = await report(repo, { mode: 'days', days: 7 });
    const target = result.repos[0];
    assert.equal(target.days.length, 2);
    assert.equal(target.days[0].buckets.lang, 3);
    assert.equal(target.days[1].buckets.lang, 0);
    assert.equal(target.days[1].buckets.other, 3);
    assert.equal(target.total, 3);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('directory change, concentration and truncation follow the history', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'one-more-line-history-'));
  try {
    git(repo, ['init', '-q']);
    // Day 1: 12 lines. Day 2: a second module is added. Day 3: docs are cut,
    // but pkg/a.py keeps growing, so the decline has a counter-trend file.
    await mkdir(join(repo, 'pkg'), { recursive: true });
    await mkdir(join(repo, 'docs'), { recursive: true });
    await writeFile(join(repo, 'pkg/a.py'), 'a0 = 0\na1 = 1\na2 = 2\na3 = 3\n');
    await writeFile(join(repo, 'docs/x.md'), 'line one\nline two\nline three\nline four\nline five\n');
    git(repo, ['add', '-A']);
    commit(repo, 'day one', '2026-11-01T10:00:00');

    await writeFile(join(repo, 'pkg/b.py'), Array.from({ length: 30 }, (_, i) => `b${i} = ${i}`).join('\n') + '\n');
    git(repo, ['add', '-A']);
    commit(repo, 'day two grows', '2026-11-02T10:00:00');

    await writeFile(join(repo, 'pkg/a.py'), 'a0 = 0\na1 = 1\na2 = 2\na3 = 3\na4 = 4\na5 = 5\n');
    await rm(join(repo, 'docs/x.md'));
    git(repo, ['add', '-A']);
    commit(repo, 'day three shrinks but a.py grows', '2026-11-03T10:00:00');

    const result = await report(repo, { mode: 'days', days: 7 });
    const target = result.repos[0];
    assert.equal(target.days.length, 3);
    // Directory change is period end minus period start, no snapshots needed.
    assert.equal(target.drift.from.key, '2026-11-01');
    assert.equal(target.drift.to.key, '2026-11-03');
    const changed = Object.fromEntries(target.drift.depths[1].map((row) => [row.path, row]));
    assert.equal(changed.pkg.delta > 0, true);
    assert.equal(changed.pkg.from, 4);
    assert.equal(changed.pkg.to, 36);
    assert.equal(changed.pkg.shareDelta > 0, true);
    assert.equal(changed.docs.delta < 0, true);
    assert.equal(changed.docs.shareDelta < 0, true);
    assert.equal(target.concentration.base <= target.concentration.now, true);
    // Hot files: ranked by how many commits in the range touched them.
    assert.equal(target.hotFiles.commits, 3);
    const touches = Object.fromEntries(target.hotFiles.files.map((file) => [file.path, file.touches]));
    assert.equal(touches['pkg/a.py'], 2);
    assert.equal(touches['docs/x.md'], 2);
    assert.equal(touches['pkg/b.py'], 1);
    assert.equal(target.hotFiles.files[0].touches >= target.hotFiles.files[1].touches, true);
    // Concentration moved from the baseline; it is a 0..1 share.
    assert.equal(typeof target.concentration.now, 'number');
    assert.equal(target.concentration.now > 0, true);
    assert.equal(target.truncated.days.total, 3);

    // The cache is a summary, not an archive: per-commit entries carry totals,
    // buckets, languages and the top-file share — never per-directory history.
    const files = await readdir(join(scratch, 'one-more-line'));
    assert.equal(files.length >= 1, true);
    let cached = null;
    let cacheBytes = 0;
    for (const name of files) {
      const parsed = JSON.parse(await readFile(join(scratch, 'one-more-line', name), 'utf8'));
      if (parsed.repo === repo) {
        cached = parsed;
        cacheBytes = (await stat(join(scratch, 'one-more-line', name))).size;
        break;
      }
    }
    assert.notEqual(cached, null);
    const commits = Object.values(cached.commits);
    assert.equal(commits.length, 3);
    for (const entry of commits) {
      assert.deepEqual(Object.keys(entry).sort(), ['buckets', 'files', 'langs', 'topShare', 'total']);
    }
    assert.equal(cacheBytes < 20000, true);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('a cold scan over budget returns partial data instead of blocking', async () => {
  const repo = await makeRepo({ 'a.py': 'x = 1\n' });
  try {
    const result = await report(repo, { mode: 'days', budget: -1 });
    assert.equal(result.ok, true);
    assert.equal(result.budget.hit, true);
    const target = result.repos[0];
    assert.deepEqual(target.partial, { analysed: 0, requested: 1, budgetHit: true });
    assert.equal(target.total, 0);
    assert.deepEqual(target.days, []);
    // A second call with a normal budget picks the cached work up.
    const full = await report(repo, { mode: 'days', days: 7, budget: 5000 });
    assert.equal(full.repos[0].partial, null);
    assert.equal(full.repos[0].total, 1);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('a directory that only exists at the end of the range starts at zero', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'one-more-line-newdir-'));
  try {
    git(repo, ['init', '-q']);
    await writeFile(join(repo, 'app.py'), 'a = 1\nb = 2\n');
    git(repo, ['add', '-A']);
    commit(repo, 'first', '2026-11-01T10:00:00');
    await mkdir(join(repo, 'sdk'), { recursive: true });
    await writeFile(join(repo, 'sdk/model.py'), 'class Model:\n    pass\n');
    git(repo, ['add', '-A']);
    commit(repo, 'add sdk', '2026-11-02T10:00:00');

    const target = (await report(repo, { mode: 'days', days: 7 })).repos[0];
    const sdk = target.drift.depths[1].find((row) => row.path === 'sdk');
    assert.notEqual(sdk, undefined);
    assert.equal(sdk.from, 0);
    assert.equal(sdk.to > 0, true);
    assert.equal(target.hotFiles.commits, 2);
    assert.equal(target.hotFiles.files.find((file) => file.path === 'sdk/model.py').touches, 1);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('report measures this repository without touching it', async () => {
  const result = await report(root, { mode: 'days', days: 3 });
  assert.equal(result.ok, true);
  assert.equal(result.repos.length >= 1, true);
  const repo = result.repos[0];
  assert.equal(repo.error, undefined);
  assert.equal(repo.mode, 'days');
  assert.equal(repo.days.length > 0, true);
  assert.equal(repo.total > 0, true);
  assert.equal(Object.keys(repo.buckets).join(','), 'lang,docs,config,other');
  const summed = Object.values(repo.buckets).reduce((a, b) => a + b, 0);
  assert.equal(summed, repo.total);
  assert.equal(Array.isArray(repo.dirs[1]) && Array.isArray(repo.dirs[2]), true);
  for (const row of repo.dirs[1]) {
    assert.equal(typeof row.total, 'number');
    assert.equal(typeof row.buckets.lang, 'number');
  }
});

test('report refuses a directory that is not a repository', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'one-more-line-plain-'));
  try {
    let insideRepo = false;
    try {
      git(dir, ['rev-parse', '--show-toplevel']);
      insideRepo = true;
    } catch { /* expected: not a repository */ }
    if (insideRepo) {
      t.skip('temporary directory sits inside a git repository');
      return;
    }
    const result = await report(dir, { mode: 'days' });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'not-a-repository');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
