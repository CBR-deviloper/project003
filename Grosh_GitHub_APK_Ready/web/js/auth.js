// Вход и регистрация (ребёнок), вход родителя и кабинет родителя.

const PARENT_KEY = 'grosh-parent';
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

const auth = {
  mode: 'register', // 'register' | 'login' | 'parent' — вкладка на экране входа
  role: null, // null или 'parent' (ребёнок определяется по state.user.done)
  busy: false, // идёт запрос к серверу
  error: '',
  form: { email: '', password: '', parentEmail: '' },
  diag: '',
  parentEmail: '',
  children: [],
};

const AUTH_ERRORS = {
  network: 'Нет связи с сервером. Проверь интернет и попробуй ещё раз',
  no_user: 'Такой почты нет в базе. Проверь адрес или зарегистрируйся',
  bad_password: 'Неверный пароль',
  no_parent: 'Такой почты родителя нет в базе. Её указывает ребёнок при регистрации',
  forbidden: 'Сервер не принял запрос. Проверь CLOUD_TOKEN и CLOUD_URL',
  bad_action: 'Сервер устарел: опубликуй новую версию server/Code.gs',
  bad_response: 'Сервер вернул ошибку. Проверь, что опубликована новая версия server/Code.gs (доступ: «Все»)',
  server: 'Ошибка на сервере (см. подробности ниже)',
};

// Текст ошибки для экрана: понятное сообщение + техническая причина.
function authErrorText(result, fallback) {
  const base = AUTH_ERRORS[result.error] || fallback + result.error;
  return result.detail ? base + ' [' + result.detail + ']' : base;
}

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

/* ---------- экраны входа ---------- */

function authTabs() {
  const tabs = [
    ['register', 'Регистрация'],
    ['login', 'Войти'],
    ['parent', 'Я родитель'],
  ];
  const buttons = tabs
    .map(([mode, label]) => chip(label, auth.mode === mode, `data-a="authMode" data-m="${mode}"`))
    .join('');
  return `<div class="chips" style="margin:14px 0 4px">${buttons}</div>`;
}

function authField(id, label, type, placeholder, autocomplete, value) {
  return `
    <label class="fl">
      <span>${label}</span>
      <input class="in" id="${id}" type="${type}" value="${escapeHtml(value || '')}"
        placeholder="${placeholder}" autocomplete="${autocomplete}">
    </label>`;
}

function authButton(action, label, busyLabel) {
  return `<button class="btn pri wide" data-a="${action}" style="margin-top:12px" ${auth.busy ? 'disabled' : ''}>${auth.busy ? busyLabel : label}</button>`;
}

// Кнопка проверки связи и результат: сразу видно, какой путь до Google работает и что исправить.
function authDiagnose() {
  const result = auth.diag
    ? `<pre class="note" style="white-space:pre-wrap;word-break:break-word;font-size:12px;margin-top:10px">${escapeHtml(auth.diag)}</pre>`
    : '';
  return `<button class="btn wide" data-a="diagnose" style="margin-top:10px">Проверить связь с сервером</button>${result}`;
}

function authScreen() {
  if (auth.mode === 'login') return loginScreen();
  if (auth.mode === 'parent') return parentLoginScreen();
  return registrationScreen();
}

function loginScreen() {
  return `
    <div class="orb sm" aria-hidden="true"><i></i><i></i></div>
    <h1>С возвращением</h1>
    <p class="muted" style="margin:8px 0 4px">Войди по почте и паролю, которые указал при регистрации.</p>
    ${authTabs()}
    ${authField('l_email', 'Твоя почта', 'email', 'name@mail.ru', 'email', auth.form.email)}
    ${authField('l_password', 'Пароль', 'password', 'Твой пароль', 'current-password', auth.form.password)}
    <small class="err">${escapeHtml(auth.error)}</small>
    ${authButton('login', 'Войти', 'Ищу в базе…')}`;
}

function parentLoginScreen() {
  return `
    <div class="orb sm" aria-hidden="true"><i></i><i></i></div>
    <h1>Вход для родителя</h1>
    <p class="muted" style="margin:8px 0 4px">Введи почту, которую ребёнок указал при регистрации как почту родителя. Если она есть в базе, откроется кабинет.</p>
    ${authTabs()}
    ${authField('p_parentEmail', 'Почта родителя', 'email', 'parent@mail.ru', 'email', auth.form.parentEmail)}
    <small class="err">${escapeHtml(auth.error)}</small>
    ${authButton('parentLogin', 'Войти как родитель', 'Ищу в базе…')}`;
}

// Переносит введённое в формах в state/auth, чтобы оно не пропало при перерисовке.
function readAuthForm() {
  readRegistrationForm();
  document.querySelectorAll('[id^=l_], [id^=p_]').forEach((input) => {
    auth.form[input.id.slice(2)] = input.value;
  });
}

/* ---------- кабинет родителя ---------- */

function childCard(child) {
  const s = child.state;
  const total = totalMoneyOf(s);
  const { limit, approvalRequired } = s.parent;
  const waiting = (s.requests || []).filter((r) => r.status === 'на рассмотрении').length;
  const progress = s.goal ? Math.min(1, total / s.goal.sum) : 0;
  const email = escapeHtml(child.email);

  const goal = s.goal
    ? `<div class="bar" style="margin-top:12px"><i style="width:${progress * 100}%"></i></div>
       <small>Цель ${formatMoney(s.goal.sum)}: накоплено ${Math.round(progress * 100)}%</small>`
    : '<small>Цель пока не выбрана</small>';

  const operations = (s.operations || [])
    .slice(0, 3)
    .map((op) =>
      operationRow(
        escapeHtml(op.title),
        escapeHtml(op.date),
        (op.amount > 0 ? '+' : '') + formatMoney(op.amount),
        op.amount >= 0 ? 'up' : '',
      ),
    )
    .join('');

  return `
    <section class="note" style="margin-top:16px">
      <h2 style="margin:0">${escapeHtml(child.name || 'Без имени')}, ${Number(child.age) || '?'} лет</h2>
      <small>${email}</small>
      <div class="num" style="font-size:30px;color:var(--ink);margin-top:10px">${formatMoney(total)}</div>
      <small>Свободных: ${formatMoney(s.cash)} · Монет: ${s.coins}${waiting ? ` · Заявок ждёт: ${waiting}` : ''}</small>
      ${goal}
      <div class="sw">
        <span><b>Одобрять каждое вложение</b></span>
        <button class="tg" role="switch" aria-checked="${approvalRequired}" aria-label="Одобрять вложения"
          data-a="parentApproval" data-e="${email}"></button>
      </div>
      <div class="sw">
        <span><b>Лимит на один проект</b><br><small>${formatMoney(limit)}</small></span>
        <span style="display:flex;gap:8px">
          <button class="ib" data-a="parentLimit" data-e="${email}" data-d="-500" aria-label="Меньше">−</button>
          <button class="ib" data-a="parentLimit" data-e="${email}" data-d="500" aria-label="Больше">+</button>
        </span>
      </div>
      ${operations ? `<h3 style="margin-top:14px">Последние операции</h3>${operations}` : ''}
    </section>`;
}

function parentDashboard() {
  const cards = auth.children.map(childCard).join('');
  return `
    <div class="hd"><h1>Кабинет родителя</h1></div>
    <p class="muted">Вы вошли как ${escapeHtml(auth.parentEmail)}</p>
    ${cards}
    <p class="note">Деньги в приложении виртуальные. Лимит и одобрение, которые вы здесь задаёте, действуют на вложения ребёнка.</p>
    <button class="btn wide" data-a="parentRefresh" style="margin-top:14px" ${auth.busy ? 'disabled' : ''}>Обновить</button>
    <button class="btn wide" data-a="logout" style="margin-top:10px">Выйти</button>`;
}

const parentTimers = {};

// Отправляем настройки ребёнка в базу чуть позже, чтобы быстрые нажатия на «+» не слали десяток запросов.
function pushParentSettings(child) {
  clearTimeout(parentTimers[child.email]);
  parentTimers[child.email] = setTimeout(async () => {
    const result = await cloudCall('parentUpdate', {
      parentEmail: auth.parentEmail,
      childEmail: child.email,
      parent: child.state.parent,
    });
    if (result.error) toast(AUTH_ERRORS[result.error] || 'Не удалось сохранить настройки');
  }, 600);
}

async function loadChildren(email) {
  const result = await cloudCall('parentLogin', { parentEmail: email });
  if (result.ok) auth.children = result.children;
  return result;
}

/* ---------- выход и восстановление входа при запуске ---------- */

function logout() {
  cloudFlush();
  session = null;
  cloudReady = false;
  [SESSION_KEY, SAVE_KEY, PARENT_KEY].forEach(removeStorage);
  resetState();
  auth.role = null;
  auth.children = [];
  auth.parentEmail = '';
  auth.mode = 'login';
  auth.error = '';
  auth.form = { email: '', password: '', parentEmail: '' };
}

// Данные ребёнка из базы кладём в state.
function applyAccount(result) {
  Object.assign(state, result.state || {});
  state.user = { ...state.user, ...result.profile, done: true };
  delete state.user.password;
}

async function restoreAccount() {
  restoreSession();

  if (!session && state.user.done) {
    // Аккаунт создан до появления базы: входа по паролю у него нет, начинаем заново.
    logout();
    return;
  }

  const parentEmail = readStorage(PARENT_KEY);
  if (parentEmail && !session) {
    auth.role = 'parent';
    auth.parentEmail = parentEmail;
    render();
    const result = await loadChildren(parentEmail);
    if (result.error === 'no_parent') logout();
    render();
    return;
  }

  if (!session) return;

  const result = await cloudCall('load', { email: session.email, session: session.token });
  if (result.ok) {
    applyAccount(result);
    cloudReady = true;
    render();
  } else if (result.error === 'bad_session') {
    logout();
    render();
  }
  // Нет сети: работаем с тем, что сохранено на телефоне.
}
