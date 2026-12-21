// Главный экран.

function operationRow(title, subtitle, value, valueClass = '') {
  return `
    <div class="op">
      <span>${title}<small>${subtitle}</small></span>
      <b class="${valueClass}">${value}</b>
    </div>`;
}

function goalBlock(total) {
  const { goal } = state;
  if (!goal) {
    return `
      <div class="note">
        <b style="color:var(--ink)">Цель пока не выбрана</b><br>
        Укажи сумму, которую хочешь накопить, и следи за прогрессом.
        <button class="btn pri wide" data-a="view" data-v="goal" style="margin-top:12px">Поставить цель</button>
      </div>`;
  }

  const progress = Math.min(1, total / goal.sum);
  return `
    <div class="goal">
      <div>
        <div class="lbl">До цели ${formatMoney(goal.sum)}</div>
        <div class="num g2">${formatMoney(Math.max(0, goal.sum - total))}</div>
      </div>
      <div class="pc num">${Math.round(progress * 100)}%</div>
      <div class="bar"><i style="width:${progress * 100}%"></i></div>
    </div>
    <button class="btn wide" data-a="view" data-v="goal" style="margin-top:14px">Изменить цель</button>`;
}

function homeScreen() {
  if (state.isLoading) {
    return `
      <div class="sk" style="height:120px"></div>
      <div class="sk" style="height:190px"></div>
      <div class="sk"></div>
      <div class="sk"></div>`;
  }

  const total = totalMoney();
  const change = total - state.history.at(-2);
  const sign = change >= 0 ? '+' : '';
  const operations = state.operations
    .slice(0, 5)
    .map((op) => {
      const value = (op.amount > 0 ? '+' : '') + formatMoney(op.amount);
      return operationRow(op.title, op.date, value, op.amount >= 0 ? 'up' : '');
    })
    .join('');

  return `
    <div class="top">
      <div>
        <small>Привет, ${escapeHtml(state.user.name || 'друг')}</small>
        <b>${state.goal ? 'Цель: ' + formatMoney(state.goal.sum) : 'Цель не выбрана'}</b>
      </div>
      <button class="ib" data-a="view" data-v="parent" aria-label="Родительский контроль">${icon('sh')}</button>
    </div>
    <div class="lbl">Всего у тебя</div>
    <div class="big num" data-roll="${total}" data-from="${state.shownTotal}">${formatMoney(state.shownTotal)}</div>
    <span class="chip ${change >= 0 ? 'up' : 'dn'}">${sign}${formatMoney(change)} за месяц</span>
    <div class="cap" id="cap">Проведи по графику, чтобы увидеть месяц</div>
    ${balanceChart(state.history.slice(-8), state.historyLabels.slice(-8))}
    ${goalBlock(total)}
    <div class="qa" style="grid-template-columns:1fr 1fr">
      <button class="btn pri" data-a="tab" data-v="earn">Заработать</button>
      <button class="btn" data-a="tab" data-v="book">Учиться</button>
    </div>
    <h2>Последние операции</h2>
    ${operations}
    <button class="btn wide" data-a="logout" style="margin-top:24px">Выйти из аккаунта</button>`;
}
