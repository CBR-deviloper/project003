// Чат с менеджером (демо: ответы заранее заготовлены, сервера нет).

const REPLY_DELAY_MS = 800;

const chatKey = (view) => view.topic + view.id;

// step: на каком шаге разговора мы находимся.
function getChat(view) {
  const key = chatKey(view);
  if (!state.chats[key]) {
    const greeting =
      view.topic === 'wallet'
        ? 'Привет! Я твой менеджер в Грош. Давай вместе откроем крипто-кошелёк для накоплений. Напиши, что хочешь, и я проведу тебя по шагам.'
        : `Привет! Ты хочешь вложить ${formatMoney(view.amount)} в «${findProject(view.id).name}». Напиши мне, и я оформлю заявку.`;
    state.chats[key] = { step: 0, messages: [{ fromManager: true, text: greeting }] };
  }
  return state.chats[key];
}

// Готовые ответы и кнопка перехода в конце разговора.
function chatSuggestions(view, chat) {
  const quickReply = (text, extra = '') =>
    `<button class="chipb" data-a="send" data-x="${escapeHtml(text)}" ${extra}>${escapeHtml(text)}</button>`;
  const link = (tab, text) => `<button class="btn pri" data-a="tab" data-v="${tab}">${text}</button>`;

  if (view.topic === 'wallet') {
    if (chat.step === 0) return quickReply('Хочу открыть крипто-кошелёк');
    if (chat.step === 1) return quickReply('Родитель подтвердил', 'data-go="1"');
    return link('sv', 'В кошелёк');
  }

  if (chat.step === 0) {
    return quickReply(`Хочу вложить ${view.amount} ₽ в «${findProject(view.id).name}»`);
  }
  return link('pie', 'Смотреть заявки');
}

function chatScreen(view) {
  const chat = getChat(view);
  const bubbles = chat.messages
    .map((m) => `<div class="bub ${m.fromManager ? 'mg' : 'me'}">${escapeHtml(m.text)}</div>`)
    .join('');

  return `
    ${header('Менеджер', true)}
    <div class="chat">${bubbles}</div>
    <div class="qr">${chatSuggestions(view, chat)}</div>
    <div class="cin">
      <input class="in" id="cin" placeholder="Напиши менеджеру" aria-label="Сообщение менеджеру" autocomplete="off">
      <button class="btn pri" data-a="send" aria-label="Отправить">→</button>
    </div>`;
}

const randomPart = () => Math.random().toString(36).slice(2, 8);

// Разговор об открытии кошелька. Возвращает ответ и, если нужно, эффект после него.
function walletReply(chat, confirmed) {
  if (chat.step === 0) {
    chat.step = 1;
    return {
      text: `Отлично, начинаем! Я отправил письмо на ${state.user.parentEmail}. Когда родитель подтвердит, нажми кнопку «Родитель подтвердил».`,
    };
  }
  if (chat.step === 1 && !confirmed) {
    return { text: 'Принял! Когда родитель подтвердит, нажми кнопку «Родитель подтвердил».' };
  }
  if (chat.step === 1) {
    chat.step = 2;
    state.wallet = { address: `UQ${randomPart()}…${randomPart().slice(0, 4)}` };
    return {
      text: 'Кошелёк открыт ✅ Адрес записан в приложении. Фразу восстановления запиши на бумагу и никому не показывай, даже мне. Дальше зарабатывай монеты, меняй их на токены и ставь на Earn.',
      effect: () => {
        burst('confetti');
        toast('Кошелёк открыт');
      },
    };
  }
  return { text: 'Кошелёк уже открыт. Загляни во вкладку «Копить».' };
}

// Разговор о заявке на вложение.
function investReply(chat, view, message) {
  if (chat.step !== 0) {
    return {
      text: 'Заявка уже у меня. Статус смотри в Портфеле, а если вопрос по другому проекту, открой его и напиши мне снова.',
    };
  }

  const project = findProject(view.id);
  const max = maxInvestment(project);
  if (max < project.min) {
    return { text: 'Сейчас заявку оформить не получится: не хватает свободных денег или мешает лимит родителей.' };
  }

  // Сумму берём из сообщения, но не меньше минимума и не больше доступного.
  const typed = message.match(/\d[\d\s]*/);
  const wanted = typed ? Number(typed[0].replace(/\s/g, '')) : view.amount;
  const amount = Math.min(Math.max(project.min, wanted), max);

  state.requests.unshift({ name: project.name, amount, date: today(), status: 'на рассмотрении' });
  chat.step = 1;

  const approval = state.parent.approvalRequired
    ? 'Отправил запрос родителю на одобрение, а потом '
    : 'Потом ';
  return {
    text: `Принял заявку: «${project.name}», ${formatMoney(amount)}. ${approval}передам её дальше и напишу, когда всё будет готово. Статус смотри в Портфеле.`,
  };
}

function sendMessage(quickText, confirmed) {
  const view = state.view;
  const chat = getChat(view);
  const message = (quickText || $('#cin')?.value || '').trim();
  if (!message) return;

  chat.messages.push({ text: message });
  const reply =
    view.topic === 'wallet' ? walletReply(chat, confirmed) : investReply(chat, view, message);
  render();

  setTimeout(() => {
    chat.messages.push({ fromManager: true, text: reply.text });
    reply.effect?.();
    saveState();
    if (state.view && chatKey(state.view) === chatKey(view)) render();
  }, REPLY_DELAY_MS);
}
