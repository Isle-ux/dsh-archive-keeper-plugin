const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('client exports apply/inject and registers the expected slots', () => {
  const file = path.resolve(__dirname, '..', 'lib', 'client.js');
  let cap;
  const sandbox = {
    window: {
      __ModuleLoader__: { load(d) { cap = d; } },
      addEventListener() {},
      removeEventListener() {},
    },
    console,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    unescape: global.unescape,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    JSON,
    String,
    Array,
    Object,
    Number,
    requestAnimationFrame: () => 0,
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  const ReactStub = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (value) => [value, () => {}],
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useRef: () => ({ current: null }),
    useCallback: (fn) => fn,
  };
  const mod = cap.factory((id) => {
    if (id === 'react') return ReactStub;
    throw new Error(`unexpected import: ${id}`);
  });
  const registered = [];
  const sessions = { list: { getSnapshot: () => ({ byId: {} }) } };
  const ctx = {
    get: (name) => (name === 'sessions' ? sessions : undefined),
    effect: (fn) => fn(),
    slots: {
      inject: (name, fn) => fn(),
      register: (options, component) => {
        registered.push({ options, component });
        return () => {};
      },
    },
  };
  mod.apply(ctx);
  assert.deepEqual(Object.keys(mod).sort(), ['apply', 'inject']);
  assert.equal(Object.prototype.hasOwnProperty.call(mod, 'default'), false);
  assert.deepEqual(
    registered.map((entry) => entry.options.name),
    [
      'conversation.session.header.utilities',
      'conversation.input.overlay',
      'main',
      'sidebar.panellist.actions',
    ],
  );
  assert.equal(registered.find((entry) => entry.options.name === 'main').options.key, 'archive-memory');
});
