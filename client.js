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
    const CAT_COLORS = { lang: '#2f6f8f', docs: '#6f8f3f', config: '#8a6f4a', other: '#9a9a9a' };
    const REST_COLOR = '#b9a26a';
    /**
     * A growing directory share is the architectural-tilt signal, so drift
     * reads red when it grows and green when it recedes.
     */
    const DRIFT_UP = '#b03a3a';
    const DRIFT_DOWN = '#2f7d4f';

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
        'bucket.other': 'Other',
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
        'dirs.title': 'Directories',
        'dirs.changeRange': 'Change {from} → {to}',
        'dirs.depth1': 'Depth 1',
        'dirs.depth2': 'Depth 2',
        'dirs.colDir': 'Directory',
        'dirs.colLines': 'Lines',
        'dirs.colShare': 'Share',
        'dirs.colChange': 'Change',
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
        'concentration.summary': 'Top {topN} files: {now}',
        'concentration.summaryWithBase': 'Top {topN} files: {now} (start: {base})',
        'footer.commits': '{count} commits',
        'footer.updatedAt': 'Updated {time}',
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
        'dirs.title': '目录',
        'dirs.changeRange': '变化 {from} → {to}',
        'dirs.depth1': '一级',
        'dirs.depth2': '二级',
        'dirs.colDir': '目录',
        'dirs.colLines': '行数',
        'dirs.colShare': '占比',
        'dirs.colChange': '变化',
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
        'hot.touches': '{count} 次',
        'hot.empty': '所选期间没有提交',
        'shareTrend.title': '占比趋势',
        'shareTrend.tooFew': '所选期间不足两个数据点',
        'concentration.title': '集中度',
        'concentration.summary': '前 {topN} 个文件占比 {now}',
        'concentration.summaryWithBase': '前 {topN} 个文件占比 {now}（期初 {base}）',
        'footer.commits': '{count} 个提交',
        'footer.updatedAt': '更新于 {time}',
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
      return { fmt, signed, timeLabel };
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
    const sumBuckets = (buckets) => Object.values(buckets || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);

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

    /** Step the line chart ceiling up to a readable round value. */
    function niceMax(peak) {
      if (!(peak > 0)) return 0.1;
      if (peak <= 0.5) return Math.min(1, Math.ceil((peak - 1e-9) / 0.05) * 0.05);
      return Math.min(1, Math.ceil(peak * 10) / 10);
    }

    // ── styles ────────────────────────────────────────────────────────────────
    // Inherit host tokens for text, borders and radii; slice colours are the
    // plugin's own because they encode languages, not the theme.
    const S = {
      root: {
        height: '100%', overflowY: 'auto', overflowX: 'hidden', minWidth: 0,
        padding: '14px 12px 24px',
        color: 'var(--dsw-alias-label-primary)', fontSize: '12.5px', lineHeight: 1.45,
        display: 'flex', flexDirection: 'column', gap: '12px',
      },
      head: { display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' },
      title: { fontSize: '14px', fontWeight: 650, letterSpacing: '-.01em' },
      meta: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '11.5px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      spacer: { flex: 1 },
      iconBtn: {
        border: '1px solid var(--dsw-alias-border-l2)', background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)', borderRadius: 'var(--dsw-radius-sm, 6px)',
        cursor: 'pointer', fontSize: '11.5px', padding: '3px 8px', lineHeight: 1.4,
      },
      // auto-fit so a narrow pane wraps to shorter rows instead of clipping.
      cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(78px, 1fr))', gap: '6px' },
      card: {
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 'var(--dsw-radius-md, 8px)',
        padding: '7px 8px', minWidth: 0,
      },
      cardKey: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '10.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      cardVal: { fontSize: '17px', fontWeight: 640, fontVariantNumeric: 'tabular-nums', letterSpacing: '-.02em' },
      section: { display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 },
      sectionHead: { display: 'flex', alignItems: 'baseline', gap: '8px', minWidth: 0 },
      sectionTitle: { fontSize: '12px', fontWeight: 620, whiteSpace: 'nowrap' },
      sectionNote: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '10.5px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      seg: { display: 'inline-flex', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-sm, 6px)', overflow: 'hidden', flex: 'none' },
      segBtn: (on) => ({
        border: 0, padding: '2px 9px', fontSize: '11px', cursor: 'pointer',
        background: on ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
        color: on ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)',
      }),
      legend: { display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' },
      lineLegend: { display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' },
      dot: (color) => ({ width: 8, height: 8, borderRadius: 2, background: color, display: 'inline-block', marginRight: 5 }),
      table: { width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', tableLayout: 'fixed' },
      name: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      th: { textAlign: 'left', fontWeight: 600, color: 'var(--dsw-alias-label-tertiary)', padding: '3px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      td: { padding: '3px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      num: { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      up: { color: '#2f7d4f' },
      down: { color: '#b03a3a' },
      driftUp: { color: DRIFT_UP },
      driftDown: { color: DRIFT_DOWN },
      muted: { color: 'var(--dsw-alias-label-tertiary)' },
      badge: { marginLeft: '5px', padding: '0 4px', borderRadius: '3px', fontSize: '9.5px', lineHeight: '14px', display: 'inline-block', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' },
      mono: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '11px' },
      note: { color: 'var(--dsw-alias-label-secondary)', fontSize: '11.5px' },
      notice: { color: 'var(--dsw-alias-label-secondary)', fontSize: '11px', lineHeight: 1.5 },
      chipStack: { display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 },
      chipGroup: { display: 'flex', alignItems: 'baseline', gap: '6px', minWidth: 0 },
      chipKind: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '10px', whiteSpace: 'nowrap' },
      chips: { display: 'flex', gap: '6px', flexWrap: 'wrap', minWidth: 0 },
      chip: (on) => ({
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '999px', padding: '2px 9px',
        fontSize: '11px', cursor: 'pointer', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        background: on ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
        color: on ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
      }),
      bar: { display: 'flex', height: '6px', borderRadius: '3px', overflow: 'hidden', background: 'var(--dsw-alias-bg-layer-2)', minWidth: 0 },
      barSeg: (color) => ({ background: color, height: '100%' }),
      footer: { display: 'flex', gap: '10px', flexWrap: 'wrap', color: 'var(--dsw-alias-label-tertiary)', fontSize: '11px' },
    };

    // ── width ─────────────────────────────────────────────────────────────────
    /**
     * The pane is user-resizable, so the charts need the real content width:
     * a viewBox-only SVG would shrink the bars instead of giving them room.
     */
    function useContainerWidth() {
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

    // ── stacked bars ──────────────────────────────────────────────────────────
    /**
     * Stacked bars, one per snapshot, rendered at the measured width (never
     * scaled from a fixed viewBox). Tooltips come from the native <title>.
     */
    function StackedChart({ rows, stack, width, rotated, fmt }) {
      if (!rows.length) return null;
      const w = Math.max(160, Math.round(width || 320));
      const height = 170;
      const padL = 38;
      const padR = 12;
      const padT = 8;
      const padB = rotated ? 40 : 16;
      const plotW = Math.max(24, w - padL - padR);
      const plotH = Math.max(40, height - padT - padB);
      const peak = Math.max(1, ...rows.map((row) => rowTotal(row)));
      const step = Math.pow(10, Math.max(1, String(Math.round(peak)).length - 1)) / 2;
      const top = (Math.floor(peak / step) + 1) * step || 1;
      const slot = plotW / rows.length;
      const barW = Math.max(1.5, slot * 0.7);
      const children = [];

      for (let i = 0; i <= 4; i += 1) {
        const y = padT + plotH - (plotH * i) / 4;
        children.push(h('line', {
          key: `grid:${i}`, x1: padL, y1: y, x2: padL + plotW, y2: y,
          stroke: 'var(--dsw-alias-border-l1)', strokeWidth: 1,
        }));
        const value = (top * i) / 4;
        children.push(h('text', {
          key: `tick:${i}`, x: padL - 5, y: y + 3, fontSize: 8.5, textAnchor: 'end',
          fill: 'var(--dsw-alias-label-tertiary)',
        }, i === 0 ? '0' : value >= 1000 ? `${Math.round(value / 100) / 10}k` : String(Math.round(value))));
      }

      rows.forEach((row, index) => {
        const x = padL + slot * index + (slot - barW) / 2;
        let y = padT + plotH;
        const tips = [`${row.key}  ${fmt(rowTotal(row))}`];
        for (const entry of stack) {
          const value = stackValue(row, entry);
          if (!value) continue;
          const hgt = (plotH * value) / top;
          y -= hgt;
          children.push(h('rect', { key: `${index}:${entry.key}`, x, y, width: barW, height: hgt, fill: entry.color }));
          tips.push(`${entry.label} ${fmt(value)}`);
        }
        children.push(h('rect', {
          key: `hit:${index}`, x: padL + slot * index, y: padT, width: slot, height: plotH, fill: 'transparent',
        }, h('title', null, tips.join(' · '))));
      });

      const stride = Math.max(1, Math.ceil(rows.length / (rotated ? 12 : 6)));
      rows.forEach((row, index) => {
        if (index % stride !== 0 && index !== rows.length - 1) return;
        const center = padL + slot * index + slot / 2;
        const label = rotated ? String(row.key || '') : String(row.key || '').slice(5);
        if (rotated) {
          const y = padT + plotH + 10;
          children.push(h('text', {
            key: `x:${index}`, x: center, y, fontSize: 8, textAnchor: 'end',
            fill: 'var(--dsw-alias-label-tertiary)', transform: `rotate(-40 ${center} ${y})`,
          }, label));
        } else {
          const anchor = index === 0 ? 'start' : index === rows.length - 1 ? 'end' : 'middle';
          const x = index === 0 ? padL : index === rows.length - 1 ? padL + plotW : center;
          children.push(h('text', {
            key: `x:${index}`, x, y: padT + plotH + 12, fontSize: 8.5,
            textAnchor: anchor, fill: 'var(--dsw-alias-label-tertiary)',
          }, label));
        }
      });

      return h('svg', {
        viewBox: `0 0 ${w} ${height}`, width: w, height, role: 'img',
        style: { display: 'block', maxWidth: '100%' },
      }, children);
    }

    /** Thin stacked bar for one composition row. */
    function MiniBar({ row, stack, fmt }) {
      const total = rowTotal(row) || 1;
      return h('div', { style: S.bar }, stack.map((entry) => {
        const value = stackValue(row, entry);
        if (!value) return null;
        return h('i', {
          key: entry.key, style: Object.assign({ width: `${(value * 100) / total}%` }, S.barSeg(entry.color)),
          title: `${entry.label} ${fmt(value)}`,
        });
      }));
    }

    // ── line charts ───────────────────────────────────────────────────────────
    /** Multi-series line chart; two series (docs/config) or one (concentration). */
    function LinePlot({ series, labels, titles, width, height, yFormat }) {
      const count = labels.length;
      if (count < 2) return null;
      const w = Math.max(160, Math.round(width || 320));
      const boxH = height || 96;
      const padL = 38;
      const padR = 12;
      const padT = 8;
      const padB = 16;
      const plotW = Math.max(24, w - padL - padR);
      const plotH = Math.max(24, boxH - padT - padB);
      const peak = Math.max(0, ...series.reduce((values, line) => values.concat(line.values), []));
      const yMax = niceMax(peak);
      const format = yFormat || ((value) => `${Math.round(value * 100)}%`);
      const xAt = (index) => (count === 1 ? padL + plotW / 2 : padL + (plotW * index) / (count - 1));
      const yAt = (value) => padT + plotH - plotH * Math.min(1, Math.max(0, (value || 0) / (yMax || 1)));
      const children = [];

      for (let i = 0; i <= 2; i += 1) {
        const ratio = i / 2;
        const y = padT + plotH - plotH * ratio;
        children.push(h('line', {
          key: `grid:${i}`, x1: padL, y1: y, x2: padL + plotW, y2: y,
          stroke: 'var(--dsw-alias-border-l1)', strokeWidth: 1,
        }));
        children.push(h('text', {
          key: `tick:${i}`, x: padL - 5, y: y + 3, fontSize: 8.5, textAnchor: 'end',
          fill: 'var(--dsw-alias-label-tertiary)',
        }, format(yMax * ratio)));
      }

      series.forEach((line) => {
        const points = line.values
          .map((value, index) => `${xAt(index).toFixed(1)},${yAt(value).toFixed(1)}`)
          .join(' ');
        children.push(h('polyline', {
          key: `line:${line.key}`, points, fill: 'none', stroke: line.color,
          strokeWidth: 1.6, strokeLinejoin: 'round', strokeLinecap: 'round',
        }));
        line.values.forEach((value, index) => {
          children.push(h('circle', { key: `${line.key}:${index}`, cx: xAt(index), cy: yAt(value), r: 2, fill: line.color },
            h('title', null, `${titles && titles[index] ? titles[index] : labels[index]} ${line.label} ${format(value)}`)));
        });
      });

      const stride = Math.max(1, Math.ceil(count / (w < 420 ? 3 : 5)));
      labels.forEach((label, index) => {
        if (index % stride !== 0 && index !== count - 1) return;
        const anchor = index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle';
        children.push(h('text', {
          key: `x:${index}`, x: index === 0 ? padL : index === count - 1 ? padL + plotW : xAt(index),
          y: padT + plotH + 12, fontSize: 8, textAnchor: anchor, fill: 'var(--dsw-alias-label-tertiary)',
        }, label));
      });

      return h('svg', {
        viewBox: `0 0 ${w} ${boxH}`, width: w, height: boxH, role: 'img',
        style: { display: 'block', maxWidth: '100%' },
      }, children);
    }

    // ── small builders ────────────────────────────────────────────────────────
    function sectionHead(title, extra, right) {
      return h('div', { style: S.sectionHead },
        h('span', { style: S.sectionTitle }, title),
        extra ? h('span', { style: S.sectionNote }, extra) : null,
        right ? h('span', { style: S.spacer }) : null,
        right || null);
    }

    function segment(options, current, onPick) {
      return h('div', { style: S.seg }, options.map((option) =>
        h('button', {
          key: String(option[0]), type: 'button', style: S.segBtn(option[0] === current),
          onClick: () => onPick(option[0]),
        }, option[1])));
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
      return h('div', { style: S.chipStack }, visible.map((group) =>
        h('div', { key: group.key, style: S.chipGroup },
          visible.length > 1 ? h('span', { style: S.chipKind }, t(`repo.group.${group.key}`)) : null,
          h('div', { style: S.chips }, group.items.map((index) =>
            h('button', {
              key: repos[index].id || `chip:${index}`, type: 'button',
              style: S.chip(index === activeIndex), title: repos[index].path || repos[index].name || '',
              onClick: () => onPick(index),
            }, repos[index].name || `repo ${index + 1}`))))));
    }

    // ── view ──────────────────────────────────────────────────────────────────
    const EMPTY_WORKSPACES = () => ({ items: [] });

    function CodeScope(props) {
      const t = typeof props.t === 'function' ? props.t : FALLBACK_T;
      const { fmt, signed, timeLabel } = formattersFor(t('locale.code'));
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
      const [state, setState] = useState({ status: 'idle', data: null, error: null, errorCode: null, source: null });
      const autoSwitched = useRef(false);
      const [rootRef, width] = useContainerWidth();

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

      const head = h('div', { style: S.head },
        h('span', { style: S.title }, t('title')),
        repo ? h('span', { style: S.meta }, `${repo.name || ''}${repo.branch ? ` · ${repo.branch}` : ''}${repoTag(repo, t)}`) : null,
        h('span', { style: S.spacer }),
        h('button', {
          type: 'button', style: S.iconBtn, title: t('action.rescan'),
          onClick: () => setTick((value) => value + 1),
        }, busy ? '…' : t('action.refresh')));

      const shell = (...nodes) => h('div', { ref: rootRef, style: S.root }, head, ...nodes);

      if (!path) return shell(h('div', { style: S.note }, t('state.noWorkspace')));

      if (state.status === 'error') {
        if (state.errorCode === 'invalid-path') {
          return shell(
            h('div', { style: S.note }, t('state.invalidPath')),
            h('div', { style: S.mono }, path));
        }
        if (state.errorCode === 'not-a-repository') {
          return shell(
            h('div', { style: S.note }, t('state.notRepo')),
            h('div', { style: S.mono }, path));
        }
        const reason = state.errorCode === 'empty-response'
          ? t('state.emptyResponse')
          : state.errorCode === 'missing-repos'
            ? t('state.missingRepos')
            : (state.error || t('state.unknownError'));
        return shell(
          h('div', { style: S.note }, t('state.loadFailed', { error: reason })),
          h('div', { style: S.mono }, path));
      }

      if (!data) return shell(h('div', { style: S.note }, t('state.scanning')));

      if (!repos.length || !repo) {
        return shell(
          h('div', { style: S.note }, t('state.notRepo')),
          h('div', { style: S.mono }, path));
      }
      if (repo.error) return shell(h('div', { style: S.note }, t('state.scanFailed', { error: repo.error })));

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
      const chartWidth = width > 0 ? width : 320;

      // KPI ──────────────────────────────────────────────────────────────────
      const previousKnown = rows.length >= 2;
      const delta = Number(repo.dayDelta) || 0;
      const cards = [
        { id: 'total', key: t('kpi.total'), value: fmt(total), hint: t('kpi.totalHint') },
        {
          id: 'delta',
          key: view === 'day' ? t('kpi.deltaDay') : t('kpi.deltaCommit'),
          value: previousKnown ? signed(delta) : '—',
          tone: previousKnown ? (delta >= 0 ? S.up : S.down) : S.muted,
        },
        { id: 'code', key: t('kpi.codeShare'), value: pct(buckets.lang || 0, total), hint: t('kpi.codeShareHint') },
        { id: 'docs', key: t('kpi.docsShare'), value: pct(buckets.docs || 0, total), hint: t('kpi.docsShareHint') },
      ];
      const cardNodes = cards.map((card) => h('div', { key: card.id, style: S.card, title: card.hint || '' },
        h('div', { style: S.cardKey }, card.key),
        h('div', { style: Object.assign({}, S.cardVal, card.tone || {}) }, card.value)));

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
      const trendHead = sectionHead(
        view === 'day' ? t('trend.byDay') : t('trend.byCommit'),
        busy ? t('state.updating') : null,
        segment([['day', t('trend.segDay')], ['commit', t('trend.segCommit')]], view, setView));
      const trendBody = rows.length
        ? h(StackedChart, { rows, stack, width: chartWidth, rotated: view === 'commit', fmt })
        : h('div', { style: S.note }, busy ? t('state.updating') : t('state.noData'));
      const legend = h('div', { style: S.legend }, stack.map((entry) => {
        const value = stackValue(headRow, entry);
        if (!value) return null;
        return h('span', { key: entry.key }, h('i', { style: S.dot(entry.color) }), `${entry.label} ${pct(value, total)}`);
      }));
      const singleDay = view === 'day' && rows.length === 1 && (Number(repo.commitCount) || 0) > 1;
      const rangeOptions = view === 'day'
        ? [7, 30, 90, 180].map((n) => [n, t('trend.daysOption', { n })])
        : [[50, '50'], [150, '150'], [400, '400']];
      const rangeRow = h('div', { style: S.sectionHead },
        h('span', { style: S.sectionNote }, view === 'day' ? t('trend.rangeDays') : t('trend.rangeCommits')),
        h('span', { style: S.spacer }),
        segment(rangeOptions, view === 'day' ? dayRange : commitRange, (value) => {
          if (view === 'day') setDayRange(value);
          else setCommitRange(value);
        }));
      const trend = h('div', { style: S.section },
        trendHead,
        rangeRow,
        trendBody,
        legend,
        notices.map((text, index) => h('div', { key: `notice:${index}`, style: S.notice }, text)),
        singleDay ? h('div', { style: S.note }, t('notice.singleDay')) : null);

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
        ? h('table', { style: S.table },
            h('colgroup', null,
              h('col', { style: { width: '32%' } }),
              h('col', { style: { width: '15%' } }),
              h('col', { style: { width: '9%' } }),
              h('col', { style: { width: '28%' } }),
              h('col', { style: { width: '16%' } })),
            h('thead', null, h('tr', null,
              h('th', { style: S.th }, t('dirs.colDir')),
              h('th', { style: Object.assign({}, S.th, S.num) }, t('dirs.colLines')),
              h('th', { style: Object.assign({}, S.th, S.num) }, t('dirs.colShare')),
              h('th', { style: Object.assign({}, S.th, S.num) }, t('dirs.colChange')),
              h('th', { style: S.th }, ''))),
            h('tbody', null, dirRows.map((row) => {
              const change = row.change;
              const lines = change ? Number(change.delta) || 0 : 0;
              const share = change ? Number(change.shareDelta) || 0 : 0;
              const tone = change ? (lines > 0 ? S.up : lines < 0 ? S.down : S.muted) : S.muted;
              const isNew = change && Number(change.from) === 0 && (Number(change.to) || row.total) > 0;
              return h('tr', { key: row.path },
                h('td', {
                  style: Object.assign({}, S.td, S.name),
                  title: change ? t('dirs.rowTitle', { path: row.path, from: fmt(change.from), to: fmt(change.to) }) : row.path,
                }, row.path,
                isNew ? h('span', { style: S.badge, title: t('dirs.newTitle', { lines: fmt(change.to) }) }, t('dirs.newBadge')) : null),
                h('td', { style: Object.assign({}, S.td, S.num) }, fmt(row.total)),
                h('td', { style: Object.assign({}, S.td, S.num) }, pct(row.total, dirDenom)),
                h('td', { style: Object.assign({}, S.td, S.num, tone) }, change ? signed(lines) : '—',
                  change && share
                    ? h('span', { style: Object.assign({}, S.muted, { marginLeft: '5px', fontSize: '10px' }) }, pointDelta(share))
                    : null),
                h('td', { style: Object.assign({}, S.td, { paddingLeft: '8px' }) },
                  h(MiniBar, { row: normalizeRow(row), stack, fmt })));
            })))
        : h('div', { style: S.note }, t('dirs.empty'));
      const extensions = Array.isArray(repo.otherExtensions) ? repo.otherExtensions : [];
      const dirSection = h('div', { style: S.section },
        sectionHead(t('dirs.title'), changeNote, segment([[1, t('dirs.depth1')], [2, t('dirs.depth2')]], depth, setDepth)),
        dirBody,
        extensions.length
          ? h('div', { style: S.note }, t('dirs.otherExts', { list: extensions.map((item) => `${item.ext} ${fmt(item.lines)}`).join(' · ') }))
          : null);

      // Hot files ────────────────────────────────────────────────────────────
      const hot = repo.hotFiles || {};
      const hotFiles = Array.isArray(hot.files) ? hot.files : [];
      const hotCommits = Number(hot.commits) || 0;
      const hotBody = hotFiles.length
        ? h('table', { style: S.table },
            h('colgroup', null,
              h('col', { style: { width: '60%' } }),
              h('col', { style: { width: '22%' } }),
              h('col', { style: { width: '18%' } })),
            h('thead', null, h('tr', null,
              h('th', { style: S.th }, t('hot.colFile')),
              h('th', { style: Object.assign({}, S.th, S.num) }, t('hot.colTouches')),
              h('th', { style: Object.assign({}, S.th, S.num) }, t('hot.colShare')))),
            h('tbody', null, hotFiles.map((file) => h('tr', { key: file.path },
              h('td', { style: Object.assign({}, S.td, S.name), title: file.path }, file.path),
              h('td', { style: Object.assign({}, S.td, S.num) }, t('hot.touches', { count: fmt(file.touches) })),
              h('td', { style: Object.assign({}, S.td, S.num) }, pct(file.touches, hotCommits))))))
        : h('div', { style: S.note }, t('hot.empty'));
      const hotSection = h('div', { style: S.section },
        sectionHead(t('hot.title'), hotCommits ? t('hot.periodCommits', { count: fmt(hotCommits) }) : null, null),
        hotBody);

      // Share trend ──────────────────────────────────────────────────────────
      const docsValues = rows.map((row) => shareOf(row, 'docs'));
      const configValues = rows.map((row) => shareOf(row, 'config'));
      const xLabels = rows.map((row) => (view === 'day' ? String(row.key || '').slice(5) : String(row.key || '')));
      const xTitles = rows.map((row) => String(row.key || ''));
      const docsLabel = t('bucket.docs');
      const configLabel = t('bucket.config');
      const shareTrend = rows.length >= 2
        ? h('div', { style: S.section },
            sectionHead(t('shareTrend.title'), null, null),
            h(LinePlot, {
              series: [
                { key: 'docs', label: docsLabel, color: CAT_COLORS.docs, values: docsValues },
                { key: 'config', label: configLabel, color: CAT_COLORS.config, values: configValues },
              ],
              labels: xLabels, titles: xTitles, width: chartWidth,
            }),
            h('div', { style: S.lineLegend },
              h('span', null, h('i', { style: S.dot(CAT_COLORS.docs) }), `${docsLabel} ${sharePct(docsValues[docsValues.length - 1])}`),
              h('span', null, h('i', { style: S.dot(CAT_COLORS.config) }), `${configLabel} ${sharePct(configValues[configValues.length - 1])}`)))
        : h('div', { style: S.section },
            sectionHead(t('shareTrend.title'), null, null),
            h('div', { style: S.note }, t('shareTrend.tooFew')));

      // Concentration ────────────────────────────────────────────────────────
      const concentration = repo.concentration || {};
      const topN = Number(concentration.topN) || 10;
      const topValues = rows.map((row) => Number(row.topShare) || 0);
      const nowShare = Number.isFinite(Number(concentration.now))
        ? Number(concentration.now)
        : (topValues.length ? topValues[topValues.length - 1] : 0);
      const baseShare = Number(concentration.base);
      const concentrationLine = Number.isFinite(baseShare) && baseShare > 0
        ? t('concentration.summaryWithBase', { topN, now: sharePct(nowShare), base: sharePct(baseShare) })
        : t('concentration.summary', { topN, now: sharePct(nowShare) });
      const concentrationSection = h('div', { style: S.section },
        sectionHead(t('concentration.title'), null, null),
        h('div', { style: S.note }, concentrationLine),
        rows.length >= 2
          ? h(LinePlot, {
              series: [{ key: 'top', label: t('concentration.title'), color: CAT_COLORS.lang, values: topValues }],
              labels: xLabels, titles: xTitles, width: chartWidth,
            })
          : null);

      // Footer ───────────────────────────────────────────────────────────────
      const worktrees = Array.isArray(repo.worktrees) ? repo.worktrees.filter((item) => item && item.path) : [];
      const footer = h('div', { style: S.footer },
        h('span', null, t('footer.commits', { count: fmt(repo.commitCount) })),
        h('span', null, t('footer.updatedAt', { time: timeLabel(data.generatedAt) })),
        worktrees.length ? h('span', null, t('footer.worktrees', { count: worktrees.length })) : null);

      const submodules = Array.isArray(repo.submodulesUninitialised) ? repo.submodulesUninitialised : [];
      const submoduleNote = submodules.length
        ? h('div', { style: S.note }, t('repo.submodulesUninit', { list: submodules.join(' · ') }))
        : null;

      return shell(
        repos.length > 1 ? repoChips(repos, activeIndex, setActive, t) : null,
        submoduleNote,
        h('div', { style: S.cards }, cardNodes),
        trend,
        dirSection,
        hotSection,
        shareTrend,
        concentrationSection,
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
