// Общие «кирпичики» интерфейса: формат чисел, значки, график, эффекты.

const $ = (selector) => document.querySelector(selector);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Все внутренние суммы хранятся в рублях. Курсы RUB -> USD/AMD загружаются из API.
const CURRENCY_CACHE_KEY = 'grosh-currency-rates-v1';
const CURRENCIES = {
  RUB: { symbol: '₽', locale: 'ru-RU', digits: 0, name: 'Рубли', amountLabel: 'Сумма в рублях' },
  USD: { symbol: '$', locale: 'en-US', digits: 2, name: 'Доллары США', amountLabel: 'Сумма в долларах США' },
  AMD: { symbol: '֏', locale: 'hy-AM', digits: 0, name: 'Армянские драмы', amountLabel: 'Сумма в армянских драмах' },
};

const selectedCurrency = () => CURRENCIES[state.currency] || CURRENCIES.RUB;
const currencyName = () => translate(selectedCurrency().name);
const currencyAmountLabel = () => translate(selectedCurrency().amountLabel);
const fromDisplayCurrency = (amount) => Number(amount || 0) / (exchangeRates[state.currency] || 1);
const toDisplayCurrency = (amount) => Number(amount || 0) * (exchangeRates[state.currency] || 1);
// Резервные значения нужны только до первой успешной загрузки API.
let exchangeRates = { RUB: 1, USD: 0.0108, AMD: 4.1 };
let exchangeRatesUpdatedAt = null;
let exchangeRatesNextUpdate = 0;

function loadCachedExchangeRates() {
  try {
    const cached = JSON.parse(localStorage.getItem(CURRENCY_CACHE_KEY) || 'null');
    if (cached?.rates?.USD > 0 && cached?.rates?.AMD > 0) {
      exchangeRates = { RUB: 1, USD: cached.rates.USD, AMD: cached.rates.AMD };
      exchangeRatesUpdatedAt = cached.updatedAt || null;
      exchangeRatesNextUpdate = Number(cached.nextUpdate || 0);
    }
  } catch {
    // Повреждённый или недоступный кэш не должен ломать приложение.
  }
}

function updateCurrencyStatus() {
  const status = document.querySelector('#currency-status');
  if (!status) return;
  if (exchangeRatesUpdatedAt) {
    const date = new Date(exchangeRatesUpdatedAt);
    const locale = language === 'hy' ? 'hy-AM' : language === 'en' ? 'en-US' : 'ru-RU';
    status.textContent = `${translate('Курс обновлён: ')}${date.toLocaleString(locale, {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
      timeZone: 'Asia/Yerevan'
    })} · ExchangeRate-API`;
    status.title = translate('Справочные курсы валют. Не являются гарантией курса обмена в банке.');
  } else {
    status.textContent = translate('Загружаем актуальные курсы…');
  }
}

async function refreshExchangeRates() {
  loadCachedExchangeRates();
  updateCurrencyStatus();

  // API обновляет таблицу примерно раз в сутки. Не делаем лишние запросы.
  if (exchangeRatesNextUpdate > Date.now() / 1000) return;

  try {
    const response = await fetch('https://open.er-api.com/v6/latest/RUB', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const usd = Number(data?.rates?.USD);
    const amd = Number(data?.rates?.AMD);
    if (data?.result !== 'success' || data?.base_code !== 'RUB' || !(usd > 0) || !(amd > 0)) {
      throw new Error('Некорректный ответ сервиса курсов');
    }

    exchangeRates = { RUB: 1, USD: usd, AMD: amd };
    exchangeRatesUpdatedAt = data.time_last_update_utc || new Date().toISOString();
    exchangeRatesNextUpdate = Number(data.time_next_update_unix || 0);
    try {
      localStorage.setItem(CURRENCY_CACHE_KEY, JSON.stringify({
        rates: exchangeRates,
        updatedAt: exchangeRatesUpdatedAt,
        nextUpdate: exchangeRatesNextUpdate,
      }));
    } catch {
      // Кэш необязателен: приложение продолжит работать без него.
    }
    updateCurrencyStatus();
    render();
  } catch (error) {
    console.warn('Не удалось обновить курсы валют:', error);
    const status = document.querySelector('#currency-status');
    if (status) status.textContent = exchangeRatesUpdatedAt
      ? translate('Нет соединения · используются сохранённые курсы')
      : translate('Не удалось загрузить курсы · используются резервные значения');
  }
}

const formatMoney = (n) => {
  const code = state.currency in CURRENCIES ? state.currency : 'RUB';
  const currency = CURRENCIES[code];
  const value = Number(n || 0) * exchangeRates[code];
  return value.toLocaleString(currency.locale, {
    minimumFractionDigits: currency.digits,
    maximumFractionDigits: currency.digits,
  }) + ' ' + currency.symbol;
};

const formatTokens = (value, key) =>
  value.toFixed(key === 'USDT' ? 2 : 3).replace('.', ',') + ' ' + key;

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function icon(name, size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="${ICONS[name]}"/>
  </svg>`;
}

function backButton(action = 'back', tab = '') {
  return `<button class="ib" data-a="${action}" data-v="${tab}" aria-label="Назад">${icon('back')}</button>`;
}

function header(title, withBack = false) {
  return `<div class="hd">${withBack ? backButton() : ''}<h1>${title}</h1></div>`;
}

function riskBadge(level) {
  const lower = translate(['низкий', 'средний', 'высокий'][level - 1]);
  const title = translate(['Низкий', 'Средний', 'Высокий'][level - 1]);
  const bars = [1, 2, 3].map((i) => `<i class="${i <= level ? 'on' : ''}"></i>`).join('');
  return `<span class="risk" aria-label="${translate('Риск')} ${lower}">${bars}</span><span>${title}</span> <span>${translate('риск')}</span>`;
}

// Кнопка-«таблетка» для выбора одного из вариантов.
function chip(label, pressed, attributes, className = 'chipb') {
  return `<button type="button" class="${className}" aria-pressed="${pressed}" ${attributes}>${label}</button>`;
}

/* ---------- график баланса ---------- */

const CHART = { width: 350, height: 190, padding: 8 };

function chartX(index, count) {
  return CHART.padding + (index * (CHART.width - 2 * CHART.padding)) / (count - 1);
}

function balanceChart(values, labels) {
  const { width, height } = CHART;
  const min = Math.min(...values) * 0.9;
  const max = Math.max(...values) * 1.04;
  const bottom = height - 28;
  const x = (i) => chartX(i, values.length);
  const y = (value) => bottom - ((value - min) / (max - min || 1)) * (height - 60);

  const line = values
    .map((value, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(value).toFixed(1)}`)
    .join('');
  const area = `${line}L${x(values.length - 1)} ${bottom}L${x(0)} ${bottom}Z`;

  const grid = [0, 1, 2]
    .map((i) => `<line class="gl" x1="0" x2="${width}" y1="${35 + i * 50}" y2="${35 + i * 50}"/>`)
    .join('');

  const dots = values
    .map((value, i) =>
      i < values.length - 1
        ? `<circle class="dt" style="animation-delay:${0.4 + i * 0.12}s" cx="${x(i)}" cy="${y(value)}" r="3"/>`
        : `<circle class="dl" cx="${x(i)}" cy="${y(value)}" r="6"/>`,
    )
    .join('');

  const captions = labels
    .map((label, i) => `<text x="${x(i)}" y="${height - 6}" text-anchor="middle">${translate(label)}</text>`)
    .join('');

  return `<svg class="ch" viewBox="0 0 ${width} ${height}" data-v="${values.join(',')}"
      data-l="${labels.join(',')}" role="img" aria-label="График баланса по месяцам">
    <path class="ar" d="${area}"/>
    ${grid}
    <path class="ln" pathLength="1" d="${line}"/>
    ${dots}
    ${captions}
    <line class="cur" y1="10" y2="${bottom}"/>
  </svg>`;
}

/* ---------- эффекты ---------- */

// Плавно «накручивает» число от старого значения к новому.
function animateNumber(element) {
  const to = Number(element.dataset.roll);
  const from = Number(element.dataset.from) || 0;
  if (reducedMotion || from === to) {
    element.textContent = formatMoney(to);
    return;
  }

  const start = performance.now();
  requestAnimationFrame(function step(now) {
    const progress = Math.max(0, Math.min(1, (now - start) / 900));
    const eased = 1 - (1 - progress) ** 3;
    element.textContent = formatMoney(from + (to - from) * eased);
    if (progress < 1) requestAnimationFrame(step);
  });
}

// kind: 'coin' — монетки, 'confetti' — конфетти.
function burst(kind) {
  if (reducedMotion) return;
  const isCoin = kind === 'coin';
  const colors = ['#ffb300', '#ff6b57', '#f3e9d8', '#7fd6a0'];

  for (let i = 0; i < (isCoin ? 14 : 38); i++) {
    const particle = document.createElement('i');
    particle.className = isCoin ? 'coin' : 'confetti';
    particle.style.cssText = `
      left: ${isCoin ? 30 + Math.random() * 40 : Math.random() * 100}%;
      --dx: ${(Math.random() - 0.5) * 170}px;
      --d: ${0.9 + Math.random() * 0.9}s;
      --c: ${colors[i % colors.length]};
      animation-delay: ${Math.random() * 0.25}s`;
    $('#fx').appendChild(particle);
    setTimeout(() => particle.remove(), 2300);
  }
}

// Всплывающее сообщение внизу экрана.
function toast(message) {
  const element = document.createElement('div');
  element.className = 'toast';
  element.textContent = translate(message);
  $('#fx').appendChild(element);
  setTimeout(() => element.remove(), 2800);
}
