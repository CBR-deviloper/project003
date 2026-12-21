// Копилка (крипто-кошелёк) и вклад.

const WALLET_STEPS = [
  'Напиши менеджеру',
  'Вместе откроете кошелёк',
  'Зарабатывай монеты Грош в приложении',
  'Обменяй монеты на токены',
  'Поставь токены на Earn',
];

function walletIntro() {
  const steps = WALLET_STEPS.map(
    (text, i) => `
      <div class="op" style="justify-content:flex-start">
        <b class="num" style="color:var(--ac);width:24px">${i + 1}</b><span>${text}</span>
      </div>`,
  ).join('');

  return `
    ${header('Копилка')}
    <div class="orb" aria-hidden="true"><i></i><i></i><i></i></div>
    <p style="font-size:17px">Накопительный счёт у нас — это твой крипто-кошелёк. Он открывается не в один клик: ты пишешь менеджеру, и вы создаёте его вместе.</p>
    <div style="margin-top:14px">${steps}</div>
    `;
}

function exchangeBlock() {
  const token = TOKENS[state.exchangeToken];
  // Менять можно только десятками монет.
  const maxCoins = Math.floor(state.coins / 10) * 10;
  state.exchangeCoins = Math.min(Math.max(10, state.exchangeCoins), Math.max(10, maxCoins));

  const choices = Object.keys(TOKENS)
    .map((key) => chip(key, state.exchangeToken === key, `data-a="chooseToken" data-t="${key}"`))
    .join('');

  const form =
    maxCoins >= 10
      ? `
        <div class="field">
          <output class="num" id="xao">${state.exchangeCoins} монет</output>
          <input type="range" min="10" max="${maxCoins}" step="10" value="${state.exchangeCoins}"
            data-in="exchangeCoins" aria-label="Сколько монет обменять">
        </div>
        <div class="res">
          <small>Получишь</small><br>
          <b class="num" id="xp">${formatTokens(state.exchangeCoins / token.coinsPerToken, state.exchangeToken)}</b>
        </div>
        <button class="btn pri wide" data-a="exchange">Обменять</button>`
      : `
        <p class="note">Монет пока мало. Заработай их в заданиях и уроках.</p>
        <button class="btn pri wide" data-a="tab" data-v="earn" style="margin-top:12px">Заработать монеты</button>`;

  return `
    <h2>Обмен на токены</h2>
    <div class="chips">${choices}</div>
    <small style="display:block;margin-top:8px">1 ${state.exchangeToken} = ${token.coinsPerToken} монет</small>
    ${form}`;
}

function tokenCard(key) {
  const token = TOKENS[key];
  return `
    <div class="pj" style="--c:#ffb300;display:block">
      <span class="pt"><h3>${token.name}</h3><span class="tag">Earn ${token.yearlyRate * 100}%</span></span>
      <small>${token.description}</small>
      <div class="sg">
        <div><small>Свободно</small><b>${formatTokens(state.tokens[key], key)}</b></div>
        <div><small>На Earn</small><b class="up">${formatTokens(state.staked[key], key)}</b></div>
      </div>
      <div class="qa" style="grid-template-columns:1fr 1fr;margin:0">
        <button class="btn pri" data-a="stake" data-t="${key}" ${state.tokens[key] > 0 ? '' : 'disabled'}>На Earn</button>
        <button class="btn" data-a="unstake" data-t="${key}" ${state.staked[key] > 0 ? '' : 'disabled'}>Снять</button>
      </div>
    </div>`;
}

function savingsScreen() {
  if (!state.wallet) return walletIntro();

  return `
    ${header('Кошелёк')}
    <small>Адрес (демо): ${state.wallet.address}</small>
    <div class="lbl" style="margin-top:14px">Монеты Грош</div>
    <div class="big num" style="font-size:40px">${state.coins}</div>
    <small>Монеты зарабатываются в заданиях, уроках и подработке</small>
    ${exchangeBlock()}
    <h2>Мои токены</h2>
    ${Object.keys(TOKENS).map(tokenCard).join('')}
    <button class="btn wide" data-a="nextMonth" style="margin-top:14px">Показать начисление за месяц</button>`;
}

/* ---------- вклад ---------- */

// Расчёт вклада с ежемесячным начислением процентов.
function depositCalculator() {
  const { depositAmount: amount, depositTerm: term } = state;
  const monthly = 1 + DEPOSIT_RATE / 12;
  const final = amount * monthly ** term;
  const gain = final - amount;
  const width = 350;
  const height = 110;
  const barWidth = width / term;

  const bars = Array.from({ length: term }, (_, i) => {
    const gained = amount * (monthly ** (i + 1) - 1);
    const barHeight = Math.max(4, (gained / gain) * (height - 14));
    return `<rect x="${i * barWidth + 3}" y="${height - barHeight}" width="${barWidth - 6}"
      height="${barHeight}" rx="3" style="animation-delay:${i * 45}ms"/>`;
  }).join('');

  return `
    <div class="res">
      <small>Через ${term} мес. будет</small><br>
      <b class="num">${formatMoney(final)}</b> <span class="up">+${formatMoney(gain)}</span>
    </div>
    <svg class="bars" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Рост процентов по месяцам">${bars}</svg>
    <small>Каждый столбик — сколько процентов накопилось к концу месяца</small>`;
}

function depositScreen() {
  const maxAmount = Math.max(1000, Math.floor(state.cash / 500) * 500);
  state.depositAmount = Math.min(Math.max(1000, state.depositAmount), maxAmount);

  const terms = [3, 6, 12]
    .map((m) => chip(`${m} мес.`, state.depositTerm === m, `data-a="depositTerm" data-m="${m}"`))
    .join('');

  const myDeposits = state.deposits
    .map((d) => {
      const status = d.monthsLeft ? `ещё ${d.monthsLeft} мес.` : 'срок вышел';
      return operationRow(`${formatMoney(d.amount)} на ${d.term} мес.`, status, '+' + formatMoney(d.interest), 'up');
    })
    .join('');

  return `
    <div class="hd">${backButton('tab', 'sv')}<h1>Вклад</h1></div>
    <p class="muted">8% годовых, проценты капают каждый месяц и сами растут. Свободно: <b style="color:var(--ink)">${formatMoney(state.cash)}</b></p>
    <div class="field">
      <output class="num" id="dAo">${formatMoney(state.depositAmount)}</output>
      <input type="range" min="1000" max="${maxAmount}" step="500" value="${state.depositAmount}"
        data-in="depositAmount" aria-label="Сумма вклада">
    </div>
    <div class="chips" role="group" aria-label="Срок">${terms}</div>
    <div id="calc">${depositCalculator()}</div>
    <button class="btn pri wide" data-a="openDeposit" ${state.cash < 1000 ? 'disabled' : ''} style="margin-top:18px">Открыть вклад</button>
    ${
      state.deposits.length
        ? `<h2>Мои вклады</h2>${myDeposits}
           <button class="btn wide" data-a="nextMonth" style="margin-top:14px">Показать начисление за месяц</button>`
        : ''
    }`;
}
