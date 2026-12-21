// Вкладка «Счёт»: монеты за задания и учёт дохода в рублях.

const INCOME_SOURCES = ['Подработка', 'Карманные', 'Подарок', 'Другое'];
const ADS_PER_DAY = 5;

function taskCard(emoji, title, subtitle, button) {
  return `
    <div class="pj" style="--c:#ffb300;align-items:center">
      <span class="lg">${emoji}</span>
      <span style="flex:1"><h3>${title}</h3><small>${subtitle}</small></span>
      ${button}
    </div>`;
}

function sectionSwitch() {
  const isRubles = state.earnSection === 'rubles';
  return `
    <div class="chips" role="group" style="margin:6px 0 4px">
      ${chip('Мой счёт', !isRubles, 'data-a="earnSection" data-s="coins"')}
      ${chip(currencyName(), isRubles, 'data-a="earnSection" data-s="rubles"')}
    </div>`;
}

function coinsSection() {
  const small = 'style="min-height:44px;padding:0 12px"';
  const adBusy = state.adsWatched >= ADS_PER_DAY || state.adSecondsLeft;
  const history = state.incomeLog
    .filter((item) => item.coins)
    .slice(0, 8)
    .map((item) => operationRow(item.title, item.date, `+${item.coins} мон.`, 'up'))
    .join('');

  return `
    ${header('Мой счёт')}
    ${sectionSwitch()}
    <small>Монеты Грош</small>
    <div class="big num" style="font-size:44px">${state.coins}</div>
    <small>Всего заработано: ${state.coinsEarned} монет</small>
    <button class="btn wide" data-a="tab" data-v="sv" style="margin-top:14px">Обменять на токены в кошельке</button>
    <h2>Как заработать монеты</h2>
    ${taskCard(
      '📺',
      'Посмотреть рекламу',
      `+10 монет · сегодня ${state.adsWatched} из ${ADS_PER_DAY}`,
      `<button class="btn pri" id="adb" ${small} data-a="watchAd" ${adBusy ? 'disabled' : ''}>${state.adSecondsLeft ? state.adSecondsLeft + ' с' : '+10'}</button>`,
    )}
    ${taskCard(
      '🎁',
      'Ежедневный бонус',
      'Раз в день, в демо обновляется с новым месяцем',
      `<button class="btn pri" ${small} data-a="bonus" ${state.bonusTaken ? 'disabled' : ''}>+15</button>`,
    )}
    ${taskCard(
      '📚',
      'Пройти урок',
      '+50 монет за каждый новый урок',
      `<button class="btn" ${small} data-a="tab" data-v="book">К урокам</button>`,
    )}
    <h2>История монет</h2>
    ${history || '<p class="note">Пока пусто. Выполни первое задание, и оно появится здесь.</p>'}`;
}

function rublesSection() {
  const sources = INCOME_SOURCES.map((s) =>
    chip(s, state.incomeSource === s, `data-a="incomeSource" data-s="${s}"`),
  ).join('');

  const ideas = JOB_IDEAS.map(
    (job, i) => `
      <button class="pj" style="--c:#ffb300;align-items:center" data-a="jobIdea" data-i="${i}">
        <span class="lg">${job.icon}</span>
        <span style="flex:1"><h3>${job.name}</h3><small>${formatMoney(job.amount)} ${job.note}</small></span>
      </button>`,
  ).join('');

  const journal = state.incomeLog
    .filter((item) => item.rubles)
    .slice(0, 8)
    .map((item) => operationRow(item.title, item.date, '+' + formatMoney(item.rubles), 'up'))
    .join('');

  return `
    ${header(currencyName())}
    ${sectionSwitch()}
    <p class="muted">Деньги в приложение не вносятся. Здесь ты записываешь, сколько заработал в жизни, и следишь за своим доходом.</p>
    <div class="sg">
      <div><small>За этот месяц</small><b class="num">${formatMoney(state.earnedThisMonth)}</b></div>
      <div><small>Всего заработано</small><b class="num up">${formatMoney(state.earnedTotal)}</b></div>
    </div>
    <h2>Записать доход</h2>
    <label class="fl">
      <span>${currencyAmountLabel()}</span>
      <input class="in" type="number" inputmode="decimal" min="0.01" step="any" data-in="incomeAmount"
        value="${escapeHtml(state.incomeAmount)}" placeholder="Например, 500" aria-label="${currencyAmountLabel()}">
    </label>
    <div class="chips" role="group" aria-label="Откуда деньги" style="margin:12px 0">${sources}</div>
    <button class="btn pri wide" data-a="recordIncome">Записать</button>
    <h2>Идеи подработки</h2>
    <small>Нажми на идею, чтобы подставить сумму</small>
    ${ideas}
    <h2>Журнал дохода</h2>
    ${journal || '<p class="note">Пока пусто. Запиши первый заработок.</p>'}
    <p class="note">С 14 лет подрабатывать можно с письменного согласия родителей. Начни с соседей и знакомых.</p>`;
}

function earnScreen() {
  return state.earnSection === 'rubles' ? rublesSection() : coinsSection();
}
