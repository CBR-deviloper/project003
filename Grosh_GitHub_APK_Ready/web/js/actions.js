// Что происходит при нажатии. Имя функции = значение атрибута data-a у кнопки.

const AD_SECONDS = 5;

function show(view) {
  state.view = view;
  render();
}

function finishOnboarding() {
  state.onboardingStep = ONBOARDING_DONE;
  state.isLoading = true;
  render();
  setTimeout(() => {
    state.isLoading = false;
    render();
  }, 900);
}

function validateRegistration(user) {
  const errors = {};
  const email = /^\S+@\S+\.\S+$/;

  if ((user.name || '').trim().length < 2) errors.name = 'Напиши имя хотя бы из 2 букв';
  if (!user.age) errors.age = 'Выбери возраст';
  if (!email.test(user.email || '')) errors.email = 'Нужен формат name@mail.ru';
  if (!email.test(user.parentEmail || '')) {
    errors.parentEmail = 'Нужна почта родителя — он подтвердит аккаунт';
  } else if (user.parentEmail === user.email) {
    errors.parentEmail = 'Почта родителя должна отличаться от твоей';
  }
  if ((user.password || '').length < 6) errors.password = 'Пароль — минимум 6 символов';
  if (!user.agreed) errors.agreed = 'Отметь, чтобы продолжить';

  return errors;
}

const actions = {
  /* ---------- навигация ---------- */
  tab({ v }) {
    state.tab = v;
    show(null);
  },
  view({ v, id }) {
    state.riskAccepted = false;
    show({ kind: v, id: Number(id) });
  },
  back() {
    show(null);
  },

  /* ---------- первый запуск ---------- */
  age({ n }) {
    readRegistrationForm();
    state.user.age = Number(n);
    render();
  },
  authMode({ m }) {
    readAuthForm();
    auth.mode = m;
    auth.error = '';
    state.formErrors = {};
    render();
  },
  async register() {
    if (auth.busy) return;
    readAuthForm();
    auth.error = '';
    state.user.name = (state.user.name || '').trim();
    state.user.email = normalizeEmail(state.user.email);
    state.user.parentEmail = normalizeEmail(state.user.parentEmail);
    state.formErrors = validateRegistration(state.user);
    if (Object.keys(state.formErrors).length) return render();

    const { name, age, email, parentEmail, password } = state.user;
    const initial = snapshot();
    initial.user.done = true;

    auth.busy = true;
    render();
    let result = await cloudCall('register', { name, age, email, parentEmail, password, state: initial });
    // Если первая попытка дошла до сервера, а ответ потерялся, повтор вернёт «exists»: просто входим.
    if (result.error === 'exists' && result.retried) {
      const again = await cloudCall('login', { email, password });
      if (again.ok) result = again;
    }
    auth.busy = false;

    if (result.error === 'exists') {
      state.formErrors = { email: 'Такая почта уже зарегистрирована. Открой вкладку «Войти»' };
      return render();
    }
    if (result.error) {
      auth.error = AUTH_ERRORS[result.error] || 'Не удалось создать аккаунт: ' + result.error;
      return render();
    }

    session = { email, token: result.session };
    saveSession();
    cloudReady = true;
    state.user.done = true;
    delete state.user.password;
    render();
    burst('confetti');
    toast(`Аккаунт создан, ${name}!`);
  },
  async login() {
    if (auth.busy) return;
    readAuthForm();
    const email = normalizeEmail(auth.form.email);
    const password = auth.form.password;
    if (!EMAIL_PATTERN.test(email) || !password) {
      auth.error = 'Введи почту и пароль';
      return render();
    }

    auth.busy = true;
    auth.error = '';
    render();
    const result = await cloudCall('login', { email, password });
    auth.busy = false;

    if (result.error) {
      auth.error = authErrorText(result, 'Не удалось войти: ');
      return render();
    }

    resetState();
    applyAccount(result);
    session = { email, token: result.session };
    saveSession();
    cloudReady = true;
    auth.form = { email: '', password: '', parentEmail: '' };
    render();
    toast(`С возвращением, ${state.user.name || 'друг'}!`);
  },
  async parentLogin() {
    if (auth.busy) return;
    readAuthForm();
    const email = normalizeEmail(auth.form.parentEmail);
    if (!EMAIL_PATTERN.test(email)) {
      auth.error = 'Введи почту родителя в формате parent@mail.ru';
      return render();
    }

    auth.busy = true;
    auth.error = '';
    render();
    const result = await loadChildren(email);
    auth.busy = false;

    if (result.error) {
      auth.error = authErrorText(result, 'Не удалось войти: ');
      return render();
    }

    auth.role = 'parent';
    auth.parentEmail = email;
    auth.form = { email: '', password: '', parentEmail: '' };
    writeStorage(PARENT_KEY, email);
    render();
    toast('Добро пожаловать!');
  },
  async parentRefresh() {
    if (auth.busy) return;
    auth.busy = true;
    render();
    const result = await loadChildren(auth.parentEmail);
    auth.busy = false;
    render();
    toast(result.error ? AUTH_ERRORS[result.error] || 'Не удалось обновить' : 'Данные обновлены');
  },
  async diagnose() {
    auth.diag = 'Проверяю все пути до сервера…';
    readAuthForm();
    render();
    auth.diag = await cloudDiagnose();
    render();
  },
  logout() {
    logout();
    render();
  },
  next() {
    state.onboardingStep++;
    render();
  },
  skip() {
    state.goal = null;
    finishOnboarding();
  },
  saveGoal() {
    state.goal = { sum: state.goalDraft };
    if (state.onboardingStep < ONBOARDING_DONE) finishOnboarding();
    else show(null);
  },

  /* ---------- задания и доход ---------- */
  earnSection({ s }) {
    state.earnSection = s;
    render();
  },
  incomeSource({ s }) {
    state.incomeSource = s;
    render();
  },
  jobIdea({ i }) {
    state.incomeSource = 'Подработка';
    state.incomeAmount = String(Number(toDisplayCurrency(JOB_IDEAS[i].amount).toFixed(state.currency === 'USD' ? 2 : 0))); 
    render();
  },
  recordIncome() {
    const displayAmount = Number(String(state.incomeAmount).replace(',', '.'));
    const amount = Math.round(fromDisplayCurrency(displayAmount));
    if (!(displayAmount > 0) || !(amount > 0)) return toast('Введи сумму больше нуля');
    if (amount > 100000) return toast('Слишком большая сумма');

    state.cash += amount;
    state.earnedTotal += amount;
    state.earnedThisMonth += amount;
    addIncome(state.incomeSource, { rubles: amount });
    addOperation(state.incomeSource, amount);
    refreshHistory();
    state.incomeAmount = '';
    render();
    burst('coin');
    toast('Записано +' + formatMoney(amount));
  },
  watchAd() {
    if (state.adSecondsLeft || state.adsWatched >= ADS_PER_DAY) return;
    state.adSecondsLeft = AD_SECONDS;
    render();
    toast('Реклама идёт, подожди 5 секунд');

    const timer = setInterval(() => {
      state.adSecondsLeft--;
      if (state.adSecondsLeft > 0) {
        const button = $('#adb');
        if (button) button.textContent = translate(state.adSecondsLeft + ' с');
        return;
      }
      clearInterval(timer);
      state.adsWatched++;
      addCoins(10, 'Просмотр рекламы');
      render();
      burst('coin');
      toast('+10 монет за рекламу');
    }, 1000);
  },
  bonus() {
    if (state.bonusTaken) return;
    state.bonusTaken = true;
    addCoins(15, 'Ежедневный бонус');
    render();
    burst('coin');
    toast('+15 монет');
  },
  answer({ i, j }, button) {
    const lesson = LESSONS[i];
    const message = $('#qm');

    if (Number(j) !== lesson.correct) {
      button.classList.add('bad');
      message.textContent = translate('Почти. Перечитай текст выше и попробуй ещё.');
      return;
    }

    button.classList.add('good');
    if (state.lessonsDone[i]) {
      message.textContent = translate('Верно!');
      return;
    }
    state.lessonsDone[i] = true;
    addCoins(50, 'Урок: ' + lesson.title);
    saveState();
    burst('confetti');
    message.innerHTML = `<b class="up">${translate('Верно! +50 монет')}</b>`;
  },

  /* ---------- кошелёк ---------- */
  chooseToken({ t }) {
    state.exchangeToken = t;
    render();
  },
  exchange() {
    const key = state.exchangeToken;
    const coins = state.exchangeCoins;
    if (coins > state.coins || coins < 10) return;

    const received = coins / TOKENS[key].coinsPerToken;
    state.coins -= coins;
    state.tokens[key] += received;
    addOperation(`Обмен ${coins} монет на ${formatTokens(received, key)}`, 0);
    render();
    burst('coin');
    toast('Получено ' + formatTokens(received, key));
  },
  stake({ t }) {
    if (state.tokens[t] <= 0) return;
    state.staked[t] += state.tokens[t];
    state.tokens[t] = 0;
    render();
    toast(`${t} поставлен на Earn под ${TOKENS[t].yearlyRate * 100}%`);
  },
  unstake({ t }) {
    state.tokens[t] += state.staked[t];
    state.staked[t] = 0;
    render();
    toast(t + ' снят с Earn');
  },

  /* ---------- вклад ---------- */
  depositTerm({ m }) {
    state.depositTerm = Number(m);
    render();
  },
  openDeposit() {
    const amount = state.depositAmount;
    if (amount > state.cash) return;

    state.cash -= amount;
    state.deposits.push({ amount, term: state.depositTerm, monthsLeft: state.depositTerm, interest: 0 });
    addOperation(`Открыт вклад на ${state.depositTerm} мес.`, 0);
    render();
    toast(`Вклад на ${formatMoney(amount)} открыт`);
  },

  // Демо: «прокрутить» один месяц.
  nextMonth() {
    let interestTotal = 0;
    state.deposits.forEach((deposit) => {
      if (deposit.monthsLeft <= 0) return;
      const interest = ((deposit.amount + deposit.interest) * DEPOSIT_RATE) / 12;
      deposit.interest += interest;
      deposit.monthsLeft--;
      interestTotal += interest;
    });

    // Цена TON случайно меняется.
    state.tonPrice = Math.round(state.tonPrice * (1 + (Math.random() - 0.45) * 0.15));

    const earnRewards = [];
    Object.keys(TOKENS).forEach((key) => {
      const reward = (state.staked[key] * TOKENS[key].yearlyRate) / 12;
      if (reward > 0) {
        state.staked[key] += reward;
        earnRewards.push('+' + formatTokens(reward, key));
      }
    });

    Object.entries(state.investments).forEach(([id, item]) => {
      const { growth, volatility } = findProject(id);
      item.value = Math.max(0, item.value * (1 + growth + (Math.random() - 0.5) * volatility));
    });

    state.bonusTaken = false;
    state.adsWatched = 0;
    state.earnedThisMonth = 0;
    state.month++;
    state.historyLabels.push(MONTH_NAMES[(11 + state.month) % 12]);
    state.history.push(totalMoney());
    if (interestTotal > 0) addOperation('Начисление процентов', interestTotal);
    render();

    if (interestTotal > 0) toast(`Начислено +${formatMoney(interestTotal)} процентов`);
    else toast(earnRewards.length ? 'Earn: ' + earnRewards.join(', ') : 'Месяц прошёл');
    if (interestTotal > 0 || earnRewards.length) burst('coin');
  },

  /* ---------- проекты и чат ---------- */
  category({ c }) {
    state.category = c;
    render();
  },
  openAsset({ id }) {
    state.riskAccepted = false;
    show({ kind: 'asset', id });
  },
  invest({ id }) {
    show({ kind: 'chat', topic: 'invest', id, amount: state.investAmount });
  },
  openChat({ t }) {
    // Для накопительного счёта открываем Telegram менеджера.
    // Остальные сценарии (например, вопросы по проектам) сохраняют виртуальный чат.
    if (t === 'wallet') {
      // Используем deep link: Windows передаст его установленному Telegram,
      // если приложение зарегистрировало обработчик протокола tg://.
      window.location.href = 'tg://resolve?domain=Dmitriy12211221';
      return;
    }
    show({ kind: 'chat', topic: t, id: '' });
  },
  send({ x, go }) {
    sendMessage(x, Boolean(go));
  },

  /* ---------- родители ---------- */
  parentApproval({ e }) {
    const child = auth.children.find((c) => c.email === e);
    if (!child) return;
    child.state.parent.approvalRequired = !child.state.parent.approvalRequired;
    pushParentSettings(child);
    render();
  },
  parentLimit({ e, d }) {
    const child = auth.children.find((c) => c.email === e);
    if (!child) return;
    child.state.parent.limit = Math.max(500, child.state.parent.limit + Number(d));
    pushParentSettings(child);
    render();
  },
};
