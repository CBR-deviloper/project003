// Запуск приложения: отрисовка экрана и обработка событий.

const NAV_ITEMS = [
  ['home', 'Главная'],
  ['sv', 'Копить'],
  ['earn', 'Счёт'],
  ['st', 'Проекты'],
  ['pie', 'Портфель'],
  ['book', 'Учёба'],
];

// Экран для каждой вкладки нижнего меню.
const TAB_SCREENS = {
  home: homeScreen,
  dep: depositScreen,
  sv: savingsScreen,
  st: projectsScreen,
  earn: earnScreen,
  pie: portfolioScreen,
  book: learnScreen,
};

// Экраны, которые открываются поверх вкладки.
const VIEW_SCREENS = {
  goal: () => goalScreen(true),
  parent: parentScreen,
  startup: (view) => startupScreen(view.id),
  asset: (view) => assetScreen(view.id),
  chat: chatScreen,
  lesson: (view) => lessonScreen(view.id),
};

let lastScreenKey = '';

function currentScreen() {
  if (auth.role === 'parent') return parentDashboard();
  if (!state.user.done) return authScreen();
  if (state.onboardingStep < ONBOARDING_DONE) return onboardingScreen();
  if (state.view) return VIEW_SCREENS[state.view.kind](state.view);
  return TAB_SCREENS[state.tab]();
}

function renderLanguageBar() {
  const buttons = Object.entries(LANGUAGES)
    .map(([code, label]) => chip(label, language === code, `data-lang="${code}"`, 'lang'))
    .join('');
  const currencies = [
    ['USD', '$'],
    ['RUB', '₽'],
    ['AMD', '֏'],
  ].map(([code, label]) =>
    chip(label, (state.currency || 'RUB') === code, `data-currency="${code}"`, 'lang currency')
  ).join('');
  $('#language').innerHTML = `<div class="language-row"><div class="language-options">${buttons}</div><div class="currency-options" aria-label="Валюта">${currencies}</div></div><small id="currency-status" class="currency-status"></small>`;
  updateCurrencyStatus();
  document.documentElement.lang = language;
}

function renderNav() {
  const nav = $('#nav');
  nav.innerHTML =
    state.onboardingStep < ONBOARDING_DONE
      ? ''
      : NAV_ITEMS.map(([key, label]) => {
          const active = state.tab === key && !state.view;
          return `<button data-a="tab" data-v="${key}" ${active ? 'aria-current="page"' : ''}>${icon(key)}<span>${label}</span></button>`;
        }).join('');
  translateElement(nav);
}

function render() {
  const app = $('#app');
  const { view } = state;

  // Если экран тот же самый, оставляем прокрутку на месте.
  const screenKey = [auth.role, auth.mode, auth.busy, state.user.done, state.onboardingStep, state.tab, view?.kind, view?.id].join('|');
  const scroll = screenKey === lastScreenKey ? app.scrollTop : 0;
  lastScreenKey = screenKey;

  app.innerHTML = `<div class="scr">${currentScreen()}</div>`;
  translateElement(app);
  renderLanguageBar();
  renderNav();
  const managerFab = $('#manager-fab');
  if (managerFab) {
    managerFab.hidden = !(auth.role !== 'parent' && state.user.done && state.onboardingStep >= ONBOARDING_DONE);
  }
  app.scrollTop = view?.kind === 'chat' ? app.scrollHeight : scroll;

  document.querySelectorAll('[data-roll]').forEach(animateNumber);
  document.querySelectorAll('.op, .row').forEach((element, i) => {
    element.style.animationDelay = 0.3 + i * 0.06 + 's';
  });

  state.shownTotal = totalMoney();
  saveState();
}

/* ---------- события ---------- */

document.addEventListener('click', (event) => {
  const currencyButton = event.target.closest('[data-currency]');
  if (currencyButton) {
    const baseIncome = fromDisplayCurrency(state.incomeAmount);
    state.currency = currencyButton.dataset.currency;
    state.incomeAmount = state.incomeAmount ? String(Number(toDisplayCurrency(baseIncome).toFixed(state.currency === 'USD' ? 2 : 0))) : '';
    saveState();
    render();
    return;
  }

  const languageButton = event.target.closest('[data-lang]');
  if (languageButton) {
    readAuthForm();
    setLanguage(languageButton.dataset.lang);
    render();
    return;
  }

  const button = event.target.closest('[data-a]');
  if (button) actions[button.dataset.a]?.(button.dataset, button);
});

// Поля ввода и ползунки: data-in — имя свойства в state.
const SLIDER_OUTPUTS = {
  depositAmount: '#dAo',
  exchangeCoins: '#xao',
  investAmount: '#av',
  goalDraft: '#gso',
};

document.addEventListener('input', (event) => {
  const input = event.target;
  const key = input.dataset.in;
  if (!key) return;

  if (key === 'incomeAmount') {
    state.incomeAmount = input.value;
    return;
  }
  if (key === 'riskAccepted') {
    state.riskAccepted = input.checked;
    const button = $('#invb');
    if (button) button.disabled = !(state.riskAccepted && state.investAmount > 0);
    return;
  }

  state[key] = Number(input.value);

  const output = $(SLIDER_OUTPUTS[key]);
  output.textContent =
    key === 'exchangeCoins' ? translate(state[key] + ' монет') : formatMoney(state[key]);
  // Перезапуск анимации «тик».
  output.classList.remove('tick');
  void output.offsetWidth;
  output.classList.add('tick');
  navigator.vibrate?.(4);

  if (key === 'depositAmount') {
    $('#calc').innerHTML = depositCalculator();
    translateElement($('#calc'));
  }
  if (key === 'exchangeCoins') {
    const { coinsPerToken } = TOKENS[state.exchangeToken];
    $('#xp').textContent = formatTokens(state.exchangeCoins / coinsPerToken, state.exchangeToken);
  }
});

// Палец по графику: показываем значение выбранного месяца.
document.addEventListener('pointermove', (event) => {
  const chart = event.target.closest?.('.ch');
  if (!chart) return;

  const values = chart.dataset.v.split(',').map(Number);
  const labels = chart.dataset.l.split(',');
  const box = chart.getBoundingClientRect();
  const xInChart = ((event.clientX - box.left) / box.width) * CHART.width;
  const step = (CHART.width - 2 * CHART.padding) / (values.length - 1);
  const index = Math.max(0, Math.min(values.length - 1, Math.round((xInChart - CHART.padding) / step)));

  $('#cap').innerHTML = `${translate(labels[index])}: <b style="color:var(--ink)">${formatMoney(values[index])}</b>`;

  const cursor = chart.querySelector('.cur');
  cursor.setAttribute('x1', chartX(index, values.length));
  cursor.setAttribute('x2', chartX(index, values.length));
  cursor.style.opacity = 0.5;
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const id = event.target.id || '';
  if (id === 'cin') sendMessage();
  else if (id.startsWith('r_') && event.target.type !== 'checkbox') actions.register();
  else if (id.startsWith('l_')) actions.login();
  else if (id.startsWith('p_')) actions.parentLogin();
});

// Перетаскиваемая плавающая кнопка менеджера.
(() => {
  const fab = document.getElementById('manager-fab');
  const shell = document.querySelector('.phone');
  if (!fab || !shell) return;
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;
  let suppressClick = false;

  fab.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const shellRect = shell.getBoundingClientRect();
    const fabRect = fab.getBoundingClientRect();
    dragging = true;
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
    startLeft = fabRect.left - shellRect.left;
    startTop = fabRect.top - shellRect.top;
    fab.style.left = `${startLeft}px`;
    fab.style.top = `${startTop}px`;
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
    fab.setPointerCapture?.(event.pointerId);
  });

  fab.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    const maxLeft = shell.clientWidth - fab.offsetWidth - 8;
    const maxTop = shell.clientHeight - fab.offsetHeight - 8;
    fab.style.left = `${Math.max(8, Math.min(maxLeft, startLeft + dx))}px`;
    fab.style.top = `${Math.max(8, Math.min(maxTop, startTop + dy))}px`;
  });

  const stopDrag = () => {
    if (!dragging) return;
    dragging = false;
    if (moved) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
    }
  };
  fab.addEventListener('pointerup', stopDrag);
  fab.addEventListener('pointercancel', stopDrag);
  fab.addEventListener('click', (event) => {
    if (suppressClick) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
})();

loadState();
render();
restoreAccount();
refreshExchangeRates();
