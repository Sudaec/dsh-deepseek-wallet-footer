import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = process.env.WALLET_CLIENT_UNDER_TEST || new URL('../client.js', import.meta.url);
const code = fs.readFileSync(source, 'utf8');
const wait = () => new Promise(resolve => setImmediate(resolve));
const SETTINGS_KEY = 'dsh-deepseek-wallet-footer:settings';
let plugin;
let registration;
let states = [];
let cursor = 0;
let firstEffect = true;
let cleanup;
let timerCallback;
let timerDelay;
let intervals = 0;
let cleared = 0;
let data;
let now = 1000;
let calls = 0;
let lastClient;
let remoteReply;
let activeLocale = 'ru';
let disposeLocale;
const registeredLocales = new Map();
const winsListeners = new Map();
const docListeners = new Map();
const storageData = new Map([[SETTINGS_KEY, JSON.stringify({ intervalSeconds: 30, showBonus: false })]]);
const storage = {
  getItem(key) { return storageData.has(key) ? storageData.get(key) : null; },
  setItem(key, value) { storageData.set(key, String(value)); },
  removeItem(key) { storageData.delete(key); },
};
const wins = {
  __ModuleLoader__: { load(value) { plugin = value; } },
  setInterval(fn, ms) { timerCallback = fn; timerDelay = ms; intervals++; return 42; },
  clearInterval(instance) { assert.equal(instance, 42); cleared++; },
  addEventListener(name, fn) { winsListeners.set(name, fn); },
  removeEventListener(name, fn) { if (winsListeners.get(name) === fn) winsListeners.delete(name); },
  localStorage: storage,
};
const doc = {
  hidden: false,
  visibilityState: 'visible',
  addEventListener(name, fn) { docListeners.set(name, fn); },
  removeEventListener(name, fn) { if (docListeners.get(name) === fn) docListeners.delete(name); },
};
const RealDate = Date;
class ClockDate extends RealDate { static now() { return now; } }
const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity) }),
  useState(initial) {
    const at = cursor++;
    if (!(at in states)) states[at] = initial;
    return [states[at], value => { states[at] = typeof value === 'function' ? value(states[at]) : value; }];
  },
  useRef(initial) {
    const at = cursor++;
    if (!(at in states)) states[at] = { current: initial };
    return states[at];
  },
  useEffect(fn) { if (firstEffect) { firstEffect = false; cleanup = fn(); } },
};
const accountUi = {
  getSnapshot: () => data,
  clientMetadata(locale) { return { version: '0.3.0-rc.4', locale }; },
};
const localeService = {
  getSnapshot: () => ({ active: activeLocale }),
  register(namespace, dictionaries) {
    assert.equal(registeredLocales.has(namespace), false);
    registeredLocales.set(namespace, dictionaries);
    return () => registeredLocales.delete(namespace);
  },
  bind(namespace) {
    assert.ok(registeredLocales.has(namespace));
    return (key, params) => {
      let text = registeredLocales.get(namespace)[activeLocale]?.[key] ?? registeredLocales.get(namespace).en[key] ?? key;
      if (params) text = text.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
      return text;
    };
  },
};
const remoteAccount = { async getBalance(client) { calls++; lastClient = client; return remoteReply; } };
const ctx = {
  remote: { account: remoteAccount },
  effect(fn) { disposeLocale = fn(); assert.equal(typeof disposeLocale, 'function'); return disposeLocale; },
  get(name) {
    if (name === 'accountUi') return accountUi;
    if (name === 'locale') return localeService;
    return undefined;
  },
  slots: { inject(name, fn) { assert.equal(name, 'sidebar.footer.action'); return fn(); }, register(r, component) { registration = { r, component }; return () => {}; } },
};
const binary = (balance, extra = {}) => ({ status: 'ready', value: [{ currency: 'CNY', balance }], bonusWallets: [{ currency: 'CNY', balance: '999' }], ...extra });
const state = balance => ({ view: { status: 'credential-stored' }, details: { balance } });
const ready = (cny, usd, bonus) => ({
  status: 'ready', value: [{ currency: 'USD', balance: usd }, { currency: 'CNY', balance: cny }],
  bonusWallets: bonus === undefined ? [] : [{ currency: 'CNY', balance: bonus }],
});
const clock = timestamp => {
  const date = new ClockDate(timestamp);
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(value => String(value).padStart(2, '0')).join(':');
};

vm.runInNewContext(code, { window: wins, document: doc, navigator: { language: 'ru-RU' }, Date: ClockDate });
assert.equal(plugin.id, 'dsh-deepseek-wallet-footer');
assert.equal(registration, undefined);
const result = plugin.factory(name => { assert.equal(name, 'react'); return React; });
assert.deepEqual(Array.from(result.inject), ['slots', 'remote', 'remote.account', 'locale']);
result.apply(ctx);
assert.equal(registration.r.name, 'sidebar.footer.action');
assert.equal(registration.r.id, 'deepseek-wallet-balance');
assert.equal(typeof registration.component, 'function');

const dictionaries = registeredLocales.get('deepseek-wallet-footer');
assert.deepEqual(Object.keys(dictionaries).sort(), ['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh']);
const messageKeys = ['bonus', 'failed', 'hint', 'interval', 'interval15', 'interval30', 'interval300', 'interval60', 'label', 'loading', 'refresh', 'refreshNow', 'settings', 'showBonus', 'updatedAt'];
for (const [locale, dictionary] of Object.entries(dictionaries)) {
  assert.deepEqual(Object.keys(dictionary).sort(), [...messageKeys].sort(), 'complete dictionary: ' + locale);
  for (const key of messageKeys) assert.ok(dictionary[key].length > 0 && !dictionary[key].includes('\uFFFD'), locale + '.' + key);
  assert.ok(dictionary.updatedAt.includes('{time}'), 'time placeholder: ' + locale);
}

const render = (wide = true) => { cursor = 0; return registration.component({ wide }); };
const mainRow = node => node.children[0];
const controls = node => mainRow(node).children[1] ?? null;
const amountButton = node => controls(node)?.children[0] ?? null;
const gearButton = node => controls(node)?.children[1] ?? null;
const amountText = node => amountButton(node)?.children[0];
const labelOf = node => mainRow(node).children[0].children[0];
const bonusRow = node => node.children[1] ?? null;
const bonusLabel = node => bonusRow(node)?.children[0]?.children[0];
const bonusText = node => bonusRow(node)?.children[1]?.children[0];
const updatedText = node => node.children[2]?.children[0];
const panel = node => node.children[3] ?? null;

// Saved preferences are loaded after mount: 30 s interval, bonuses hidden.
// The first render itself touches no service and shows no amount before sign-in state arrives.
data = state(binary('85.00'));
remoteReply = { ok: true, value: ready('83.00', '1.67', '12.34') };
let node = render();
assert.equal(node.props.style.display, 'flex');
assert.equal(labelOf(node), 'Баланс DeepSeek');
assert.equal(amountButton(node), null);
assert.equal(bonusRow(node), null);
assert.equal(node.children[2], null);
assert.equal(panel(node), null);
await wait();
node = render();

// The native snapshot is stale (85); the same native endpoint returns the fresh
// amount and the bonus wallets. Bonus display is hidden by the saved setting.
assert.equal(labelOf(node), 'Баланс DeepSeek');
assert.equal(amountText(node), '$1.67 + ¥83.00');
assert.equal(bonusRow(node), null, 'saved showBonus=false is respected');
assert.equal(updatedText(node), 'Обновлено в ' + clock(1000));
assert.equal(calls, 1);
assert.equal(lastClient.locale, 'ru');
assert.equal(lastClient.version, '0.3.0-rc.4');
assert.equal(intervals, 1);
assert.equal(timerDelay, 1500);
assert.equal(amountButton(node).type, 'button');
assert.equal(amountButton(node).props.title, 'Обновить баланс сейчас');
assert.equal(amountButton(node).props.disabled, false);
assert.equal(gearButton(node).type, 'button');
assert.equal(gearButton(node).props.title, 'Настройки баланса');
assert.equal(gearButton(node).props['aria-expanded'], 'false');
assert.equal(typeof winsListeners.get('focus'), 'function');
assert.equal(typeof docListeners.get('visibilitychange'), 'function');
assert.equal(JSON.parse(storageData.get(SETTINGS_KEY)).intervalSeconds, 30, 'loading settings does not rewrite stored preferences');

// Clicking the amount refreshes immediately, even far from the timer interval.
remoteReply = { ok: true, value: ready('84.00', '1.50', '7.50') };
now = 2000;
amountButton(node).props.onClick();
node = render();
assert.equal(amountButton(node).props.disabled, true);
assert.equal(amountButton(node).props['aria-busy'], 'true');
assert.equal(amountText(node), '$1.67 + ¥83.00', 'old value stays visible while refreshing');
await wait();
node = render();
assert.equal(amountText(node), '$1.50 + ¥84.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(2000));
assert.equal(calls, 2);
assert.equal(amountButton(node).props.disabled, false);
assert.equal(amountButton(node).props['aria-busy'], 'false');

// The gear opens an inline settings panel using the saved values.
gearButton(node).props.onClick();
node = render();
assert.equal(gearButton(node).props['aria-expanded'], 'true');
let settingsPanelNode = panel(node);
assert.ok(settingsPanelNode);
assert.equal(settingsPanelNode.props['data-deepseek-wallet-settings'], true);
assert.equal(settingsPanelNode.children[0].children[0], 'Настройки баланса');
const intervalRow = settingsPanelNode.children[1];
const intervalSelect = intervalRow.children[1];
assert.equal(intervalRow.children[0].children[0], 'Интервал обновления');
assert.equal(intervalSelect.props.value, '30');
assert.equal(intervalSelect.props['aria-label'], 'Интервал обновления');
assert.deepEqual(intervalSelect.children.map(option => option.children[0]), ['15 секунд', '30 секунд', '1 минута', '5 минут']);
const bonusToggle = settingsPanelNode.children[2].children[0];
assert.equal(bonusToggle.type, 'input');
assert.equal(bonusToggle.props.type, 'checkbox');
assert.equal(bonusToggle.props.checked, false);
assert.equal(settingsPanelNode.children[2].children[1].children[0], 'Показывать бонусный баланс');
const settingsRefresh = settingsPanelNode.children[3];
assert.equal(settingsRefresh.type, 'button');
assert.equal(settingsRefresh.children[0], 'Обновить сейчас');
assert.equal(settingsRefresh.props.disabled, false);

// Turning bonuses on shows the separate line immediately and persists only our settings key.
bonusToggle.props.onChange({ target: { checked: true } });
node = render();
assert.equal(panel(node).children[2].children[0].props.checked, true);
assert.equal(bonusRow(node)?.props['data-deepseek-wallet-bonus'], true);
assert.equal(bonusLabel(node), 'Бонусный баланс');
assert.equal(bonusText(node), '¥7.50');
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)), { intervalSeconds: 30, showBonus: true });
assert.equal(calls, 2);

// Changing the interval persists; unsupported values are rejected by normalization.
panel(node).children[1].children[1].props.onChange({ target: { value: '60' } });
node = render();
assert.equal(panel(node).children[1].children[1].props.value, '60');
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)), { intervalSeconds: 60, showBonus: true });
panel(node).children[1].children[1].props.onChange({ target: { value: '30' } });
node = render();
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)), { intervalSeconds: 30, showBonus: true });

// With a 30-second interval there is no server call yet at 15 seconds.
now = 17000;
remoteReply = { ok: true, value: ready('80.00', '1.40', '6.00') };
timerCallback();
await wait();
assert.equal(calls, 2);
assert.equal(cleared, 0);

// At 30 seconds the periodic refresh runs and updates amount, bonus and timestamp.
now = 32000;
timerCallback();
await wait();
node = render();
assert.equal(amountText(node), '$1.40 + ¥80.00');
assert.equal(bonusText(node), '¥6.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(32000));
assert.equal(calls, 3);

// The "Refresh now" button in the panel performs the same immediate refresh.
remoteReply = { ok: true, value: ready('79.00', '1.30', '5.50') };
now = 33000;
panel(node).children[3].props.onClick();
node = render();
assert.equal(panel(node).children[3].props.disabled, true);
assert.equal(amountButton(node).props.disabled, true);
await wait();
node = render();
assert.equal(amountText(node), '$1.30 + ¥79.00');
assert.equal(bonusText(node), '¥5.50');
assert.equal(updatedText(node), 'Обновлено в ' + clock(33000));
assert.equal(calls, 4);
assert.equal(panel(node).children[3].props.disabled, false);

// Hidden/minimized windows make no background requests and do not touch state.
doc.hidden = true;
doc.visibilityState = 'hidden';
now = 70000;
data = state(binary('82.00'));
remoteReply = { ok: true, value: ready('70.00', '1.00', '4.00') };
timerCallback();
await wait();
node = render();
assert.equal(calls, 4, 'no request while hidden, even past the interval');
assert.equal(amountText(node), '$1.30 + ¥79.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(33000));

// Becoming visible again reads the native snapshot and refreshes immediately.
doc.hidden = false;
doc.visibilityState = 'visible';
docListeners.get('visibilitychange')();
await wait();
node = render();
assert.equal(calls, 5);
assert.equal(amountText(node), '$1.00 + ¥70.00');
assert.equal(bonusText(node), '¥4.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(70000));

// Returning focus refreshes immediately; a failed background call keeps the last value/time.
remoteReply = { ok: false, error: { code: 'temporary' } };
winsListeners.get('focus')();
await wait();
node = render();
assert.equal(calls, 6);
assert.equal(amountText(node), '$1.00 + ¥70.00', 'failed refresh does not erase the last shown balance');
assert.equal(bonusText(node), '¥4.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(70000));
assert.equal(amountButton(node).props.disabled, false);

// Another configured interval elapses, then the native snapshot wins over fresh data.
remoteReply = { ok: true, value: ready('75.00', '1.10', '4.50') };
now = 100000;
timerCallback();
await wait();
node = render();
assert.equal(calls, 7);
assert.equal(amountText(node), '$1.10 + ¥75.00');
assert.equal(bonusText(node), '¥4.50');
assert.equal(updatedText(node), 'Обновлено в ' + clock(100000));

now = 101000;
data = state(binary('82.00'));
timerCallback();
await wait();
node = render();
assert.equal(calls, 7, 'reading the native snapshot needs no extra server call');
assert.equal(amountText(node), '¥82.00');
assert.equal(bonusText(node), '¥999.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(101000));

// Each supported language translates the row, bonus line, time, tooltip and buttons.
// Amounts themselves keep the same currency format in every language.
const labels = {
  ru: 'Баланс DeepSeek', en: 'DeepSeek balance', zh: 'DeepSeek 余额', es: 'Saldo de DeepSeek',
  fr: 'Solde DeepSeek', de: 'DeepSeek-Guthaben', ja: 'DeepSeek 残高', pt: 'Saldo do DeepSeek',
};
const bonusLabels = {
  ru: 'Бонусный баланс', en: 'Bonus balance', zh: '赠送余额', es: 'Saldo de bonificaciones',
  fr: 'Solde bonus', de: 'Bonusguthaben', ja: 'ボーナス残高', pt: 'Saldo de bônus',
};
const failedTexts = {
  ru: 'Не удалось обновить', en: 'Refresh failed', zh: '刷新失败', es: 'Error al actualizar',
  fr: 'Échec de l’actualisation', de: 'Abruf fehlgeschlagen', ja: '更新に失敗しました', pt: 'Falha ao atualizar',
};
for (const locale of Object.keys(labels)) {
  activeLocale = locale;
  const localized = render();
  assert.equal(labelOf(localized), labels[locale], 'label: ' + locale);
  assert.equal(localized.props.title, dictionaries[locale].hint, 'tooltip: ' + locale);
  assert.equal(amountText(localized), '¥82.00', 'amount format is locale-independent: ' + locale);
  assert.equal(bonusLabel(localized), bonusLabels[locale], 'bonus label: ' + locale);
  assert.equal(updatedText(localized), dictionaries[locale].updatedAt.replace('{time}', clock(101000)), 'time: ' + locale);
  assert.equal(amountButton(localized).props.title, dictionaries[locale].refresh);
  assert.equal(gearButton(localized).props.title, dictionaries[locale].settings);
  assert.equal(panel(localized).children[0].children[0], dictionaries[locale].settings);
  assert.equal(panel(localized).children[1].children[0].children[0], dictionaries[locale].interval);
  assert.deepEqual(panel(localized).children[1].children[1].children.map(option => option.children[0]), ['interval15', 'interval30', 'interval60', 'interval300'].map(key => dictionaries[locale][key]));
  assert.equal(panel(localized).children[2].children[1].children[0], dictionaries[locale].showBonus);
  assert.equal(panel(localized).children[3].children[0], dictionaries[locale].refreshNow);
}
activeLocale = 'it';
assert.equal(labelOf(render()), labels.en, 'unsupported UI language falls back to English');
activeLocale = 'ru';

// Native failure is shown in the active language; no bonus line or stale time remains.
data = state({ status: 'failed' });
timerCallback();
await wait();
for (const locale of Object.keys(failedTexts)) {
  activeLocale = locale;
  const localized = render();
  assert.equal(amountText(localized), failedTexts[locale], 'failure: ' + locale);
  assert.equal(labelOf(localized), labels[locale]);
  assert.equal(bonusRow(localized), null);
  assert.equal(updatedText(localized), undefined);
}
activeLocale = 'ru';

// All-zero monetary wallets show 0.00; no bonus line appears for an empty bonus list.
data = state(ready('0.00', '0.001', undefined));
timerCallback();
await wait();
node = render();
assert.equal(amountText(node), '0.00');
assert.equal(bonusRow(node), null);
assert.ok(updatedText(node).startsWith('Обновлено в '));

// Signed-out view hides all right-side controls, bonus, time and settings.
data = { view: { status: 'signed-out' }, details: {} };
timerCallback();
await wait();
node = render();
assert.equal(controls(node), null);
assert.equal(bonusRow(node), null);
assert.equal(updatedText(node), undefined);
assert.equal(panel(node), null);
assert.equal(labelOf(node), 'Баланс DeepSeek');

// Return to a signed-in state, then collapse the rail: the whole wrapper hides.
data = state(binary('82.00'));
timerCallback();
await wait();
assert.equal(amountText(render()), '¥82.00');
node = render(false);
assert.equal(node.props.style.display, 'none');
assert.equal(amountText(node), '¥82.00');
cleanup();
assert.equal(cleared, 1);
assert.equal(winsListeners.has('focus'), false);
assert.equal(docListeners.has('visibilitychange'), false);
disposeLocale();
assert.equal(registeredLocales.size, 0, 'locale dictionary registration is disposable');

// Formatting and settings normalization are tested as pure functions as well.
const formattingCode = code.slice(code.indexOf('function money('), code.indexOf('const REFRESH_EVERY_MS'));
const formatWallet = new Function(formattingCode + '\nreturn walletText;')();
registeredLocales.set('deepseek-wallet-footer', dictionaries);
const fmt = balance => formatWallet(balance, localeService.bind('deepseek-wallet-footer'));
assert.equal(fmt(ready('88.49', '1.67')), '$1.67 + ¥88.49');
assert.equal(fmt(binary('1234.50')), '¥1,234.50');
assert.equal(fmt(ready('0.00', '0.001')), '0.00');
assert.equal(fmt({ status: 'failed' }), 'Не удалось обновить');
assert.equal(fmt(undefined), 'Баланс…');
assert.equal(fmt({ status: 'ready', value: [{ currency: 'CNY', balance: 'bad' }] }), 'Не удалось обновить');
const settingsCode = code.slice(code.indexOf('const DEFAULT_SETTINGS'), code.indexOf('function clockTime('));
const normalizeSettings = new Function(settingsCode + '\nreturn normalizeSettings;')();
assert.deepEqual(normalizeSettings(undefined), { intervalSeconds: 15, showBonus: true });
assert.deepEqual(normalizeSettings({ intervalSeconds: 1, showBonus: 'yes' }), { intervalSeconds: 15, showBonus: true });
assert.deepEqual(normalizeSettings({ intervalSeconds: 300, showBonus: false }), { intervalSeconds: 300, showBonus: false });
assert.doesNotMatch(code, /\b(sessionStorage|document\.cookie|fetch\()/);
assert.match(code, /SETTINGS_KEY = 'dsh-deepseek-wallet-footer:settings'/);
assert.match(code, /getBalance\(client\)/);
assert.match(code, /id:\s*'dsh-deepseek-wallet-footer'/);
console.log('Восемь языков, настройки, ручное обновление, бонусы, время и пауза при скрытом окне проверены.');
