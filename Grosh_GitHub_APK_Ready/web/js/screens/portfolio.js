// Портфель: где лежат деньги и заявки менеджеру.

function donutChart(segments, total) {
  const circumference = 339.3; // длина окружности с радиусом 54
  let offset = 0;

  const circles = segments
    .map(({ value, color }) => {
      const length = (value / (total || 1)) * circumference;
      const circle = `<circle cx="70" cy="70" r="54" stroke="${color}"
        stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}"/>`;
      offset += length;
      return circle;
    })
    .join('');

  return `<svg class="don" width="140" height="140" viewBox="0 0 140 140" style="transform:rotate(-90deg)"
    role="img" aria-label="Распределение денег">${circles}</svg>`;
}

function investmentRow(startup) {
  const { invested, value } = state.investments[startup.id];
  const percent = (value / invested - 1) * 100;
  const sign = percent >= 0 ? '+' : '';
  return `
    <div class="op">
      <span>${startup.name}<small>вложено ${formatMoney(invested)}</small></span>
      <span style="text-align:right">
        <b>${formatMoney(value)}</b>
        <small class="${percent >= 0 ? 'up' : 'dn'}" style="display:block">${sign}${percent.toFixed(1).replace('.', ',')}%</small>
      </span>
    </div>`;
}

function portfolioScreen() {
  const total = totalMoney();
  const segments = [
    { name: 'Свободные деньги', color: '#f3e9d8', value: state.cash },
    { name: 'Вклады', color: '#ffb300', value: depositsValue() },
    { name: 'Крипто', color: '#7fd6a0', value: cryptoValue() },
    { name: 'Стартапы', color: '#ff6b57', value: investmentsValue() },
  ];

  const legend = segments
    .map((s) => `<div><i style="background:${s.color}"></i><span><span>${s.name}</span><br><b>${formatMoney(s.value)}</b></span></div>`)
    .join('');

  const startups = STARTUPS.filter((s) => state.investments[s.id]);
  const requests = state.requests
    .map((r) => operationRow(r.name, `${r.date} · ${r.status}`, formatMoney(r.amount)))
    .join('');

  return `
    ${header('Портфель')}
    <div class="dn-wrap">${donutChart(segments, total)}<div class="leg">${legend}</div></div>
    <div class="num" style="font-size:30px">${formatMoney(total)}</div>
    <small>Общая стоимость</small>
    <h2>Стартапы</h2>
    ${startups.length ? startups.map(investmentRow).join('') : '<p class="note">Пока пусто. Вложи небольшую сумму в пару разных проектов — так риск делится.</p>'}
    <h2>Заявки менеджеру</h2>
    ${requests || '<p class="note">Заявок пока нет. Выбери проект и напиши менеджеру.</p>'}
    <button class="btn pri wide" data-a="nextMonth" style="margin-top:18px">Прокрутить месяц вперёд</button>
    <p class="muted" style="margin-top:10px;font-size:13px">Вклады получат проценты, а проекты вырастут или просядут.</p>`;
}
