// Список проектов и карточка одного проекта (стартап или актив).

const CATEGORIES = ['Все', 'Крипто', 'Рынок', 'Стартапы'];

// id активов начинаются с буквы r, id стартапов — числа.
const isAsset = (id) => String(id).startsWith('r');

function findProject(id) {
  const list = isAsset(id) ? ASSETS : STARTUPS;
  return list.find((project) => String(project.id) === String(id));
}

// Сколько максимум можно вложить: хватает денег, лимит родителей, остаток сбора.
function maxInvestment(project) {
  const remaining = isAsset(project.id) ? Infinity : project.goal - project.raised;
  return Math.min(state.cash, state.parent.limit, remaining);
}

const percentRaised = (startup) => (startup.raised / startup.goal) * 100;

function assetCard(asset) {
  return `
    <button class="pj" data-a="openAsset" data-id="${asset.id}" style="--c:${asset.color}">
      <span class="lg">${asset.icon}</span>
      <span style="flex:1;min-width:0">
        <span class="pt"><h3>${asset.name}</h3><span class="tag">${asset.category}</span></span>
        <small>${asset.tagline}</small>
        <span class="muted" style="display:block;font-size:12px;margin-top:8px">${riskBadge(asset.risk)} · от ${formatMoney(asset.min)}</span>
      </span>
    </button>`;
}

function startupCard(startup) {
  const percent = percentRaised(startup);
  return `
    <button class="pj" data-a="view" data-v="startup" data-id="${startup.id}" style="--c:${startup.color}">
      <span class="lg">${startup.icon}</span>
      <span style="flex:1;min-width:0">
        <span class="pt"><h3>${startup.name}</h3><span class="tag">${startup.category}</span></span>
        <small>${startup.tagline}</small>
        <span class="mini" style="display:block;color:var(--c)"><i style="width:${percent}%"></i></span>
        <span class="pm">
          <small>${formatMoney(startup.raised)} из ${formatMoney(startup.goal)}</small>
          <small>${Math.round(percent)}%</small>
        </span>
        <span class="muted" style="font-size:12px">${riskBadge(startup.risk)}</span>
      </span>
    </button>`;
}

function projectsScreen() {
  const filters = CATEGORIES.map((c) =>
    chip(c, state.category === c, `data-a="category" data-c="${c}"`),
  ).join('');

  const assets = ASSETS.filter((a) => state.category === 'Все' || a.category === state.category);

  // Сначала стартапы, которые ближе всего к цели.
  const startups = ['Все', 'Стартапы'].includes(state.category)
    ? [...STARTUPS].sort((a, b) => percentRaised(b) - percentRaised(a))
    : [];

  return `
    ${header('Проекты')}
    <p class="muted">Реальные активы и проекты ровесников. Любое вложение оформляется через менеджера: ты пишешь ему, он согласует и передаёт дальше.</p>
    <div class="chips" role="group" aria-label="Категория" style="margin:14px 0 4px">${filters}</div>
    ${assets.map(assetCard).join('')}
    ${startups.map(startupCard).join('')}`;
}

/* ---------- карточка проекта ---------- */

function projectTitle(project) {
  return `
    ${header('Проект', true)}
    <div class="ph" style="--c:${project.color}">
      <span class="lg">${project.icon}</span>
      <div>
        <span class="tag">${project.category}</span>
        <h1 style="margin-top:6px">${project.name}</h1>
        <small>${project.tagline}</small>
      </div>
    </div>
    <p>${project.description}</p>`;
}

// Ползунок суммы, предупреждение о риске и кнопка заявки.
function investForm(project, riskText) {
  const max = maxInvestment(project);
  const available = max >= project.min;
  state.investAmount = available ? Math.min(Math.max(state.investAmount, project.min), max) : 0;

  const amountField = available
    ? `
      <div class="field">
        <output class="num" id="av">${formatMoney(state.investAmount)}</output>
        <input type="range" min="${project.min}" max="${max}" step="100" value="${state.investAmount}"
          data-in="investAmount" aria-label="Сумма вложения">
        <small>Лимит от родителей: ${formatMoney(state.parent.limit)} на проект</small>
      </div>`
    : `<p class="note">Сейчас вложить не получится: не хватает свободных денег или упёрся в лимит родителей.</p>`;

  return `
    ${amountField}
    <div class="warn">
      <b>${translate('Честно о риске.')}</b> ${translate(riskText)}
      <label><input type="checkbox" data-in="riskAccepted" ${state.riskAccepted ? 'checked' : ''}>${translate('Я понимаю риск')}</label>
    </div>
    <button class="btn pri wide" id="invb" data-a="invest" data-id="${project.id}"
      ${available && state.riskAccepted ? '' : 'disabled'}>Написать менеджеру</button>`;
}

function startupScreen(id) {
  const startup = findProject(id);
  const percent = percentRaised(startup);
  const team = startup.team
    .map((member) => `<span><i>${member[0]}</i>${member}</span>`)
    .join('');

  return `
    ${projectTitle(startup)}
    <div class="sg" style="--c:${startup.color}">
      <div>
        <small>Собрано</small><b class="num">${Math.round(percent)}%</b>
        <div class="mini" style="color:var(--c)"><i style="width:${percent}%"></i></div>
      </div>
      <div><small>Цель</small><b class="num">${formatMoney(startup.goal)}</b></div>
      <div><small>Минимум</small><b class="num">${formatMoney(startup.min)}</b></div>
      <div><small>Риск</small><b style="font-size:13px">${riskBadge(startup.risk)}</b></div>
    </div>
    <h2>Как зарабатывают</h2>
    <p>${startup.howItEarns}</p>
    <h2>Команда</h2>
    <div class="tm" style="--c:${startup.color}">${team}</div>
    ${investForm(startup, 'Стартап может не заработать, и тогда твои деньги уменьшатся или пропадут совсем. Вкладывай только то, что готов потерять.')}`;
}

function assetScreen(id) {
  const asset = findProject(id);
  return `
    ${projectTitle(asset)}
    <div class="sg">
      <div><small>Минимум</small><b class="num">${formatMoney(asset.min)}</b></div>
      <div><small>Риск</small><b style="font-size:13px">${riskBadge(asset.risk)}</b></div>
    </div>
    <h2>Как это приносит доход</h2>
    <p>${asset.howItEarns}</p>
    ${investForm(asset, 'Цена может упасть, и вложенные деньги уменьшатся. Вкладывай только то, что готов потерять.')}
    <p class="note">Вложение оформляет менеджер: он согласует его с родителем и расскажет, как всё устроено. Это учебный пример, а не инвестиционная рекомендация.</p>`;
}
