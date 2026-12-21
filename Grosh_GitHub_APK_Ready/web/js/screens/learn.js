// Уроки с вопросами и экран родительского контроля.

function learnScreen() {
  const week = [0, 1, 2, 3, 4, 5, 6]
    .map((day) => `<i class="${day < state.streak ? 'on' : ''}"></i>`)
    .join('');

  const lessons = LESSONS.map((lesson, i) => {
    const done = state.lessonsDone[i];
    return `
      <button class="row" data-a="view" data-v="lesson" data-id="${i}"
        style="display:flex;justify-content:space-between;align-items:center">
        <span><h3>${lesson.title}</h3><small>2 минуты</small></span>
        <b class="${done ? 'up' : ''}">${done ? 'пройден' : 'начать'}</b>
      </button>`;
  }).join('');

  return `
    ${header('Учёба')}
    <div class="num" style="font-size:40px;color:var(--ac)">${state.coins} монет</div>
    <small>Серия: ${state.streak} дня подряд</small>
    <div class="week">${week}</div>
    <h2>Уроки</h2>
    ${lessons}`;
}

function lessonScreen(index) {
  const lesson = LESSONS[index];
  const options = lesson.options
    .map((text, j) => `<button data-a="answer" data-i="${index}" data-j="${j}">${text}</button>`)
    .join('');

  return `
    ${header(lesson.title, true)}
    <p style="font-size:17px;line-height:1.5">${lesson.text}</p>
    <h2>Проверим</h2>
    <p>${lesson.question}</p>
    <div class="quiz" id="qz">${options}</div>
    <p id="qm" style="min-height:24px;margin-top:8px"></p>`;
}

function parentScreen() {
  const { limit, approvalRequired } = state.parent;
  const approved = state.operations
    .filter((op) => op.title.startsWith('Вложение'))
    .map((op) => operationRow(op.title, `одобрено · ${op.date}`, formatMoney(-op.amount)))
    .join('');

  return `
    ${header('Родители', true)}
    <p>Родитель (${escapeHtml(state.user.parentEmail || 'почта не указана')}) видит твои деньги и одобряет вложения. Настройки он меняет у себя в кабинете.</p>
    <div class="sw">
      <span><b>Одобрять каждое вложение</b><br><small>${approvalRequired ? 'Да, родитель получает запрос' : 'Нет, одобрение не нужно'}</small></span>
    </div>
    <div class="sw">
      <span><b>Лимит на один проект</b><br><small>${formatMoney(limit)}</small></span>
    </div>
    <h2>Что одобрено</h2>
    ${approved || '<small>Вложений пока нет.</small>'}
    <p class="note">Это демо: деньги виртуальные. В настоящем сервисе любые реальные операции потребуют согласия родителей.</p>`;
}
