/**
 * dsh-one-more-line — Client half.
 *
 * A page-type tab in the official right sidebar, registered through the same
 * two-stage public path a shipped tab type uses: the static declaration in
 * `ctx.sidebarRightTabs`, then the body under the type's own id in the
 * `sidebar.right.pane.tab` keyed seat.
 *
 * The body resolves the Session's workspace path from the workspace hook the
 * slot framework injects, then asks the Host for one v3 report. Nothing is
 * cached in the browser: the Host owns the git cache, and the data is a pure
 * function of the repository.
 *
 * v3 adds the signals the volume trend cannot express: share drift against the
 * baseline, the docs/config share trend, head concentration, and files that grew
 * while the repository shrank. Categories and language colours come from the
 * Host (GitHub Linguist data). The drawings stay hand-written SVG: client
 * bundles may only require the baseline module table, so a chart library would
 * mean bundling one more build step into a panel that needs two shapes.
 *
 * Styling is one scoped stylesheet rendered with the panel (prefix `oml-`).
 * Containers, controls and text resolve through the host theme tokens, so the
 * panel follows light and dark; only chart artwork keeps literal colours.
 * Hover read-outs are real HTML tooltips inside the plot: a native <title>
 * cannot be laid out, and one long line of "label value · label value" runs
 * straight out of a narrow sidebar.
 */

window.__ModuleLoader__.load({
  id: 'dsh-one-more-line',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useMemo, useRef } = React;

    const TYPE_ID = 'dsh-one-more-line';
    const KIND = 'one-more-line';
    const ROUTE = '/api/one-more-line/report';
    const LOCALE_NS = 'oneMoreLine';

    /** Languages stacked individually before the tail folds into one slice. */
    const MAX_LANGS = 5;
    const CAT_COLORS = { lang: '#4176e6', docs: '#4f9d5d', config: '#b9813f', other: '#94a3b8' };
    const REST_COLOR = '#c2a25e';
    /** Tooltip width in px; the plot clamps it to its own width when narrower. */
    const TIP_WIDTH = 236;
    /** Horizontal space a card takes from the measured content width. */
    const CARD_INSET = 30;

    // ── locales ───────────────────────────────────────────────────────────────
    // English is the fallback locale in DSH; `en` and `zh` carry identical keys.
    const LOCALES = {
      en: {
        title: 'One More Line',
        'guide.description': 'Spot bloat & tilt: size trends, drift, hot files',
        'locale.code': 'en-US',
        'bucket.lang': 'Code',
        'bucket.otherLang': 'Other languages',
        'bucket.docs': 'Docs',
        'bucket.config': 'Config',
        'bucket.other': 'Unrecognised',
        'action.refresh': 'Refresh',
        'action.rescan': 'Rescan',
        'state.noWorkspace': 'This session has no workspace directory yet.',
        'state.invalidPath': 'This workspace path no longer exists; it may have been moved or renamed.',
        'state.notRepo': 'The workspace directory is not a git repository.',
        'state.loadFailed': 'Failed to load: {error}',
        'state.unknownError': 'Unknown error',
        'state.emptyResponse': 'Empty response',
        'state.missingRepos': 'Response is missing repos',
        'state.scanning': 'Scanning git history…',
        'state.scanFailed': 'Scan failed: {error}',
        'state.updating': 'Updating…',
        'state.noData': 'No data in the selected range.',
        'repo.tag.submodule': ' · submodule',
        'repo.tag.worktree': ' · worktree',
        'repo.tag.worktrees': ' · {count} worktrees',
        'repo.group.root': 'root',
        'repo.group.submodule': 'submodule',
        'repo.submodulesUninit': 'Uninitialised submodules: {list}',
        'kpi.total': 'Total lines',
        'kpi.totalHint': 'All counted text lines: code + docs + config + other',
        'kpi.deltaDay': 'vs prev day',
        'kpi.deltaCommit': 'vs prev commit',
        'kpi.codeShare': 'Code share',
        'kpi.codeShareHint': 'Programming + markup lines ÷ total lines (no generated/hand-written split)',
        'kpi.docsShare': 'Docs share',
        'kpi.docsShareHint': 'Prose/docs lines ÷ total lines',
        'kpi.lines': '{count} lines',
        'notice.partial': 'First scan hit the time budget: covered {analysed}/{requested} points, refresh to continue',
        'notice.truncatedDays': 'Showing the last {shown} days ({total} days in history; widen Range to see more)',
        'notice.truncatedCommits': 'Showing the last {shown} commits ({total} in history; widen Commits to see more)',
        'notice.singleDay': 'History spans only one day; switch to Commits to inspect individual changes.',
        'trend.byDay': 'By day',
        'trend.byCommit': 'By commit',
        'trend.segDay': 'Days',
        'trend.segCommit': 'Commits',
        'trend.rangeDays': 'Range',
        'trend.rangeCommits': 'Commits',
        'trend.daysOption': '{n}d',
        'unit.lines': 'lines',
        'chart.stacked': 'Stacked line-count trend. Focus the chart and use the arrow keys to inspect each point.',
        'chart.line': 'Trend line chart. Focus the chart and use the arrow keys to inspect each point.',
        'dirs.title': 'Directories',
        'dirs.changeRange': 'Change {from} → {to}',
        'dirs.depth1': 'Depth 1',
        'dirs.depth2': 'Depth 2',
        'dirs.colDir': 'Directory',
        'dirs.colLines': 'Lines',
        'dirs.colShare': 'Share',
        'dirs.colChange': 'Change',
        'dirs.colMix': 'Composition',
        'dirs.moreItems': '{count} more',
        'dirs.newBadge': 'NEW',
        'dirs.newTitle': 'Added in range: {lines} lines',
        'dirs.rowTitle': '{path}: {from} → {to} lines',
        'dirs.empty': 'No directories to break down.',
        'dirs.otherExts': 'Unrecognised extensions: {list}',
        'hot.title': 'Most frequently changed files',
        'hot.periodCommits': '{count} commits in range',
        'hot.colFile': 'File',
        'hot.colTouches': 'Touches',
        'hot.colShare': 'Share',
        'hot.touches': '{count}',
        'hot.empty': 'No commits in the selected range.',
        'shareTrend.title': 'Share trend',
        'shareTrend.tooFew': 'Fewer than two data points in the selected range.',
        'concentration.title': 'Concentration',
        'concentration.series': 'Top {topN} files',
        'concentration.start': 'start {base}',
        'footer.commits': '{count} commits',
        'footer.updatedAt': 'Updated {time}',
        'footer.worktree': '{count} worktree',
        'footer.worktrees': '{count} worktrees',
      },
      zh: {
        title: 'One More Line',
        'guide.description': '盯住代码膨胀与失衡：趋势、目录漂移与热点',
        'locale.code': 'zh-CN',
        'bucket.lang': '语言',
        'bucket.otherLang': '其他语言',
        'bucket.docs': '文档',
        'bucket.config': '配置',
        'bucket.other': '未识别',
        'action.refresh': '刷新',
        'action.rescan': '重新扫描',
        'state.noWorkspace': '这个会话还没有工作区目录。',
        'state.invalidPath': '这个工作区路径不存在，可能被移动或改名了。',
        'state.notRepo': '工作区目录不是 git 仓库。',
        'state.loadFailed': '读取失败：{error}',
        'state.unknownError': '未知错误',
        'state.emptyResponse': '空响应',
        'state.missingRepos': '响应缺少 repos',
        'state.scanning': '正在扫描 git 历史…',
        'state.scanFailed': '扫描失败：{error}',
        'state.updating': '更新中…',
        'state.noData': '所选期间没有数据。',
        'repo.tag.submodule': ' · 子模块',
        'repo.tag.worktree': ' · 工作树',
        'repo.tag.worktrees': ' · 工作树 {count}',
        'repo.group.root': '主仓库',
        'repo.group.submodule': '子模块',
        'repo.submodulesUninit': '子模块未初始化：{list}',
        'kpi.total': '总行数',
        'kpi.totalHint': '所有计入的文本文件行数：代码 + 文档 + 配置 + 未识别',
        'kpi.deltaDay': '较上一日',
        'kpi.deltaCommit': '较上一提交',
        'kpi.codeShare': '代码占比',
        'kpi.codeShareHint': '语言类（编程 + 标记语言）行数 ÷ 总行数；不区分生成与手写',
        'kpi.docsShare': '文档占比',
        'kpi.docsShareHint': '文档类行数 ÷ 总行数',
        'kpi.lines': '{count} 行',
        'notice.partial': '首扫超出时间预算：已覆盖 {analysed}/{requested} 个数据点，刷新继续',
        'notice.truncatedDays': '范围：最近 {shown} 天（历史共 {total} 天，可在「范围」里放宽）',
        'notice.truncatedCommits': '范围：最近 {shown} 个提交（历史共 {total} 个，可在「提交数」里放宽）',
        'notice.singleDay': '历史只有一天，切到按提交看每次变化',
        'trend.byDay': '按日期',
        'trend.byCommit': '按提交',
        'trend.segDay': '按日',
        'trend.segCommit': '按提交',
        'trend.rangeDays': '范围',
        'trend.rangeCommits': '提交数',
        'trend.daysOption': '{n}天',
        'unit.lines': '行',
        'chart.stacked': '行数堆叠趋势。聚焦图表后可用方向键逐点查看。',
        'chart.line': '趋势折线图。聚焦图表后可用方向键逐点查看。',
        'dirs.title': '目录',
        'dirs.changeRange': '变化 {from} → {to}',
        'dirs.depth1': '一级',
        'dirs.depth2': '二级',
        'dirs.colDir': '目录',
        'dirs.colLines': '行数',
        'dirs.colShare': '占比',
        'dirs.colChange': '变化',
        'dirs.colMix': '构成',
        'dirs.moreItems': '其余 {count} 项',
        'dirs.newBadge': '新',
        'dirs.newTitle': '期间新增：{lines} 行',
        'dirs.rowTitle': '{path}：{from} → {to} 行',
        'dirs.empty': '没有可分解的目录。',
        'dirs.otherExts': '未识别后缀：{list}',
        'hot.title': '改动最频繁的文件',
        'hot.periodCommits': '期间 {count} 次提交',
        'hot.colFile': '文件',
        'hot.colTouches': '改了几次',
        'hot.colShare': '占提交',
        'hot.touches': '{count}',
        'hot.empty': '所选期间没有提交',
        'shareTrend.title': '占比趋势',
        'shareTrend.tooFew': '所选期间不足两个数据点',
        'concentration.title': '集中度',
        'concentration.series': '前 {topN} 个文件',
        'concentration.start': '期初 {base}',
        'footer.commits': '{count} 个提交',
        'footer.updatedAt': '更新于 {time}',
        'footer.worktree': '工作树 {count}',
        'footer.worktrees': '工作树 {count}',
      },
    };

    function createFallbackTranslate(lang) {
      const dict = LOCALES[lang] || LOCALES.en;
      return function translate(key, params) {
        const template = Object.prototype.hasOwnProperty.call(dict, key)
          ? dict[key]
          : (Object.prototype.hasOwnProperty.call(LOCALES.en, key) ? LOCALES.en[key] : key);
        if (!params) return template;
        return template.replace(/\{(\w+)\}/g, (match, name) => (
          Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
        ));
      };
    }

    const FALLBACK_T = createFallbackTranslate('en');

    const numberFormats = {
      'en-US': new Intl.NumberFormat('en-US'),
      'zh-CN': new Intl.NumberFormat('zh-CN'),
    };
    const formattersFor = (localeCode) => {
      const code = numberFormats[localeCode] ? localeCode : 'en-US';
      const nf = numberFormats[code];
      const fmt = (value) => nf.format(Math.round(Number(value) || 0));
      const signed = (value) => (value > 0 ? `+${fmt(value)}` : value < 0 ? `−${fmt(-value)}` : '±0');
      const timeLabel = (ms) => {
        const stamp = Number(ms);
        if (!Number.isFinite(stamp)) return '—';
        try {
          return new Date(stamp).toLocaleTimeString(code, { hour: '2-digit', minute: '2-digit' });
        } catch {
          return '—';
        }
      };
      /** "12/10 15:44" for a commit row; empty when the stamp is unusable. */
      const stamp = (ms) => {
        const value = Number(ms);
        if (!Number.isFinite(value) || value <= 0) return '';
        try {
          return new Date(value).toLocaleString(code, {
            month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
          });
        } catch {
          return '';
        }
      };
      return { fmt, signed, timeLabel, stamp };
    };

    const pct = (part, whole) => {
      const value = whole > 0 ? (part * 100) / whole : 0;
      if (value > 0 && value < 0.5) return '<1%';
      return `${Math.round(value)}%`;
    };
    /** Share as a 0..1 fraction with one decimal, for drift and line charts. */
    const sharePct = (value) => `${((Number(value) || 0) * 100).toFixed(1)}%`;
    /** Drift delta in percentage points, e.g. "+1.6pt". */
    const pointDelta = (value) => {
      const points = (Number(value) || 0) * 100;
      if (Math.abs(points) < 0.05) return '0.0pt';
      return `${points > 0 ? '+' : '−'}${Math.abs(points).toFixed(1)}pt`;
    };
    /** Percent label for a 0..1 share: whole numbers stay whole, halves keep a decimal. */
    const percent = (value) => {
      const points = Math.round((Number(value) || 0) * 1000) / 10;
      return `${Number.isInteger(points) ? points : points.toFixed(1)}%`;
    };
    const sumBuckets = (buckets) => Object.values(buckets || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
    /** Two decimals is enough for path data and keeps the DOM small. */
    const n2 = (value) => Math.round(Number(value) * 100) / 100;
    const gradientKey = (key) => String(key).replace(/[^a-z0-9]+/gi, '-');
    const compactFormats = new Map();
    function compact(value, locale, digits = 2) {
      const key = locale + digits;
      if (!compactFormats.has(key)) compactFormats.set(key, new Intl.NumberFormat(locale, {
        notation: 'compact', maximumFractionDigits: digits,
      }));
      return compactFormats.get(key).format(value);
    }

    // Measure the full string even when its compact alternative is displayed.
    function Count({ value, locale, text }) {
      const probe = useRef(null);
      const [short, setShort] = useState(false);
      const [exact, setExact] = useState(false);
      React.useLayoutEffect(() => {
        const node = probe.current;
        const measure = () => setShort(node.scrollWidth > node.clientWidth);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
      }, [text]);
      return h('span', { className: 'oml-count' },
        h('span', { ref: probe, className: 'oml-probe', 'aria-hidden': true }, text),
        short ? h('button', { type: 'button', 'aria-label': text, 'aria-expanded': exact,
          onClick: () => setExact(!exact), onBlur: () => setExact(false),
        }, exact ? text : compact(value, locale)) : text);
    }

    // ── colour ────────────────────────────────────────────────────────────────
    /**
     * Linguist colours are chosen for GitHub's white language bar and include
     * near-black entries (JSON is #292929). Lift those so a slice stays visible
     * on the dark theme without inventing a palette of our own.
     */
    function readable(hex) {
      if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return '#7a8a99';
      const value = parseInt(hex.slice(1), 16);
      let r = (value >> 16) & 255;
      let g = (value >> 8) & 255;
      let b = value & 255;
      const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (luminance >= 0.3) return hex;
      const lift = Math.min(0.72, (0.3 - luminance) / 0.3 + 0.35);
      r = Math.round(r + (255 - r) * lift);
      g = Math.round(g + (255 - g) * lift);
      b = Math.round(b + (255 - b) * lift);
      return `rgb(${r}, ${g}, ${b})`;
    }

    /** Bucket colours from the payload, with local defaults for old payloads. */
    function bucketPalette(data) {
      const palette = Object.assign({}, CAT_COLORS);
      const list = data && Array.isArray(data.buckets) ? data.buckets : [];
      for (const bucket of list) {
        if (bucket && Object.prototype.hasOwnProperty.call(CAT_COLORS, bucket.key) && typeof bucket.color === 'string') {
          palette[bucket.key] = bucket.color;
        }
      }
      return palette;
    }

    /** Stack order: top languages, the folded tail, then the three buckets. */
    function buildStack(repo, palette, t) {
      const languages = (Array.isArray(repo.languages) ? repo.languages : []).filter((item) => item && item.lines > 0);
      const top = languages.slice(0, MAX_LANGS);
      const entries = top.map((item) => ({
        kind: 'lang', key: `lang:${item.name}`, label: item.name, color: readable(item.color),
      }));
      if (languages.length === 0 && Number(repo.buckets && repo.buckets.lang) > 0) {
        entries.push({ kind: 'bucket', key: 'lang', label: t('bucket.lang'), color: palette.lang || CAT_COLORS.lang });
      } else {
        const topLines = top.reduce((sum, item) => sum + item.lines, 0);
        const langTotal = Number(repo.buckets && repo.buckets.lang) || languages.reduce((sum, item) => sum + item.lines, 0);
        const rest = langTotal - topLines;
        if (languages.length > MAX_LANGS && rest > 0) {
          entries.push({ kind: 'rest', key: 'lang:*', label: t('bucket.otherLang'), color: REST_COLOR, top: top.map((item) => item.name) });
        }
      }
      for (const key of ['docs', 'config', 'other']) {
        entries.push({ kind: 'bucket', key, label: t(`bucket.${key}`), color: palette[key] || CAT_COLORS[key] });
      }
      return entries;
    }

    /** Value of one stack slice in a normalized row. */
    function stackValue(row, entry) {
      if (entry.kind === 'lang') return (row.langs && row.langs[entry.label]) || 0;
      if (entry.kind === 'rest') {
        const langTotal = (row.buckets && row.buckets.lang) || 0;
        const top = entry.top.reduce((sum, name) => sum + ((row.langs && row.langs[name]) || 0), 0);
        return Math.max(0, langTotal - top);
      }
      return (row.buckets && row.buckets[entry.key]) || 0;
    }

    /** Compact names for the languages that fill the Mix column. */
    const SHORT_NAMES = {
      TypeScript: 'TS', JavaScript: 'JS', Markdown: 'MD', Python: 'Py', Ruby: 'RB',
      'Objective-C': 'ObjC', 'Jupyter Notebook': 'IPYNB', reStructuredText: 'RST', AsciiDoc: 'ADOC',
      PowerShell: 'PS', Batchfile: 'BAT', Dockerfile: 'Docker', 'Protocol Buffer': 'Proto',
      GraphQL: 'GQL', Text: 'TXT',
    };
    const shortName = (name) => SHORT_NAMES[name] || name;

    /** What one directory is made of, largest first: its languages, then the buckets. */
    function composition(row, palette, t) {
      const total = rowTotal(row);
      if (!(total > 0)) return [];
      const languages = (Array.isArray(row.langs) ? row.langs : [])
        .filter((item) => item && item.lines > 0)
        .map((item) => ({ key: `lang:${item.name}`, label: item.name, color: readable(item.color), value: item.lines }));
      const buckets = ['docs', 'config', 'other']
        .map((key) => ({ key, label: t(`bucket.${key}`), color: palette[key] || CAT_COLORS[key], value: (row.buckets && row.buckets[key]) || 0 }))
        .filter((item) => item.value > 0);
      return languages.concat(buckets).sort((a, b) => b.value - a.value);
    }

    const rowTotal = (row) => (typeof row.total === 'number' ? row.total : sumBuckets(row.buckets));

    /** SeriesRow and DirRow carry `langs` in two shapes; normalize both. */
    function normalizeRow(row) {
      const langs = Array.isArray(row.langs)
        ? Object.fromEntries(row.langs.map((item) => [item.name, item.lines]))
        : (row.langs || {});
      return {
        key: row.key,
        at: row.at,
        subject: row.subject,
        total: rowTotal(row),
        buckets: row.buckets || {},
        langs,
        topShare: Number(row.topShare) || 0,
      };
    }

    const shareOf = (row, key) => {
      const total = rowTotal(row);
      return total > 0 ? ((row.buckets && row.buckets[key]) || 0) / total : 0;
    };

    /** Line-chart ceiling: the smallest round step that covers the peak. */
    function niceMax(peak) {
      if (!(peak > 0)) return 0.1;
      const steps = [0.02, 0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8, 1];
      for (const step of steps) {
        if (peak <= step + 1e-9) return step;
      }
      return 1;
    }

    // ── styles ────────────────────────────────────────────────────────────────
    // One scoped stylesheet rendered as a child of the panel, so unmounting the
    // tab removes it. Classes (not inline styles) keep hover, focus, motion and
    // colour-mix available; every colour except chart artwork is a host token.
    const CSS = `
.oml-root{--oml-accent:var(--dsw-alias-brand-primary-new-colorprimary-new-color);--oml-up:var(--dsw-alias-file-diff-added-marker);--oml-down:var(--dsw-alias-file-diff-deleted-marker);--oml-card:var(--dsw-alias-bg-layer-1);--oml-canvas:color-mix(in srgb,var(--oml-accent) 3%,color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-base)));--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);position:relative;container-type:inline-size;box-sizing:border-box;height:100%;min-width:0;overflow-x:hidden;overflow-y:auto;padding:12px 12px 20px;display:flex;flex-direction:column;gap:10px;background:var(--oml-canvas);color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);font-size:12.5px;line-height:1.45}
.oml-root *,.oml-root *::before,.oml-root *::after{box-sizing:border-box}
.oml-measure{position:absolute;top:0;left:12px;right:12px;height:0;visibility:hidden;pointer-events:none}
.oml-head{display:flex;align-items:center;gap:8px;min-width:0;padding:2px 2px 2px}
.oml-logo{flex:none;width:20px;height:20px;display:grid;place-items:center}
.oml-title{font-size:15px;font-weight:600;letter-spacing:-.01em;white-space:nowrap}
.oml-repo{display:inline-flex;align-items:center;gap:5px;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:11.5px;white-space:nowrap}
.oml-repo>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.oml-repo svg{flex:none;color:var(--dsw-alias-label-tertiary)}
.oml-spacer{flex:1 1 auto;min-width:0}
.oml-iconbtn{flex:none;width:26px;height:26px;display:grid;place-items:center;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color .15s,color .15s}
.oml-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.oml-iconbtn[data-busy] svg{animation:oml-spin .9s linear infinite}
.oml-iconbtn:focus-visible,.oml-seg button:focus-visible,.oml-chip:focus-visible{outline:2px solid var(--oml-accent);outline-offset:1px}
.oml-svg:focus-visible{outline:1.5px solid color-mix(in srgb,var(--oml-accent) 60%,transparent);outline-offset:2px}
.oml-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.oml-kpi{position:relative;min-width:0;padding:10px 12px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md,12px);background:var(--oml-card);display:flex;flex-direction:column;gap:1px}
.oml-kpi--hero{grid-column:span 2;flex-direction:row;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:4px 10px}
.oml-kpi-main{min-width:0;max-width:100%;flex:auto}
.oml-count{display:block;min-width:0;position:relative;white-space:normal;overflow-wrap:anywhere}
.oml-probe{position:absolute;inset:0;visibility:hidden;overflow:hidden;white-space:nowrap}
.oml-count button,.oml-mix{border:0;padding:0;background:none;color:inherit;font:inherit;text-align:inherit;cursor:pointer}
.oml-count button{text-decoration:underline dotted;text-underline-offset:3px;overflow-wrap:anywhere;max-width:100%}
.oml-root>*{flex-shrink:0}
.oml-kpi-label{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oml-kpi-value{font-size:22px;line-height:1.25;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}
.oml-kpi--hero .oml-kpi-value{font-size:28px}
.oml-kpi-side{margin-left:auto;min-width:0;max-width:100%;display:flex;flex-direction:column;align-items:flex-end;gap:1px;padding-bottom:4px}
.oml-kpi-note{color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap}
.oml-kpi-sub{color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap}
.oml-delta{white-space:normal;overflow-wrap:anywhere;max-width:100%;display:inline-flex;align-items:center;gap:3px;font-size:12.5px;line-height:1.3;font-weight:600;font-variant-numeric:tabular-nums}
.oml-delta--up{color:var(--oml-up)}
.oml-delta--down{color:var(--oml-down)}
.oml-delta--flat{color:var(--dsw-alias-label-tertiary)}
.oml-arrow{flex:none}
.oml-card{position:relative;min-width:0;padding:12px 14px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md,12px);background:var(--oml-card);display:flex;flex-direction:column;gap:10px}
.oml-card-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;min-width:0}
.oml-card-title{font-size:13px;font-weight:600;white-space:nowrap}
.oml-card-note{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:11px}
.oml-stat{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.oml-controls{display:flex;flex-wrap:wrap;gap:6px}
.oml-seg{display:inline-flex;flex:none;gap:2px;padding:2px;border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-interactive-bg-hover)}
.oml-seg button{appearance:none;margin:0;padding:4px 9px;border:0;border-radius:calc(var(--dsw-radius-sm,8px) - 2px);background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:1.2;white-space:nowrap;cursor:pointer;transition:background-color .15s,color .15s,box-shadow .15s}
.oml-seg button:hover{color:var(--dsw-alias-label-primary)}
.oml-seg button[aria-pressed=true]{background:var(--oml-card);color:var(--dsw-alias-label-primary);font-weight:600;box-shadow:0 0 0 1px var(--dsw-alias-border-l2)}
.oml-drift{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.oml-plot{position:relative;min-width:0}
.oml-svg{display:block;max-width:100%;overflow:visible;border-radius:4px}
.oml-svg text{font-family:inherit;font-variant-numeric:tabular-nums}
.oml-axis{font-size:10px;fill:var(--dsw-alias-label-tertiary)}
.oml-grid{stroke:var(--dsw-alias-border-l1);stroke-width:1;stroke-dasharray:2 3}
.oml-base{stroke:var(--dsw-alias-border-l2);stroke-width:1}
.oml-bar{transform-box:fill-box;transform-origin:50% 100%;animation:oml-grow .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0) * 12ms)}
.oml-band{fill:color-mix(in srgb,var(--oml-accent) 9%,transparent)}
.oml-scrim{fill:var(--oml-card);opacity:.5;pointer-events:none}
.oml-seam{stroke:var(--oml-card);stroke-width:.75;opacity:.55;pointer-events:none}
.oml-hit{fill:transparent;cursor:crosshair}
.oml-line{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:0;animation:oml-draw .8s ease-out both}
.oml-point{stroke:var(--oml-card);stroke-width:1.5}
.oml-cross{stroke:var(--dsw-alias-border-l3);stroke-width:1;stroke-dasharray:2 2}
.oml-tip{position:absolute;z-index:20;pointer-events:none;min-width:0;max-width:100%;padding:10px 12px 11px;border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-tooltip-bg);color:var(--dsw-alias-tooltip-label);box-shadow:var(--dsw-shadow-lv3,0 12px 32px rgba(0,0,0,.2));font-size:11.5px;line-height:1.35;animation:oml-tip-in .14s ease-out both}
.oml-tip-caret{position:absolute;width:10px;height:10px;background:inherit;transform:rotate(45deg)}
.oml-tip-caret[data-side=left]{left:-5px}
.oml-tip-caret[data-side=right]{right:-5px}
.oml-tip-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;color:var(--dsw-alias-hovercard-label-secondary);font-size:11px}
.oml-tip-title{min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:600;white-space:nowrap}
.oml-tip-meta{min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-hovercard-label-tertiary);white-space:nowrap;font-variant-numeric:tabular-nums}
.oml-tip-sub{margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-hovercard-label-secondary);font-size:11px}
.oml-tip-total{display:flex;flex-wrap:wrap;align-items:baseline;gap:1px 5px;margin-top:2px}
.oml-tip-num{font-size:18px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.oml-tip-unit{color:var(--dsw-alias-hovercard-label-tertiary);font-size:11px}
.oml-tip-delta{display:inline-flex;align-items:center;gap:3px;margin-left:auto;font-weight:600;font-variant-numeric:tabular-nums}
.oml-tip-delta--up{color:var(--dsw-alias-state-success-secondary)}
.oml-tip-delta--down{color:var(--dsw-alias-state-error-secondary)}
.oml-tip-bar{display:flex;height:3px;margin:7px 0 7px;overflow:hidden}
.oml-tip-bar>i{display:block;height:100%}
.oml-tip-rows{display:grid;grid-template-columns:8px minmax(0,1fr) auto 34px;column-gap:7px;row-gap:3px;align-items:center}
.oml-tip-rows--3{grid-template-columns:8px minmax(0,1fr) auto}
.oml-tip-rows>i,.oml-tip-rows>span{min-width:0}
.oml-tip-sw{width:8px;height:8px;border-radius:2.5px}
.oml-tip-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-hovercard-label-secondary)}
.oml-tip-val{text-align:right;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
.oml-tip-pct{text-align:right;color:var(--dsw-alias-hovercard-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap}
.oml-legend{display:flex;flex-wrap:wrap;gap:4px 12px}
.oml-legend-item{display:inline-flex;align-items:center;gap:5px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5;white-space:nowrap;transition:color .15s,opacity .15s}
.oml-legend-item:hover,.oml-legend-item[data-on=true]{color:var(--dsw-alias-label-primary)}
.oml-legend-item[data-off=true]{opacity:.4}
.oml-dot{flex:none;width:8px;height:8px;border-radius:3px}
.oml-legend-pct{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.oml-table{width:100%;border-collapse:collapse;font-size:11.5px;table-layout:fixed}
.oml-table th{padding:5px 8px 6px;text-align:left;font-size:11px;font-weight:500;color:var(--dsw-alias-label-tertiary);white-space:nowrap;background:var(--dsw-alias-interactive-bg-hover)}
.oml-table th.oml-num{text-align:right}
.oml-table th:first-child{border-radius:var(--dsw-radius-sm,8px) 0 0 var(--dsw-radius-sm,8px)}
.oml-table th:last-child{border-radius:0 var(--dsw-radius-sm,8px) var(--dsw-radius-sm,8px) 0}
.oml-table td{padding:7px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:middle}
.oml-table tbody tr:last-child td{border-bottom:0}
.oml-table tbody tr:hover{background:var(--dsw-alias-interactive-bg-hover)}
.oml-num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.oml-lines{font-weight:600}
.oml-cell{display:flex;align-items:center;gap:6px;min-width:0}
.oml-path{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:11px}
.oml-path--dir{color:var(--dsw-alias-label-tertiary)}
.oml-path--file{color:var(--dsw-alias-label-primary);font-weight:600}
.oml-rank{flex:none;width:16px;color:var(--dsw-alias-label-tertiary);font-size:10.5px;font-variant-numeric:tabular-nums}
.oml-rank--top{color:var(--oml-accent);font-weight:600}
.oml-badge{flex:none;padding:0 5px;border-radius:4px;font-size:9.5px;font-weight:600;line-height:15px;color:var(--oml-accent);background:color-mix(in srgb,var(--oml-accent) 12%,transparent)}
.oml-change{display:flex;flex-wrap:wrap;justify-content:flex-end;column-gap:5px;font-weight:600}
.oml-pt{font-size:10.5px;font-weight:400}
.oml-up{color:var(--oml-up)}
.oml-down{color:var(--oml-down)}
.oml-muted{color:var(--dsw-alias-label-tertiary)}
.oml-mix{position:relative;width:100%;display:block;min-height:26px}
.oml-mix:focus-visible{outline:2px solid var(--oml-accent)}
.oml-mix .oml-tip{text-align:left}
.oml-mix .oml-tip-title{white-space:normal;overflow-wrap:anywhere}
.oml-table--dirs td:last-child{padding-block:2px}
.oml-table--dirs .oml-num{white-space:normal;overflow-wrap:anywhere}
.oml-table--dirs .oml-change{row-gap:1px}
.oml-change span{min-width:0}
.oml-pt{white-space:nowrap}
.oml-langs{display:flex;align-items:center;gap:8px;min-width:0;overflow:hidden}
.oml-lang{flex:0 1 auto;min-width:0;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.oml-lang-name{min-width:0;white-space:normal;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}
.oml-lang-pct{flex:none;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.oml-lang-more{flex:none;color:var(--dsw-alias-label-tertiary);font-size:10.5px;font-variant-numeric:tabular-nums}
.oml-mix .oml-tip{top:calc(100% + 4px);right:0;left:auto;width:236px;max-width:none}
.oml-mix--up .oml-tip{top:auto;bottom:calc(100% + 4px)}
.oml-notice{display:flex;align-items:flex-start;gap:6px;padding:6px 8px;border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-state-warn-tertiary);color:var(--dsw-alias-state-warn-label);font-size:11px;line-height:1.5}
.oml-info{flex:none;margin-top:2px}
.oml-state{padding:18px 12px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12px}
.oml-mono{font-family:var(--ds-font-family-code,ui-monospace,monospace);font-size:11px;color:var(--dsw-alias-label-tertiary);word-break:break-all}
.oml-chips{display:flex;flex-direction:column;gap:4px;min-width:0}
.oml-chip-group{display:flex;align-items:center;gap:6px;min-width:0}
.oml-chip-kind{color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap}
.oml-chip{appearance:none;margin:0;padding:3px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:1.4;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;transition:background-color .15s,color .15s}
.oml-chip:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.oml-chip[aria-pressed=true]{background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary);font-weight:600}
.oml-footer{display:flex;flex-wrap:wrap;gap:4px 12px;padding:0 4px;color:var(--dsw-alias-label-tertiary);font-size:11px}
@keyframes oml-grow{from{transform:scaleY(0)}to{transform:none}}
@keyframes oml-draw{from{stroke-dashoffset:1;opacity:0}12%{opacity:1}to{stroke-dashoffset:0;opacity:1}}
@keyframes oml-tip-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes oml-spin{to{transform:rotate(360deg)}}
@container (max-width:520px){.oml-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.oml-drift{grid-template-columns:minmax(0,1fr)}}
@container (max-width:540px){
  .oml-table th,.oml-table td{padding-inline:4px}
  .oml-table--dirs,.oml-table--dirs thead,.oml-table--dirs tbody{display:block}
  .oml-table--dirs colgroup,.oml-table--dirs th:nth-child(n+4){display:none}
  .oml-table--dirs tr{display:grid;grid-template-columns:minmax(0,1fr) 8.5em 4.6em;align-items:center}
  .oml-table--dirs thead tr{border-radius:6px;background:var(--dsw-alias-interactive-bg-hover)}
  .oml-table--dirs th{background:none}
  .oml-table--dirs tbody tr{padding:6px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}
  .oml-table--dirs td{min-width:0;border:0;padding-block:1px}
  .oml-table--dirs td:nth-child(4){grid-area:2/2/3/4}
  .oml-table--dirs td:nth-child(5){grid-area:2/1/3/2}
  .oml-mix .oml-tip{left:0;right:auto}
  .oml-langs{gap:4px;font-size:11px}
  .oml-lang-name{line-height:1.25}
  .oml-lang .oml-dot{display:none}
  .oml-table--dirs tr{position:relative}
  .oml-table--dirs .oml-mix{position:static}
  .oml-table--dirs .oml-mix .oml-tip{max-width:100%}
  .oml-table:not(.oml-table--dirs) col:nth-child(2){width:60px!important}
  .oml-table:not(.oml-table--dirs) col:last-child{width:48px!important}
  .oml-table:not(.oml-table--dirs) col:first-child{width:auto!important}
  .oml-path:has(.oml-path--dir){display:flex}
  .oml-path--dir{min-width:0;overflow:hidden;text-overflow:ellipsis}
  .oml-path--file{flex:none;max-width:100%;overflow:hidden;text-overflow:ellipsis}
  .oml-seg button{min-height:30px}
}
@media (prefers-reduced-motion:reduce){.oml-bar,.oml-line,.oml-tip,.oml-iconbtn[data-busy] svg{animation:none}}
`;

    // ── width ─────────────────────────────────────────────────────────────────
    /**
     * The pane is user-resizable, so the charts need the real content width:
     * a viewBox-only SVG would shrink the bars instead of giving them room.
     * The probe is a zero-height element stretched across the content box.
     */
    function useContentWidth() {
      const ref = useRef(null);
      const [width, setWidth] = useState(0);
      useEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        const apply = (value) => {
          const next = Math.round(Number(value) || 0);
          if (next > 0) setWidth((previous) => (previous === next ? previous : next));
        };
        if (typeof node.getBoundingClientRect === 'function') {
          const rect = node.getBoundingClientRect();
          if (rect && rect.width) apply(rect.width);
        }
        const Observer = typeof ResizeObserver === 'function' ? ResizeObserver : null;
        if (!Observer) return undefined;
        const observer = new Observer((entries) => {
          if (!entries || !entries.length) return;
          const entry = entries[0];
          if (entry && entry.contentRect) apply(entry.contentRect.width);
        });
        observer.observe(node);
        return () => observer.disconnect();
      }, []);
      return [ref, width];
    }

    // ── icons ─────────────────────────────────────────────────────────────────
    /** Direction triangle; a font glyph would render as an emoji on some hosts. */
    function arrow(direction) {
      const d = direction > 0
        ? 'M4 1.4 7.2 6.6H.8Z'
        : direction < 0
          ? 'M4 6.6.8 1.4h6.4Z'
          : 'M1 3.3h6v1.4H1Z';
      return h('svg', { className: 'oml-arrow', width: 8, height: 8, viewBox: '0 0 8 8', 'aria-hidden': true, focusable: 'false' },
        h('path', { d, fill: 'currentColor' }));
    }

    function refreshIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' },
        h('path', { d: 'M13.4 8a5.4 5.4 0 1 1-1.6-3.8' }),
        h('path', { d: 'M12.1 1.7v2.7H9.4' }));
    }

    function branchIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' },
        h('circle', { cx: 4.5, cy: 3.5, r: 1.6 }),
        h('circle', { cx: 4.5, cy: 12.5, r: 1.6 }),
        h('circle', { cx: 11.5, cy: 6, r: 1.6 }),
        h('path', { d: 'M4.5 5.1v5.8M11.5 7.6c0 2.2-2.2 2.9-7 3' }));
    }

    function infoIcon() {
      return h('svg', { className: 'oml-info', width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': true, focusable: 'false' },
        h('circle', { cx: 8, cy: 8, r: 6.2 }),
        h('path', { d: 'M8 7.3v3.5M8 4.9v.1' }));
    }

    // ── tooltip ───────────────────────────────────────────────────────────────
    /**
     * The hover read-out, laid out as a small table: header, total with the
     * change against the previous point, a composition strip, then one row per
     * slice (swatch, name, lines, share). Rows arrive sorted by size. A caret
     * on the edge facing the point ties the box to what it describes.
     */
    function ChartTooltip({ style, caret, title, meta, sub, total, unit, delta, bar, rows }) {
      return h('div', { className: 'oml-tip', style, role: 'tooltip' },
        caret ? h('i', { key: 'caret', className: 'oml-tip-caret', 'data-side': caret.side, style: { top: caret.top } }) : null,
        h('div', { className: 'oml-tip-head' },
          h('span', { className: 'oml-tip-title' }, title),
          meta ? h('span', { className: 'oml-tip-meta' }, meta) : null),
        sub ? h('div', { className: 'oml-tip-sub' }, sub) : null,
        total === null || total === undefined
          ? null
          : h('div', { className: 'oml-tip-total' },
            h('span', { className: 'oml-tip-num' }, total),
            unit ? h('span', { className: 'oml-tip-unit' }, unit) : null,
            delta
              ? h('span', { className: `oml-tip-delta oml-tip-delta--${delta.tone}` },
                arrow(delta.tone === 'up' ? 1 : -1), h('span', null, delta.text))
              : null),
        bar
          ? h('div', { className: 'oml-tip-bar' }, bar.map((segment) =>
            h('i', { key: segment.key, style: { width: `${segment.share}%`, background: segment.color } })))
          : null,
        h('div', { className: rows.some((row) => row.pct) ? 'oml-tip-rows' : 'oml-tip-rows oml-tip-rows--3' },
          rows.map((row) => [
            h('i', { key: `${row.key}:sw`, className: 'oml-tip-sw', style: { background: row.color } }),
            h('span', { key: `${row.key}:label`, className: 'oml-tip-label' }, row.label),
            h('span', { key: `${row.key}:value`, className: 'oml-tip-val' }, row.value),
            row.pct ? h('span', { key: `${row.key}:pct`, className: 'oml-tip-pct' }, row.pct) : null,
          ])));
    }

    /**
     * Tooltip box for a point at `center`: beside it on the right when that
     * fits, otherwise on the left, otherwise on the far side so the point it
     * describes stays visible. A box under 200px cannot hold one row of name,
     * lines and share, so it only shrinks below that when the plot does.
     */
    function tipLeft(center, anchor, w) {
      const tipW = Math.min(w, Math.max(Math.min(TIP_WIDTH, w), 200));
      const right = center + anchor;
      const left = center - anchor - tipW;
      // `caret` names the box edge that faces the point; null when the box had
      // to go where it covers it.
      let x;
      let caret = 'left';
      if (right + tipW <= w) x = right;
      else if (left >= 0) { x = left; caret = 'right'; }
      else { x = center < w / 2 ? w - tipW : 0; caret = null; }
      // Percentages of the plot, not px: they stay aligned with the drawing even
      // in the degenerate case where the SVG had to scale down to fit.
      return { left: `${(x / w) * 100}%`, width: `${(tipW / w) * 100}%`, caret };
    }

    /** Arrow-key stepping shared by both charts; returns the next index or null. */
    function stepIndex(key, current, last) {
      if (key === 'ArrowRight' || key === 'ArrowDown') return Math.min(last, current + 1);
      if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(0, current - 1);
      if (key === 'Home') return 0;
      if (key === 'End') return last;
      if (key === 'Escape') return -1;
      return null;
    }

    // ── stacked bars ──────────────────────────────────────────────────────────
    function boxPath(x, y, width, height) {
      return `M${n2(x)},${n2(y)}h${n2(width)}v${n2(height)}h${n2(-width)}Z`;
    }

    /** A slice whose top corners are rounded: the bar's cap. */
    function capPath(x, y, width, height) {
      const r = Math.min(3.5, width / 2, height);
      if (r < 0.8) return boxPath(x, y, width, height);
      return `M${n2(x)},${n2(y + height)}V${n2(y + r)}Q${n2(x)},${n2(y)} ${n2(x + r)},${n2(y)}H${n2(x + width - r)}Q${n2(x + width)},${n2(y)} ${n2(x + width)},${n2(y + r)}V${n2(y + height)}Z`;
    }

    /**
     * A smooth curve through the points as cubic Beziers (Fritsch-Carlson
     * monotone tangents, so it never overshoots the data). Dense series stay
     * polylines: there the eye cannot tell, and the path stays small.
     */
    function smoothPath(points) {
      const n = points.length;
      const line = () => `M${points.map((point) => `${n2(point[0])},${n2(point[1])}`).join(' L')}`;
      if (n < 3 || n > 60) return line();
      const dx = [];
      const slope = [];
      for (let i = 0; i < n - 1; i += 1) {
        dx.push(points[i + 1][0] - points[i][0]);
        slope.push((points[i + 1][1] - points[i][1]) / (dx[i] || 1));
      }
      const tangent = [slope[0]];
      for (let i = 1; i < n - 1; i += 1) {
        tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
      }
      tangent.push(slope[n - 2]);
      for (let i = 0; i < n - 1; i += 1) {
        if (slope[i] === 0) {
          tangent[i] = 0;
          tangent[i + 1] = 0;
          continue;
        }
        const a = tangent[i] / slope[i];
        const b = tangent[i + 1] / slope[i];
        const sum = a * a + b * b;
        if (sum > 9) {
          const k = 3 / Math.sqrt(sum);
          tangent[i] = k * a * slope[i];
          tangent[i + 1] = k * b * slope[i];
        }
      }
      let d = `M${n2(points[0][0])},${n2(points[0][1])}`;
      for (let i = 0; i < n - 1; i += 1) {
        const third = dx[i] / 3;
        d += ` C${n2(points[i][0] + third)},${n2(points[i][1] + tangent[i] * third)} ${n2(points[i + 1][0] - third)},${n2(points[i + 1][1] - tangent[i + 1] * third)} ${n2(points[i + 1][0])},${n2(points[i + 1][1])}`;
      }
      return d;
    }

    function useDismiss(ref, visible, dismiss) {
      useEffect(() => {
        if (!visible) return undefined;
        const outside = (e) => { if (!ref.current?.contains(e.target)) dismiss(); };
        const key = (e) => { if (e.key === 'Escape') dismiss(); };
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', key);
        return () => {
          document.removeEventListener('pointerdown', outside, true);
          document.removeEventListener('keydown', key);
        };
      }, [visible, ref, dismiss]);
    }

    // Coordinates are relative to the hit rectangle, not the entire SVG.
    // Use click for taps: a vertical scroll must not select a data point.
    function useCursor(count, bars) {
      const ref = useRef(null);
      const [hot, setHot] = useState(-1);
      const clear = React.useCallback(() => setHot(-1), []);
      useDismiss(ref, hot >= 0, clear);
      const locate = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const ratio = (event.clientX - rect.left) / rect.width;
        const i = bars ? Math.floor(ratio * count) : Math.round(ratio * (count - 1));
        return Math.max(0, Math.min(count - 1, i));
      };
      const hit = {
        onPointerMove: (e) => { if (e.pointerType === 'mouse') setHot(locate(e)); },
        onPointerLeave: (e) => { if (e.pointerType === 'mouse') clear(); },
        onClick: (e) => {
          const i = locate(e);
          setHot(e.nativeEvent.pointerType !== 'mouse' && hot === i ? -1 : i);
        },
      };
      return { hot, setHot, ref, hit };
    }

    /**
     * Stacked bars, one per snapshot, drawn at the measured width (never scaled
     * from a fixed viewBox). Hovering or focusing the plot spotlights one bar
     * and opens the tooltip beside it; a scrim with a hole dims the rest
     * without touching the bars themselves.
     */
    function StackedChart({ rows, stack, width, rotated, fmt, signed, t, stamp, highlight }) {
      const { hot, setHot, ref, hit } = useCursor(rows.length, true);

      const w = Math.max(160, Math.round(width || 320));
      const height = 196;
      const locale = t('locale.code');
      const padL = 52;
      const padR = 8;
      const padT = 10;
      const padB = rotated ? 36 : 20;
      const plotW = Math.max(24, w - padL - padR);
      const plotH = Math.max(40, height - padT - padB);
      const baseY = padT + plotH;
      const count = rows.length;
      const slot = count ? plotW / count : plotW;
      const barW = Math.min(slot, Math.max(1.5, Math.min(slot * 0.72, 34)));

      // Whatever the hover state does not touch is built once per dataset, so
      // stepping across 400 commits re-renders the band and the tooltip, not a
      // few thousand bar paths.
      const { axes, bars } = useMemo(() => {
        const peak = Math.max(1, ...rows.map((row) => rowTotal(row)));
        const step = Math.pow(10, Math.max(1, String(Math.round(peak)).length - 1)) / 2;
        const top = (Math.floor(peak / step) + 1) * step || 1;

        const ticks = [];
        for (let i = 0; i <= 4; i += 1) {
          const y = baseY - (plotH * i) / 4;
          const value = (top * i) / 4;
          ticks.push(h('line', { key: `grid:${i}`, className: i === 0 ? 'oml-base' : 'oml-grid', x1: padL, y1: n2(y), x2: padL + plotW, y2: n2(y) }));
          ticks.push(h('text', { key: `tick:${i}`, className: 'oml-axis', x: padL - 6, y: n2(y + 3), textAnchor: 'end' }, i === 0 ? '0' : compact(value, locale)));
        }
        const stride = Math.max(1, Math.ceil(count / Math.max(2, Math.floor(plotW / (rotated ? 38 : 52)))));
        rows.forEach((row, index) => {
          if (index % stride !== 0 && index !== count - 1) return;
          // An interior label closer to the last one than its own width goes.
          if (index > 0 && index !== count - 1 && (count - 1 - index) * slot < 46) return;
          const center = padL + slot * index + slot / 2;
          const label = rotated ? String(row.key || '') : String(row.key || '').slice(5);
          if (rotated) {
            const y = baseY + 10;
            ticks.push(h('text', {
              key: `x:${index}`, className: 'oml-axis', x: n2(center), y, textAnchor: 'end',
              transform: `rotate(-40 ${n2(center)} ${y})`,
            }, label));
          } else {
            const first = index === 0;
            const last = index === count - 1;
            ticks.push(h('text', {
              key: `x:${index}`, className: 'oml-axis',
              x: n2(first ? padL : last ? padL + plotW : center), y: baseY + 14,
              textAnchor: first ? 'start' : last ? 'end' : 'middle',
            }, label));
          }
        });

        const columns = rows.map((row, index) => {
          const rawX = padL + slot * index + (slot - barW) / 2;
          // Whole pixels keep the vertical edges of a wide bar crisp.
          const x = barW >= 3 ? Math.round(rawX) : rawX;
          const bw = barW >= 3 ? Math.round(barW) : barW;
          let y = baseY;
          const segments = [];
          for (const entry of stack) {
            const value = stackValue(row, entry);
            if (!value) continue;
            const hgt = (plotH * value) / top;
            y -= hgt;
            segments.push({ entry, y, hgt });
          }
          return h('g', { key: `${index}:${row.key}`, className: 'oml-bar', style: { '--i': Math.min(index, 40) } },
            segments.map((segment, position) => {
              // Each slice tucks a fraction of a pixel under the one above it, so
              // anti-aliasing cannot open a hairline of background between them.
              const last = position === segments.length - 1;
              const overlap = last ? 0 : Math.min(0.7, segment.hgt);
              const sy = segment.y - overlap;
              const sh = segment.hgt + overlap;
              return h('path', {
                key: segment.entry.key,
                d: last ? capPath(x, sy, bw, sh) : boxPath(x, sy, bw, sh),
                fill: segment.entry.color,
                opacity: highlight && highlight !== segment.entry.key ? 0.22 : 1,
              });
            }),
            // A seam between two slices tall enough to show one: TypeScript and
            // TSX share a Linguist colour and would otherwise read as one block.
            bw >= 6
              ? segments.map((segment, position) => {
                const below = segments[position - 1];
                if (!below || segment.hgt < 2 || below.hgt < 2) return null;
                const y = n2(segment.y + segment.hgt);
                return h('line', { key: `seam:${segment.entry.key}`, className: 'oml-seam', x1: x, y1: y, x2: x + bw, y2: y });
              })
              : null);
        });
        return { axes: ticks, bars: columns };
      }, [rows, stack, w, rotated, highlight, locale]);

      if (!count) return null;

      const active = hot >= 0 && hot < count ? hot : -1;
      const bandX = padL + slot * Math.max(0, active);
      const band = active < 0 ? null : h('rect', { key: 'band', className: 'oml-band', x: n2(bandX), y: padT, width: n2(slot), height: plotH, rx: 4 });
      const scrim = active < 0 ? null : h('path', {
        key: 'scrim', className: 'oml-scrim', fillRule: 'evenodd',
        d: `${boxPath(padL, padT, plotW, plotH)}${boxPath(bandX, padT, slot, plotH)}`,
      });

      const onKeyDown = (event) => {
        const next = stepIndex(event.key, active, count - 1);
        if (next === null) return;
        event.preventDefault();
        setHot(next);
      };

      let tip = null;
      if (active >= 0) {
        const row = rows[active];
        const total = rowTotal(row);
        const items = stack
          .map((entry) => ({ entry, value: stackValue(row, entry) }))
          .filter((item) => item.value > 0)
          .sort((a, b) => b.value - a.value);
        const delta = active > 0 ? total - rowTotal(rows[active - 1]) : 0;
        const center = padL + slot * active + slot / 2;
        const place = tipLeft(center, barW / 2 + 10, w);
        tip = h(ChartTooltip, {
          style: { left: place.left, top: `${padT}px`, width: place.width },
          caret: place.caret ? { side: place.caret, top: 26 } : null,
          title: String(row.key || ''),
          meta: rotated ? stamp(row.at * 1000) : null,
          sub: rotated && row.subject ? row.subject : null,
          total: fmt(total),
          unit: t('unit.lines'),
          delta: delta ? { tone: delta > 0 ? 'up' : 'down', text: signed(delta) } : null,
          bar: items.map((item) => ({ key: item.entry.key, color: item.entry.color, share: (item.value * 100) / (total || 1) })),
          rows: items.map((item) => ({
            key: item.entry.key,
            color: item.entry.color,
            label: item.entry.label,
            value: fmt(item.value),
            pct: pct(item.value, total),
          })),
        });
      }

      return h('div', { ref, className: 'oml-plot' },
        h('svg', {
          className: 'oml-svg', viewBox: `0 0 ${w} ${height}`, width: w, height, role: 'img',
          'aria-label': t('chart.stacked'), tabIndex: 0,
          onKeyDown,
          onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) setHot(count - 1); },
          onBlur: () => setHot(-1),
        },
          axes, band, bars, scrim,
          h('rect', {
            className: 'oml-hit', x: padL, y: padT, width: plotW, height: plotH,
            ...hit,
          })),
        tip);
    }

    /**
     * The Mix cell: the largest piece as words (name and share), how many
     * others there are, and the full breakdown in a tooltip when the cell is
     * hovered. A stacked strip asked the reader to decode nine language
     * colours from a few pixels, then to hover each one for its name.
     */
    function DirMix({ row, palette, t, fmt }) {
      const ref = useRef(null);
      const [open, setOpen] = useState(false);
      const [above, setAbove] = useState(false);
      const show = () => {
        const rect = ref.current.getBoundingClientRect();
        const root = ref.current.closest('.oml-root').getBoundingClientRect();
        const below = Math.min(window.innerHeight, root.bottom) - rect.bottom;
        setAbove(below < 260 && rect.top - Math.max(0, root.top) > below);
        setOpen(true);
      };
      const close = React.useCallback(() => setOpen(false), []);
      useDismiss(ref, open, close);
      const items = composition(row, palette, t);
      if (!items.length) return h('span', { className: 'oml-muted' }, '—');
      const total = rowTotal(row);
      const shown = items.slice(0, 1);
      const rest = items.length - shown.length;
      let tip = null;
      if (open) {
        const rows = items.slice(0, 8).map((item) => ({
          key: item.key, color: item.color, label: item.label, value: fmt(item.value), pct: pct(item.value, total),
        }));
        const tail = items.slice(8);
        if (tail.length) {
          const value = tail.reduce((sum, item) => sum + item.value, 0);
          rows.push({ key: 'tail', color: REST_COLOR, label: t('dirs.moreItems', { count: tail.length }), value: fmt(value), pct: pct(value, total) });
        }
        tip = h(ChartTooltip, { title: row.path, total: fmt(total), unit: t('unit.lines'), rows });
      }
      return h('button', {
        ref, type: 'button', 'aria-expanded': open,
        className: above ? 'oml-mix oml-mix--up' : 'oml-mix',
        onPointerEnter: (e) => { if (e.pointerType === 'mouse') show(); },
        onPointerLeave: (e) => { if (e.pointerType === 'mouse') close(); },
        onClick: () => open ? close() : show(), onBlur: close,
      },
        h('div', { className: 'oml-langs' },
          shown.map((item) => h('span', { key: item.key, className: 'oml-lang' },
            h('i', { className: 'oml-dot', style: { background: item.color } }),
            h('span', { className: 'oml-lang-name' }, shortName(item.label)),
            h('span', { className: 'oml-lang-pct' }, pct(item.value, total)))),
          rest > 0 ? h('span', { className: 'oml-lang-more' }, `+${rest}`) : null),
        tip);
    }

    // ── line charts ───────────────────────────────────────────────────────────
    /** Multi-series line chart; two series (docs/config) or one (concentration). */
    function LinePlot({ series, labels, titles, width, height, yFormat, t }) {
      const { hot, setHot, ref, hit } = useCursor(labels.length, false);
      const uid = useRef(`oml${Math.random().toString(36).slice(2, 7)}`).current;

      const w = Math.max(160, Math.round(width || 320));
      const boxH = height || 112;
      const padL = 36;
      const padR = 10;
      const padT = 10;
      const padB = 20;
      const plotW = Math.max(24, w - padL - padR);
      const plotH = Math.max(24, boxH - padT - padB);
      const baseY = padT + plotH;
      const count = labels.length;
      const format = yFormat || percent;

      const { defs, axes, yMax } = useMemo(() => {
        const peak = Math.max(0, ...series.reduce((values, line) => values.concat(line.values), []));
        const max = niceMax(peak);
        const xAt = (index) => padL + (plotW * index) / Math.max(1, count - 1);
        const yAt = (value) => baseY - plotH * Math.min(1, Math.max(0, (value || 0) / (max || 1)));

        const gradients = h('defs', { key: 'defs' }, series.map((line) => h('linearGradient', {
          key: line.key, id: `${uid}-${gradientKey(line.key)}`, x1: 0, y1: 0, x2: 0, y2: 1,
        },
          h('stop', { offset: '0%', stopColor: line.color, stopOpacity: 0.26 }),
          h('stop', { offset: '100%', stopColor: line.color, stopOpacity: 0 }))));

        const ticks = [];
        for (let i = 0; i <= 2; i += 1) {
          const ratio = i / 2;
          const y = baseY - plotH * ratio;
          ticks.push(h('line', { key: `grid:${i}`, className: i === 0 ? 'oml-base' : 'oml-grid', x1: padL, y1: n2(y), x2: padL + plotW, y2: n2(y) }));
          ticks.push(h('text', { key: `tick:${i}`, className: 'oml-axis', x: padL - 6, y: n2(y + 3), textAnchor: 'end' }, format(max * ratio)));
        }
        const stride = Math.max(1, Math.ceil(count / Math.max(2, Math.floor(plotW / 72))));
        const step = plotW / Math.max(1, count - 1);
        labels.forEach((label, index) => {
          if (index % stride !== 0 && index !== count - 1) return;
          // An interior label closer to the last one than its own width goes.
          if (index > 0 && index !== count - 1 && (count - 1 - index) * step < 66) return;
          const first = index === 0;
          const last = index === count - 1;
          ticks.push(h('text', {
            key: `x:${index}`, className: 'oml-axis',
            x: n2(first ? padL : last ? padL + plotW : xAt(index)), y: baseY + 14,
            textAnchor: first ? 'start' : last ? 'end' : 'middle',
          }, label));
        });
        return { defs: gradients, axes: ticks, yMax: max };
      }, [series, labels, w, boxH, format, uid]);

      if (count < 2) return null;

      const xAt = (index) => padL + (plotW * index) / (count - 1);
      const yAt = (value) => baseY - plotH * Math.min(1, Math.max(0, (value || 0) / (yMax || 1)));
      const active = hot >= 0 && hot < count ? hot : -1;

      const marks = series.map((line) => {
        const end = line.values.length - 1;
        const curve = smoothPath(line.values.map((value, index) => [xAt(index), yAt(value)]));
        return h('g', { key: line.key },
          h('path', { d: `${curve} L${n2(xAt(end))},${n2(baseY)} L${n2(xAt(0))},${n2(baseY)} Z`, fill: `url(#${uid}-${gradientKey(line.key)})` }),
          h('path', { className: 'oml-line', d: curve, stroke: line.color, pathLength: 1 }),
          h('circle', { className: 'oml-point', cx: n2(xAt(end)), cy: n2(yAt(line.values[end])), r: 2.6, fill: line.color }),
          active >= 0 && line.values[active] !== undefined
            ? h('circle', { key: 'hot', className: 'oml-point', cx: n2(xAt(active)), cy: n2(yAt(line.values[active])), r: 3.6, fill: line.color })
            : null);
      });

      const onKeyDown = (event) => {
        const next = stepIndex(event.key, active, count - 1);
        if (next === null) return;
        event.preventDefault();
        setHot(next);
      };

      let tip = null;
      if (active >= 0) {
        const place = tipLeft(xAt(active), 12, w);
        tip = h(ChartTooltip, {
          style: { left: place.left, top: `${padT}px`, width: place.width },
          caret: place.caret ? { side: place.caret, top: 'calc(50% - 5px)' } : null,
          title: titles && titles[active] ? titles[active] : labels[active],
          rows: series.map((line) => ({
            key: line.key,
            color: line.color,
            label: line.label,
            value: format(line.values[active]),
            pct: '',
          })),
        });
      }

      return h('div', { ref, className: 'oml-plot' },
        h('svg', {
          className: 'oml-svg', viewBox: `0 0 ${w} ${boxH}`, width: w, height: boxH, role: 'img',
          'aria-label': t('chart.line'), tabIndex: 0,
          onKeyDown,
          onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) setHot(count - 1); },
          onBlur: () => setHot(-1),
        },
          defs, axes,
          active >= 0 ? h('line', { key: 'cross', className: 'oml-cross', x1: n2(xAt(active)), y1: padT, x2: n2(xAt(active)), y2: baseY }) : null,
          marks,
          h('rect', {
            className: 'oml-hit', x: padL, y: padT, width: plotW, height: plotH,
            ...hit,
          })),
        tip);
    }

    // ── small builders ────────────────────────────────────────────────────────
    function cardHead(title, note, controls) {
      return h('div', { className: 'oml-card-head' },
        h('span', { className: 'oml-card-title' }, title),
        note ? h('span', { className: 'oml-card-note' }, note) : null,
        h('span', { className: 'oml-spacer' }),
        controls || null);
    }

    function segment(options, current, onPick, label) {
      return h('div', { className: 'oml-seg', role: 'group', 'aria-label': label || undefined },
        options.map((option) => h('button', {
          key: String(option[0]), type: 'button',
          'aria-pressed': option[0] === current ? 'true' : 'false',
          onClick: () => onPick(option[0]),
        }, option[1])));
    }

    /**
     * One legend chip. It is a pointer affordance only, so it is a plain span:
     * keyboard users step through the chart itself, and a focusable chip would
     * take a click's focus and then drop the spotlight on blur.
     */
    function legendChip(entry, value, onHot) {
      const on = entry.on === true;
      return h('span', {
        key: entry.key, className: 'oml-legend-item',
        'data-on': on ? 'true' : undefined,
        'data-off': entry.off ? 'true' : undefined,
        onPointerEnter: onHot ? () => onHot(entry.key) : undefined,
        onPointerLeave: onHot ? () => onHot(null) : undefined,
      },
        h('i', { className: 'oml-dot', style: { background: entry.color } }),
        h('span', null, entry.label),
        h('span', { className: 'oml-legend-pct' }, value));
    }

    /** Submodule / worktree suffix for the header line. */
    function repoTag(repo, t) {
      if (repo.kind === 'submodule') return t('repo.tag.submodule');
      if (repo.kind && repo.kind !== 'root') return t('repo.tag.worktree');
      if (Array.isArray(repo.worktrees) && repo.worktrees.length > 1) {
        return t('repo.tag.worktrees', { count: repo.worktrees.length });
      }
      return '';
    }

    function repoChips(repos, activeIndex, onPick, t) {
      const groups = [{ key: 'root', items: [] }, { key: 'submodule', items: [] }];
      repos.forEach((item, index) => {
        (item.kind === 'submodule' ? groups[1] : groups[0]).items.push(index);
      });
      const visible = groups.filter((group) => group.items.length);
      if (!visible.length) return null;
      return h('div', { className: 'oml-chips' }, visible.map((group) =>
        h('div', { key: group.key, className: 'oml-chip-group' },
          visible.length > 1 ? h('span', { className: 'oml-chip-kind' }, t(`repo.group.${group.key}`)) : null,
          group.items.map((index) =>
            h('button', {
              key: repos[index].id || `chip:${index}`, type: 'button', className: 'oml-chip',
              'aria-pressed': index === activeIndex ? 'true' : 'false',
              title: repos[index].path || repos[index].name || '',
              onClick: () => onPick(index),
            }, repos[index].name || `repo ${index + 1}`)))));
    }

    // ── view ──────────────────────────────────────────────────────────────────
    const EMPTY_WORKSPACES = () => ({ items: [] });

    function CodeScope(props) {
      const t = typeof props.t === 'function' ? props.t : FALLBACK_T;
      const { fmt, signed, timeLabel, stamp } = formattersFor(t('locale.code'));
      const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : EMPTY_WORKSPACES;
      const workspaces = useWorkspaces((value) => value);
      const sessionId = props.sessionId;

      const path = useMemo(() => {
        const items = (workspaces && workspaces.items) || [];
        const owner = items.find((item) => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId));
        const picked = owner || items[0];
        return picked && picked.path ? picked.path : null;
      }, [workspaces, sessionId]);
      const sourceKey = `${sessionId || ''}\u0000${path || ''}`;

      const [view, setView] = useState('day');
      const [depth, setDepth] = useState(1);
      // Common time windows, in days for the day view and in commits for the
      // commit view: the Host already clamps both, this is only the entry point.
      const [dayRange, setDayRange] = useState(30);
      const [commitRange, setCommitRange] = useState(150);
      const [active, setActive] = useState(0);
      const [tick, setTick] = useState(0);
      // Stack slice spotlighted from the legend; null when none is.
      const [highlight, setHighlight] = useState(null);
      const [state, setState] = useState({ status: 'idle', data: null, error: null, errorCode: null, source: null });
      const autoSwitched = useRef(false);
      const [probeRef, contentWidth] = useContentWidth();

      // One request per (workspace, session, view, refresh token). A workspace
      // or session change resets the panel to a fresh loading state; a refresh
      // or view switch keeps the previous drawing until the new payload lands.
      useEffect(() => {
        const key = `${sessionId || ''}\u0000${path || ''}`;
        if (!path) {
          setState({ status: 'ready', data: null, error: null, errorCode: null, source: null });
          return undefined;
        }
        setState((previous) => (
          previous.source === key && previous.data
            ? { status: 'refreshing', data: previous.data, error: null, errorCode: null, source: previous.source }
            : { status: 'loading', data: null, error: null, errorCode: null, source: null }
        ));
        let cancelled = false;
        const mode = view === 'commit' ? 'commits' : 'days';
        const range = mode === 'commits' ? `&commits=${commitRange}` : `&days=${dayRange}`;
        fetch(`${ROUTE}?path=${encodeURIComponent(path)}&mode=${mode}${range}`, { credentials: 'same-origin' })
          .then((response) => response.json().then(
            (body) => ({ ok: response.ok, body }),
            () => ({ ok: false, body: { ok: false, error: 'invalid-response' } }),
          ))
          .then(({ ok, body }) => {
            if (cancelled) return;
            if (!body || typeof body !== 'object') {
              setState({ status: 'error', data: null, error: null, errorCode: 'empty-response', source: null });
              return;
            }
            if (!ok || body.ok === false) {
              const code = typeof body.error === 'string' ? body.error : 'internal';
              setState({ status: 'error', data: null, error: code, errorCode: code, source: null });
              return;
            }
            if (!Array.isArray(body.repos)) {
              setState({ status: 'error', data: null, error: null, errorCode: 'missing-repos', source: null });
              return;
            }
            setState({ status: 'ready', data: body, error: null, errorCode: null, source: key });
          })
          .catch((error) => {
            if (cancelled) return;
            setState({
              status: 'error', data: null, errorCode: 'internal', source: null,
              error: String((error && error.message) || error),
            });
          });
        return () => { cancelled = true; };
      }, [path, sessionId, view, dayRange, commitRange, tick]);

      // Reset per-workspace UI state when the workspace behind the panel changes.
      useEffect(() => {
        setActive(0);
        setHighlight(null);
        autoSwitched.current = false;
      }, [path, sessionId]);

      // A repository whose whole history fits in one day renders a single day
      // bar; the commit view is the useful one. Switch once, never fight a
      // manual switch back to days.
      useEffect(() => {
        if (autoSwitched.current || view !== 'day') return;
        const data = state.data;
        if (!data || state.source !== sourceKey || !Array.isArray(data.repos) || !data.repos.length) return;
        const current = data.repos[Math.min(active, data.repos.length - 1)];
        if (!current || current.error) return;
        const days = Array.isArray(current.days) ? current.days : [];
        if (days.length === 1 && (Number(current.commitCount) || 0) > 1) {
          autoSwitched.current = true;
          setView('commit');
        }
      }, [state.data, state.source, view, active, sourceKey]);

      // Ignore a payload fetched for a different workspace: the session switch
      // shows the new loading state instead of the previous repository.
      const data = state.data && state.source === sourceKey ? state.data : null;
      const repos = data && Array.isArray(data.repos) ? data.repos : [];
      const activeIndex = repos.length ? Math.min(active, repos.length - 1) : -1;
      const repo = activeIndex >= 0 ? repos[activeIndex] : null;
      const busy = state.status === 'loading' || state.status === 'refreshing';

      const head = h('div', { className: 'oml-head' },
        h('div', { className: 'oml-logo' }, h(CodeScopeGlyph, { size: 18 })),
        h('span', { className: 'oml-title' }, t('title')),
        repo
          ? h('span', { className: 'oml-repo', title: repo.path || '' },
              branchIcon(),
              h('span', null, `${repo.name || ''}${repo.branch ? ` · ${repo.branch}` : ''}${repoTag(repo, t)}`))
          : null,
        h('span', { className: 'oml-spacer' }),
        h('button', {
          type: 'button', className: 'oml-iconbtn', title: t('action.rescan'), 'aria-label': t('action.rescan'),
          'data-busy': busy ? 'true' : undefined,
          onClick: () => setTick((value) => value + 1),
        }, refreshIcon()));

      const shell = (...nodes) => h('div', { className: 'oml-root' },
        h('style', { key: 'css' }, CSS),
        h('div', { key: 'probe', ref: probeRef, className: 'oml-measure', 'aria-hidden': true }),
        head, ...nodes);

      if (!path) return shell(h('div', { className: 'oml-card oml-state' }, t('state.noWorkspace')));

      if (state.status === 'error') {
        if (state.errorCode === 'invalid-path') {
          return shell(
            h('div', { className: 'oml-card oml-state' }, t('state.invalidPath')),
            h('div', { className: 'oml-mono' }, path));
        }
        if (state.errorCode === 'not-a-repository') {
          return shell(
            h('div', { className: 'oml-card oml-state' }, t('state.notRepo')),
            h('div', { className: 'oml-mono' }, path));
        }
        const reason = state.errorCode === 'empty-response'
          ? t('state.emptyResponse')
          : state.errorCode === 'missing-repos'
            ? t('state.missingRepos')
            : (state.error || t('state.unknownError'));
        return shell(
          h('div', { className: 'oml-card oml-state' }, t('state.loadFailed', { error: reason })),
          h('div', { className: 'oml-mono' }, path));
      }

      if (!data) return shell(h('div', { className: 'oml-card oml-state' }, t('state.scanning')));

      if (!repos.length || !repo) {
        return shell(
          h('div', { className: 'oml-card oml-state' }, t('state.notRepo')),
          h('div', { className: 'oml-mono' }, path));
      }
      if (repo.error) return shell(h('div', { className: 'oml-card oml-state' }, t('state.scanFailed', { error: repo.error })));

      const total = Number(repo.total) || sumBuckets(repo.buckets);
      const buckets = repo.buckets || { lang: 0, docs: 0, config: 0, other: 0 };
      const palette = bucketPalette(data);
      const stack = buildStack(repo, palette, t);
      const rows = (view === 'day'
        ? (Array.isArray(repo.days) ? repo.days : [])
        : (Array.isArray(repo.commits) ? repo.commits : [])).map(normalizeRow);
      const headRow = {
        total,
        buckets,
        langs: Object.fromEntries((Array.isArray(repo.languages) ? repo.languages : []).map((item) => [item.name, item.lines])),
      };
      // The probe spans the root's content box; a card takes CARD_INSET of it.
      const chartWidth = contentWidth > 0 ? Math.max(160, contentWidth - CARD_INSET) : 320;

      // KPI ──────────────────────────────────────────────────────────────────
      const previousKnown = rows.length >= 2;
      const delta = Number(repo.dayDelta) || 0;
      const deltaTone = !previousKnown || delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down';
      const hero = h('div', { className: 'oml-kpi oml-kpi--hero', title: t('kpi.totalHint') },
        h('div', { className: 'oml-kpi-main' },
          h('div', { className: 'oml-kpi-label' }, t('kpi.total')),
          h('div', { className: 'oml-kpi-value' }, h(Count, { value: total, locale: t('locale.code'), text: fmt(total) }))),
        h('div', { className: 'oml-kpi-side' },
          h('span', { className: `oml-delta oml-delta--${deltaTone}` },
            previousKnown ? arrow(Math.sign(delta)) : null,
            h('span', null, previousKnown ? signed(delta) : '—')),
          h('div', { className: 'oml-kpi-note' }, view === 'day' ? t('kpi.deltaDay') : t('kpi.deltaCommit'))));
      // The share is the number; the absolute count under it is the context.
      // A meter under a percentage only repeats it.
      const shareTile = (id, label, hint, value, color) => h('div', { key: id, className: 'oml-kpi', title: hint },
        h('div', { className: 'oml-kpi-label' }, h('i', { className: 'oml-dot', style: { background: color } }), h('span', null, label)),
        h('div', { className: 'oml-kpi-value' }, pct(value, total)),
        h('div', { className: 'oml-kpi-sub' }, h(Count, { value, locale: t('locale.code'), text: t('kpi.lines', { count: fmt(value) }) })));

      // Notices ──────────────────────────────────────────────────────────────
      const notices = [];
      const partial = repo.partial;
      if (partial) {
        notices.push(t('notice.partial', { analysed: fmt(partial.analysed), requested: fmt(partial.requested) }));
      }
      const truncated = repo.truncated || {};
      const truncatedDays = truncated.days || null;
      if (truncatedDays && truncatedDays.shown > 0 && truncatedDays.shown < truncatedDays.total) {
        notices.push(t('notice.truncatedDays', { shown: fmt(truncatedDays.shown), total: fmt(truncatedDays.total) }));
      }
      const truncatedCommits = truncated.commits || null;
      if (truncatedCommits && truncatedCommits.shown > 0 && truncatedCommits.shown < truncatedCommits.total) {
        notices.push(t('notice.truncatedCommits', { shown: fmt(truncatedCommits.shown), total: fmt(truncatedCommits.total) }));
      }

      // Trend ────────────────────────────────────────────────────────────────
      const rangeOptions = view === 'day'
        ? [7, 30, 90, 180].map((n) => [n, t('trend.daysOption', { n })])
        : [[50, '50'], [150, '150'], [400, '400']];
      const trendControls = h('div', { className: 'oml-controls' },
        segment([['day', t('trend.segDay')], ['commit', t('trend.segCommit')]], view, setView, view === 'day' ? t('trend.byDay') : t('trend.byCommit')),
        segment(rangeOptions, view === 'day' ? dayRange : commitRange, (value) => {
          if (view === 'day') setDayRange(value);
          else setCommitRange(value);
        }, view === 'day' ? t('trend.rangeDays') : t('trend.rangeCommits')));
      const legend = h('div', { className: 'oml-legend' }, stack.map((entry) => {
        const value = stackValue(headRow, entry);
        if (!value) return null;
        return legendChip({
          key: entry.key, label: entry.label, color: entry.color,
          on: highlight === entry.key,
          off: Boolean(highlight) && highlight !== entry.key,
        }, pct(value, total), setHighlight);
      }));
      const singleDay = view === 'day' && rows.length === 1 && (Number(repo.commitCount) || 0) > 1;
      const trendCard = h('section', { className: 'oml-card' },
        cardHead(view === 'day' ? t('trend.byDay') : t('trend.byCommit'), busy ? t('state.updating') : null, trendControls),
        rows.length
          ? h(StackedChart, { rows, stack, width: chartWidth, rotated: view === 'commit', fmt, signed, t, stamp, highlight })
          : h('div', { className: 'oml-state' }, busy ? t('state.updating') : t('state.noData')),
        legend,
        notices.map((text, index) => h('div', { key: `notice:${index}`, className: 'oml-notice' }, infoIcon(), h('span', null, text))),
        singleDay ? h('div', { className: 'oml-card-note' }, t('notice.singleDay')) : null);

      // Directories ───────────────────────────────────────────────────────────
      // One table for the same directory rows: what is there now, and what it
      // did over the selected range. Two tables listing the same directories
      // twice was the annoying part.
      const drift = repo.drift || {};
      const dirs = repo.dirs && Array.isArray(repo.dirs[depth]) ? repo.dirs[depth] : [];
      const changeRows = drift.depths && Array.isArray(drift.depths[depth]) ? drift.depths[depth] : [];
      const changeByPath = new Map(changeRows.map((row) => [row.path, row]));
      const dirRows = dirs.map((row) => ({
        path: row.path,
        total: Number(row.total) || 0,
        buckets: row.buckets || {},
        langs: row.langs || [],
        change: changeByPath.get(row.path) || null,
      }));
      for (const change of changeRows) {
        if (!dirs.some((row) => row.path === change.path)) {
          dirRows.push({ path: change.path, total: 0, buckets: {}, langs: [], change });
        }
      }
      dirRows.sort((a, b) => b.total - a.total);
      const dirSum = dirRows.reduce((sum, row) => sum + row.total, 0);
      const dirDenom = dirSum > 0 ? dirSum : total;
      const changeFrom = drift.from && drift.from.key ? drift.from.key : null;
      const changeTo = drift.to && drift.to.key ? drift.to.key : null;
      const changeNote = changeFrom && changeTo ? t('dirs.changeRange', { from: changeFrom, to: changeTo }) : null;
      const dirBody = dirRows.length
        ? h('table', { className: 'oml-table oml-table--dirs' },
            h('colgroup', null,
              h('col', { style: { width: '30%' } }),
              h('col', { style: { width: '14%' } }),
              h('col', { style: { width: '10%' } }),
              h('col', { style: { width: '22%' } }),
              h('col', { style: { width: '24%' } })),
            h('thead', null, h('tr', null,
              h('th', null, t('dirs.colDir')),
              h('th', { className: 'oml-num' }, t('dirs.colLines')),
              h('th', { className: 'oml-num' }, t('dirs.colShare')),
              h('th', { className: 'oml-num' }, t('dirs.colChange')),
              h('th', null, t('dirs.colMix')))),
            h('tbody', null, dirRows.map((row) => {
              const change = row.change;
              const lines = change ? Number(change.delta) || 0 : 0;
              const share = change ? Number(change.shareDelta) || 0 : 0;
              const tone = !change || lines === 0 ? 'oml-muted' : lines > 0 ? 'oml-up' : 'oml-down';
              const isNew = change && Number(change.from) === 0 && (Number(change.to) || row.total) > 0;
              return h('tr', { key: row.path },
                h('td', { title: change ? t('dirs.rowTitle', { path: row.path, from: fmt(change.from), to: fmt(change.to) }) : row.path },
                  h('div', { className: 'oml-cell' },
                    h('span', { className: 'oml-path' }, row.path),
                    isNew ? h('span', { className: 'oml-badge', title: t('dirs.newTitle', { lines: fmt(change.to) }) }, t('dirs.newBadge')) : null)),
                h('td', { className: 'oml-num oml-lines' }, h(Count, { value: row.total, locale: t('locale.code'), text: fmt(row.total) })),
                h('td', { className: 'oml-num' }, pct(row.total, dirDenom)),
                h('td', { className: 'oml-num' },
                  change
                    ? h('div', { className: `oml-change ${tone}` },
                        h('span', null, signed(lines)),
                        share ? h('span', { className: 'oml-pt oml-muted' }, pointDelta(share)) : null)
                    : h('span', { className: 'oml-muted' }, '—')),
                h('td', null, h(DirMix, { row, palette, t, fmt })));
            })))
        : h('div', { className: 'oml-state' }, t('dirs.empty'));
      const extensions = Array.isArray(repo.otherExtensions) ? repo.otherExtensions : [];
      const dirCard = h('section', { className: 'oml-card' },
        cardHead(t('dirs.title'), changeNote, segment([[1, t('dirs.depth1')], [2, t('dirs.depth2')]], depth, setDepth, t('dirs.title'))),
        dirBody,
        extensions.length
          ? h('div', { className: 'oml-card-note', title: t('dirs.otherExts', { list: extensions.map((item) => `${item.ext} ${fmt(item.lines)}`).join(' · ') }) },
              t('dirs.otherExts', { list: extensions.map((item) => `${item.ext} ${fmt(item.lines)}`).join(' · ') }))
          : null);

      // Hot files ────────────────────────────────────────────────────────────
      const hot = repo.hotFiles || {};
      const hotFiles = Array.isArray(hot.files) ? hot.files : [];
      const hotCommits = Number(hot.commits) || 0;
      const hotBody = hotFiles.length
        ? h('table', { className: 'oml-table' },
            h('colgroup', null,
              h('col', { style: { width: '64%' } }),
              h('col', { style: { width: '18%' } }),
              h('col', { style: { width: '18%' } })),
            h('thead', null, h('tr', null,
              h('th', null, t('hot.colFile')),
              h('th', { className: 'oml-num' }, t('hot.colTouches')),
              h('th', { className: 'oml-num' }, t('hot.colShare')))),
            h('tbody', null, hotFiles.map((file, index) => {
              // Directory prefix muted, file name strong: the name is what scans.
              const cut = String(file.path || '').lastIndexOf('/') + 1;
              return h('tr', { key: file.path },
                h('td', { title: file.path },
                  h('div', { className: 'oml-cell' },
                    h('span', { className: index < 3 ? 'oml-rank oml-rank--top' : 'oml-rank' }, String(index + 1)),
                    h('span', { className: 'oml-path' },
                      cut ? h('span', { className: 'oml-path--dir' }, file.path.slice(0, cut)) : null,
                      h('span', { className: 'oml-path--file' }, file.path.slice(cut))))),
              h('td', { className: 'oml-num oml-lines' }, t('hot.touches', { count: fmt(file.touches) })),
              h('td', { className: 'oml-num' }, pct(file.touches, hotCommits)));
            })))
        : h('div', { className: 'oml-state' }, t('hot.empty'));
      const hotCard = h('section', { className: 'oml-card' },
        cardHead(t('hot.title'), hotCommits ? t('hot.periodCommits', { count: fmt(hotCommits) }) : null, null),
        hotBody);

      // Share trend ──────────────────────────────────────────────────────────
      const docsValues = rows.map((row) => shareOf(row, 'docs'));
      const configValues = rows.map((row) => shareOf(row, 'config'));
      const xLabels = rows.map((row) => (view === 'day' ? String(row.key || '').slice(5) : String(row.key || '')));
      const xTitles = rows.map((row) => String(row.key || ''));
      const docsLabel = t('bucket.docs');
      const configLabel = t('bucket.config');
      // The two drift cards sit side by side when the pane is wide enough, so
      // the bottom of the panel is not two more full-width charts.
      const driftWidth = contentWidth > 520 ? Math.floor((contentWidth - 10) / 2) - CARD_INSET : chartWidth;
      const shareLegend = rows.length >= 2
        ? h('div', { className: 'oml-legend oml-legend--inline' },
            legendChip({ key: 'docs', label: docsLabel, color: CAT_COLORS.docs }, sharePct(docsValues[docsValues.length - 1])),
            legendChip({ key: 'config', label: configLabel, color: CAT_COLORS.config }, sharePct(configValues[configValues.length - 1])))
        : null;
      const shareTrendCard = h('section', { className: 'oml-card' },
        cardHead(t('shareTrend.title'), null, shareLegend),
        rows.length >= 2
          ? h(LinePlot, {
              series: [
                { key: 'docs', label: docsLabel, color: CAT_COLORS.docs, values: docsValues },
                { key: 'config', label: configLabel, color: CAT_COLORS.config, values: configValues },
              ],
              labels: xLabels, titles: xTitles, width: driftWidth, height: 104, t,
            })
          : h('div', { className: 'oml-state' }, t('shareTrend.tooFew')));

      // Concentration ────────────────────────────────────────────────────────
      const concentration = repo.concentration || {};
      const topN = Number(concentration.topN) || 10;
      const topValues = rows.map((row) => Number(row.topShare) || 0);
      const nowShare = Number.isFinite(Number(concentration.now))
        ? Number(concentration.now)
        : (topValues.length ? topValues[topValues.length - 1] : 0);
      const baseShare = Number(concentration.base);
      const hasBase = Number.isFinite(baseShare) && baseShare > 0;
      const concentrationCard = h('section', { className: 'oml-card' },
        cardHead(t('concentration.title'), rows.length >= 2 && hasBase ? t('concentration.start', { base: sharePct(baseShare) }) : null,
          rows.length >= 2 ? h('span', { className: 'oml-stat' }, sharePct(nowShare)) : null),
        rows.length >= 2
          ? h(LinePlot, {
              series: [{ key: 'top', label: t('concentration.series', { topN }), color: CAT_COLORS.lang, values: topValues }],
              labels: xLabels, titles: xTitles, width: driftWidth, height: 104, t,
            })
          : h('div', { className: 'oml-state' }, t('shareTrend.tooFew')));

      // Footer ───────────────────────────────────────────────────────────────
      const worktrees = Array.isArray(repo.worktrees) ? repo.worktrees.filter((item) => item && item.path) : [];
      const footer = h('div', { className: 'oml-footer' },
        h('span', null, t('footer.commits', { count: fmt(repo.commitCount) })),
        h('span', null, t('footer.updatedAt', { time: timeLabel(data.generatedAt) })),
        worktrees.length ? h('span', null, t(worktrees.length === 1 ? 'footer.worktree' : 'footer.worktrees', { count: worktrees.length })) : null);

      const submodules = Array.isArray(repo.submodulesUninitialised) ? repo.submodulesUninitialised : [];
      const submoduleNote = submodules.length
        ? h('div', { className: 'oml-notice' }, infoIcon(), h('span', null, t('repo.submodulesUninit', { list: submodules.join(' · ') })))
        : null;

      return shell(
        repos.length > 1 ? repoChips(repos, activeIndex, setActive, t) : null,
        submoduleNote,
        h('div', { className: 'oml-kpis' },
          hero,
          shareTile('code', t('kpi.codeShare'), t('kpi.codeShareHint'), buckets.lang || 0, palette.lang || CAT_COLORS.lang),
          shareTile('docs', t('kpi.docsShare'), t('kpi.docsShareHint'), buckets.docs || 0, palette.docs || CAT_COLORS.docs)),
        trendCard,
        dirCard,
        hotCard,
        h('div', { className: 'oml-drift' }, shareTrendCard, concentrationCard),
        footer);
    }

    // ── guide artwork ─────────────────────────────────────────────────────────
    /**
     * The glyph beside the guide entry in the sidebar's add-tab list: a volume
     * profile made of the panel's own stack colours (config, docs, code), so the
     * entry reads as part of the same picture as the chart behind it.
     */
    function CodeScopeGlyph({ size = 24, className }) {
      const bar = (key, x, y, height, color) => h('rect', {
        key, x, y, width: 3.8, height, rx: 1.3, fill: color,
      });
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        className, 'aria-hidden': true, focusable: 'false',
      },
        bar('config', 4.2, 13.4, 8.2, '#8a6f4a'),
        bar('docs', 9.6, 8.6, 13, '#6f8f3f'),
        bar('code', 15, 3.4, 18.2, '#2f6f8f'));
    }

    // ── registration ──────────────────────────────────────────────────────────
    return {
      inject: ['slots', 'sidebarRightTabs', 'locale'],
      apply(ctx) {
        const hasLocale = ctx.locale && typeof ctx.locale.register === 'function' && typeof ctx.locale.bind === 'function';
        if (hasLocale) {
          ctx.effect(
            () => ctx.locale.register(LOCALE_NS, LOCALES),
            'one-more-line:dictionaries',
          );
        }
        const t = hasLocale ? ctx.locale.bind(LOCALE_NS) : FALLBACK_T;

        ctx.effect(
          () => ctx.sidebarRightTabs.register({
            id: TYPE_ID,
            kind: KIND,
            priority: 'extension',
            title: () => t('title'),
            guide: [{
              id: 'open',
              order: 40,
              title: () => t('title'),
              description: () => t('guide.description'),
              icon: CodeScopeGlyph,
            }],
          }),
          'one-more-line:tab-type',
        );

        ctx.effect(
          () => ctx.slots.inject('sidebar.right.pane.tab', () =>
            ctx.slots.register(
              { name: 'sidebar.right.pane.tab', key: TYPE_ID, locale: LOCALE_NS },
              CodeScope,
            )),
          'one-more-line:tab-body',
        );
      },
    };
  },
});
