// Первый запуск: регистрация, знакомство, выбор цели.

function registrationScreen() {
  const { user, formErrors } = state;

  const field = (key, label, type, placeholder, autocomplete) => `
    <label class="fl">
      <span>${label}</span>
      <input class="in" id="r_${key}" type="${type}" value="${escapeHtml(user[key] || '')}"
        placeholder="${placeholder}" autocomplete="${autocomplete}" aria-invalid="${!!formErrors[key]}">
      <small class="err">${formErrors[key] || ''}</small>
    </label>`;

  const ages = [12, 13, 14, 15, 16, 17]
    .map((age) => chip(age, user.age === age, `data-a="age" data-n="${age}"`, 'chipb ag'))
    .join('');

  return `
    <div class="orb sm" aria-hidden="true"><i></i><i></i></div>
    <h1>Создай аккаунт</h1>
    <p class="muted" style="margin:8px 0 4px">Грош учит копить и зарабатывать на виртуальных деньгах. Для подростков 12–17 лет.</p>
    ${authTabs()}
    ${field('name', 'Как тебя зовут', 'text', 'Например, Данил', 'given-name')}
    <div class="fl">
      <span>Сколько тебе лет</span>
      <div class="chips">${ages}</div>
      <small class="err">${formErrors.age || ''}</small>
    </div>
    ${field('email', 'Твоя почта', 'email', 'name@mail.ru', 'email')}
    ${field('parentEmail', 'Почта родителя', 'email', 'Он подтвердит аккаунт', 'off')}
    ${field('password', 'Пароль', 'password', 'Минимум 6 символов', 'new-password')}
    <label class="ck">
      <input type="checkbox" id="r_agreed" ${user.agreed ? 'checked' : ''}>
      Родитель знает, что я регистрируюсь
    </label>
    <small class="err">${formErrors.agreed || ''}</small>
    <small class="err">${escapeHtml(auth.error)}</small>
    ${authButton('register', 'Создать аккаунт', 'Создаю аккаунт…')}`;
}

// Переносит введённое в форме в state, чтобы оно не пропало при перерисовке.
function readRegistrationForm() {
  document.querySelectorAll('[id^=r_]').forEach((input) => {
    state.user[input.id.slice(2)] = input.type === 'checkbox' ? input.checked : input.value;
  });
}

const INTRO_SLIDES = [
  [
    'Копи с умом',
    'Открой крипто-кошелёк вместе с менеджером, зарабатывай монеты Грош, меняй их на токены и ставь на Earn. Всё на виртуальных деньгах — ошибаться не страшно.',
  ],
  [
    'Зарабатывай сам',
    'Зарабатывай монеты за задания, уроки и просмотр рекламы, а доход отслеживай в приложении. Деньги вносить не нужно: всё зарабатывается.',
  ],
];

function onboardingScreen() {
  const step = state.onboardingStep;

  if (step < INTRO_SLIDES.length) {
    const [title, text] = INTRO_SLIDES[step];
    return `
      <div class="word">${step + 1}</div>
      <h1>${title}</h1>
      <p class="muted" style="margin:16px 0 28px">${text}</p>
      <button class="btn pri wide" data-a="next">Дальше</button>`;
  }

  if (step === INTRO_SLIDES.length) {
    return `
      <div class="orb sm" aria-hidden="true"><i></i><i></i></div>
      <h1>Начнём копить?</h1>
      <p class="muted" style="margin:12px 0 28px">Можно поставить цель сейчас или пропустить и сделать это позже.</p>
      <button class="btn pri wide" data-a="next">Начать копить</button>
      <button class="btn wide" data-a="skip" style="margin-top:10px">Пропустить</button>`;
  }

  return goalScreen(false);
}

// isEditing: true — меняем цель из приложения, false — задаём при первом запуске.
function goalScreen(isEditing) {
  return `
    ${isEditing ? header('Цель накопления', true) : '<h1>Сколько хочешь накопить?</h1>'}
    <p class="muted" style="margin:10px 0">Укажи только сумму. На что именно копить, решать не нужно.</p>
    <div class="field">
      <output class="num" id="gso">${formatMoney(state.goalDraft)}</output>
      <input type="range" min="5000" max="150000" step="5000" value="${state.goalDraft}"
        data-in="goalDraft" aria-label="Сумма накопления">
    </div>
    <button class="btn pri wide" data-a="saveGoal">${isEditing ? 'Сохранить' : 'Погнали'}</button>`;
}
