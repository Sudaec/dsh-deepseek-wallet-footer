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
const BASE = Date.parse('2026-12-29T18:09:00Z'); // Tuesday 21:09 Moscow, 02:09 Wednesday Beijing
let now = BASE + 1000;
let calls = 0;
let lastClient;
let remoteReply;
let activeLocale = 'ru';
let disposeLocale;
let sessionState = { byId: { 'session-one': { id: 'session-one', retainedBy: { mainView: 1 } } } };
const useSessions = selector => selector(sessionState);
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
// The default display zone is Moscow, regardless of the machine running tests.
const clock = timestamp => clockIn(timestamp, 'Europe/Moscow');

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
const messageKeys = [
  'allDayLow', 'bonus', 'city', 'country', 'failed', 'highNow', 'hint', 'interval', 'interval15', 'interval30',
  'interval300', 'interval60', 'label', 'loading', 'lowNow', 'lowSchedule', 'peakSchedule', 'refresh',
  'refreshNow', 'settings', 'showBonus', 'tariffDetails', 'tariffHint', 'tariffNote', 'today', 'tomorrow', 'unitDay',
  'spending', 'spentLaunch', 'spentToday', 'spentConversation', 'spentHour', 'spentHint',
  'unitHour', 'unitMinute', 'unitSecond', 'updatedAt',
];
for (const [locale, dictionary] of Object.entries(dictionaries)) {
  assert.deepEqual(Object.keys(dictionary).sort(), [...messageKeys].sort(), 'complete dictionary: ' + locale);
  for (const key of messageKeys) assert.ok(dictionary[key].length > 0 && !dictionary[key].includes('\uFFFD'), locale + '.' + key);
  assert.ok(dictionary.updatedAt.includes('{time}'), 'time placeholder: ' + locale);
  assert.ok(dictionary.lowNow.includes('{time}') && dictionary.highNow.includes('{time}'), 'countdown placeholder: ' + locale);
}

const render = (wide = true) => { cursor = 0; return registration.component({ wide, useSessions }); };
const mainRow = node => node.children[0];
const controls = node => mainRow(node).children[1] ?? null;
const amountButton = node => controls(node)?.children[0] ?? null;
const gearButton = node => controls(node)?.children[1] ?? null;
const amountText = node => amountButton(node)?.children[0];
const labelOf = node => mainRow(node).children[0].children[0];
const childBy = (node, key) => node?.children?.find(child => child && child.props && child.props[key]) ?? null;
const deepBy = (node, key) => {
  if (!node || typeof node !== 'object') return null;
  if (node.props?.[key]) return node;
  for (const child of node.children || []) {
    const found = deepBy(child, key);
    if (found) return found;
  }
  return null;
};
const bonusRow = node => childBy(node, 'data-deepseek-wallet-bonus');
const bonusLabel = node => bonusRow(node)?.children[0]?.children[0];
const bonusText = node => bonusRow(node)?.children[1]?.children[0];
const spendingRow = (node, kind) => (node.children || []).find(child => child?.props?.['data-deepseek-wallet-spend'] === kind) ?? null;
const spendingLabel = (node, kind) => spendingRow(node, kind)?.children[0]?.children[0];
const spendingText = (node, kind) => spendingRow(node, kind)?.children[1]?.children[0];
const spendingBlock = node => childBy(panel(node), 'data-deepseek-wallet-spending-settings');
const spendingToggle = (node, kind) => spendingBlock(node)?.children.find(child => child?.children?.[0]?.props?.['data-deepseek-wallet-spend-toggle'] === kind)?.children[0] ?? null;
const tariffRow = node => childBy(node, 'data-deepseek-wallet-tariff');
const tariffText = node => tariffRow(node)?.children[1]?.children[0] ?? null;
const updatedRow = node => childBy(node, 'data-deepseek-wallet-updated');
const updatedText = node => updatedRow(node)?.children[0];
const settingsViewport = node => childBy(node, 'data-deepseek-wallet-settings');
const panel = node => childBy(settingsViewport(node), 'data-deepseek-wallet-settings-content');
const countrySelect = node => deepBy(panel(node), 'data-deepseek-wallet-country');
const citySelect = node => deepBy(panel(node), 'data-deepseek-wallet-timezone');
const scheduleBlock = node => childBy(panel(node), 'data-deepseek-wallet-schedule');
const tariffToggle = node => deepBy(panel(node), 'data-deepseek-wallet-tariff-toggle');
const tariffDetailsBlock = node => deepBy(panel(node), 'data-deepseek-wallet-tariff-details');
const intervalSelect = node => deepBy(panel(node), 'data-deepseek-wallet-interval');
const scheduleDays = node => tariffDetailsBlock(node)?.children.filter(child => child.props?.['data-deepseek-wallet-schedule-day']) ?? [];
const bonusToggle = node => panel(node)?.children[5]?.children[0] ?? null;
const settingsRefresh = node => panel(node)?.children[7] ?? null;
const clockIn = (timestamp, timezone) => new Intl.DateTimeFormat('en-GB', {
  timeZone: timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
}).format(new RealDate(timestamp));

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
assert.equal(spendingLabel(node, 'launch'), 'За этот запуск');
assert.equal(spendingText(node, 'launch'), '≈ 0.00', 'first read is the baseline, not spending');
assert.equal(spendingRow(node, 'today'), null, 'only the default launch metric is shown');
assert.equal(spendingRow(node, 'hour'), null);
assert.equal(spendingRow(node, 'conversation'), null);
assert.deepEqual(JSON.parse(storageData.get('dsh-deepseek-wallet-footer:spending')), {
  day: '2026-12-29', today: {}, hour: [],
}, 'a baseline alone records no amount, only the local day of the ledger');
assert.equal(tariffRow(node)?.props['data-tariff'], 'low');
assert.equal(tariffText(node), 'Низкий тариф · ещё 6 ч 50 мин');
assert.match(tariffRow(node).props.title, /09:00–12:00 и 14:00–18:00/);
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 1000));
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
now = BASE + 2000;
amountButton(node).props.onClick();
node = render();
assert.equal(amountButton(node).props.disabled, true);
assert.equal(amountButton(node).props['aria-busy'], 'true');
assert.equal(amountText(node), '$1.67 + ¥83.00', 'old value stays visible while refreshing');
await wait();
node = render();
assert.equal(amountText(node), '$1.50 + ¥84.00');
assert.equal(spendingText(node, 'launch'), '≈ $0.17 + ¥3.84', 'decrease includes topped-up and bonus wallets');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 2000));
assert.equal(calls, 2);
assert.equal(amountButton(node).props.disabled, false);
assert.equal(amountButton(node).props['aria-busy'], 'false');

// The gear opens an inline settings panel using the saved values.
gearButton(node).props.onClick();
node = render();
assert.equal(gearButton(node).props['aria-expanded'], 'true');
const settingsScroller = settingsViewport(node);
let settingsPanelNode = panel(node);
assert.ok(settingsScroller);
assert.ok(settingsPanelNode);
assert.equal(settingsScroller.props['data-deepseek-wallet-settings'], true);
assert.equal(settingsScroller.props.role, 'region');
assert.equal(settingsScroller.props['aria-label'], 'Настройки баланса');
assert.equal(settingsScroller.props.tabIndex, 0, 'the scrollable region is reachable from the keyboard');
assert.equal(settingsScroller.props.style.maxHeight, 'min(55vh, calc(100vh - 280px))');
assert.equal(settingsScroller.props.style.overflowY, 'auto');
assert.equal(settingsScroller.props.style.overflowX, 'hidden');
assert.equal(settingsScroller.props.style.overscrollBehavior, 'contain');
assert.equal(settingsScroller.props.style.scrollbarWidth, 'thin');
assert.equal(settingsPanelNode.props['data-deepseek-wallet-settings-content'], true);
assert.equal(settingsPanelNode.children[0].children[0], 'Настройки баланса');
assert.equal(tariffRow(node), null, 'the compact tariff line gives way to the settings schedule while open');

// Time zone is picked in two steps: country first, then its main city.
assert.equal(countrySelect(node).props.value, 'RU');
assert.equal(countrySelect(node).props['aria-label'], 'Страна');
assert.equal(countrySelect(node).children.length, 50);
assert.equal(countrySelect(node).children[0].children[0], 'Россия');
assert.equal(citySelect(node).props.value, 'Europe/Moscow');
assert.equal(citySelect(node).props['aria-label'], 'Город');
assert.deepEqual(citySelect(node).children.map(option => option.children[0]), [
  'Москва · UTC+3', 'Калининград · UTC+2', 'Самара · UTC+4', 'Екатеринбург · UTC+5',
  'Омск · UTC+6', 'Новосибирск · UTC+7', 'Иркутск · UTC+8', 'Якутск · UTC+9',
  'Владивосток · UTC+10', 'Магадан · UTC+11', 'Петропавловск-Камчатский · UTC+12',
]);

// The schedule immediately shows expensive hours in the chosen zone and
// marks days without a peak window as fully cheap: here New Year's Day and
// the weekend, followed by the first working Monday of 2027.
const scheduleNode = scheduleBlock(node);
assert.ok(scheduleNode);
assert.equal(scheduleNode.props['data-deepseek-wallet-schedule'], true);
assert.equal(scheduleNode.children[0].children[0], 'Низкий тариф · ещё 6 ч 50 мин');
assert.equal(scheduleNode.children.filter(Boolean).length, 2, 'collapsed by default: only the current status and the disclosure remain');
assert.equal(tariffDetailsBlock(node), null);
assert.equal(deepBy(panel(node), 'data-deepseek-wallet-schedule-day'), null, 'the seven-day list starts hidden');
const detailsButton = tariffToggle(node);
assert.ok(detailsButton);
assert.equal(detailsButton.type, 'button');
assert.equal(detailsButton.props['aria-expanded'], 'false');
assert.equal(detailsButton.props['aria-controls'], 'deepseek-wallet-tariff-details');
assert.equal(detailsButton.props.title, 'Расписание и условия');
assert.equal(detailsButton.children[0].children[0], 'Расписание и условия');

// Opening the disclosure reveals the full explanation without changing any
// settings, requesting the balance, or letting the panel grow out of the window.
const callsBeforeDetails = calls;
detailsButton.props.onClick();
node = render();
assert.equal(calls, callsBeforeDetails, 'expanding the description makes no API call');
assert.equal(tariffToggle(node).props['aria-expanded'], 'true');
const tariffDetails = tariffDetailsBlock(node);
assert.ok(tariffDetails);
assert.equal(tariffDetails.props.id, 'deepseek-wallet-tariff-details');
assert.equal(tariffDetails.children[0].children[0], 'Высокий тариф по этому поясу:');
const days = scheduleDays(node);
assert.equal(days.length, 7);
assert.equal(days[0].children[0], 'Сегодня: 04:00–07:00, 09:00–13:00');
assert.equal(days[1].children[0], 'Завтра: 04:00–07:00, 09:00–13:00');
assert.ok(days[2].children[0].endsWith(': 04:00–07:00, 09:00–13:00'));
assert.ok(!days[2].children[0].startsWith('Сегодня') && !days[2].children[0].startsWith('Завтра'), 'later days carry a short date');
assert.ok(days[3].children[0].endsWith(': низкий тариф весь день'), 'holiday is fully off-peak');
assert.ok(days[4].children[0].endsWith(': низкий тариф весь день'));
assert.ok(days[5].children[0].endsWith(': низкий тариф весь день'));
assert.ok(days[6].children[0].endsWith(': 04:00–07:00, 09:00–13:00'));
assert.ok(tariffDetails.children[8].children[0].startsWith('Остальное время — низкий тариф'));
assert.ok(tariffDetails.children[9].children[0].includes('вдвое дешевле'));

// It can be folded again, and opening it once more keeps the panel and its values.
tariffToggle(node).props.onClick();
node = render();
assert.equal(tariffToggle(node).props['aria-expanded'], 'false');
assert.equal(tariffDetailsBlock(node), null);
assert.ok(countrySelect(node) && intervalSelect(node) && settingsRefresh(node), 'other settings stay in place when folded');
assert.equal(calls, callsBeforeDetails);
tariffToggle(node).props.onClick();
node = render();
assert.ok(tariffDetailsBlock(node));
assert.equal(settingsScroller.props.style.maxHeight, 'min(55vh, calc(100vh - 280px))', 'the height cap does not depend on expansion');

// Country first, then city. A new country selects its main city, changing
// the city updates the preview, and returning to Russia selects Moscow.
countrySelect(node).props.onChange({ target: { value: 'US' } });
node = render();
assert.equal(countrySelect(node).props.value, 'US');
assert.equal(citySelect(node).props.value, 'America/New_York');
assert.deepEqual(citySelect(node).children.map(option => option.children[0]), [
  'Нью-Йорк · UTC−5', 'Чикаго · UTC−6', 'Денвер · UTC−7', 'Финикс · UTC−7',
  'Лос-Анджелес · UTC−8', 'Анкоридж · UTC−9', 'Гонолулу · UTC−10',
]);
assert.equal(JSON.parse(storageData.get(SETTINGS_KEY)).timezone, 'America/New_York');
citySelect(node).props.onChange({ target: { value: 'America/Los_Angeles' } });
node = render();
assert.equal(citySelect(node).props.value, 'America/Los_Angeles');
assert.equal(JSON.parse(storageData.get(SETTINGS_KEY)).timezone, 'America/Los_Angeles');
assert.equal(scheduleDays(node).length, 7, 'schedule follows the newly chosen city');
countrySelect(node).props.onChange({ target: { value: 'RU' } });
node = render();
assert.equal(countrySelect(node).props.value, 'RU');
assert.equal(citySelect(node).props.value, 'Europe/Moscow', 'Russia defaults to its main city');
assert.equal(JSON.parse(storageData.get(SETTINGS_KEY)).timezone, 'Europe/Moscow');
assert.equal(scheduleDays(node)[0].children[0], 'Сегодня: 04:00–07:00, 09:00–13:00');

const intervalRow = settingsPanelNode.children[4];
const intervalSelectControl = intervalRow.children[1];
assert.equal(intervalRow.children[0].children[0], 'Интервал обновления');
assert.equal(intervalSelectControl.props.value, '30');
assert.equal(intervalSelectControl.props['aria-label'], 'Интервал обновления');
assert.deepEqual(intervalSelectControl.children.map(option => option.children[0]), ['15 секунд', '30 секунд', '1 минута', '5 минут']);
assert.equal(bonusToggle(node).type, 'input');
assert.equal(bonusToggle(node).props.type, 'checkbox');
assert.equal(bonusToggle(node).props.checked, false);
assert.equal(settingsPanelNode.children[5].children[1].children[0], 'Показывать бонусный баланс');
assert.equal(settingsRefresh(node).type, 'button');
assert.equal(settingsRefresh(node).children[0], 'Обновить сейчас');
assert.equal(settingsRefresh(node).props.disabled, false);
const spendBlock = spendingBlock(node);
assert.ok(spendBlock);
assert.equal(spendBlock.children[0].children[0], 'Показывать расходы');
assert.deepEqual(spendBlock.children.slice(1, 5).map(label => label.children[1].children[0]), [
  'За этот запуск', 'За сегодня', 'За этот разговор', 'За последний час',
]);
assert.deepEqual(['launch', 'today', 'conversation', 'hour'].map(kind => spendingToggle(node, kind).props.checked), [true, false, false, false]);
assert.equal(spendBlock.children[5].children[0], dictionaries.ru.spentHint);
assert.equal(spendingRow(node, 'launch').props.title, dictionaries.ru.spentHint);

// Turning bonuses on shows the separate line immediately and persists only our settings key.
bonusToggle(node).props.onChange({ target: { checked: true } });
node = render();
assert.equal(bonusToggle(node).props.checked, true);
assert.equal(bonusRow(node)?.props['data-deepseek-wallet-bonus'], true);
assert.equal(bonusLabel(node), 'Бонусный баланс');
assert.equal(bonusText(node), '¥7.50');
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)), { intervalSeconds: 30, showBonus: true, timezone: 'Europe/Moscow', spendMetrics: ['launch'] });
assert.equal(calls, 2);

// Changing the interval persists; unsupported values are rejected by normalization.
intervalSelect(node).props.onChange({ target: { value: '60' } });
node = render();
assert.equal(intervalSelect(node).props.value, '60');
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)), { intervalSeconds: 60, showBonus: true, timezone: 'Europe/Moscow', spendMetrics: ['launch'] });
intervalSelect(node).props.onChange({ target: { value: '30' } });
node = render();
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)), { intervalSeconds: 30, showBonus: true, timezone: 'Europe/Moscow', spendMetrics: ['launch'] });

// Spending metrics are independent checkboxes. They update the visible rows
// immediately, persist in canonical order, and never trigger an API call.
spendingToggle(node, 'today').props.onChange({ target: { checked: true } });
node = render();
assert.equal(spendingText(node, 'today'), '≈ $0.17 + ¥3.84');
assert.equal(spendingRow(node, 'hour'), null);
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)).spendMetrics, ['launch', 'today']);
spendingToggle(node, 'hour').props.onChange({ target: { checked: true } });
node = render();
spendingToggle(node, 'conversation').props.onChange({ target: { checked: true } });
node = render();
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)).spendMetrics, ['launch', 'today', 'conversation', 'hour']);
for (const kind of ['launch', 'today', 'conversation', 'hour']) {
  assert.equal(spendingText(node, kind), '≈ $0.17 + ¥3.84', kind + ' reflects the same observed debit');
}
assert.equal(spendingLabel(node, 'conversation'), 'За этот разговор');
assert.equal(spendingLabel(node, 'hour'), 'За последний час');
for (const kind of ['today', 'hour', 'conversation']) {
  spendingToggle(node, kind).props.onChange({ target: { checked: false } });
  node = render();
  assert.equal(spendingRow(node, kind), null);
}
assert.deepEqual(JSON.parse(storageData.get(SETTINGS_KEY)).spendMetrics, ['launch']);
assert.equal(spendingText(node, 'launch'), '≈ $0.17 + ¥3.84', 'changing visibility keeps the accumulated launch total');
assert.equal(calls, 2);

// With a 30-second interval there is no server call yet at 15 seconds.
now = BASE + 17000;
remoteReply = { ok: true, value: ready('80.00', '1.40', '6.00') };
timerCallback();
await wait();
assert.equal(calls, 2);
assert.equal(cleared, 0);

// At 30 seconds the periodic refresh runs and updates amount, bonus and timestamp.
now = BASE + 32000;
timerCallback();
await wait();
node = render();
assert.equal(amountText(node), '$1.40 + ¥80.00');
assert.equal(bonusText(node), '¥6.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 32000));
assert.equal(calls, 3);

// The "Refresh now" button in the panel performs the same immediate refresh.
remoteReply = { ok: true, value: ready('79.00', '1.30', '5.50') };
now = BASE + 33000;
settingsRefresh(node).props.onClick();
node = render();
assert.equal(settingsRefresh(node).props.disabled, true);
assert.equal(amountButton(node).props.disabled, true);
await wait();
node = render();
assert.equal(amountText(node), '$1.30 + ¥79.00');
assert.equal(bonusText(node), '¥5.50');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 33000));
assert.equal(calls, 4);
assert.equal(settingsRefresh(node).props.disabled, false);

// Hidden/minimized windows make no background requests and do not touch state.
doc.hidden = true;
doc.visibilityState = 'hidden';
now = BASE + 70000;
data = state(binary('82.00'));
remoteReply = { ok: true, value: ready('70.00', '1.00', '4.00') };
timerCallback();
await wait();
node = render();
assert.equal(calls, 4, 'no request while hidden, even past the interval');
assert.equal(amountText(node), '$1.30 + ¥79.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 33000));

// Becoming visible again reads the native snapshot and refreshes immediately.
doc.hidden = false;
doc.visibilityState = 'visible';
docListeners.get('visibilitychange')();
await wait();
node = render();
assert.equal(calls, 5);
assert.equal(amountText(node), '$1.00 + ¥70.00');
assert.equal(bonusText(node), '¥4.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 70000));

// Returning focus refreshes immediately; a failed background call keeps the last value/time.
remoteReply = { ok: false, error: { code: 'temporary' } };
winsListeners.get('focus')();
await wait();
node = render();
assert.equal(calls, 6);
assert.equal(amountText(node), '$1.00 + ¥70.00', 'failed refresh does not erase the last shown balance');
assert.equal(bonusText(node), '¥4.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 70000));
assert.equal(amountButton(node).props.disabled, false);

// Another configured interval elapses, then the native snapshot wins over fresh data.
remoteReply = { ok: true, value: ready('75.00', '1.10', '4.50') };
now = BASE + 100000;
timerCallback();
await wait();
node = render();
assert.equal(calls, 7);
assert.equal(amountText(node), '$1.10 + ¥75.00');
assert.equal(bonusText(node), '¥4.50');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 100000));

now = BASE + 101000;
data = state(binary('82.00'));
timerCallback();
await wait();
node = render();
assert.equal(calls, 7, 'reading the native snapshot needs no extra server call');
assert.equal(amountText(node), '¥82.00');
assert.equal(bonusText(node), '¥999.00');
assert.equal(updatedText(node), 'Обновлено в ' + clock(BASE + 101000));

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
const mainCityLabels = {
  ru: 'Москва · UTC+3', en: 'Moscow · UTC+3', zh: '莫斯科 · UTC+3', es: 'Moscú · UTC+3',
  fr: 'Moscou · UTC+3', de: 'Moskau · UTC+3', ja: 'モスクワ · UTC+3', pt: 'Moscou · UTC+3',
};
for (const locale of Object.keys(labels)) {
  activeLocale = locale;
  const localized = render();
  assert.equal(labelOf(localized), labels[locale], 'label: ' + locale);
  assert.equal(localized.props.title, dictionaries[locale].hint, 'tooltip: ' + locale);
  assert.equal(amountText(localized), '¥82.00', 'amount format is locale-independent: ' + locale);
  assert.equal(bonusLabel(localized), bonusLabels[locale], 'bonus label: ' + locale);
  assert.equal(updatedText(localized), dictionaries[locale].updatedAt.replace('{time}', clock(BASE + 101000)), 'time: ' + locale);
  assert.equal(amountButton(localized).props.title, dictionaries[locale].refresh);
  assert.equal(gearButton(localized).props.title, dictionaries[locale].settings);
  assert.equal(panel(localized).children[0].children[0], dictionaries[locale].settings);
  assert.equal(panel(localized).children[1].children[0].children[0], dictionaries[locale].country);
  assert.equal(countrySelect(localized).props['aria-label'], dictionaries[locale].country);
  assert.equal(panel(localized).children[2].children[0].children[0], dictionaries[locale].city);
  assert.equal(citySelect(localized).props['aria-label'], dictionaries[locale].city);
  assert.equal(citySelect(localized).children[0].children[0], mainCityLabels[locale], 'main city is translated: ' + locale);
  assert.equal(citySelect(localized).children.length, 11, 'all Russian cities stay available: ' + locale);
  assert.equal(scheduleBlock(localized).children[0].children[0], dictionaries[locale].lowNow.replace('{time}', '6 ' + dictionaries[locale].unitHour + ' 49 ' + dictionaries[locale].unitMinute), 'tariff status: ' + locale);
  assert.equal(tariffToggle(localized).props.title, dictionaries[locale].tariffDetails, 'tariff disclosure label: ' + locale);
  assert.equal(tariffToggle(localized).children[0].children[0], dictionaries[locale].tariffDetails, 'tariff toggle text: ' + locale);
  assert.equal(tariffToggle(localized).props['aria-expanded'], 'true');
  assert.equal(tariffDetailsBlock(localized).children[0].children[0], dictionaries[locale].peakSchedule, 'schedule title: ' + locale);
  assert.equal(tariffDetailsBlock(localized).children[8].children[0], dictionaries[locale].lowSchedule, 'low schedule note: ' + locale);
  assert.equal(tariffDetailsBlock(localized).children[9].children[0], dictionaries[locale].tariffNote, 'tariff note: ' + locale);
  assert.equal(tariffRow(localized), null, 'compact line hidden while settings are open: ' + locale);
  assert.equal(panel(localized).children[4].children[0].children[0], dictionaries[locale].interval);
  assert.deepEqual(intervalSelect(localized).children.map(option => option.children[0]), ['interval15', 'interval30', 'interval60', 'interval300'].map(key => dictionaries[locale][key]));
  assert.equal(panel(localized).children[5].children[1].children[0], dictionaries[locale].showBonus);
  assert.equal(spendingBlock(localized).children[0].children[0], dictionaries[locale].spending);
  assert.deepEqual(spendingBlock(localized).children.slice(1, 5).map(label => label.children[1].children[0]), [
    dictionaries[locale].spentLaunch, dictionaries[locale].spentToday, dictionaries[locale].spentConversation, dictionaries[locale].spentHour,
  ]);
  assert.equal(spendingLabel(localized, 'launch'), dictionaries[locale].spentLaunch);
  assert.equal(spendingRow(localized, 'launch').props.title, dictionaries[locale].spentHint);
  assert.equal(settingsRefresh(localized).children[0], dictionaries[locale].refreshNow);
}
activeLocale = 'it';
const italian = render();
assert.equal(labelOf(italian), labels.en, 'unsupported UI language falls back to English');
assert.equal(citySelect(italian).children[0].children[0], 'Moscow · UTC+3', 'unsupported language falls back to English city names');
activeLocale = 'ru';

// Closing the gear discards the expanded explanation; next opening starts compact again.
assert.ok(tariffDetailsBlock(node));
gearButton(node).props.onClick();
node = render();
assert.equal(settingsViewport(node), null);
assert.equal(gearButton(node).props['aria-expanded'], 'false');
gearButton(node).props.onClick();
node = render();
assert.ok(settingsViewport(node));
assert.equal(tariffToggle(node).props['aria-expanded'], 'false', 'reopened settings start with the description folded');
assert.equal(tariffDetailsBlock(node), null);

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
const settingsCode = code.slice(code.indexOf('const SPENDING_KEY'), code.indexOf('function clockTime('));
const normalizeSettings = new Function(settingsCode + '\nreturn normalizeSettings;')();
assert.deepEqual(normalizeSettings(undefined), { intervalSeconds: 15, showBonus: true, timezone: 'Europe/Moscow', spendMetrics: ['launch'] });
assert.deepEqual(normalizeSettings({ intervalSeconds: 1, showBonus: 'yes' }), { intervalSeconds: 15, showBonus: true, timezone: 'Europe/Moscow', spendMetrics: ['launch'] });
assert.deepEqual(normalizeSettings({ intervalSeconds: 300, showBonus: false }), { intervalSeconds: 300, showBonus: false, timezone: 'Europe/Moscow', spendMetrics: ['launch'] });
assert.deepEqual(normalizeSettings({ intervalSeconds: 30, showBonus: false, timezone: 'Mars/Olympus' }), { intervalSeconds: 30, showBonus: false, timezone: 'Europe/Moscow', spendMetrics: ['launch'] });
assert.deepEqual(normalizeSettings({ spendMetrics: ['hour', 'launch', 'hour', 'bogus'] }).spendMetrics, ['launch', 'hour'], 'only known metrics, in canonical order');
assert.deepEqual(normalizeSettings({ spendMetrics: [] }).spendMetrics, [], 'all unchecked stays unchecked');
assert.deepEqual(normalizeSettings({ spendMetrics: 'today' }).spendMetrics, ['launch'], 'damaged value keeps the safe default');
assert.equal(normalizeSettings({ timezone: 'Asia/Tokyo' }).timezone, 'Asia/Tokyo');

// Country/city data: every offered zone must be a real IANA zone.
const countriesCode = code.slice(code.indexOf('const COUNTRIES'), code.indexOf('const TIMEZONE_IDS'));
const countries = new Function(countriesCode + '\nreturn COUNTRIES;')();
assert.equal(countries.length, 50);
const offeredZones = countries.flatMap(country => country.zones);
assert.equal(new Set(offeredZones.map(zone => zone.id)).size, offeredZones.length, 'each city has its own zone id');
for (const zone of offeredZones) {
  assert.ok(typeof zone.city === 'string' && zone.city.length > 1, zone.id);
  assert.doesNotThrow(() => new Intl.DateTimeFormat('ru', { timeZone: zone.id }).format(0), 'real IANA zone: ' + zone.id);
}
assert.equal(countries[0].code, 'RU');
assert.equal(countries[0].zones[0].id, 'Europe/Moscow', 'Russia defaults to Moscow');

// City names are pulled automatically from the active DSH interface language.
const cityCode = code.slice(code.indexOf('const CITY_NAMES = {'), code.indexOf('// DeepSeek API peak hours'));
const cityNames = new Function(cityCode + '\nreturn CITY_NAMES;')();
for (const language of ['en', 'zh', 'ja']) {
  assert.equal(Object.keys(cityNames[language]).length, offeredZones.length, 'complete city dictionary: ' + language);
  for (const zone of offeredZones) assert.ok(cityNames[language][zone.id]?.length > 1, language + ': ' + zone.id);
}
for (const language of ['en', 'es', 'fr', 'de', 'pt']) {
  for (const zone of offeredZones) {
    const name = cityNames[language]?.[zone.id] || cityNames.en[zone.id];
    assert.ok(name && name.length > 1, language + ' city fallback: ' + zone.id);
    assert.doesNotMatch(name, /[\u0400-\u04FF]/, 'no Russian text in Latin-script city dictionary: ' + language + ': ' + zone.id);
  }
}

// Tariff clock is anchored to Beijing time no matter where the user is.
const scheduleConstants = code.slice(code.indexOf('const BEIJING_OFFSET_MS'), code.indexOf('const MESSAGES = {'));
const scheduleCode = code.slice(code.indexOf('const zoneFormatters'), code.indexOf('const regionNameFormatters'));
const scheduleApi = new Function(scheduleConstants + '\n' + scheduleCode +
  '\nreturn { tariffState, formatRemaining, upcomingPeakSchedule, zoneOffsetMinutes, utcOffsetLabel, clockTime };')();
const at = iso => Date.parse(iso);
const nextAt = iso => {
  const state = scheduleApi.tariffState(at(iso));
  return [state.low, new RealDate(state.nextChange).toISOString()];
};
// Tuesday 21:09 Moscow = Wednesday 02:09 Beijing: off-peak until Beijing 09:00.
assert.deepEqual(nextAt('2026-12-29T18:09:00Z'), [true, '2026-12-30T01:00:00.000Z']);
assert.deepEqual(nextAt('2026-12-30T02:30:00Z'), [false, '2026-12-30T04:00:00.000Z'], 'Beijing 10:30 is peak');
assert.deepEqual(nextAt('2026-12-30T04:00:00Z'), [true, '2026-12-30T06:00:00.000Z'], 'Beijing 12:00 is already off-peak');
assert.deepEqual(nextAt('2026-12-30T04:30:00Z'), [true, '2026-12-30T06:00:00.000Z'], 'lunch break is off-peak');
assert.deepEqual(nextAt('2026-12-30T06:00:00Z'), [false, '2026-12-30T10:00:00.000Z'], 'Beijing 14:00 is peak');
assert.deepEqual(nextAt('2026-12-25T10:00:00Z'), [true, '2026-12-28T01:00:00.000Z'], 'Friday 18:00 Beijing runs off-peak through the weekend');
assert.deepEqual(nextAt('2026-12-26T03:00:00Z'), [true, '2026-12-28T01:00:00.000Z'], 'Saturday is off-peak all day');
// Chinese public holidays (official State Council calendars for 2026 and 2027).
assert.deepEqual(nextAt('2026-10-01T02:00:00Z'), [true, '2026-10-08T01:00:00.000Z'], 'National Day week is off-peak');
assert.deepEqual(nextAt('2027-02-08T02:00:00Z'), [true, '2027-02-15T01:00:00.000Z'], 'Spring Festival 2027 is off-peak');
assert.deepEqual(nextAt('2027-06-09T02:00:00Z'), [true, '2027-06-10T01:00:00.000Z'], 'Dragon Boat Day 2027 is off-peak');
// Adjusted weekend workdays still count as weekends for peak pricing.
assert.deepEqual(nextAt('2027-01-31T02:00:00Z'), [true, '2027-02-01T01:00:00.000Z'], 'Sunday is still off-peak');
assert.deepEqual(nextAt('2027-05-08T02:00:00Z'), [true, '2027-05-10T01:00:00.000Z'], 'adjusted Saturday workday stays off-peak');

const ruUnit = key => dictionaries.ru[key] ?? key;
assert.equal(scheduleApi.formatRemaining((6 * 3600 + 51 * 60) * 1000, ruUnit), '6 ч 51 мин');
assert.equal(scheduleApi.formatRemaining((2 * 86400 + 15 * 3600) * 1000, ruUnit), '2 д 15 ч');
assert.equal(scheduleApi.formatRemaining(90 * 60 * 1000, ruUnit), '1 ч 30 мин');
assert.equal(scheduleApi.formatRemaining(59 * 1000, ruUnit), '59 с');
assert.equal(scheduleApi.formatRemaining(0, ruUnit), '0 с');

// Schedule preview: seven local days in the chosen city, starting today.
const moscowWeek = scheduleApi.upcomingPeakSchedule('Europe/Moscow', at('2026-12-23T12:00:00Z'));
assert.deepEqual(moscowWeek.map(day => day.key), ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29']);
assert.deepEqual(moscowWeek[0].ranges, ['04:00–07:00', '09:00–13:00']);
assert.deepEqual(moscowWeek[2].ranges, ['04:00–07:00', '09:00–13:00']);
assert.deepEqual(moscowWeek[3].ranges, [], 'Saturday is fully off-peak');
assert.deepEqual(moscowWeek[4].ranges, [], 'Sunday is fully off-peak');
assert.deepEqual(moscowWeek[5].ranges, ['04:00–07:00', '09:00–13:00'], 'Monday peak resumes');
assert.deepEqual(scheduleApi.upcomingPeakSchedule('Asia/Shanghai', at('2026-12-23T12:00:00Z'))[0].ranges, ['09:00–12:00', '14:00–18:00']);
assert.deepEqual(scheduleApi.upcomingPeakSchedule('Asia/Kolkata', at('2026-12-23T12:00:00Z'))[0].ranges, ['06:30–09:30', '11:30–15:30'], 'half-hour offset');
assert.deepEqual(scheduleApi.upcomingPeakSchedule('Asia/Tokyo', at('2026-12-23T12:00:00Z'))[0].ranges, ['10:00–13:00', '15:00–19:00']);

// Western zones may put a Beijing morning window on the previous local date.
const newYorkWinter = scheduleApi.upcomingPeakSchedule('America/New_York', at('2026-12-23T12:00:00Z'));
assert.deepEqual(newYorkWinter[0].ranges, ['01:00–05:00', '20:00–23:00']);
const newYorkSummer = scheduleApi.upcomingPeakSchedule('America/New_York', at('2027-07-14T12:00:00Z'));
assert.deepEqual(newYorkSummer[0].ranges, ['02:00–06:00', '21:00–24:00'], 'daylight saving shifts the ranges');
const anchorage = scheduleApi.upcomingPeakSchedule('America/Anchorage', at('2026-12-23T12:00:00Z'));
assert.deepEqual(anchorage[0].ranges, ['00:00–01:00', '16:00–19:00', '21:00–24:00'], 'cross-midnight windows are split');

// Year boundary and holidays are visible in the selected city's week.
const holidayWeek = scheduleApi.upcomingPeakSchedule('Europe/Moscow', at('2026-12-29T18:09:00Z'));
assert.deepEqual(holidayWeek.map(day => day.key), ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
assert.deepEqual(holidayWeek[2].ranges, ['04:00–07:00', '09:00–13:00']);
assert.deepEqual(holidayWeek[3].ranges, [], 'New Year holiday is off-peak');
assert.deepEqual(holidayWeek[4].ranges, []);
assert.deepEqual(holidayWeek[5].ranges, []);
assert.deepEqual(holidayWeek[6].ranges, ['04:00–07:00', '09:00–13:00'], 'first working Monday of 2027');
assert.equal(scheduleApi.clockTime(at('2026-12-30T02:30:45Z'), 'Asia/Shanghai'), '10:30:45');
assert.equal(scheduleApi.utcOffsetLabel(scheduleApi.zoneOffsetMinutes('America/New_York', at('2027-01-15T12:00:00Z'))), 'UTC−5');
assert.equal(scheduleApi.utcOffsetLabel(scheduleApi.zoneOffsetMinutes('America/New_York', at('2027-07-15T12:00:00Z'))), 'UTC−4');
assert.equal(scheduleApi.utcOffsetLabel(scheduleApi.zoneOffsetMinutes('Asia/Kolkata', at('2027-01-15T12:00:00Z'))), 'UTC+5:30');

// Spending accounting is tested as pure functions: precise debits, bonuses,
// top-ups, conversation attribution, day rollover, the sliding hour window and
// the persisted ledger format.
const spendingCode = code.slice(code.indexOf('const SPENDING_KEY'), code.indexOf('function clockTime('));
const spending = new Function(formattingCode + '\n' + spendingCode +
  '\nreturn { micros, balanceTotals, spendDelta, accountForSpending, createSpendTracker, normalizeSpending, serializeSpending, hourSpend, formatUnits, formatSpending, spendingDayKey };')();
assert.equal(spending.formatUnits(120000n), '0.12');
assert.equal(spending.formatUnits(1200000n), '1.20');
assert.equal(spending.formatUnits(3n), '0.000003');
assert.equal(spending.formatUnits(227615n), '0.23', 'ordinary amounts are rounded to cents only for display');
assert.equal(spending.formatUnits(9950000n), '9.95', 'rounding up carries into the whole part without floating point');
assert.equal(spending.formatSpending({}), '≈ 0.00');
assert.equal(spending.formatSpending({ USD: 500n, CNY: 123456n, EUR: 1000000n }), '≈ $0.0005 + ¥0.12 + EUR 1.00');
assert.equal(spending.micros('12.3456789'), 12345678n, 'fractions beyond six digits are truncated, not rounded per poll');
assert.equal(spending.micros('-0.5'), -500000n);
assert.equal(spending.micros('bad'), null);
assert.deepEqual(spending.spendDelta({ USD: 10n, EUR: 5n }, { USD: 8n }), { USD: 2n }, 'missing currency and increases are not treated as a debit');

const t0 = BASE;
let tracker = spending.createSpendTracker();
let ledger = spending.normalizeSpending(undefined);
const observe = (amounts, at, session) => {
  const result = spending.accountForSpending(tracker, ledger, amounts, at, 'Europe/Moscow', session);
  assert.ok(result);
  ledger = result.ledger;
  return result;
};
observe(ready('100.00', '10.00', '5.00'), t0, 'chat-A');
assert.deepEqual(tracker.launch, {}, 'first read establishes a baseline');
assert.deepEqual(ledger.today, {});
assert.equal(ledger.day, '2026-12-29', 'today follows the selected time zone, not UTC');
assert.equal(tracker.conversationId, 'chat-A');
observe(ready('99.90', '9.95', '5.00'), t0 + 1000, 'chat-A');
assert.deepEqual(tracker.launch, { USD: 50000n, CNY: 100000n }, 'both topped-up and bonus wallets are counted, in millionths');
assert.deepEqual(tracker.conversation, { USD: 50000n, CNY: 100000n });
assert.deepEqual(ledger.today, tracker.launch);
assert.equal(ledger.hour.length, 2);
assert.equal(spending.formatSpending(tracker.launch), '≈ $0.05 + ¥0.10');
observe(ready('199.90', '9.95', '5.00'), t0 + 2000, 'chat-A');
assert.deepEqual(tracker.launch, { USD: 50000n, CNY: 100000n }, 'a top-up is ignored, never negative spending');
observe(ready('199.85', '9.95', '5.00'), t0 + 3000, 'chat-A');
assert.deepEqual(tracker.launch, { USD: 50000n, CNY: 150000n });
assert.deepEqual(tracker.conversation, { USD: 50000n, CNY: 150000n });
observe(ready('199.80', '9.95', '5.00'), t0 + 4000, 'chat-B');
assert.deepEqual(tracker.launch, { USD: 50000n, CNY: 200000n }, 'launch keeps debits across chats');
assert.deepEqual(tracker.conversation, {}, 'the debit spanning a chat switch is not assigned to the new chat');
assert.equal(tracker.conversationId, 'chat-B');
observe(ready('199.79', '9.90', '5.00'), t0 + 5000, 'chat-B');
assert.deepEqual(tracker.conversation, { USD: 50000n, CNY: 10000n }, 'later debits belong to the active conversation');
assert.deepEqual(tracker.launch, { USD: 100000n, CNY: 210000n });
observe(ready('199.78', '9.90', '5.00'), t0 + 6000, null);
assert.deepEqual(tracker.conversation, {}, 'no active conversation means no conversation spending');
assert.deepEqual(tracker.launch, { USD: 100000n, CNY: 220000n });
observe(ready('199.78', '9.90', '5.00'), t0 + 7000, 'chat-A');
observe(ready('199.77', '9.90', '5.00'), t0 + 8000, 'chat-A');
assert.deepEqual(tracker.conversation, { CNY: 10000n }, 'returning starts a fresh count for that conversation');
assert.deepEqual(tracker.launch, { USD: 100000n, CNY: 230000n });
const beforeMalformed = tracker.previous;
assert.equal(spending.accountForSpending(tracker, ledger, { status: 'ready', value: [{ currency: 'USD', balance: 'bad' }] }, t0 + 8500, 'Europe/Moscow', 'chat-A'), null);
assert.equal(tracker.previous, beforeMalformed, 'malformed response does not move the baseline');
const roundtrip = spending.normalizeSpending(spending.serializeSpending(ledger));
assert.deepEqual(roundtrip, ledger, 'only aggregated amounts and timestamps survive persistence');
const serialized = spending.serializeSpending(ledger);
assert.doesNotMatch(serialized, /chat-A|chat-B|balance|token|credential/i, 'no session ids or raw balances are stored');
assert.deepEqual(spending.normalizeSpending('{bad json').hour, []);
assert.deepEqual(spending.normalizeSpending({ day: 'bad', today: { USD: '-5', CNY: 'oops', EUR: '12' }, hour: [{ at: 1, currency: 'usd', units: '2' }, { at: 2, currency: 'USD', units: '3' }] }).today, { EUR: 12n });

// A debit just after local midnight starts a new "today" but remains in the
// launch total; old hourly events expire from the rolling window.
const tNextDay = t0 + 3 * 60 * 60 * 1000 + 2000; // 00:09:02 Moscow, 03:00:02 UTC
observe(ready('199.75', '9.90', '5.00'), tNextDay, 'chat-A');
assert.equal(ledger.day, '2026-12-30');
assert.deepEqual(ledger.today, { CNY: 20000n });
assert.deepEqual(tracker.launch, { USD: 100000n, CNY: 250000n });
assert.deepEqual(spending.hourSpend(ledger, tNextDay), { CNY: 20000n });
assert.deepEqual(spending.hourSpend(ledger, tNextDay + 60 * 60 * 1000 - 1), { CNY: 20000n });
assert.deepEqual(spending.hourSpend(ledger, tNextDay + 60 * 60 * 1000), { CNY: 20000n }, 'exactly one hour old is still in the hour');
assert.deepEqual(spending.hourSpend(ledger, tNextDay + 60 * 60 * 1000 + 1), {}, 'older than one hour is excluded');
const tiny = spending.createSpendTracker();
let tinyLedger = spending.normalizeSpending(undefined);
spending.accountForSpending(tiny, tinyLedger, ready('0.50', '0', undefined), t0, 'Europe/Moscow', null);
tinyLedger = spending.accountForSpending(tiny, tinyLedger, ready('0.4999', '0', undefined), t0 + 1000, 'Europe/Moscow', null).ledger;
assert.equal(spending.formatSpending(tiny.launch), '≈ ¥0.0001', 'sub-cent charges are accumulated, not rounded away');
assert.equal(spending.spendingDayKey('Asia/Shanghai', t0), '2026-12-30');
assert.equal(spending.spendingDayKey('Europe/Moscow', t0), '2026-12-29');
assert.equal(spending.spendingDayKey('Mars/Olympus', t0), '2026-12-29', 'invalid time zone falls back safely');

assert.doesNotMatch(code, /\b(sessionStorage|document\.cookie|fetch\()/);
assert.match(code, /SETTINGS_KEY = 'dsh-deepseek-wallet-footer:settings'/);
assert.match(code, /getBalance\(client\)/);
assert.match(code, /id:\s*'dsh-deepseek-wallet-footer'/);
console.log('Восемь языков, настройки с прокруткой и сворачиваемым тарифом, ручное обновление, бонусы, расходы по галочкам, время, выбор страны и города, тарифы DeepSeek и пауза при скрытом окне проверены.');
