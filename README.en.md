# dsh-one-more-line

> **One More Line** — "just one button." A live codebase-size and shape panel in the DeepSeek Harness (DSH) right sidebar: using the cheapest signal, line counts, to surface "getting fat" and "tilting" early during vibecoding.

[中文](README.md) · MIT · Requires DSH `>= 0.2.2-rc.2` (peer floor; per-version test records in [COMPATIBILITY.md](COMPATIBILITY.md))

[![CI](https://github.com/mujiannan/dsh-one-more-line/actions/workflows/ci.yml/badge.svg)](https://github.com/mujiannan/dsh-one-more-line/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dsh-one-more-line)](https://www.npmjs.com/package/dsh-one-more-line)
[![license](https://img.shields.io/npm/l/dsh-one-more-line)](LICENSE)

---

## The problem

Vibecoding pushes iteration speed to the limit, and the price is that **architecture and code volume go out of control first**: nobody has time to read every diff line by line, and an AI agent follows the repository's existing trends, piling more code on top. It can even make a feature look plausible on top of a wrong architecture.

The architecture diagram may be ignored; repository rules may be ignored; **size changes cannot**:

- Line count is the cheapest, crudest, most direct metric available;
- It does not measure quality — but architecture mistakes and route changes inflate the codebase very quickly;
- So abnormal growth should not be read as a quality verdict: it is the **cheapest early signal** pointing at "something is growing where it should not", so a human only has to inspect that part.

In practice that means:

- Total lines only grow; deletions stay near zero.
- One module quietly takes a larger and larger share (architectural tilt).
- The AI creates a whole parallel directory (`xxx_v2/`, `legacy/`, a generated SDK) instead of modifying the existing structure.
- Docs, specs and rule files keep swelling and eat the agent's context.

None of this is visible in a single snapshot; it requires a continuous time series plus structural breakdown. This plugin puts that live, read-only view directly inside the DSH right sidebar.

---

## Why install it

- **Spend the cheapest signal on the most expensive mistake.** Line counts are trivially measurable, while a wrong architecture shows up as abnormal growth first. The panel does not judge code quality; it points at where growth is happening early.
- **Zero configuration.** Languages, docs and configuration are classified by extension from GitHub Linguist data (offline): no path rules, no file lists, no glob patterns to maintain.
- **Travels with the workspace.** Lives in the official DSH right sidebar, discovers the root repository, submodules and worktrees automatically, and offers days (7–180) or commits (50–400).
- **Read-only and local.** Reads local git only; the sole artifact is a disposable cache of a few hundred kilobytes. Nothing is uploaded and no repository file is written.

The name comes from the line every vibecoding session starts with — "just one more button" — and the fact that what grows afterwards is rarely one line.

---

## What you see

A page-type tab in the **official right sidebar** (`@deepseek-ai/dsh-client-ui-sidebar-right`), with no extra sidebar plugin required. Follows the active DSH interface language (English and Chinese; other locales fall back to English):

![One More Line panel, upper half: KPI tiles, trend chart and hover read-out (example: vitejs/vite)](docs/images/panel.png)

![One More Line panel, lower half: directories, most frequently changed files, share trend and concentration (example: vitejs/vite)](docs/images/panel-tables.png)

| Area | Content |
|---|---|
| KPI strip | total lines, change since the previous point, code and docs shares and counts. Tap dotted-underlined abbreviations for exact counts |
| Trend | stacked bars by commit or by day: top 5 languages, other languages, docs / config / unrecognised; range 7/30/90/180 days or 50/150/400 commits |
| Hover read-out | tap a point to pin it, tap it again or outside to dismiss; hover or focus a chart to inspect it point by point: a stacked bar shows the day / commit (sha, time, subject), total lines, the change against the previous point, a composition strip and one row per slice (lines + share); a line chart shows each series' value. Arrow keys / Home / End step through points, Esc closes; hovering a legend chip spotlights that slice |
| Directories | one table combining current state and change: lines, share, composition (tap or hover for the top eight items and the remaining total; narrow panels wrap each directory into two rows), plus period **end − start** line delta and share delta (depth 1 / 2); directories created during the period carry a "new" badge; unrecognised extensions listed below |
| Most frequently changed files | files ranked by how many commits touched them in the selected period (count / share of commits), with no thresholds or verdicts |
| Drift | docs/config share trend and top-10 file concentration |
| Repo picker | workspace root / submodules / worktrees, deduplicated by git common dir |
| Classification | extension → language / docs / config / unrecognised, everything counted; language data from GitHub Linguist |
| Not doing | no generated-vs-hand-written split, no tests-vs-source split, no configurable rules, no chart library |

---

## Install & Uninstall

```bash
dsh plugin --profile web add dsh-one-more-line
```

Restart DSH (or reload plugins) and open **One More Line** from the right-sidebar new-tab guide.

Uninstall:

```bash
dsh plugin --profile web remove dsh-one-more-line
```

Cache files live under `$DSH_HOME/one-more-line/` (numbers and language names only, no file contents, 20 MB total cap) and can be deleted at any time.

---

## Implementation & Development

| Layer | How |
|---|---|
| Host | `index.js`: `ctx.connection.fetch.register` serves `GET /api/one-more-line/report`; reads git, counts raw lines, classifies, caches on disk (`$DSH_HOME/one-more-line/`) |
| Classification | `linguist-js` (Node port of GitHub Linguist, offline mode): extension → language, language → type and official colour; ambiguous extensions use built-in content heuristics |
| Client | `client.js`: `ctx.sidebarRightTabs.register` + `sidebar.right.pane.tab` keyed slot, plain React + inline SVG + one scoped stylesheet rendered with the panel (containers, controls and text use host theme tokens, so light and dark follow automatically), zero frontend build step |
| Workspace | the Client resolves the session's workspace path from `useWorkspaces()` and requests one report from the Host |
| First-scan budget | a cold scan has a 5 s budget and returns the newest partial history first, saving completed blobs and commits so refresh continues where it left off |
| Cache | one JSON per repository holding numbers and language names only (~390 KB for a ~900-file, 3,000-blob repo), capped at 20 MB total |

See [docs/DETAIL.md](docs/DETAIL.md) (Chinese) for the data model, caching rules, repository discovery and host registration contract, and [COMPATIBILITY.md](COMPATIBILITY.md) for per-version DSH verification records.

Local development and offline tests (requires Node `>= 18`):

```bash
npm install
npm test
```

When developing with a local `link:` dependency in a DSH profile, install dependencies in this repository first so the Host can resolve `linguist-js` from the linked path.

The two README pictures come from `npm run capture` (`scripts/capture-panel.mjs`): the script boots a throwaway DSH instance in the system temp directory (its own `DSH_HOME`, so your profiles and sessions are untouched), links this repository into it, clones `vitejs/vite` as the example, and photographs the real panel in headless Chrome. It needs `dsh` (with pnpm), `git`, Node `>= 22` and Chrome / Chromium (`--chrome <path>` or `CHROME_PATH`). Options: `--repo <url>`, `--depth <n>`, `--width <px>`, `--out <dir>`, `--dark` (photograph the dark theme into `*-dark.png`, for checking it), `--keep` (keep the temp directory for debugging).

---

## Boundaries

- **Read-only**: never modifies the repository; cache lives in the plugin's own storage.
- **Not a quality judge**: no rule engine, no "technical debt score". It measures shape, not correctness.
- **Not a PR gate**: usable as a data source for one, but gate logic belongs to CI.
- **Docs and config are counted**: they are separate categories rather than dropped — dropping them looks like under-reporting.

---

## License

MIT, see [LICENSE](LICENSE).
