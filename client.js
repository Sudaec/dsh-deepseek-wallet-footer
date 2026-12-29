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

    // Spending is kept in millionths of a currency unit. Balances may have
    // more than the two displayed decimals, and a single request can cost a
    // fraction of a cent; rounding each observation to cents would lose it.
    function micros(raw) {
      if (typeof raw !== 'string' && typeof raw !== 'number') return null;
      const m = String(raw).trim().match(/^(-?)(\d+)(?:\.(\d+))?$/);
      if (!m) return null;
      const fraction = (m[3] || '').slice(0, 6).padEnd(6, '0');
      const units = BigInt(m[2]) * 1000000n + BigInt(fraction);
      return m[1] ? -units : units;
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
    const SPENDING_KEY = 'dsh-deepseek-wallet-footer:spending';
    const SPENDING_METRICS = Object.freeze(['launch', 'today', 'conversation', 'hour']);
    const SPENDING_KEYS = Object.freeze({
      launch: 'spentLaunch', today: 'spentToday', conversation: 'spentConversation', hour: 'spentHour',
    });
    const SPEND_HOUR_MS = 60 * 60 * 1000;
    const SPEND_EVENT_LIMIT = 2000;
    const DEFAULT_SETTINGS = Object.freeze({
      intervalSeconds: 15, showBonus: true, timezone: 'Europe/Moscow', spendMetrics: Object.freeze(['launch']),
    });
    const INTERVAL_OPTIONS = [15, 30, 60, 300];
    const INTERVAL_KEYS = { 15: 'interval15', 30: 'interval30', 60: 'interval60', 300: 'interval300' };
    // Country first, then the main city / time zone inside it. IANA zone IDs
    // keep daylight saving correct for countries that observe it.
    const COUNTRIES = [
      { code: 'RU', name: 'Россия', zones: [
        { id: 'Europe/Moscow', city: 'Москва' },
        { id: 'Europe/Kaliningrad', city: 'Калининград' },
        { id: 'Europe/Samara', city: 'Самара' },
        { id: 'Asia/Yekaterinburg', city: 'Екатеринбург' },
        { id: 'Asia/Omsk', city: 'Омск' },
        { id: 'Asia/Novosibirsk', city: 'Новосибирск' },
        { id: 'Asia/Irkutsk', city: 'Иркутск' },
        { id: 'Asia/Yakutsk', city: 'Якутск' },
        { id: 'Asia/Vladivostok', city: 'Владивосток' },
        { id: 'Asia/Magadan', city: 'Магадан' },
        { id: 'Asia/Kamchatka', city: 'Петропавловск-Камчатский' },
      ] },
      { code: 'BY', name: 'Беларусь', zones: [{ id: 'Europe/Minsk', city: 'Минск' }] },
      { code: 'KZ', name: 'Казахстан', zones: [{ id: 'Asia/Almaty', city: 'Алматы' }] },
      { code: 'CN', name: 'Китай', zones: [{ id: 'Asia/Shanghai', city: 'Пекин' }] },
      { code: 'TR', name: 'Турция', zones: [{ id: 'Europe/Istanbul', city: 'Стамбул' }] },
      { code: 'AE', name: 'ОАЭ', zones: [{ id: 'Asia/Dubai', city: 'Дубай' }] },
      { code: 'TH', name: 'Таиланд', zones: [{ id: 'Asia/Bangkok', city: 'Бангкок' }] },
      { code: 'AM', name: 'Армения', zones: [{ id: 'Asia/Yerevan', city: 'Ереван' }] },
      { code: 'GE', name: 'Грузия', zones: [{ id: 'Asia/Tbilisi', city: 'Тбилиси' }] },
      { code: 'AZ', name: 'Азербайджан', zones: [{ id: 'Asia/Baku', city: 'Баку' }] },
      { code: 'UZ', name: 'Узбекистан', zones: [{ id: 'Asia/Tashkent', city: 'Ташкент' }] },
      { code: 'KG', name: 'Киргизия', zones: [{ id: 'Asia/Bishkek', city: 'Бишкек' }] },
      { code: 'RS', name: 'Сербия', zones: [{ id: 'Europe/Belgrade', city: 'Белград' }] },
      { code: 'ME', name: 'Черногория', zones: [{ id: 'Europe/Podgorica', city: 'Подгорица' }] },
      { code: 'CY', name: 'Кипр', zones: [{ id: 'Asia/Nicosia', city: 'Никосия' }] },
      { code: 'DE', name: 'Германия', zones: [{ id: 'Europe/Berlin', city: 'Берлин' }] },
      { code: 'FR', name: 'Франция', zones: [{ id: 'Europe/Paris', city: 'Париж' }] },
      { code: 'GB', name: 'Великобритания', zones: [{ id: 'Europe/London', city: 'Лондон' }] },
      { code: 'IT', name: 'Италия', zones: [{ id: 'Europe/Rome', city: 'Рим' }] },
      { code: 'ES', name: 'Испания', zones: [{ id: 'Europe/Madrid', city: 'Мадрид' }] },
      { code: 'PT', name: 'Португалия', zones: [{ id: 'Europe/Lisbon', city: 'Лиссабон' }] },
      { code: 'NL', name: 'Нидерланды', zones: [{ id: 'Europe/Amsterdam', city: 'Амстердам' }] },
      { code: 'CH', name: 'Швейцария', zones: [{ id: 'Europe/Zurich', city: 'Цюрих' }] },
      { code: 'SE', name: 'Швеция', zones: [{ id: 'Europe/Stockholm', city: 'Стокгольм' }] },
      { code: 'FI', name: 'Финляндия', zones: [{ id: 'Europe/Helsinki', city: 'Хельсинки' }] },
      { code: 'PL', name: 'Польша', zones: [{ id: 'Europe/Warsaw', city: 'Варшава' }] },
      { code: 'CZ', name: 'Чехия', zones: [{ id: 'Europe/Prague', city: 'Прага' }] },
      { code: 'AT', name: 'Австрия', zones: [{ id: 'Europe/Vienna', city: 'Вена' }] },
      { code: 'GR', name: 'Греция', zones: [{ id: 'Europe/Athens', city: 'Афины' }] },
      { code: 'HU', name: 'Венгрия', zones: [{ id: 'Europe/Budapest', city: 'Будапешт' }] },
      { code: 'IL', name: 'Израиль', zones: [{ id: 'Asia/Jerusalem', city: 'Иерусалим' }] },
      { code: 'IN', name: 'Индия', zones: [{ id: 'Asia/Kolkata', city: 'Дели' }] },
      { code: 'VN', name: 'Вьетнам', zones: [{ id: 'Asia/Ho_Chi_Minh', city: 'Хошимин' }] },
      { code: 'ID', name: 'Индонезия', zones: [{ id: 'Asia/Jakarta', city: 'Джакарта' }] },
      { code: 'MY', name: 'Малайзия', zones: [{ id: 'Asia/Kuala_Lumpur', city: 'Куала-Лумпур' }] },
      { code: 'SG', name: 'Сингапур', zones: [{ id: 'Asia/Singapore', city: 'Сингапур' }] },
      { code: 'JP', name: 'Япония', zones: [{ id: 'Asia/Tokyo', city: 'Токио' }] },
      { code: 'KR', name: 'Южная Корея', zones: [{ id: 'Asia/Seoul', city: 'Сеул' }] },
      { code: 'PH', name: 'Филиппины', zones: [{ id: 'Asia/Manila', city: 'Манила' }] },
      { code: 'US', name: 'США', zones: [
        { id: 'America/New_York', city: 'Нью-Йорк' },
        { id: 'America/Chicago', city: 'Чикаго' },
        { id: 'America/Denver', city: 'Денвер' },
        { id: 'America/Phoenix', city: 'Финикс' },
        { id: 'America/Los_Angeles', city: 'Лос-Анджелес' },
        { id: 'America/Anchorage', city: 'Анкоридж' },
        { id: 'Pacific/Honolulu', city: 'Гонолулу' },
      ] },
      { code: 'CA', name: 'Канада', zones: [
        { id: 'America/Toronto', city: 'Торонто' },
        { id: 'America/Winnipeg', city: 'Виннипег' },
        { id: 'America/Edmonton', city: 'Эдмонтон' },
        { id: 'America/Vancouver', city: 'Ванкувер' },
        { id: 'America/Halifax', city: 'Галифакс' },
        { id: 'America/St_Johns', city: 'Сент-Джонс' },
      ] },
      { code: 'MX', name: 'Мексика', zones: [
        { id: 'America/Mexico_City', city: 'Мехико' },
        { id: 'America/Cancun', city: 'Канкун' },
      ] },
      { code: 'BR', name: 'Бразилия', zones: [
        { id: 'America/Sao_Paulo', city: 'Сан-Паулу' },
        { id: 'America/Manaus', city: 'Манаус' },
        { id: 'America/Rio_Branco', city: 'Риу-Бранку' },
      ] },
      { code: 'AR', name: 'Аргентина', zones: [{ id: 'America/Argentina/Buenos_Aires', city: 'Буэнос-Айрес' }] },
      { code: 'CL', name: 'Чили', zones: [{ id: 'America/Santiago', city: 'Сантьяго' }] },
      { code: 'AU', name: 'Австралия', zones: [
        { id: 'Australia/Sydney', city: 'Сидней' },
        { id: 'Australia/Melbourne', city: 'Мельбурн' },
        { id: 'Australia/Brisbane', city: 'Брисбен' },
        { id: 'Australia/Perth', city: 'Перт' },
      ] },
      { code: 'NZ', name: 'Новая Зеландия', zones: [{ id: 'Pacific/Auckland', city: 'Окленд' }] },
      { code: 'ZA', name: 'ЮАР', zones: [{ id: 'Africa/Johannesburg', city: 'Йоханнесбург' }] },
      { code: 'EG', name: 'Египет', zones: [{ id: 'Africa/Cairo', city: 'Каир' }] },
      { code: 'MA', name: 'Марокко', zones: [{ id: 'Africa/Casablanca', city: 'Касабланка' }] },
    ];
    const TIMEZONE_IDS = COUNTRIES.flatMap(country => country.zones.map(zone => zone.id));
    // City names for the picker. Russian comes from COUNTRIES above; English,
    // Chinese and Japanese are complete, while the other languages inherit
    // English and override only the names that differ.
    const CITY_NAMES = {
      en: {
        'Europe/Moscow': 'Moscow', 'Europe/Kaliningrad': 'Kaliningrad', 'Europe/Samara': 'Samara',
        'Asia/Yekaterinburg': 'Yekaterinburg', 'Asia/Omsk': 'Omsk', 'Asia/Novosibirsk': 'Novosibirsk',
        'Asia/Irkutsk': 'Irkutsk', 'Asia/Yakutsk': 'Yakutsk', 'Asia/Vladivostok': 'Vladivostok',
        'Asia/Magadan': 'Magadan', 'Asia/Kamchatka': 'Petropavlovsk-Kamchatsky',
        'Europe/Minsk': 'Minsk', 'Asia/Almaty': 'Almaty', 'Asia/Shanghai': 'Beijing',
        'Europe/Istanbul': 'Istanbul', 'Asia/Dubai': 'Dubai', 'Asia/Bangkok': 'Bangkok',
        'Asia/Yerevan': 'Yerevan', 'Asia/Tbilisi': 'Tbilisi', 'Asia/Baku': 'Baku',
        'Asia/Tashkent': 'Tashkent', 'Asia/Bishkek': 'Bishkek', 'Europe/Belgrade': 'Belgrade',
        'Europe/Podgorica': 'Podgorica', 'Asia/Nicosia': 'Nicosia', 'Europe/Berlin': 'Berlin',
        'Europe/Paris': 'Paris', 'Europe/London': 'London', 'Europe/Rome': 'Rome',
        'Europe/Madrid': 'Madrid', 'Europe/Lisbon': 'Lisbon', 'Europe/Amsterdam': 'Amsterdam',
        'Europe/Zurich': 'Zurich', 'Europe/Stockholm': 'Stockholm', 'Europe/Helsinki': 'Helsinki',
        'Europe/Warsaw': 'Warsaw', 'Europe/Prague': 'Prague', 'Europe/Vienna': 'Vienna',
        'Europe/Athens': 'Athens', 'Europe/Budapest': 'Budapest', 'Asia/Jerusalem': 'Jerusalem',
        'Asia/Kolkata': 'Delhi', 'Asia/Ho_Chi_Minh': 'Ho Chi Minh City', 'Asia/Jakarta': 'Jakarta',
        'Asia/Kuala_Lumpur': 'Kuala Lumpur', 'Asia/Singapore': 'Singapore', 'Asia/Tokyo': 'Tokyo',
        'Asia/Seoul': 'Seoul', 'Asia/Manila': 'Manila', 'America/New_York': 'New York',
        'America/Chicago': 'Chicago', 'America/Denver': 'Denver', 'America/Phoenix': 'Phoenix',
        'America/Los_Angeles': 'Los Angeles', 'America/Anchorage': 'Anchorage', 'Pacific/Honolulu': 'Honolulu',
        'America/Toronto': 'Toronto', 'America/Winnipeg': 'Winnipeg', 'America/Edmonton': 'Edmonton',
        'America/Vancouver': 'Vancouver', 'America/Halifax': 'Halifax', 'America/St_Johns': "St. John's",
        'America/Mexico_City': 'Mexico City', 'America/Cancun': 'Cancun', 'America/Sao_Paulo': 'São Paulo',
        'America/Manaus': 'Manaus', 'America/Rio_Branco': 'Rio Branco',
        'America/Argentina/Buenos_Aires': 'Buenos Aires', 'America/Santiago': 'Santiago',
        'Australia/Sydney': 'Sydney', 'Australia/Melbourne': 'Melbourne', 'Australia/Brisbane': 'Brisbane',
        'Australia/Perth': 'Perth', 'Pacific/Auckland': 'Auckland', 'Africa/Johannesburg': 'Johannesburg',
        'Africa/Cairo': 'Cairo', 'Africa/Casablanca': 'Casablanca',
      },
      zh: {
        'Europe/Moscow': '莫斯科', 'Europe/Kaliningrad': '加里宁格勒', 'Europe/Samara': '萨马拉',
        'Asia/Yekaterinburg': '叶卡捷琳堡', 'Asia/Omsk': '鄂木斯克', 'Asia/Novosibirsk': '新西伯利亚',
        'Asia/Irkutsk': '伊尔库茨克', 'Asia/Yakutsk': '雅库茨克', 'Asia/Vladivostok': '符拉迪沃斯托克',
        'Asia/Magadan': '马加丹', 'Asia/Kamchatka': '堪察加彼得罗巴甫洛夫斯克',
        'Europe/Minsk': '明斯克', 'Asia/Almaty': '阿拉木图', 'Asia/Shanghai': '北京',
        'Europe/Istanbul': '伊斯坦布尔', 'Asia/Dubai': '迪拜', 'Asia/Bangkok': '曼谷',
        'Asia/Yerevan': '埃里温', 'Asia/Tbilisi': '第比利斯', 'Asia/Baku': '巴库',
        'Asia/Tashkent': '塔什干', 'Asia/Bishkek': '比什凯克', 'Europe/Belgrade': '贝尔格莱德',
        'Europe/Podgorica': '波德戈里察', 'Asia/Nicosia': '尼科西亚', 'Europe/Berlin': '柏林',
        'Europe/Paris': '巴黎', 'Europe/London': '伦敦', 'Europe/Rome': '罗马',
        'Europe/Madrid': '马德里', 'Europe/Lisbon': '里斯本', 'Europe/Amsterdam': '阿姆斯特丹',
        'Europe/Zurich': '苏黎世', 'Europe/Stockholm': '斯德哥尔摩', 'Europe/Helsinki': '赫尔辛基',
        'Europe/Warsaw': '华沙', 'Europe/Prague': '布拉格', 'Europe/Vienna': '维也纳',
        'Europe/Athens': '雅典', 'Europe/Budapest': '布达佩斯', 'Asia/Jerusalem': '耶路撒冷',
        'Asia/Kolkata': '德里', 'Asia/Ho_Chi_Minh': '胡志明市', 'Asia/Jakarta': '雅加达',
        'Asia/Kuala_Lumpur': '吉隆坡', 'Asia/Singapore': '新加坡', 'Asia/Tokyo': '东京',
        'Asia/Seoul': '首尔', 'Asia/Manila': '马尼拉', 'America/New_York': '纽约',
        'America/Chicago': '芝加哥', 'America/Denver': '丹佛', 'America/Phoenix': '菲尼克斯',
        'America/Los_Angeles': '洛杉矶', 'America/Anchorage': '安克雷奇', 'Pacific/Honolulu': '檀香山',
        'America/Toronto': '多伦多', 'America/Winnipeg': '温尼伯', 'America/Edmonton': '埃德蒙顿',
        'America/Vancouver': '温哥华', 'America/Halifax': '哈利法克斯', 'America/St_Johns': '圣约翰斯',
        'America/Mexico_City': '墨西哥城', 'America/Cancun': '坎昆', 'America/Sao_Paulo': '圣保罗',
        'America/Manaus': '马瑙斯', 'America/Rio_Branco': '里约布兰科',
        'America/Argentina/Buenos_Aires': '布宜诺斯艾利斯', 'America/Santiago': '圣地亚哥',
        'Australia/Sydney': '悉尼', 'Australia/Melbourne': '墨尔本', 'Australia/Brisbane': '布里斯班',
        'Australia/Perth': '珀斯', 'Pacific/Auckland': '奥克兰', 'Africa/Johannesburg': '约翰内斯堡',
        'Africa/Cairo': '开罗', 'Africa/Casablanca': '卡萨布兰卡',
      },
      ja: {
        'Europe/Moscow': 'モスクワ', 'Europe/Kaliningrad': 'カリーニングラード', 'Europe/Samara': 'サマーラ',
        'Asia/Yekaterinburg': 'エカテリンブルク', 'Asia/Omsk': 'オムスク', 'Asia/Novosibirsk': 'ノヴォシビルスク',
        'Asia/Irkutsk': 'イルクーツク', 'Asia/Yakutsk': 'ヤクーツク', 'Asia/Vladivostok': 'ウラジオストク',
        'Asia/Magadan': 'マガダン', 'Asia/Kamchatka': 'ペトロパブロフスク・カムチャツキー',
        'Europe/Minsk': 'ミンスク', 'Asia/Almaty': 'アルマトイ', 'Asia/Shanghai': '北京',
        'Europe/Istanbul': 'イスタンブール', 'Asia/Dubai': 'ドバイ', 'Asia/Bangkok': 'バンコク',
        'Asia/Yerevan': 'エレバン', 'Asia/Tbilisi': 'トビリシ', 'Asia/Baku': 'バクー',
        'Asia/Tashkent': 'タシケント', 'Asia/Bishkek': 'ビシュケク', 'Europe/Belgrade': 'ベオグラード',
        'Europe/Podgorica': 'ポドゴリツァ', 'Asia/Nicosia': 'ニコシア', 'Europe/Berlin': 'ベルリン',
        'Europe/Paris': 'パリ', 'Europe/London': 'ロンドン', 'Europe/Rome': 'ローマ',
        'Europe/Madrid': 'マドリード', 'Europe/Lisbon': 'リスボン', 'Europe/Amsterdam': 'アムステルダム',
        'Europe/Zurich': 'チューリッヒ', 'Europe/Stockholm': 'ストックホルム', 'Europe/Helsinki': 'ヘルシンキ',
        'Europe/Warsaw': 'ワルシャワ', 'Europe/Prague': 'プラハ', 'Europe/Vienna': 'ウィーン',
        'Europe/Athens': 'アテネ', 'Europe/Budapest': 'ブダペスト', 'Asia/Jerusalem': 'エルサレム',
        'Asia/Kolkata': 'デリー', 'Asia/Ho_Chi_Minh': 'ホーチミン', 'Asia/Jakarta': 'ジャカルタ',
        'Asia/Kuala_Lumpur': 'クアラルンプール', 'Asia/Singapore': 'シンガポール', 'Asia/Tokyo': '東京',
        'Asia/Seoul': 'ソウル', 'Asia/Manila': 'マニラ', 'America/New_York': 'ニューヨーク',
        'America/Chicago': 'シカゴ', 'America/Denver': 'デンバー', 'America/Phoenix': 'フェニックス',
        'America/Los_Angeles': 'ロサンゼルス', 'America/Anchorage': 'アンカレッジ', 'Pacific/Honolulu': 'ホノルル',
        'America/Toronto': 'トロント', 'America/Winnipeg': 'ウィニペグ', 'America/Edmonton': 'エドモントン',
        'America/Vancouver': 'バンクーバー', 'America/Halifax': 'ハリファックス', 'America/St_Johns': 'セントジョンズ',
        'America/Mexico_City': 'メキシコシティ', 'America/Cancun': 'カンクン', 'America/Sao_Paulo': 'サンパウロ',
        'America/Manaus': 'マナウス', 'America/Rio_Branco': 'リオブランコ',
        'America/Argentina/Buenos_Aires': 'ブエノスアイレス', 'America/Santiago': 'サンティアゴ',
        'Australia/Sydney': 'シドニー', 'Australia/Melbourne': 'メルボルン', 'Australia/Brisbane': 'ブリスベン',
        'Australia/Perth': 'パース', 'Pacific/Auckland': 'オークランド', 'Africa/Johannesburg': 'ヨハネスブルグ',
        'Africa/Cairo': 'カイロ', 'Africa/Casablanca': 'カサブランカ',
      },
      es: {
        'Europe/Moscow': 'Moscú', 'Asia/Yekaterinburg': 'Ekaterimburgo', 'Asia/Magadan': 'Magadán',
        'Asia/Kamchatka': 'Petropávlovsk-Kamchatski', 'Asia/Almaty': 'Almatý', 'Asia/Shanghai': 'Pekín',
        'Europe/Istanbul': 'Estambul', 'Asia/Dubai': 'Dubái', 'Asia/Yerevan': 'Ereván',
        'Asia/Tbilisi': 'Tiflis', 'Asia/Baku': 'Bakú', 'Asia/Tashkent': 'Taskent',
        'Asia/Bishkek': 'Biskek', 'Europe/Belgrade': 'Belgrado', 'Europe/Berlin': 'Berlín',
        'Europe/Paris': 'París', 'Europe/London': 'Londres', 'Europe/Rome': 'Roma',
        'Europe/Lisbon': 'Lisboa', 'Europe/Amsterdam': 'Ámsterdam', 'Europe/Zurich': 'Zúrich',
        'Europe/Stockholm': 'Estocolmo', 'Europe/Warsaw': 'Varsovia', 'Europe/Prague': 'Praga',
        'Europe/Vienna': 'Viena', 'Europe/Athens': 'Atenas', 'Asia/Jerusalem': 'Jerusalén',
        'Asia/Ho_Chi_Minh': 'Ciudad Ho Chi Minh', 'Asia/Jakarta': 'Yakarta', 'Asia/Singapore': 'Singapur',
        'Asia/Tokyo': 'Tokio', 'Asia/Seoul': 'Seúl', 'America/New_York': 'Nueva York',
        'America/Phoenix': 'Fénix', 'America/Los_Angeles': 'Los Ángeles', 'Pacific/Honolulu': 'Honolulú',
        'America/St_Johns': 'San Juan de Terranova', 'America/Mexico_City': 'Ciudad de México',
        'America/Cancun': 'Cancún', 'America/Manaus': 'Manaos', 'America/Rio_Branco': 'Río Branco',
        'Australia/Sydney': 'Sídney', 'Africa/Johannesburg': 'Johannesburgo', 'Africa/Cairo': 'El Cairo',
      },
      fr: {
        'Europe/Moscow': 'Moscou', 'Asia/Yekaterinburg': 'Iekaterinbourg', 'Asia/Novosibirsk': 'Novossibirsk',
        'Asia/Irkutsk': 'Irkoutsk', 'Asia/Yakutsk': 'Iakoutsk', 'Asia/Kamchatka': 'Petropavlovsk-Kamtchatski',
        'Asia/Shanghai': 'Pékin', 'Asia/Dubai': 'Dubaï', 'Asia/Yerevan': 'Erevan',
        'Asia/Tbilisi': 'Tbilissi', 'Asia/Baku': 'Bakou', 'Asia/Tashkent': 'Tachkent',
        'Asia/Bishkek': 'Bichkek', 'Asia/Nicosia': 'Nicosie', 'Europe/London': 'Londres',
        'Europe/Lisbon': 'Lisbonne', 'Europe/Warsaw': 'Varsovie', 'Europe/Vienna': 'Vienne',
        'Europe/Athens': 'Athènes', 'Asia/Jerusalem': 'Jérusalem', 'Asia/Ho_Chi_Minh': 'Hô Chi Minh-Ville',
        'Asia/Singapore': 'Singapour', 'Asia/Seoul': 'Séoul', 'Asia/Manila': 'Manille',
        'America/St_Johns': 'Saint-Jean de Terre-Neuve', 'America/Mexico_City': 'Mexico',
        'America/Cancun': 'Cancún', 'Africa/Cairo': 'Le Caire',
      },
      de: {
        'Europe/Moscow': 'Moskau', 'Asia/Yekaterinburg': 'Jekaterinburg', 'Asia/Novosibirsk': 'Nowosibirsk',
        'Asia/Yakutsk': 'Jakutsk', 'Asia/Vladivostok': 'Wladiwostok', 'Asia/Kamchatka': 'Petropawlowsk-Kamtschatski',
        'Asia/Shanghai': 'Peking', 'Asia/Yerevan': 'Jerewan', 'Asia/Tbilisi': 'Tiflis',
        'Asia/Tashkent': 'Taschkent', 'Asia/Bishkek': 'Bischkek', 'Europe/Belgrade': 'Belgrad',
        'Asia/Nicosia': 'Nikosia', 'Europe/Rome': 'Rom', 'Europe/Lisbon': 'Lissabon',
        'Europe/Zurich': 'Zürich', 'Europe/Warsaw': 'Warschau', 'Europe/Prague': 'Prag',
        'Europe/Vienna': 'Wien', 'Europe/Athens': 'Athen', 'Asia/Ho_Chi_Minh': 'Ho-Chi-Minh-Stadt',
        'Asia/Singapore': 'Singapur', 'Asia/Tokyo': 'Tokio', 'America/St_Johns': 'St. John’s',
        'America/Mexico_City': 'Mexiko-Stadt', 'America/Cancun': 'Cancún', 'Africa/Cairo': 'Kairo',
      },
      pt: {
        'Europe/Moscow': 'Moscou', 'Europe/Kaliningrad': 'Kaliningrado', 'Asia/Yekaterinburg': 'Ecaterimburgo',
        'Asia/Kamchatka': 'Petropavlovsk-Kamchatski', 'Asia/Shanghai': 'Pequim', 'Europe/Istanbul': 'Istambul',
        'Asia/Bangkok': 'Bangcoc', 'Asia/Tashkent': 'Tasquente', 'Asia/Bishkek': 'Bisqueque',
        'Europe/Belgrade': 'Belgrado', 'Asia/Nicosia': 'Nicósia', 'Europe/Berlin': 'Berlim',
        'Europe/London': 'Londres', 'Europe/Amsterdam': 'Amsterdã', 'Europe/Zurich': 'Zurique',
        'Europe/Stockholm': 'Estocolmo', 'Europe/Helsinki': 'Helsinque', 'Europe/Warsaw': 'Varsóvia',
        'Europe/Prague': 'Praga', 'Europe/Vienna': 'Viena', 'Europe/Athens': 'Atenas',
        'Europe/Budapest': 'Budapeste', 'Asia/Jerusalem': 'Jerusalém', 'Asia/Kolkata': 'Délhi',
        'Asia/Ho_Chi_Minh': 'Cidade de Ho Chi Minh', 'Asia/Jakarta': 'Jacarta', 'Asia/Singapore': 'Singapura',
        'Asia/Tokyo': 'Tóquio', 'Asia/Seoul': 'Seul', 'America/New_York': 'Nova York',
        'America/Mexico_City': 'Cidade do México', 'America/Cancun': 'Cancún',
        'Africa/Johannesburg': 'Joanesburgo', 'Africa/Cairo': 'Cairo',
      },
    };

    // DeepSeek API peak hours are fixed to Beijing time (UTC+8, no daylight
    // saving): Mon-Fri 09:00-12:00 and 14:00-18:00, except Chinese public
    // holidays. Everything else is off-peak at half the token price.
    // Official pricing: https://api-docs.deepseek.com/quick_start/pricing/
    // Holiday days off come from the State Council notices for 2026 and 2027.
    // Adjusted weekend workdays stay weekends for this schedule.
    // ВАЖНО: эти правила и праздники обновляются вручную, плагин не скачивает
    // их сам и не напоминает об обновлении. Данные проверены 29.12.2026 на
    // официальных страницах DeepSeek и gov.cn. Источники, что именно менять и
    // как проверять — в AGENTS.md рядом с этим файлом.
    const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
    const PEAK_WINDOWS = [[9 * 60, 12 * 60], [14 * 60, 18 * 60]];
    const CHINA_HOLIDAYS = new Set((
      // 2026: Jan 1-3, Feb 15-23, Apr 4-6, May 1-5, Jun 19-21, Sep 25-27, Oct 1-7.
      '2026-01-01 2026-01-02 2026-01-03 ' +
      '2026-02-15 2026-02-16 2026-02-17 2026-02-18 2026-02-19 2026-02-20 2026-02-21 2026-02-22 2026-02-23 ' +
      '2026-04-04 2026-04-05 2026-04-06 ' +
      '2026-05-01 2026-05-02 2026-05-03 2026-05-04 2026-05-05 ' +
      '2026-06-19 2026-06-20 2026-06-21 ' +
      '2026-09-25 2026-09-26 2026-09-27 ' +
      '2026-10-01 2026-10-02 2026-10-03 2026-10-04 2026-10-05 2026-10-06 2026-10-07 ' +
      // 2027: Jan 1-3, Feb 5-13, Apr 3-5, May 1-5, Jun 9, Sep 15, Oct 1-7.
      '2027-01-01 2027-01-02 2027-01-03 ' +
      '2027-02-05 2027-02-06 2027-02-07 2027-02-08 2027-02-09 2027-02-10 2027-02-11 2027-02-12 2027-02-13 ' +
      '2027-04-03 2027-04-04 2027-04-05 ' +
      '2027-05-01 2027-05-02 2027-05-03 2027-05-04 2027-05-05 ' +
      '2027-06-09 2027-09-15 ' +
      '2027-10-01 2027-10-02 2027-10-03 2027-10-04 2027-10-05 2027-10-06 2027-10-07'
    ).split(' '));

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
        spending: 'Показывать расходы',
        spentLaunch: 'За этот запуск',
        spentToday: 'За сегодня',
        spentConversation: 'За этот разговор',
        spentHour: 'За последний час',
        spentHint: 'Оценка по уменьшению общего остатка кошелька, включая бонусы. Пополнения не считаются расходом; списания с других устройств тоже попадают в сумму.',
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
        spending: 'Show spending',
        spentLaunch: 'This launch',
        spentToday: 'Today',
        spentConversation: 'This conversation',
        spentHour: 'Last hour',
        spentHint: 'Estimated from the decrease in total wallet balance, including bonuses. Top-ups are not counted as spending; charges from other devices also affect the amount.',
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
        spending: '显示支出',
        spentLaunch: '本次启动',
        spentToday: '今天',
        spentConversation: '本次对话',
        spentHour: '最近一小时',
        spentHint: '按钱包总余额减少估算，包含赠送余额。充值不计为支出；其他设备上的消费也会计入。',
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
        spending: 'Mostrar gastos',
        spentLaunch: 'Este inicio',
        spentToday: 'Hoy',
        spentConversation: 'Esta conversación',
        spentHour: 'Última hora',
        spentHint: 'Estimación según la disminución del saldo total de la cartera, incluidas las bonificaciones. Las recargas no cuentan como gasto; los cargos desde otros dispositivos también influyen.',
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
        spending: 'Afficher les dépenses',
        spentLaunch: 'Ce lancement',
        spentToday: 'Aujourd’hui',
        spentConversation: 'Cette conversation',
        spentHour: 'Dernière heure',
        spentHint: 'Estimation d’après la baisse du solde total du portefeuille, bonus compris. Les recharges ne sont pas comptées comme dépenses ; les débits depuis d’autres appareils s’ajoutent aussi.',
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
        spending: 'Ausgaben anzeigen',
        spentLaunch: 'Dieser Start',
        spentToday: 'Heute',
        spentConversation: 'Dieses Gespräch',
        spentHour: 'Letzte Stunde',
        spentHint: 'Schätzung anhand der Abnahme des gesamten Guthabens einschließlich Boni. Aufladungen zählen nicht als Ausgaben; Abbuchungen auf anderen Geräten fließen ebenfalls ein.',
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
        spending: '支出を表示',
        spentLaunch: '今回の起動',
        spentToday: '今日',
        spentConversation: 'この会話',
        spentHour: '直近1時間',
        spentHint: 'ボーナスを含むウォレットの合計残高の減少から推定します。チャージは支出に含めず、他の端末での利用額も反映されます。',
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
        spending: 'Mostrar gastos',
        spentLaunch: 'Esta inicialização',
        spentToday: 'Hoje',
        spentConversation: 'Esta conversa',
        spentHour: 'Última hora',
        spentHint: 'Estimativa pela redução do saldo total da carteira, incluindo bônus. Recargas não contam como gasto; cobranças feitas em outros dispositivos também entram na soma.',
      },
    };

    // Peak/off-peak wording and city names for the time-zone picker. Kept
    // beside the base dictionary so every supported interface language gets
    // the same set of labels; unsupported languages keep the English fallback.
    const TARIFF_MESSAGES = {
      ru: {
        country: 'Страна', city: 'Город',
        lowNow: 'Низкий тариф · ещё {time}',
        highNow: 'Высокий тариф · низкий через {time}',
        unitDay: 'д', unitHour: 'ч', unitMinute: 'мин', unitSecond: 'с',
        tariffDetails: 'Расписание и условия',
        peakSchedule: 'Высокий тариф по этому поясу:',
        lowSchedule: 'Остальное время — низкий тариф, включая выходные и праздники Китая',
        allDayLow: 'низкий тариф весь день', today: 'Сегодня', tomorrow: 'Завтра',
        tariffNote: 'В низкий тариф общение с DeepSeek вдвое дешевле. Праздники Китая учтены на 2026–2027 годы.',
        tariffHint: 'Цены DeepSeek API: высокий тариф по будням Китая 09:00–12:00 и 14:00–18:00, кроме праздников; в остальное время тариф вдвое ниже.',
      },
      en: {
        country: 'Country', city: 'City',
        lowNow: 'Off-peak · ends in {time}',
        highNow: 'Peak · off-peak in {time}',
        unitDay: 'd', unitHour: 'h', unitMinute: 'min', unitSecond: 's',
        tariffDetails: 'Schedule and rates',
        peakSchedule: 'Peak hours in this time zone:',
        lowSchedule: 'All other times are off-peak, including weekends and Chinese public holidays',
        allDayLow: 'off-peak all day', today: 'Today', tomorrow: 'Tomorrow',
        tariffNote: 'Off-peak DeepSeek API usage costs half as much. Chinese public holidays are included for 2026–2027.',
        tariffHint: 'DeepSeek API pricing: peak on Chinese weekdays 09:00–12:00 and 14:00–18:00, excluding public holidays; off-peak is half price.',
      },
      zh: {
        country: '国家', city: '城市',
        lowNow: '空闲时段 · 还剩 {time}',
        highNow: '高峰时段 · {time} 后转为空闲',
        unitDay: '天', unitHour: '小时', unitMinute: '分', unitSecond: '秒',
        tariffDetails: '时段与价格',
        peakSchedule: '该时区的高峰时段：',
        lowSchedule: '其余时间为空闲时段，包括周末和中国的法定节假日',
        allDayLow: '全天空闲', today: '今天', tomorrow: '明天',
        tariffNote: '空闲时段 DeepSeek API 价格为高峰的一半。已计入 2026–2027 年中国法定节假日。',
        tariffHint: 'DeepSeek API 价格：中国工作日 09:00–12:00、14:00–18:00 为高峰（法定节假日除外），其余时间空闲价减半。',
      },
      es: {
        country: 'País', city: 'Ciudad',
        lowNow: 'Tarifa baja · quedan {time}',
        highNow: 'Tarifa alta · tarifa baja en {time}',
        unitDay: 'd', unitHour: 'h', unitMinute: 'min', unitSecond: 's',
        tariffDetails: 'Horario y tarifas',
        peakSchedule: 'Horario de tarifa alta en esta zona:',
        lowSchedule: 'El resto del tiempo es tarifa baja, incluidos fines de semana y festivos chinos',
        allDayLow: 'tarifa baja todo el día', today: 'Hoy', tomorrow: 'Mañana',
        tariffNote: 'En tarifa baja, la API de DeepSeek cuesta la mitad. Festivos chinos incluidos para 2026–2027.',
        tariffHint: 'Precios de la API de DeepSeek: tarifa alta los días laborables en China de 09:00 a 12:00 y de 14:00 a 18:00, salvo festivos; el resto cuesta la mitad.',
      },
      fr: {
        country: 'Pays', city: 'Ville',
        lowNow: 'Tarif réduit · encore {time}',
        highNow: 'Tarif normal · tarif réduit dans {time}',
        unitDay: 'j', unitHour: 'h', unitMinute: 'min', unitSecond: 's',
        tariffDetails: 'Horaires et tarifs',
        peakSchedule: 'Heures de tarif normal dans ce fuseau :',
        lowSchedule: 'Tout le reste est en tarif réduit, y compris les week-ends et jours fériés chinois',
        allDayLow: 'tarif réduit toute la journée', today: 'Aujourd’hui', tomorrow: 'Demain',
        tariffNote: 'En tarif réduit, l’API DeepSeek coûte deux fois moins cher. Jours fériés chinois pris en compte pour 2026–2027.',
        tariffHint: 'Prix de l’API DeepSeek : tarif normal les jours ouvrés en Chine de 09:00 à 12:00 et de 14:00 à 18:00, hors jours fériés ; tarif réduit de moitié le reste du temps.',
      },
      de: {
        country: 'Land', city: 'Stadt',
        lowNow: 'Nebentarif · noch {time}',
        highNow: 'Spitzentarif · Nebentarif in {time}',
        unitDay: 'T', unitHour: 'Std', unitMinute: 'Min', unitSecond: 'S',
        tariffDetails: 'Zeiten und Preise',
        peakSchedule: 'Spitzentarif in dieser Zeitzone:',
        lowSchedule: 'Alle übrigen Zeiten haben Nebentarif, auch Wochenenden und chinesische Feiertage',
        allDayLow: 'ganztägig Nebentarif', today: 'Heute', tomorrow: 'Morgen',
        tariffNote: 'Im Nebentarif kostet die DeepSeek-API halb so viel. Chinesische Feiertage sind für 2026–2027 berücksichtigt.',
        tariffHint: 'DeepSeek-API-Preise: Spitzentarif an chinesischen Werktagen 09:00–12:00 und 14:00–18:00, Feiertage ausgenommen; sonst halber Preis.',
      },
      ja: {
        country: '国', city: '都市',
        lowNow: 'オフピーク · 残り {time}',
        highNow: 'ピーク · あと {time} でオフピーク',
        unitDay: '日', unitHour: '時間', unitMinute: '分', unitSecond: '秒',
        tariffDetails: '時間帯と料金',
        peakSchedule: 'このタイムゾーンのピーク時間：',
        lowSchedule: 'それ以外はオフピーク（週末と中国の祝日を含む）',
        allDayLow: '終日オフピーク', today: '今日', tomorrow: '明日',
        tariffNote: 'オフピークの DeepSeek API は半額です。2026〜2027年の中国の祝日を反映しています。',
        tariffHint: 'DeepSeek API の料金：中国の平日 09:00–12:00、14:00–18:00 がピーク（祝日を除く）、それ以外は半額です。',
      },
      pt: {
        country: 'País', city: 'Cidade',
        lowNow: 'Tarifa baixa · faltam {time}',
        highNow: 'Tarifa alta · tarifa baixa em {time}',
        unitDay: 'd', unitHour: 'h', unitMinute: 'min', unitSecond: 's',
        tariffDetails: 'Horários e tarifas',
        peakSchedule: 'Horário de tarifa alta neste fuso:',
        lowSchedule: 'Todo o resto do tempo é tarifa baixa, incluindo fins de semana e feriados chineses',
        allDayLow: 'tarifa baixa o dia todo', today: 'Hoje', tomorrow: 'Amanhã',
        tariffNote: 'Na tarifa baixa, a API da DeepSeek custa metade. Feriados chineses considerados para 2026–2027.',
        tariffHint: 'Preços da API DeepSeek: tarifa alta nos dias úteis chineses, 09:00–12:00 e 14:00–18:00, exceto feriados; no resto do tempo, metade do preço.',
      },
    };
    for (const [locale, extra] of Object.entries(TARIFF_MESSAGES)) {
      if (MESSAGES[locale]) Object.assign(MESSAGES[locale], extra);
    }

    // Preferences contain only display choices. Unknown or damaged values fall
    // back to safe defaults, so a bad stored value cannot break the footer.
    function normalizeSettings(raw) {
      const interval = raw?.intervalSeconds;
      const selected = Array.isArray(raw?.spendMetrics) ? raw.spendMetrics : DEFAULT_SETTINGS.spendMetrics;
      return {
        intervalSeconds: INTERVAL_OPTIONS.includes(interval) ? interval : DEFAULT_SETTINGS.intervalSeconds,
        showBonus: typeof raw?.showBonus === 'boolean' ? raw.showBonus : DEFAULT_SETTINGS.showBonus,
        timezone: TIMEZONE_IDS.includes(raw?.timezone) ? raw.timezone : DEFAULT_SETTINGS.timezone,
        spendMetrics: SPENDING_METRICS.filter(metric => selected.includes(metric)),
      };
    }

    // Accounting is deliberately local and approximate. The account endpoint
    // returns balances, not bills, so a debit is a decrease between two
    // successful reads of the sum of ALL wallets (topped-up and bonus).
    // Increases (top-ups, new bonuses) are ignored rather than shown as
    // negative spending. Only aggregated amounts and debit timestamps are
    // persisted; raw balance responses, credentials and session ids are not.
    function balanceTotals(balance) {
      if (balance?.status !== 'ready' || !Array.isArray(balance.value)) return null;
      const totals = {};
      const bonus = balance.bonusWallets;
      if (bonus !== undefined && bonus !== null && !Array.isArray(bonus)) return null;
      const lists = Array.isArray(bonus) ? [balance.value, bonus] : [balance.value];
      for (const list of lists) {
        for (const wallet of list) {
          const amount = micros(wallet?.balance);
          if (amount === null || typeof wallet?.currency !== 'string' || !/^[A-Z]{3}$/.test(wallet.currency)) return null;
          totals[wallet.currency] = (totals[wallet.currency] || 0n) + amount;
        }
      }
      return totals;
    }

    function createSpendTracker() {
      return { previous: null, launch: {}, conversationId: null, conversation: {} };
    }

    function spendDelta(previous, current) {
      const delta = {};
      for (const currency of Object.keys(previous)) {
        if (!Object.prototype.hasOwnProperty.call(current, currency)) continue;
        const decrease = previous[currency] - current[currency];
        if (decrease > 0n) delta[currency] = decrease;
      }
      return delta;
    }

    function addSpend(target, delta) {
      for (const currency of Object.keys(delta)) target[currency] = (target[currency] || 0n) + delta[currency];
      return target;
    }

    function emptySpending() {
      return { day: '', today: {}, hour: [] };
    }

    function normalizeSpending(raw) {
      let source = raw;
      if (typeof source === 'string') {
        try { source = JSON.parse(source); } catch (_error) { source = null; }
      }
      const result = emptySpending();
      if (!source || typeof source !== 'object') return result;
      if (typeof source.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(source.day)) result.day = source.day;
      if (source.today && typeof source.today === 'object' && !Array.isArray(source.today)) {
        for (const [currency, units] of Object.entries(source.today)) {
          if (!/^[A-Z]{3}$/.test(currency) || !/^\d+$/.test(String(units))) continue;
          const amount = BigInt(String(units));
          if (amount >= 0n) result.today[currency] = amount;
        }
      }
      if (Array.isArray(source.hour)) {
        for (const event of source.hour) {
          if (!event || typeof event !== 'object' || !Number.isFinite(event.at) || event.at <= 0) continue;
          if (!/^[A-Z]{3}$/.test(event.currency) || !/^\d+$/.test(String(event.units))) continue;
          const amount = BigInt(String(event.units));
          if (amount > 0n) result.hour.push({ at: event.at, currency: event.currency, units: amount });
        }
        result.hour.sort((a, b) => a.at - b.at);
        if (result.hour.length > SPEND_EVENT_LIMIT) result.hour = result.hour.slice(-SPEND_EVENT_LIMIT);
      }
      return result;
    }

    function serializeSpending(state) {
      return JSON.stringify({
        day: state.day,
        today: Object.fromEntries(Object.entries(state.today).map(([currency, units]) => [currency, units.toString()])),
        hour: state.hour.map(event => ({ at: event.at, currency: event.currency, units: event.units.toString() })),
      });
    }

    function spendingDayKey(timezone, timestamp) {
      let parts;
      try {
        parts = zoneParts(timezone || DEFAULT_SETTINGS.timezone, timestamp);
      } catch (_error) {
        parts = zoneParts(DEFAULT_SETTINGS.timezone, timestamp);
      }
      return parts.year + '-' + String(parts.month).padStart(2, '0') + '-' + String(parts.day).padStart(2, '0');
    }

    function hourSpend(state, timestamp) {
      const totals = {};
      const cutoff = timestamp - SPEND_HOUR_MS;
      for (const event of state.hour) {
        if (event.at < cutoff || event.at > timestamp) continue;
        totals[event.currency] = (totals[event.currency] || 0n) + event.units;
      }
      return totals;
    }

    // Records one successful balance read in the in-memory launch/conversation
    // tracker and the persisted today/hour ledger. Returns null for malformed
    // responses so they cannot pretend to be spending.
    function accountForSpending(tracker, ledger, balance, timestamp, timezone, sessionId) {
      const current = balanceTotals(balance);
      if (!current) return null;
      const previous = tracker.previous;
      tracker.previous = current;
      let state = ledger;
      let changed = false;
      const day = spendingDayKey(timezone, timestamp);
      if (state.day !== day) {
        state = { ...state, day, today: {} };
        changed = true;
      }
      const cutoff = timestamp - SPEND_HOUR_MS;
      const kept = state.hour.filter(event => event.at >= cutoff && event.at <= timestamp);
      if (kept.length !== state.hour.length) {
        state = { ...state, hour: kept };
        changed = true;
      }
      if (!previous) {
        tracker.conversationId = sessionId ?? null;
        tracker.conversation = {};
        return { ledger: state, changed };
      }
      const delta = spendDelta(previous, current);
      const hadDebit = Object.keys(delta).length > 0;
      // A debit observed after switching chats cannot be split between them;
      // treat this read as the new conversation's baseline. Later debits are
      // attributed to the newly selected session.
      if (sessionId !== tracker.conversationId) {
        tracker.conversationId = sessionId ?? null;
        tracker.conversation = {};
      } else if (hadDebit && sessionId !== null) {
        addSpend(tracker.conversation, delta);
      }
      if (!hadDebit) return { ledger: state, changed };
      addSpend(tracker.launch, delta);
      const today = { ...state.today };
      addSpend(today, delta);
      const hour = state.hour.concat(Object.keys(delta).map(currency => ({ at: timestamp, currency, units: delta[currency] })));
      state = { ...state, today, hour: hour.length > SPEND_EVENT_LIMIT ? hour.slice(-SPEND_EVENT_LIMIT) : hour };
      return { ledger: state, changed: true };
    }

    function formatUnits(units) {
      const abs = units < 0n ? -units : units;
      // Ordinary amounts are easier to read as money with two decimals. The
      // exact millionths stay in the ledger, so many sub-cent charges still
      // add up correctly. Only totals below one cent show extra digits.
      if (abs >= 10000n) {
        const cents = (abs + 5000n) / 10000n;
        const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return whole + '.' + (cents % 100n).toString().padStart(2, '0');
      }
      const whole = (abs / 1000000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      let fraction = (abs % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
      if (fraction.length < 2) fraction = fraction.padEnd(2, '0');
      return whole + '.' + fraction;
    }

    function formatSpending(totals) {
      const shown = [];
      for (const currency of Object.keys(totals || {})) {
        const units = totals[currency];
        if (units <= 0n) continue;
        const symbol = currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : currency + ' ';
        shown.push(symbol + formatUnits(units));
      }
      return shown.length ? '≈ ' + shown.join(' + ') : '≈ 0.00';
    }

    const zoneFormatters = new Map();
    function zoneParts(zone, timestamp) {
      let formatter = zoneFormatters.get(zone);
      if (!formatter) {
        formatter = new Intl.DateTimeFormat('en-US', {
          timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
        });
        zoneFormatters.set(zone, formatter);
      }
      const parts = {};
      for (const part of formatter.formatToParts(new Date(timestamp))) {
        if (part.type !== 'literal') parts[part.type] = part.value;
      }
      return {
        year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
        hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
      };
    }

    // Offset of an IANA zone at a concrete instant, in minutes east of UTC.
    // Using the real clock instant keeps zones with daylight saving correct.
    function zoneOffsetMinutes(zone, timestamp) {
      const parts = zoneParts(zone, timestamp);
      const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
      return Math.round((asUtc - Math.floor(timestamp / 1000) * 1000) / 60000);
    }

    function utcOffsetLabel(offsetMinutes) {
      const sign = offsetMinutes >= 0 ? '+' : '−';
      const abs = Math.abs(offsetMinutes);
      const hours = Math.floor(abs / 60);
      const minutes = abs % 60;
      return 'UTC' + sign + hours + (minutes ? ':' + String(minutes).padStart(2, '0') : '');
    }

    function clockTime(timestamp, timezone) {
      try {
        const parts = zoneParts(timezone || DEFAULT_SETTINGS.timezone, timestamp);
        return [parts.hour, parts.minute, parts.second]
          .map(number => String(number).padStart(2, '0')).join(':');
      } catch (_error) {
        const date = new Date(timestamp);
        return [date.getHours(), date.getMinutes(), date.getSeconds()]
          .map(number => String(number).padStart(2, '0')).join(':');
      }
    }

    function pad2(number) {
      return String(number).padStart(2, '0');
    }

    function beijingParts(timestamp) {
      const date = new Date(timestamp + BEIJING_OFFSET_MS);
      return {
        year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate(),
        weekday: date.getUTCDay(), minutes: date.getUTCHours() * 60 + date.getUTCMinutes(),
      };
    }

    // Peak intervals of one Beijing calendar day as real UTC instants.
    function peakIntervals(year, month, day) {
      const key = year + '-' + pad2(month + 1) + '-' + pad2(day);
      const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();
      if (weekday === 0 || weekday === 6 || CHINA_HOLIDAYS.has(key)) return [];
      const midnightUtc = Date.UTC(year, month, day);
      return PEAK_WINDOWS.map(([start, end]) => ({
        start: midnightUtc + start * 60000 - BEIJING_OFFSET_MS,
        end: midnightUtc + end * 60000 - BEIJING_OFFSET_MS,
      }));
    }

    // Whether the API is expensive right now and the instant of the next
    // switch. While off-peak that is the next peak start (the end of the low
    // season); while peak it is the end of the current peak window.
    function tariffState(timestamp) {
      const here = beijingParts(timestamp);
      const today = peakIntervals(here.year, here.month, here.day);
      for (const interval of today) {
        if (timestamp >= interval.start && timestamp < interval.end) return { low: false, nextChange: interval.end };
        if (timestamp < interval.start) return { low: true, nextChange: interval.start };
      }
      for (let offset = 1; offset <= 370; offset++) {
        const next = new Date(Date.UTC(here.year, here.month, here.day + offset));
        const intervals = peakIntervals(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate());
        if (intervals.length) return { low: true, nextChange: intervals[0].start };
      }
      return { low: true, nextChange: timestamp + 24 * 60 * 60 * 1000 };
    }

    function formatRemaining(milliseconds, t) {
      const total = Math.max(0, Math.ceil(milliseconds / 1000));
      const days = Math.floor(total / 86400);
      const hours = Math.floor((total % 86400) / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const seconds = total % 60;
      const unit = (value, key) => value + ' ' + t(key);
      if (days > 0) return [unit(days, 'unitDay'), hours > 0 ? unit(hours, 'unitHour') : ''].filter(Boolean).join(' ');
      if (hours > 0) return [unit(hours, 'unitHour'), minutes > 0 ? unit(minutes, 'unitMinute') : ''].filter(Boolean).join(' ');
      if (minutes > 0) return unit(minutes, 'unitMinute');
      return unit(seconds, 'unitSecond');
    }

    function wallDate(parts) {
      return parts.year + '-' + pad2(parts.month) + '-' + pad2(parts.day);
    }

    function wallClock(parts) {
      return pad2(parts.hour) + ':' + pad2(parts.minute);
    }

    // Converts real peak intervals into the chosen zone's wall-clock ranges,
    // splitting a window that crosses local midnight. This stays correct in
    // zones with daylight saving and on dates around a DST change.
    function addLocalRange(ranges, zone, start, end) {
      const from = zoneParts(zone, start);
      const to = zoneParts(zone, end);
      const fromKey = wallDate(from);
      const toKey = wallDate(to);
      const push = (key, value) => {
        if (!ranges.has(key)) ranges.set(key, []);
        ranges.get(key).push(value);
      };
      if (fromKey === toKey) {
        push(fromKey, wallClock(from) + '–' + wallClock(to));
      } else {
        push(fromKey, wallClock(from) + '–24:00');
        if (to.hour !== 0 || to.minute !== 0 || to.second !== 0) push(toKey, '00:00–' + wallClock(to));
      }
    }

    // The next seven local calendar days in the selected zone with the peak
    // (expensive) ranges of each. Days without ranges are off-peak all day.
    function upcomingPeakSchedule(zone, timestamp) {
      const localNow = zoneParts(zone, timestamp);
      const localBase = Date.UTC(localNow.year, localNow.month - 1, localNow.day);
      const keys = [];
      for (let index = 0; index < 7; index++) {
        const day = new Date(localBase + index * 86400000);
        keys.push(day.getUTCFullYear() + '-' + pad2(day.getUTCMonth() + 1) + '-' + pad2(day.getUTCDate()));
      }
      const ranges = new Map();
      // A Beijing day may land on the previous or next local date; collect a
      // generous margin around the local week and then keep only its days.
      for (let offset = -2; offset <= 10; offset++) {
        const day = new Date(localBase + offset * 86400000);
        for (const interval of peakIntervals(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())) {
          addLocalRange(ranges, zone, interval.start, interval.end);
        }
      }
      return keys.map(key => ({ key, ranges: (ranges.get(key) || []).slice().sort() }));
    }

    function scheduleDayLabel(index, key, t, locale) {
      if (index === 0) return t('today');
      if (index === 1) return t('tomorrow');
      try {
        const [year, month, day] = key.split('-').map(Number);
        return new Intl.DateTimeFormat(locale || 'ru', {
          timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short',
        }).format(new Date(Date.UTC(year, month - 1, day, 12)));
      } catch (_error) {
        return key;
      }
    }

    const regionNameFormatters = new Map();
    function countryName(country, locale) {
      try {
        const tag = locale || 'ru';
        let names = regionNameFormatters.get(tag);
        if (!names && typeof Intl.DisplayNames === 'function') {
          names = new Intl.DisplayNames([tag], { type: 'region' });
          regionNameFormatters.set(tag, names);
        }
        return (names && names.of(country.code)) || country.name;
      } catch (_error) {
        return country.name;
      }
    }

    function cityName(zone, language) {
      if (language === 'ru') return zone.city;
      const names = CITY_NAMES[language];
      return (names && names[zone.id]) || CITY_NAMES.en[zone.id] || zone.city;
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

        function BalanceFooter({ wide, useSessions }) {
          // The first render does not touch any host service. Everything that
          // reads account, locale or saved settings runs after mount and inside
          // try/catch, so an unavailable service cannot break the footer.
          const activeSessionId = typeof useSessions === 'function' ? useSessions(state => {
            const sessions = state?.byId ? Object.values(state.byId) : [];
            return sessions.find(session => (session?.retainedBy?.mainView ?? 0) > 0)?.id ?? null;
          }) : null;
          const [snapshot, setSnapshot] = React.useState(undefined);
          const [unreadable, setUnreadable] = React.useState(false);
          const [freshBalance, setFreshBalance] = React.useState(undefined);
          const [refreshing, setRefreshing] = React.useState(false);
          const [updatedAt, setUpdatedAt] = React.useState(undefined);
          const [now, setNow] = React.useState(Date.now());
          const [settingsOpen, setSettingsOpen] = React.useState(false);
          const [tariffDetailsOpen, setTariffDetailsOpen] = React.useState(false);
          const [settings, setSettings] = React.useState(DEFAULT_SETTINGS);
          const [ledger, setLedger] = React.useState(emptySpending());
          const settingsRef = React.useRef(DEFAULT_SETTINGS);
          const refreshRef = React.useRef(null);
          const ledgerRef = React.useRef(ledger);
          const trackerRef = React.useRef(null);
          const activeSessionRef = React.useRef(null);
          if (trackerRef.current === null) trackerRef.current = createSpendTracker();
          activeSessionRef.current = activeSessionId;

          React.useEffect(() => {
            let alive = true;
            let pending = false;
            let lastStarted = 0;
            let lastNativeBalance;
            let sawSnapshot = false;

            // Preferences and the small local spending ledger live in browser
            // storage. Never store raw account responses or credentials here.
            try {
              const saved = window.localStorage?.getItem(SETTINGS_KEY);
              if (saved) {
                const loaded = normalizeSettings(JSON.parse(saved));
                settingsRef.current = loaded;
                setSettings(loaded);
              }
            } catch (_error) { /* storage is optional; defaults still work */ }
            try {
              const saved = window.localStorage?.getItem(SPENDING_KEY);
              if (saved) {
                const loaded = normalizeSpending(saved);
                ledgerRef.current = loaded;
                setLedger(loaded);
              }
            } catch (_error) { /* spending still works in memory for this launch */ }
            const persistSpending = next => {
              try { window.localStorage?.setItem(SPENDING_KEY, serializeSpending(next)); } catch (_error) { /* optional storage */ }
            };
            let sawCredential = false;
            const forgetSpending = () => {
              trackerRef.current = createSpendTracker();
              trackerRef.current.conversationId = activeSessionRef.current ?? null;
              const previous = ledgerRef.current;
              const empty = emptySpending();
              ledgerRef.current = empty;
              if (previous.day || Object.keys(previous.today).length || previous.hour.length) setLedger(empty);
              try { window.localStorage?.removeItem(SPENDING_KEY); } catch (_error) { /* optional storage */ }
            };
            const read = () => {
              if (!alive) return;
              try {
                const ui = account();
                const next = ui && typeof ui.getSnapshot === 'function' ? ui.getSnapshot() : undefined;
                if (!alive) return;
                setUnreadable(false);
                if (next?.view?.status === 'credential-stored') {
                  sawCredential = true;
                } else if (sawCredential && next?.view?.status === 'signed-out') {
                  sawCredential = false;
                  forgetSpending();
                }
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
              setNow(lastStarted);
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
                const timestamp = Date.now();
                const accounted = accountForSpending(
                  trackerRef.current, ledgerRef.current, value, timestamp,
                  settingsRef.current.timezone, activeSessionRef.current,
                );
                if (accounted?.changed) {
                  ledgerRef.current = accounted.ledger;
                  setLedger(accounted.ledger);
                  persistSpending(accounted.ledger);
                }
                setNow(timestamp);
                setFreshBalance(previous => previous === value ? previous : value);
                setUpdatedAt(timestamp);
              }).catch(() => undefined).finally(() => {
                pending = false;
                if (alive) setRefreshing(false);
              });
            };
            refreshRef.current = refresh;

            const tick = () => {
              if (!alive || pageHidden()) return;
              setNow(Date.now());
              read();
              const intervalMs = (Number(settingsRef.current.intervalSeconds) || DEFAULT_SETTINGS.intervalSeconds) * 1000;
              if (Date.now() - lastStarted >= Math.max(intervalMs, REFRESH_EVERY_MS)) refresh();
            };
            const onFocus = () => {
              if (!alive || pageHidden()) return;
              setNow(Date.now());
              read();
              refresh();
            };
            const onVisibility = () => {
              if (!alive || pageHidden()) return;
              setNow(Date.now());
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
            setNow(Date.now());
            try {
              window.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(next));
            } catch (_error) { /* the chosen value still applies for this page view */ }
          };
          const toggleSpendMetric = (metric, checked) => {
            const selected = new Set(settingsRef.current.spendMetrics);
            if (checked) selected.add(metric);
            else selected.delete(metric);
            changeSettings({ spendMetrics: SPENDING_METRICS.filter(item => selected.has(item)) });
          };
          const requestRefresh = () => {
            if (typeof refreshRef.current === 'function') refreshRef.current();
          };
          const signedIn = snapshot?.view?.status === 'credential-stored';
          const balance = freshBalance ?? snapshot?.details?.balance;
          const value = signedIn ? (unreadable ? t('failed') : walletText(balance, t)) : '';
          const bonusValue = signedIn && settings.showBonus && balance?.status === 'ready'
            ? walletsText(balance?.bonusWallets, t) : null;
          const time = typeof updatedAt === 'number' ? clockTime(updatedAt, settings.timezone) : '';
          const tariff = tariffState(now);
          const tariffText = t(tariff.low ? 'lowNow' : 'highNow', { time: formatRemaining(tariff.nextChange - now, t) });
          let interfaceLocale = 'ru';
          try {
            interfaceLocale = ctx.get('locale')?.getSnapshot?.()?.active || navigator.language || 'ru';
          } catch (_error) { /* the Russian fallback is only used for date labels */ }
          const baseLocale = String(interfaceLocale).split('-')[0];
          const cityLanguage = MESSAGES[interfaceLocale] ? interfaceLocale : (MESSAGES[baseLocale] ? baseLocale : 'en');
          const currentCountry = COUNTRIES.find(country => country.zones.some(zone => zone.id === settings.timezone)) || COUNTRIES[0];
          const scheduleRows = settingsOpen
            ? upcomingPeakSchedule(settings.timezone, now).map((day, index) =>
              scheduleDayLabel(index, day.key, t, cityLanguage) + ': ' +
              (day.ranges.length ? day.ranges.join(', ') : t('allDayLow')))
            : [];
          const buttonReset = { border: 'none', margin: '0', background: 'transparent', color: 'inherit', font: 'inherit', lineHeight: 'inherit' };
          const selectStyle = {
            ...buttonReset, border: '1px solid rgba(127,127,127,0.35)', borderRadius: '6px',
            padding: '2px 4px', cursor: 'pointer', background: 'transparent', fontSize: '12px',
            minWidth: 0, maxWidth: '145px',
          };

          const gearIcon = h('svg', {
            'aria-hidden': 'true', width: '14', height: '14', viewBox: '0 0 24 24', fill: 'none',
            stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round',
          },
            h('path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }),
            h('circle', { cx: '15', cy: '7', r: '2' }),
            h('circle', { cx: '9', cy: '17', r: '2' }));

          const tracker = trackerRef.current;
          const todayKey = spendingDayKey(settings.timezone, now);
          const spendingTotals = {
            launch: tracker.launch,
            today: ledger.day === todayKey ? ledger.today : {},
            conversation: activeSessionId !== null && tracker.conversationId === activeSessionId ? tracker.conversation : {},
            hour: hourSpend(ledger, now),
          };
          const spendingRows = signedIn && !unreadable && balance?.status === 'ready' && tracker.previous
            ? settings.spendMetrics.filter(metric => metric !== 'conversation' || activeSessionId !== null).map(metric => h('div', {
              key: 'spent-' + metric,
              'data-deepseek-wallet-spend': metric,
              title: t('spentHint'),
              style: {
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%',
                boxSizing: 'border-box', padding: '0 12px 3px', fontSize: '12px', lineHeight: '17px', opacity: 0.86,
              },
            },
              h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, t(SPENDING_KEYS[metric])),
              h('span', { style: { flexShrink: 0, fontWeight: '600', fontVariantNumeric: 'tabular-nums' } }, formatSpending(spendingTotals[metric]))
            ))
            : [];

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
                  onClick: () => {
                    setNow(Date.now());
                    if (settingsOpen) setTariffDetailsOpen(false);
                    setSettingsOpen(!settingsOpen);
                  },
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
            ...spendingRows,
            signedIn && !settingsOpen ? h('div', {
              'data-deepseek-wallet-tariff': true,
              'data-tariff': tariff.low ? 'low' : 'peak',
              title: t('tariffHint'),
              style: { display: 'flex', alignItems: 'flex-start', gap: '5px', width: '100%', boxSizing: 'border-box', padding: '0 12px 3px', fontSize: '11px', lineHeight: '16px', opacity: 0.82 },
            },
              h('span', {
                'aria-hidden': 'true',
                style: { width: '6px', height: '6px', marginTop: '5px', borderRadius: '50%', flexShrink: 0, background: tariff.low ? '#3fb950' : '#d29922' },
              }),
              h('span', { style: { minWidth: 0 } }, tariffText)
            ) : null,
            signedIn && time ? h('div', {
              'data-deepseek-wallet-updated': true,
              style: { padding: '0 12px 3px', fontSize: '11px', lineHeight: '16px', opacity: 0.62 },
            }, t('updatedAt', { time })) : null,
            signedIn && settingsOpen ? h('div', {
              'data-deepseek-wallet-settings': true,
              role: 'region', 'aria-label': t('settings'), tabIndex: 0,
              style: {
                margin: '0 8px 6px', padding: '8px', borderRadius: '8px',
                background: 'rgba(127,127,127,0.10)', fontSize: '12px', lineHeight: '18px', whiteSpace: 'normal',
                // The footer grows upwards and can be clipped by the window. Bound
                // the panel well inside it so the rest is reachable by scrolling.
                maxHeight: 'min(55vh, calc(100vh - 280px))', overflowY: 'auto', overflowX: 'hidden',
                overscrollBehavior: 'contain', scrollbarWidth: 'thin', WebkitOverflowScrolling: 'touch',
              },
            },
              h('div', { 'data-deepseek-wallet-settings-content': true, style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
              h('div', { style: { fontWeight: '600' } }, t('settings')),
              h('label', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                h('span', null, t('country')),
                h('select', {
                  value: currentCountry.code, 'aria-label': t('country'), 'data-deepseek-wallet-country': true,
                  onChange: event => {
                    const nextCountry = COUNTRIES.find(country => country.code === event.target.value);
                    if (nextCountry) changeSettings({ timezone: nextCountry.zones[0].id });
                  },
                  style: selectStyle,
                }, COUNTRIES.map(country => h('option', { key: country.code, value: country.code }, countryName(country, interfaceLocale))))
              ),
              h('label', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                h('span', null, t('city')),
                h('select', {
                  value: settings.timezone, 'aria-label': t('city'), 'data-deepseek-wallet-timezone': true,
                  onChange: event => changeSettings({ timezone: event.target.value }),
                  style: selectStyle,
                }, currentCountry.zones.map(zone => h('option', { key: zone.id, value: zone.id }, cityName(zone, cityLanguage) + ' · ' + utcOffsetLabel(zoneOffsetMinutes(zone.id, now)))))
              ),
              h('div', {
                'data-deepseek-wallet-schedule': true,
                style: { display: 'flex', flexDirection: 'column', gap: '1px', padding: '6px 7px', borderRadius: '6px', background: 'rgba(127,127,127,0.08)', fontSize: '11px', lineHeight: '16px' },
              },
                h('div', { 'data-deepseek-wallet-schedule-now': true, style: { fontWeight: '600' } }, tariffText),
                h('button', {
                  type: 'button', 'data-deepseek-wallet-tariff-toggle': true,
                  'aria-expanded': tariffDetailsOpen ? 'true' : 'false',
                  'aria-controls': 'deepseek-wallet-tariff-details',
                  title: t('tariffDetails'), onClick: () => setTariffDetailsOpen(open => !open),
                  style: { ...buttonReset, display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', gap: '4px', padding: '1px 0', cursor: 'pointer', color: 'inherit', fontSize: '11px', lineHeight: '16px', fontWeight: '500', opacity: 0.82 },
                },
                  h('span', null, t('tariffDetails')),
                  h('svg', {
                    'aria-hidden': 'true', width: '10', height: '10', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
                    strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', style: { transform: tariffDetailsOpen ? 'rotate(180deg)' : 'none', flexShrink: 0 },
                  }, h('path', { d: 'M6 9l6 6 6-6' }))
                ),
                tariffDetailsOpen ? h('div', {
                  id: 'deepseek-wallet-tariff-details', 'data-deepseek-wallet-tariff-details': true,
                  style: { display: 'flex', flexDirection: 'column', gap: '1px' },
                },
                  h('div', { style: { fontWeight: '600', marginTop: '3px' } }, t('peakSchedule')),
                  ...scheduleRows.map((row, index) => h('div', { key: 'schedule-' + index, 'data-deepseek-wallet-schedule-day': true }, row)),
                  h('div', { style: { opacity: 0.8, marginTop: '2px' } }, t('lowSchedule')),
                  h('div', { style: { opacity: 0.68, fontSize: '10px', lineHeight: '14px' } }, t('tariffNote'))
                ) : null
              ),
              h('label', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                h('span', null, t('interval')),
                h('select', {
                  value: String(settings.intervalSeconds), 'aria-label': t('interval'), 'data-deepseek-wallet-interval': true,
                  onChange: event => changeSettings({ intervalSeconds: Number(event.target.value) }),
                  style: selectStyle,
                }, INTERVAL_OPTIONS.map(seconds => h('option', { key: seconds, value: String(seconds) }, t(INTERVAL_KEYS[seconds]))))
              ),
              h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
                h('input', { type: 'checkbox', checked: settings.showBonus, onChange: event => changeSettings({ showBonus: event.target.checked }), style: { margin: '0' } }),
                h('span', null, t('showBonus'))
              ),
              h('div', {
                'data-deepseek-wallet-spending-settings': true,
                style: { display: 'flex', flexDirection: 'column', gap: '3px', padding: '6px 7px', borderRadius: '6px', background: 'rgba(127,127,127,0.08)' },
              },
                h('div', { style: { fontWeight: '600' } }, t('spending')),
                ...SPENDING_METRICS.map(metric => h('label', { key: metric, style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
                  h('input', {
                    type: 'checkbox', 'data-deepseek-wallet-spend-toggle': metric,
                    checked: settings.spendMetrics.includes(metric),
                    onChange: event => toggleSpendMetric(metric, event.target.checked),
                    style: { margin: '0' },
                  }),
                  h('span', null, t(SPENDING_KEYS[metric]))
                )),
                h('div', { style: { opacity: 0.68, fontSize: '10px', lineHeight: '14px' } }, t('spentHint'))
              ),
              h('button', {
                type: 'button', disabled: refreshing, onClick: requestRefresh, title: t('refresh'),
                style: { ...buttonReset, border: '1px solid rgba(127,127,127,0.35)', borderRadius: '6px', padding: '4px 8px', cursor: refreshing ? 'default' : 'pointer', opacity: refreshing ? 0.65 : 1, fontSize: '12px' },
              }, t('refreshNow'))
              )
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
