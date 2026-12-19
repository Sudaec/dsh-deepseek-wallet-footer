window.__ModuleLoader__.load({
  id: 'dsh-deepseek-wallet-footer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // Only the monetary (top-up) wallets belong in this line. Bonus wallets are
    // shown separately in the built-in account card. Decimal strings are kept as
    // integers of minor units so cents are not distorted by floating point.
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

    function walletText(balance, t) {
      if (balance?.status === 'failed') return t('failed');
      if (!balance || balance.status !== 'ready' || !Array.isArray(balance.value)) return t('loading');
      const shown = [];
      for (const wallet of balance.value) {
        const amount = money(wallet?.balance);
        if (!amount || typeof wallet?.currency !== 'string' || !/^[A-Z]{3}$/.test(wallet.currency)) return t('failed');
        if (!amount.zero) {
          const symbol = wallet.currency === 'CNY' ? '¥' : wallet.currency === 'USD' ? '$' : wallet.currency + ' ';
          shown.push(symbol + amount.text);
        }
      }
      return shown.join(' + ') || '0.00';
    }

    const REFRESH_EVERY_MS = 15000;
    const LOCALE_NAMESPACE = 'deepseek-wallet-footer';
    const MESSAGES = {
      ru: {
        label: 'Баланс DeepSeek',
        loading: 'Баланс…',
        failed: 'Не удалось обновить',
        hint: 'Денежный остаток из карточки аккаунта DeepSeek Harness',
      },
      en: {
        label: 'DeepSeek balance',
        loading: 'Loading…',
        failed: 'Refresh failed',
        hint: 'Monetary balance from the DeepSeek Harness account card',
      },
      zh: {
        label: 'DeepSeek 余额',
        loading: '加载中…',
        failed: '刷新失败',
        hint: 'DeepSeek Harness 账户卡片中的资金余额',
      },
      es: {
        label: 'Saldo de DeepSeek',
        loading: 'Cargando…',
        failed: 'Error al actualizar',
        hint: 'Saldo monetario de la tarjeta de cuenta de DeepSeek Harness',
      },
      fr: {
        label: 'Solde DeepSeek',
        loading: 'Chargement…',
        failed: 'Échec de l’actualisation',
        hint: 'Solde monétaire issu de la carte de compte DeepSeek Harness',
      },
    };

    return {
      // remote.account is the same read endpoint used by the native account card;
      // locale is the host's own language registry, so labels follow its setting.
      inject: ['slots', 'remote', 'remote.account', 'locale'],
      apply(ctx) {
        const account = () => ctx.get('accountUi');
        let t = key => MESSAGES.en[key] ?? key;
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
          t = key => MESSAGES.en[key] ?? key;
        }

        function BalanceFooter({ wide }) {
          // The first render does not touch any service. The native snapshot is
          // read only after mount and inside try/catch, so an unavailable or
          // remounted account service cannot break the host's footer.
          const [snapshot, setSnapshot] = React.useState(undefined);
          const [unreadable, setUnreadable] = React.useState(false);
          const [freshBalance, setFreshBalance] = React.useState(undefined);
          React.useEffect(() => {
            let alive = true;
            let pending = false;
            let lastStarted = 0;
            let lastNativeBalance;
            let sawSnapshot = false;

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
                }
                sawSnapshot = true;
                lastNativeBalance = nativeBalance;
              } catch (_error) {
                if (alive) setUnreadable(true);
              }
            };

            const refresh = () => {
              if (!alive || pending) return;
              pending = true;
              lastStarted = Date.now();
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
              }).catch(() => undefined).finally(() => { pending = false; });
            };

            const tick = () => {
              read();
              if (Date.now() - lastStarted >= REFRESH_EVERY_MS) refresh();
            };
            const onFocus = () => { read(); refresh(); };

            read();
            refresh();
            const timer = window.setInterval(tick, 1500);
            window.addEventListener('focus', onFocus);
            return () => {
              alive = false;
              window.clearInterval(timer);
              window.removeEventListener('focus', onFocus);
            };
          }, []);

          const signedIn = snapshot?.view?.status === 'credential-stored';
          const balance = freshBalance ?? snapshot?.details?.balance;
          const value = signedIn ? (unreadable ? t('failed') : walletText(balance, t)) : '';
          return h('div', {
            'data-deepseek-wallet-footer': true,
            title: t('hint'),
            style: {
              display: wide ? 'flex' : 'none', alignItems: 'center', justifyContent: 'space-between',
              gap: '8px', width: '100%', boxSizing: 'border-box', padding: '6px 12px 4px',
              color: 'inherit', font: 'inherit', lineHeight: '18px', whiteSpace: 'nowrap',
            },
          },
            h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, t('label')),
            signedIn ? h('span', { 'aria-live': 'polite', style: { flexShrink: 0, fontWeight: '600', fontVariantNumeric: 'tabular-nums' } }, value) : null);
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
