window.__ModuleLoader__.load({
  id: 'dsh-deepseek-wallet-footer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // Only the monetary (top-up) wallets belong in this line. Bonus wallets are
    // shown separately in the built-in account card and, optionally, below this
    // line. Decimal strings are kept as integers of minor units so cents are not
    // distorted by floating point.
    function money(raw) {
      if (typeof raw !== 'string' && typeof raw !== 'number') return null;
      const m = String(raw).trim().match(/^(-?)(\d+)(?:\.(\d+))?$/);
      if (!m) return null;
      const digits = (m[2] + (m[3] || '') + '00').slice(0, m[2].length + 2);
      const cents = BigInt(digits) * (m[1] ? -1n : 1n);
      const abs = cents < 0n ? -cents : cents;
      const integer = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return {
        text: (cents < 0n ? '-' : '') + integer + '.' + String(abs % 100n).padStart(2, '0'),
        zero: cents === 0n,
      };
    }

    // Returns null for malformed data, '' when every wallet is zero, otherwise
    // the joined non-zero balances (for example "$1.67 + ¥88.49").
    function walletsText(wallets, t) {
      if (!Array.isArray(wallets)) return null;
      const shown = [];
      for (const wallet of wallets) {
        const amount = money(wallet?.balance);
        if (!amount || typeof wallet?.currency !== 'string' || !/^[A-Z]{3}$/.test(wallet.currency)) return null;
        if (!amount.zero) {
          const symbol = wallet.currency === 'CNY' ? '¥' : wallet.currency === 'USD' ? '$' : wallet.currency + ' ';
          shown.push(symbol + amount.text);
        }
      }
      return shown.join(' + ');
    }

    function walletText(balance, t) {
      if (balance?.status === 'failed') return t('failed');
      if (!balance || balance.status !== 'ready' || !Array.isArray(balance.value)) return t('loading');
      const text = walletsText(balance.value, t);
      return text === null ? t('failed') : text || '0.00';
    }

    const REFRESH_EVERY_MS = 15000;
    const TICK_MS = 1500;
    const LOCALE_NAMESPACE = 'deepseek-wallet-footer';
    const SETTINGS_KEY = 'dsh-deepseek-wallet-footer:settings';
    const DEFAULT_SETTINGS = Object.freeze({ intervalSeconds: 15, showBonus: true });
    const INTERVAL_OPTIONS = [15, 30, 60, 300];
    const INTERVAL_KEYS = { 15: 'interval15', 30: 'interval30', 60: 'interval60', 300: 'interval300' };

    const MESSAGES = {
      ru: {
        label: 'Баланс DeepSeek',
        loading: 'Баланс…',
        failed: 'Не удалось обновить',
        hint: 'Денежный остаток из карточки аккаунта DeepSeek Harness',
        bonus: 'Бонусный баланс',
        updatedAt: 'Обновлено в {time}',
        refresh: 'Обновить баланс сейчас',
        settings: 'Настройки баланса',
        interval: 'Интервал обновления',
        interval15: '15 секунд',
        interval30: '30 секунд',
        interval60: '1 минута',
        interval300: '5 минут',
        showBonus: 'Показывать бонусный баланс',
        refreshNow: 'Обновить сейчас',
      },
      en: {
        label: 'DeepSeek balance',
        loading: 'Loading…',
        failed: 'Refresh failed',
        hint: 'Monetary balance from the DeepSeek Harness account card',
        bonus: 'Bonus balance',
        updatedAt: 'Updated at {time}',
        refresh: 'Refresh balance now',
        settings: 'Balance settings',
        interval: 'Refresh interval',
        interval15: '15 seconds',
        interval30: '30 seconds',
        interval60: '1 minute',
        interval300: '5 minutes',
        showBonus: 'Show bonus balance',
        refreshNow: 'Refresh now',
      },
      zh: {
        label: 'DeepSeek 余额',
        loading: '加载中…',
        failed: '刷新失败',
        hint: 'DeepSeek Harness 账户卡片中的资金余额',
        bonus: '赠送余额',
        updatedAt: '更新于 {time}',
        refresh: '立即刷新余额',
        settings: '余额设置',
        interval: '刷新间隔',
        interval15: '15 秒',
        interval30: '30 秒',
        interval60: '1 分钟',
        interval300: '5 分钟',
        showBonus: '显示赠送余额',
        refreshNow: '立即刷新',
      },
      es: {
        label: 'Saldo de DeepSeek',
        loading: 'Cargando…',
        failed: 'Error al actualizar',
        hint: 'Saldo monetario de la tarjeta de cuenta de DeepSeek Harness',
        bonus: 'Saldo de bonificaciones',
        updatedAt: 'Actualizado a las {time}',
        refresh: 'Actualizar el saldo ahora',
        settings: 'Ajustes del saldo',
        interval: 'Intervalo de actualización',
        interval15: '15 segundos',
        interval30: '30 segundos',
        interval60: '1 minuto',
        interval300: '5 minutos',
        showBonus: 'Mostrar el saldo de bonificaciones',
        refreshNow: 'Actualizar ahora',
      },
      fr: {
        label: 'Solde DeepSeek',
        loading: 'Chargement…',
        failed: 'Échec de l’actualisation',
        hint: 'Solde monétaire issu de la carte de compte DeepSeek Harness',
        bonus: 'Solde bonus',
        updatedAt: 'Mis à jour à {time}',
        refresh: 'Actualiser le solde maintenant',
        settings: 'Paramètres du solde',
        interval: 'Intervalle d’actualisation',
        interval15: '15 secondes',
        interval30: '30 secondes',
        interval60: '1 minute',
        interval300: '5 minutes',
        showBonus: 'Afficher le solde bonus',
        refreshNow: 'Actualiser maintenant',
      },
      de: {
        label: 'DeepSeek-Guthaben',
        loading: 'Wird geladen…',
        failed: 'Abruf fehlgeschlagen',
        hint: 'Geldguthaben aus der Konto-Karte von DeepSeek Harness',
        bonus: 'Bonusguthaben',
        updatedAt: 'Aktualisiert um {time}',
        refresh: 'Guthaben jetzt aktualisieren',
        settings: 'Guthaben-Einstellungen',
        interval: 'Aktualisierungsintervall',
        interval15: '15 Sekunden',
        interval30: '30 Sekunden',
        interval60: '1 Minute',
        interval300: '5 Minuten',
        showBonus: 'Bonusguthaben anzeigen',
        refreshNow: 'Jetzt aktualisieren',
      },
      ja: {
        label: 'DeepSeek 残高',
        loading: '読み込み中…',
        failed: '更新に失敗しました',
        hint: 'DeepSeek Harness のアカウントカードに表示される資金残高',
        bonus: 'ボーナス残高',
        updatedAt: '{time} に更新',
        refresh: '残高を今すぐ更新',
        settings: '残高の設定',
        interval: '更新間隔',
        interval15: '15 秒',
        interval30: '30 秒',
        interval60: '1 分',
        interval300: '5 分',
        showBonus: 'ボーナス残高を表示',
        refreshNow: '今すぐ更新',
      },
      pt: {
        label: 'Saldo do DeepSeek',
        loading: 'Carregando…',
        failed: 'Falha ao atualizar',
        hint: 'Saldo monetário do cartão da conta DeepSeek Harness',
        bonus: 'Saldo de bônus',
        updatedAt: 'Atualizado às {time}',
        refresh: 'Atualizar o saldo agora',
        settings: 'Configurações do saldo',
        interval: 'Intervalo de atualização',
        interval15: '15 segundos',
        interval30: '30 segundos',
        interval60: '1 minuto',
        interval300: '5 minutos',
        showBonus: 'Mostrar o saldo de bônus',
        refreshNow: 'Atualizar agora',
      },
    };

    // Preferences contain only display choices. Unknown or damaged values fall
    // back to safe defaults, so a bad stored value cannot break the footer.
    function normalizeSettings(raw) {
      const interval = raw?.intervalSeconds;
      return {
        intervalSeconds: INTERVAL_OPTIONS.includes(interval) ? interval : DEFAULT_SETTINGS.intervalSeconds,
        showBonus: typeof raw?.showBonus === 'boolean' ? raw.showBonus : DEFAULT_SETTINGS.showBonus,
      };
    }

    function clockTime(timestamp) {
      const date = new Date(timestamp);
      return [date.getHours(), date.getMinutes(), date.getSeconds()]
        .map(number => String(number).padStart(2, '0')).join(':');
    }

    function pageHidden() {
      try {
        return typeof document !== 'undefined' && (document.hidden === true || document.visibilityState === 'hidden' || document.visibilityState === 'prerender');
      } catch (_error) {
        return false;
      }
    }

    return {
      // remote.account is the same read endpoint used by the native account card;
      // locale is the host's own language registry, so labels follow its setting.
      inject: ['slots', 'remote', 'remote.account', 'locale'],
      apply(ctx) {
        const account = () => ctx.get('accountUi');
        let t = (key, params) => {
          let text = MESSAGES.en[key] ?? key;
          if (params) text = text.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
          return text;
        };
        try {
          const locale = ctx.get('locale');
          if (locale && typeof locale.register === 'function' && typeof locale.bind === 'function') {
            const register = () => locale.register(LOCALE_NAMESPACE, MESSAGES);
            if (typeof ctx.effect === 'function') ctx.effect(register);
            else register();
            t = locale.bind(LOCALE_NAMESPACE);
          }
        } catch (_error) {
          // English labels are always available even if the locale registry is
          // temporarily unavailable; the balance row itself must still mount.
        }

        function BalanceFooter({ wide }) {
          // The first render does not touch any host service. Everything that
          // reads account, locale or saved settings runs after mount and inside
          // try/catch, so an unavailable service cannot break the footer.
          const [snapshot, setSnapshot] = React.useState(undefined);
          const [unreadable, setUnreadable] = React.useState(false);
          const [freshBalance, setFreshBalance] = React.useState(undefined);
          const [refreshing, setRefreshing] = React.useState(false);
          const [updatedAt, setUpdatedAt] = React.useState(undefined);
          const [settingsOpen, setSettingsOpen] = React.useState(false);
          const [settings, setSettings] = React.useState(DEFAULT_SETTINGS);
          const settingsRef = React.useRef(DEFAULT_SETTINGS);
          const refreshRef = React.useRef(null);

          React.useEffect(() => {
            let alive = true;
            let pending = false;
            let lastStarted = 0;
            let lastNativeBalance;
            let sawSnapshot = false;

            // Only our own display preferences live in browser storage. Never
            // read or write account data or credentials here.
            try {
              const saved = window.localStorage?.getItem(SETTINGS_KEY);
              if (saved) {
                const loaded = normalizeSettings(JSON.parse(saved));
                settingsRef.current = loaded;
                setSettings(loaded);
              }
            } catch (_error) { /* storage is optional; defaults still work */ }

            const read = () => {
              if (!alive) return;
              try {
                const ui = account();
                const next = ui && typeof ui.getSnapshot === 'function' ? ui.getSnapshot() : undefined;
                if (!alive) return;
                setUnreadable(false);
                setSnapshot(previous => previous === next ? previous : next);
                // When the native card itself fetches a newer snapshot (or clears
                // it on sign-out), show that immediately instead of our old copy.
                const nativeBalance = next?.details?.balance;
                if (sawSnapshot && nativeBalance !== lastNativeBalance && (nativeBalance || lastNativeBalance)) {
                  setFreshBalance(undefined);
                  setUpdatedAt(nativeBalance?.status === 'ready' ? Date.now() : undefined);
                }
                sawSnapshot = true;
                lastNativeBalance = nativeBalance;
              } catch (_error) {
                if (alive) setUnreadable(true);
              }
            };

            const refresh = () => {
              if (!alive || pending || pageHidden()) return;
              pending = true;
              lastStarted = Date.now();
              if (alive) setRefreshing(true);
              Promise.resolve().then(() => {
                if (!alive) return null;
                const ui = account();
                const snapshotNow = ui?.getSnapshot?.();
                if (snapshotNow?.view?.status !== 'credential-stored') return null;
                const endpoint = ctx.remote?.account ?? ctx.get('remote')?.account;
                if (typeof endpoint?.getBalance !== 'function') return null;
                const locale = ctx.get('locale')?.getSnapshot?.()?.active || navigator.language || 'ru';
                const client = typeof ui.clientMetadata === 'function' ? ui.clientMetadata(locale) : undefined;
                return endpoint.getBalance(client);
              }).then(result => {
                if (!alive || !result?.ok || result.value?.status !== 'ready') return;
                const current = account()?.getSnapshot?.();
                if (current?.view?.status !== 'credential-stored') return;
                const value = result.value;
                setFreshBalance(previous => previous === value ? previous : value);
                setUpdatedAt(Date.now());
              }).catch(() => undefined).finally(() => {
                pending = false;
                if (alive) setRefreshing(false);
              });
            };
            refreshRef.current = refresh;

            const tick = () => {
              if (!alive || pageHidden()) return;
              read();
              const intervalMs = (Number(settingsRef.current.intervalSeconds) || DEFAULT_SETTINGS.intervalSeconds) * 1000;
              if (Date.now() - lastStarted >= Math.max(intervalMs, REFRESH_EVERY_MS)) refresh();
            };
            const onFocus = () => {
              if (!alive || pageHidden()) return;
              read();
              refresh();
            };
            const onVisibility = () => {
              if (!alive || pageHidden()) return;
              read();
              refresh();
            };

            read();
            refresh();
            const timer = window.setInterval(tick, TICK_MS);
            window.addEventListener('focus', onFocus);
            if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
              document.addEventListener('visibilitychange', onVisibility);
            }
            return () => {
              alive = false;
              if (refreshRef.current === refresh) refreshRef.current = null;
              window.clearInterval(timer);
              window.removeEventListener('focus', onFocus);
              if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
                document.removeEventListener('visibilitychange', onVisibility);
              }
            };
          }, []);

          const changeSettings = patch => {
            const next = normalizeSettings({ ...settingsRef.current, ...patch });
            settingsRef.current = next;
            setSettings(next);
            try {
              window.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(next));
            } catch (_error) { /* the chosen value still applies for this page view */ }
          };
          const requestRefresh = () => {
            if (typeof refreshRef.current === 'function') refreshRef.current();
          };

          const signedIn = snapshot?.view?.status === 'credential-stored';
          const balance = freshBalance ?? snapshot?.details?.balance;
          const value = signedIn ? (unreadable ? t('failed') : walletText(balance, t)) : '';
          const bonusValue = signedIn && settings.showBonus && balance?.status === 'ready'
            ? walletsText(balance?.bonusWallets, t) : null;
          const time = typeof updatedAt === 'number' ? clockTime(updatedAt) : '';

          const buttonReset = { border: 'none', margin: '0', background: 'transparent', color: 'inherit', font: 'inherit', lineHeight: 'inherit' };
          const gearIcon = h('svg', {
            'aria-hidden': 'true', width: '14', height: '14', viewBox: '0 0 24 24', fill: 'none',
            stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round',
          },
            h('path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }),
            h('circle', { cx: '15', cy: '7', r: '2' }),
            h('circle', { cx: '9', cy: '17', r: '2' }));

          return h('div', {
            'data-deepseek-wallet-footer': true,
            title: t('hint'),
            style: {
              display: wide ? 'flex' : 'none', flexDirection: 'column', width: '100%', boxSizing: 'border-box',
              color: 'inherit', font: 'inherit', lineHeight: '18px', whiteSpace: 'nowrap',
            },
          },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', width: '100%', boxSizing: 'border-box', padding: '6px 12px 4px' } },
              h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, t('label')),
              signedIn ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 } },
                h('button', {
                  type: 'button', title: t('refresh'), 'aria-label': t('refresh'), 'aria-busy': refreshing ? 'true' : 'false',
                  disabled: refreshing, onClick: requestRefresh,
                  style: { ...buttonReset, padding: '0', fontWeight: '600', fontVariantNumeric: 'tabular-nums', cursor: refreshing ? 'default' : 'pointer', opacity: refreshing ? 0.65 : 1, borderRadius: '4px' },
                }, value),
                h('button', {
                  type: 'button', title: t('settings'), 'aria-label': t('settings'), 'aria-expanded': settingsOpen ? 'true' : 'false',
                  onClick: () => setSettingsOpen(open => !open),
                  style: { ...buttonReset, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '20px', height: '20px', padding: '0', borderRadius: '4px', cursor: 'pointer', opacity: 0.72, background: settingsOpen ? 'rgba(127,127,127,0.18)' : 'transparent', flexShrink: 0 },
                }, gearIcon)
              ) : null
            ),
            bonusValue ? h('div', {
              'data-deepseek-wallet-bonus': true,
              style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%', boxSizing: 'border-box', padding: '0 12px 3px', fontSize: '12px', opacity: 0.82 },
            },
              h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, t('bonus')),
              h('span', { style: { flexShrink: 0, fontVariantNumeric: 'tabular-nums' } }, bonusValue)
            ) : null,
            signedIn && time ? h('div', {
              'data-deepseek-wallet-updated': true,
              style: { padding: '0 12px 3px', fontSize: '11px', lineHeight: '16px', opacity: 0.62 },
            }, t('updatedAt', { time })) : null,
            signedIn && settingsOpen ? h('div', {
              'data-deepseek-wallet-settings': true,
              style: { display: 'flex', flexDirection: 'column', gap: '6px', margin: '0 8px 6px', padding: '8px', borderRadius: '8px', background: 'rgba(127,127,127,0.10)', fontSize: '12px', lineHeight: '18px', whiteSpace: 'normal' },
            },
              h('div', { style: { fontWeight: '600' } }, t('settings')),
              h('label', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                h('span', null, t('interval')),
                h('select', {
                  value: String(settings.intervalSeconds), 'aria-label': t('interval'),
                  onChange: event => changeSettings({ intervalSeconds: Number(event.target.value) }),
                  style: { ...buttonReset, border: '1px solid rgba(127,127,127,0.35)', borderRadius: '6px', padding: '2px 4px', cursor: 'pointer', background: 'transparent', fontSize: '12px' },
                }, INTERVAL_OPTIONS.map(seconds => h('option', { key: seconds, value: String(seconds) }, t(INTERVAL_KEYS[seconds]))))
              ),
              h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
                h('input', { type: 'checkbox', checked: settings.showBonus, onChange: event => changeSettings({ showBonus: event.target.checked }), style: { margin: '0' } }),
                h('span', null, t('showBonus'))
              ),
              h('button', {
                type: 'button', disabled: refreshing, onClick: requestRefresh, title: t('refresh'),
                style: { ...buttonReset, border: '1px solid rgba(127,127,127,0.35)', borderRadius: '6px', padding: '4px 8px', cursor: refreshing ? 'default' : 'pointer', opacity: refreshing ? 0.65 : 1, fontSize: '12px' },
              }, t('refreshNow'))
            ) : null
          );
        }

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'deepseek-wallet-balance',
          order: 50,
        }, BalanceFooter));
      },
    };
  },
});
