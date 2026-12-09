import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

async function loadClientModule() {
  const source = await readFile(join(root, 'client.js'), 'utf8');
  let loaded = null;
  const sandbox = {
    Intl,
    Date,
    Math,
    Number,
    Object,
    Array,
    Map,
    Set,
    String,
    Boolean,
    RegExp,
    Error,
    Promise,
    encodeURIComponent,
    window: {
      __ModuleLoader__: {
        load(spec) {
          loaded = spec;
        },
      },
    },
  };
  vm.runInNewContext(source, sandbox, { filename: 'client.js' });
  assert.ok(loaded, 'client.js must call window.__ModuleLoader__.load');
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useRef: (init) => ({ current: init }),
  };
  const plugin = loaded.factory((id) => {
    if (id === 'react') return fakeReact;
    throw new Error(`unexpected require: ${id}`);
  });
  return { id: loaded.id, plugin };
}

test('client registers under package name with balanced en/zh locales', async () => {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const { id, plugin } = await loadClientModule();
  assert.equal(id, pkg.name);
  assert.deepEqual([...plugin.inject], ['slots', 'sidebarRightTabs', 'locale']);

  let activeLocale = 'en';
  let registeredNs = null;
  let registeredDicts = null;
  let tabDef = null;
  let slotMeta = null;

  const ctx = {
    effect(fn) {
      fn();
    },
    locale: {
      register(ns, dicts) {
        registeredNs = ns;
        registeredDicts = dicts;
        return () => {};
      },
      bind(ns) {
        return (key, params) => {
          assert.equal(ns, registeredNs);
          const dict = registeredDicts[activeLocale] || registeredDicts.en;
          const template = dict[key] ?? registeredDicts.en[key] ?? key;
          if (!params) return template;
          return template.replace(/\{(\w+)\}/g, (match, name) => (
            Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
          ));
        };
      },
    },
    sidebarRightTabs: {
      register(def) {
        tabDef = def;
        return () => {};
      },
    },
    slots: {
      inject(_name, fn) {
        fn();
        return () => {};
      },
      register(meta) {
        slotMeta = meta;
        return () => {};
      },
    },
  };

  plugin.apply(ctx);

  assert.equal(registeredNs, 'oneMoreLine');
  assert.ok(registeredDicts && registeredDicts.en && registeredDicts.zh);

  const enKeys = Object.keys(registeredDicts.en).sort();
  const zhKeys = Object.keys(registeredDicts.zh).sort();
  assert.deepEqual(enKeys, zhKeys, 'en and zh dictionaries must have identical key sets');

  const placeholdersOf = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const key of enKeys) {
    assert.ok(registeredDicts.en[key].length > 0, `en.${key} must not be empty`);
    assert.ok(registeredDicts.zh[key].length > 0, `zh.${key} must not be empty`);
    assert.deepEqual(
      placeholdersOf(registeredDicts.en[key]),
      placeholdersOf(registeredDicts.zh[key]),
      `placeholder mismatch on key ${key}`,
    );
  }

  assert.equal(slotMeta.name, 'sidebar.right.pane.tab');
  assert.equal(slotMeta.key, pkg.name);
  assert.equal(slotMeta.locale, 'oneMoreLine');

  assert.equal(tabDef.id, pkg.name);
  assert.equal(tabDef.title(), 'One More Line');
  assert.match(tabDef.guide[0].description(), /Spot bloat & tilt/);

  activeLocale = 'zh';
  assert.equal(tabDef.title(), 'One More Line');
  assert.match(tabDef.guide[0].description(), /盯住代码膨胀与失衡/);
});
