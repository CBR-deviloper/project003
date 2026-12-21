// Всё, что приложение помнит о пользователе.

const SAVE_KEY = 'grosh-state-v1';
const ONBOARDING_DONE = 4;

const DEPOSIT_RATE = 0.08; // 8% годовых по вкладу
const MONTH_NAMES = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const START_DATE = '10 дек';

const state = {
  // Навигация
  onboardingStep: 0,
  tab: 'home',
  currency: 'RUB', // валюта отображения: RUB, USD или AMD
  view: null, // экран поверх вкладки: { kind, id, ... }
  isLoading: false,

  // Регистрация
  user: {},
  formErrors: {},

  // Деньги (все виртуальные)
  cash: 15000,
  deposits: [], // { amount, term, monthsLeft, interest }
  investments: {}, // по id стартапа: { invested, value }. Появятся, когда менеджер одобрит заявку
  requests: [], // заявки менеджеру
  operations: [
    { title: 'Подарок от бабушки', amount: 3000, date: '6 дек' },
    { title: 'Карманные деньги', amount: 2000, date: '1 дек' },
    { title: 'Зарплата за раздачу листовок', amount: 1800, date: '22 ноя' },
  ],

  // График на главной
  history: [7200, 8400, 9300, 11800, 13100, 15000],
  historyLabels: ['Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'],
  month: 0, // сколько «месяцев» прокрутили в демо
  shownTotal: 0, // откуда начинать анимацию суммы

  // Цель
  goal: { sum: 60000 },
  goalDraft: 30000,

  // Монеты и кошелёк
  coins: 120,
  coinsEarned: 0,
  wallet: null,
  tokens: { USDT: 0, TON: 0 },
  staked: { USDT: 0, TON: 0 },
  tonPrice: TOKENS.TON.price,
  exchangeToken: 'USDT',
  exchangeCoins: 50,

  // Задания и уроки
  bonusTaken: false,
  adsWatched: 0,
  adSecondsLeft: 0,
  streak: 3,
  lessonsDone: {},

  // Доход в рублях
  earnSection: 'coins', // 'coins' или 'rubles'
  incomeAmount: '',
  incomeSource: 'Подработка',
  earnedThisMonth: 0,
  earnedTotal: 0,
  incomeLog: [],

  // Родительский контроль
  parent: { limit: 2000, approvalRequired: true },

  // Формы
  depositAmount: 5000,
  depositTerm: 6,
  investAmount: 500,
  riskAccepted: false,
  category: 'Все',
  chats: {},
};

// Чистое состояние — к нему возвращаемся при выходе из аккаунта.
const DEFAULT_STATE = structuredClone(state);

function resetState() {
  Object.keys(state).forEach((key) => delete state[key]);
  Object.assign(state, structuredClone(DEFAULT_STATE));
}

function loadState() {
  try {
    Object.assign(state, JSON.parse(readStorage(SAVE_KEY)));
  } catch {
    // Повреждённое сохранение — начинаем заново.
  }
}

// То, что сохраняем: без временных вещей и без пароля.
function snapshot() {
  const { view, isLoading, adSecondsLeft, formErrors, shownTotal, ...saved } = state;
  const { password, ...user } = state.user;
  return { ...saved, user };
}

function saveState() {
  if (auth.role === 'parent') return; // в кабинете родителя прогресс ребёнка не трогаем
  const data = snapshot();
  writeStorage(SAVE_KEY, JSON.stringify(data));
  cloudSave(data);
}

// Подсчёт денег работает для любого состояния: и своего, и ребёнка (в кабинете родителя).
function totalMoneyOf(s) {
  const prices = { USDT: TOKENS.USDT.price, TON: s.tonPrice || 0 };
  const crypto = Object.keys(TOKENS).reduce(
    (sum, key) => sum + ((s.tokens?.[key] || 0) + (s.staked?.[key] || 0)) * prices[key],
    0,
  );
  const deposits = (s.deposits || []).reduce((sum, d) => sum + d.amount + d.interest, 0);
  const investments = Object.values(s.investments || {}).reduce((sum, item) => sum + item.value, 0);
  return (s.cash || 0) + crypto + deposits + investments;
}

function cryptoValue() {
  const prices = { USDT: TOKENS.USDT.price, TON: state.tonPrice };
  return Object.keys(TOKENS).reduce(
    (sum, key) => sum + (state.tokens[key] + state.staked[key]) * prices[key],
    0,
  );
}

function depositsValue() {
  return state.deposits.reduce((sum, d) => sum + d.amount + d.interest, 0);
}

function investmentsValue() {
  return Object.values(state.investments).reduce((sum, item) => sum + item.value, 0);
}

function totalMoney() {
  return totalMoneyOf(state);
}

function today() {
  return state.month ? state.historyLabels.at(-1) : START_DATE;
}

function addOperation(title, amount) {
  state.operations.unshift({ title, amount, date: today() });
}

function addIncome(title, { rubles = 0, coins = 0 }) {
  state.incomeLog.unshift({ title, rubles, coins, date: today() });
}

function addCoins(amount, reason) {
  state.coins += amount;
  state.coinsEarned += amount;
  addIncome(reason, { coins: amount });
}

// Последняя точка графика всегда равна текущей сумме.
function refreshHistory() {
  state.history[state.history.length - 1] = totalMoney();
}
