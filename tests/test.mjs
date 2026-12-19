import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = process.env.WALLET_CLIENT_UNDER_TEST || new URL('../client.js', import.meta.url);
const code = fs.readFileSync(source, 'utf8');
const wait = () => new Promise(resolve => setImmediate(resolve));
let plugin;
let registration;
let states = [];
let cursor = 0;
let firstEffect = true;
let cleanup;
let timerCallback;
let intervals = 0;
let cleared = 0;
let data;
let now = 1000;
let calls = 0;
let lastClient;
let remoteReply;
const listeners = new Map();
const wins = {
  __ModuleLoader__: { load(value) { plugin = value; } },
  setInterval(fn) { timerCallback = fn; intervals++; return 42; },
  clearInterval(instance) { assert.equal(instance, 42); cleared++; },
  addEventListener(name, fn) { listeners.set(name, fn); },
  removeEventListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); },
};
const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useState(initial) {
    const at = cursor++;
    if (!(at in states)) states[at] = initial;
    return [states[at], value => { states[at] = typeof value === 'function' ? value(states[at]) : value; }];
  },
  useEffect(fn) { if (firstEffect) { firstEffect = false; cleanup = fn(); } },
};
const accountUi = {
  getSnapshot: () => data,
  clientMetadata(locale) { return { version: '0.3.0-rc.4', locale }; },
};
const remoteAccount = { async getBalance(client) { calls++; lastClient = client; return remoteReply; } };
const ctx = {
  remote: { account: remoteAccount },
  get(name) {
    if (name === 'accountUi') return accountUi;
    if (name === 'locale') return { getSnapshot: () => ({ active: 'ru-RU' }) };
    return undefined;
  },
  slots: { inject(name, fn) { assert.equal(name, 'sidebar.footer.action'); return fn(); }, register(r, component) { registration = { r, component }; return () => {}; } },
};
const binary = (balance, extra = {}) => ({ status: 'ready', value: [{ currency: 'CNY', balance }], bonusWallets: [{ currency: 'CNY', balance: '999' }], ...extra });
const state = balance => ({ view: { status: 'credential-stored' }, details: { balance } });
const ready = (cny, usd) => ({ status: 'ready', value: [{ currency: 'USD', balance: usd }, { currency: 'CNY', balance: cny }] });

vm.runInNewContext(code, { window: wins, navigator: { language: 'ru-RU' }, Date: { now: () => now } });
assert.equal(plugin.id, 'dsh-deepseek-wallet-footer');
assert.equal(registration, undefined);
const result = plugin.factory(name => { assert.equal(name, 'react'); return React; });
assert.deepEqual(Array.from(result.inject), ['slots', 'remote', 'remote.account']);
result.apply(ctx);
assert.equal(registration.r.name, 'sidebar.footer.action');
assert.equal(registration.r.id, 'deepseek-wallet-balance');
assert.equal(typeof registration.component, 'function');

const render = (wide = true) => { cursor = 0; return registration.component({ wide }); };
const right = node => node.children[1];
const rightText = node => right(node)?.children[0];

// An open native card has stale data. On mount the plugin asks the same native
// balance endpoint once and shows its newer reply without opening the card.
data = state(binary('85.00'));
remoteReply = { ok: true, value: ready('83.00', '1.67') };
let node = render();
assert.equal(node.children[0].children[0], 'Баланс DeepSeek');
await wait();
node = render();
assert.equal(rightText(node), '$1.67 + ¥83.00');
assert.equal(calls, 1);
assert.equal(lastClient.locale, 'ru-RU');
assert.equal(lastClient.version, '0.3.0-rc.4');
assert.equal(intervals, 1);
assert.equal(typeof listeners.get('focus'), 'function');

// No extra server call before the refresh interval; changing the native
// snapshot is reflected immediately through the bounded read.
now = 5000;
remoteReply = { ok: true, value: binary('80.00') };
timerCallback();
await wait();
assert.equal(calls, 1);
assert.equal(cleared, 0);

// Automatic periodic refresh shows a newer balance even if the native card
// snapshot did not change and the card was never reopened.
now = 17000;
remoteReply = { ok: true, value: binary('81.00') };
timerCallback();
await wait();
node = render();
assert.equal(rightText(node), '¥81.00');
assert.equal(calls, 2);

// Returning focus refreshes immediately (no need to wait for the timer).
remoteReply = { ok: false, error: { code: 'temporary' } };
listeners.get('focus')();
await wait();
assert.equal(calls, 3);
node = render();
assert.equal(rightText(node), '¥81.00', 'a failed background refresh does not erase the last shown balance');

// A successful auto-refresh replaces a stale native snapshot.
remoteReply = { ok: true, value: ready('83.25', '2.00') };
listeners.get('focus')();
await wait();
assert.equal(rightText(render()), '$2.00 + ¥83.25');

// When the native card itself publishes a new snapshot, clear our cached value
// and use the snapshot immediately, including its failure state.
data = state(binary('82.00'));
timerCallback();
await wait();
assert.equal(rightText(render()), '¥82.00');
data = state({ status: 'failed' });
timerCallback();
await wait();
assert.equal(rightText(render()), 'Не удалось обновить');
data = state(ready('0', '0'));
timerCallback();
await wait();
assert.equal(rightText(render()), '0.00');

// Signed-out view hides the amount, collapsed rail hides the whole row.
data = { view: { status: 'signed-out' }, details: {} };
timerCallback();
await wait();
assert.equal(right(render()), null);
data = state(binary('82.00'));
timerCallback();
await wait();
node = render(false);
assert.equal(node.props.style.display, 'none');
assert.equal(rightText(node), '¥82.00');

// Cleanup cancels both the interval and the focus listener.
cleanup();
assert.equal(cleared, 1);
assert.equal(listeners.has('focus'), false);

// Formatting is tested through the component by another short mount.
const suffix = code.slice(code.indexOf('function money('), code.indexOf('const REFRESH_EVERY_MS'));
const fmt = new Function(suffix + '\nreturn walletText;')();
assert.equal(fmt(ready('88.49', '1.67')), '$1.67 + ¥88.49');
assert.equal(fmt(binary('1234.50')), '¥1,234.50');
assert.equal(fmt(ready('0.00', '0.001')), '0.00');
assert.equal(fmt({ status: 'failed' }), 'Не удалось обновить');
assert.equal(fmt(undefined), 'Баланс…');
assert.equal(fmt({ status: 'ready', value: [{ currency: 'CNY', balance: 'bad' }] }), 'Не удалось обновить');
assert.doesNotMatch(code, /\b(localStorage|sessionStorage|document\.cookie|fetch\()/);
assert.match(code, /getBalance\(client\)/);
assert.match(code, /id:\s*'dsh-deepseek-wallet-footer'/);
console.log('Автообновление, приоритет свежего снимка, ошибки, очистка и формат проверены.');
